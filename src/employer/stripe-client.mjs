// Stripe v1 HTTPS adapter restricted to the endpoints needed for hosted checkout.
import {createHmac,timingSafeEqual} from 'node:crypto';
const API_VERSION='2026-12-16.endive';
export function stripeConfig(env=process.env){
 if(env.STRIPE_PAYMENTS_ENABLED!=='true')return null;
 const live=env.STRIPE_LIVE_MODE==='true',secret=env.STRIPE_SECRET_KEY,webhookSecret=env.STRIPE_WEBHOOK_SECRET;
 const amount=Number(env.STRIPE_GROUND_PRICE_MINOR);
 if(!new RegExp('^sk_'+(live?'live':'test')+'_[A-Za-z0-9]+$').test(secret||'')||!/^whsec_[A-Za-z0-9]+$/.test(webhookSecret||'')||
 !/^[1-9][0-9]{0,7}$/.test(env.STRIPE_GROUND_PRICE_MINOR||'')||!Number.isSafeInteger(amount)||amount<50||!env.PAYMENTS_DATABASE_URL||
 !/^[a-f0-9]{64}$/i.test(env.INVITATION_ENCRYPTION_KEY||'')||(!live&&env.STRIPE_TEST_MODE_ALLOWED!=='true'))throw Error('Incomplete Stripe payment configuration');
 const forkliftEnabled=env.FORKLIFT_CHECKOUT_ENABLED==='true';
 const forkliftAmount=Number(env.STRIPE_FORKLIFT_PRICE_MINOR);
 if(forkliftEnabled&&(env.FORKLIFT_PAID_ACCESS_ENABLED!=='true'||!/^[1-9][0-9]{0,7}$/.test(env.STRIPE_FORKLIFT_PRICE_MINOR||'')||!Number.isSafeInteger(forkliftAmount)||forkliftAmount<50))throw Error('Incomplete forklift payment configuration');
 return Object.freeze({live,secret,webhookSecret,amount,invitationKey:Buffer.from(env.INVITATION_ENCRYPTION_KEY,'hex'),...(forkliftEnabled?{forkliftAmount}:{})});
}
export function verifyStripeSignature(raw,header,secret,now=Date.now()){
 if(!Buffer.isBuffer(raw)||raw.length>262144||typeof header!=='string'||header.length>4096||typeof secret!=='string'||!secret)throw Error('Invalid webhook signature');
 const fields=header.split(',').map(part=>part.trim().split('='));
 const times=fields.filter(([k])=>k==='t').map(([,v])=>v),signatures=fields.filter(([k])=>k==='v1').map(([,v])=>v);
 if(times.length!==1||!(/^[0-9]{1,12}$/.test(times[0]))||Math.abs(Math.floor(now/1000)-Number(times[0]))>300||!signatures.length||signatures.length>16)throw Error('Invalid webhook signature');
 const hash=createHmac('sha256',secret).update(times[0]+'.').update(raw).digest();
 if(!signatures.some(sig=>typeof sig==='string'&&/^[a-f0-9]{64}$/.test(sig)&&timingSafeEqual(hash,Buffer.from(sig,'hex'))))throw Error('Invalid webhook signature');
 const event=JSON.parse(raw.toString('utf8'));
 if(!event||event.object!=='event'||!/^evt_[A-Za-z0-9_]+$/.test(event.id)||typeof event.type!=='string'||typeof event.livemode!=='boolean'||event.account||event.context)throw Error('Invalid Stripe event');
 return event;
}
const validId=(id,prefix)=>typeof id==='string'&&id.length<=255&&new RegExp('^'+prefix+'[A-Za-z0-9_]+$').test(id);
function encodeForm(value,params=new URLSearchParams(),prefix=''){
 if(Array.isArray(value))value.forEach((v,i)=>encodeForm(v,params,prefix+'['+i+']'));
 else if(value&&typeof value==='object')Object.entries(value).forEach(([k,v])=>encodeForm(v,params,prefix?prefix+'['+k+']':k));
 else if(value!==null&&value!==undefined)params.append(prefix,String(value));
 return params;
}
export function stripeClient(config,{fetcher=fetch}={}){
 async function call(path,{method='GET',body,key}={}){
  const headers={Authorization:'Bearer '+config.secret,'Stripe-Version':API_VERSION};
  if(body){headers['Content-Type']='application/x-www-form-urlencoded';headers['Idempotency-Key']=key;}
  let response;
  try{response=await fetcher('https://api.stripe.com/v1/'+path,{method,headers,body:body?encodeForm(body):undefined,signal:AbortSignal.timeout(12000),redirect:'error'});}
  catch{throw Error('Stripe temporarily unavailable');}
  if(!response.ok)throw Error('Stripe request failed');
  return response.json();
 }
 const retrieve=(resource,prefix)=>id=>{if(!validId(id,prefix))throw Error('Invalid processor reference');return call(resource+'/'+encodeURIComponent(id));};
 return Object.freeze({checkout:{sessions:{
  create:(body,{idempotencyKey})=>call('checkout/sessions',{method:'POST',body,key:idempotencyKey}),
  retrieve:retrieve('checkout/sessions','cs_(test|live)_')
 }},paymentIntents:{retrieve:retrieve('payment_intents','pi_')},charges:{retrieve:retrieve('charges','ch_')},disputes:{retrieve:retrieve('disputes','du_')},
 webhooks:{constructEvent:(body,signature,secret)=>verifyStripeSignature(body,signature,secret)}});
}
export function checkoutUrl(session){
 try{const url=new URL(session.url);return url.protocol==='https:'&&url.hostname==='checkout.stripe.com'&&!url.username&&!url.password&&!url.port?url.href:null;}catch{return null;}
}
