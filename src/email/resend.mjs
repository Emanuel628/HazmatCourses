import {normalizeEmail} from '../auth/accounts.mjs';

// The caller selects the verified envelope and destination. Do not log the
// provider response: it may contain recipient details or sensitive content.
export function resendSender({apiKey,from,replyTo,send=fetch}){
 const support=normalizeEmail(replyTo);
 return async(message,{idempotencyKey,signal=AbortSignal.timeout(10000)}={})=>{
  const headers={Authorization:'Bearer '+apiKey,'Content-Type':'application/json'};
  if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
  const body={from,to:[message.to],subject:message.subject,text:message.text};
  if(message.html)body.html=message.html;
  if(support)body.reply_to=support;
  const response=await send('https://api.resend.com/emails',{method:'POST',signal,headers,body:JSON.stringify(body)});
  if(!response.ok)throw Error('Email delivery failed');
 };
}
