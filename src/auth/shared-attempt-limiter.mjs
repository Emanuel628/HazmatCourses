import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
const buckets=new Set(['network','login','email','token','reauth','workspace']);
function ip(value){
 if(typeof value!=='string'||value.length>64||value.includes('%'))return null;
 if(isIP(value)===4)return value;
 if(isIP(value)!==6)return null;
 const canonical=new URL('http://['+value+']/').hostname.slice(1,-1);
 const mapped=/^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(canonical);
 if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);return [a>>8,a&255,b>>8,b&255].join('.');}
 return canonical;
}
// Only a specifically configured immediate proxy may supply the rightmost address.
// Deployers must verify that proxy appends the actual client peer and blocks direct bypass.
export function trustedProxyAddresses(value=''){
 if(typeof value!=='string'||value.length>2048)throw TypeError('Invalid proxy configuration');
 if(!value.trim())return new Set();
 const addresses=value.split(',').map(v=>ip(v.trim()));
 if(addresses.some(v=>!v)||addresses.length>32)throw TypeError('Invalid proxy configuration');
 return new Set(addresses);
}
export function requestNetwork(req,proxies=new Set()){
 const peer=ip(req.socket?.remoteAddress);
 if(!peer)return null;
 if(!proxies.has(peer))return peer;
 const forwarded=req.headers?.['x-forwarded-for'];
 if(typeof forwarded!=='string'||!forwarded||forwarded.length>1024)return null;
 const list=forwarded.split(',').map(v=>ip(v.trim()));
 if(list.length>32||list.some(v=>!v))return null;
 // Ignore attacker-supplied left entries; the immediate trusted appender's
 // rightmost peer is the only forwarded value accepted.
 return list.at(-1);
}
export function rateLimitSecret(env=process.env){
 const key=env.AUTH_RATE_LIMIT_KEY??env.ACCOUNT_EMAIL_KEY;
 if(!/^[a-f0-9]{64}$/i.test(key||''))return null;
 return createHmac('sha256',Buffer.from(key,'hex')).update('employer-auth-rate-limit-v1').digest();
}
export function sharedAttemptLimiter(pool,key){
 if(!Buffer.isBuffer(key)||key.length!==32)return null;
 const secret=Buffer.from(key);
 return Object.freeze({async claim(bucket,identity){
  if(!buckets.has(bucket)||typeof identity!=='string'||!identity||identity.length>512)throw TypeError('Invalid rate-limit identity');
  const digest=createHmac('sha256',secret).update(bucket+'\\0'+identity).digest();
  const {rows:[result]}=await pool.query('SELECT public.claim_auth_attempt($1,$2) AS retry_after',[bucket,digest]);
  const retry=result?.retry_after;
  if(!Number.isSafeInteger(retry)||retry<0||retry>900)throw Error('Authentication protection unavailable');
  return {allowed:retry===0,retryAfter:retry};
 }});
}
