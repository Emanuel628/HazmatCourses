import {createHmac,randomBytes} from 'node:crypto';
// Require a configured canonical HTTPS origin, never a request Host header.
export function trustedMutation(req,configuredOrigin){
 let origin;
 try {const parsed=new URL(configuredOrigin);if(parsed.protocol!=='https:'||parsed.origin!==configuredOrigin)return false;origin=parsed.origin;}catch{return false;}
 return req.headers.origin===origin&&req.headers['sec-fetch-site']!=='cross-site'&&typeof req.headers['content-type']==='string'&&req.headers['content-type'].split(';')[0].trim().toLowerCase()==='application/json';
}
// Single-process foundation only. Caller must supply a trusted network identity.
// No eviction of active entries: saturation fails closed until expiry.
export function attemptLimiter({limit=10,windowMs=900000,maxKeys=10000,now=Date.now}={}){
 if(![limit,windowMs,maxKeys].every(n=>Number.isSafeInteger(n)&&n>0))throw new TypeError('Invalid limiter configuration');
 const secret=randomBytes(32),entries=new Map();
 return Object.freeze({consume(identity){
  if(typeof identity!=='string'||!identity||identity.length>512)return {allowed:false,retryAfter:Math.ceil(windowMs/1000)};
  const time=now(),key=createHmac('sha256',secret).update(identity).digest('hex');
  let entry=entries.get(key);
  if(!entry||entry.until<=time){
   if(entries.size>=maxKeys){for(const [k,v] of entries)if(v.until<=time)entries.delete(k);}
   if(entries.size>=maxKeys&&!entries.has(key))return {allowed:false,retryAfter:Math.ceil(windowMs/1000)};
   entry={count:0,until:time+windowMs};entries.set(key,entry);
  }
  if(entry.count>=limit)return {allowed:false,retryAfter:Math.max(1,Math.ceil((entry.until-time)/1000))};
  entry.count++;return {allowed:true,retryAfter:0};
 }});
}
