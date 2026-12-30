import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto';

const NAME='__Host-hazmat_employer_registration',TTL=86400;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validSecret=secret=>typeof secret==='string'&&/^[a-f0-9]{64}$/i.test(secret);
const signature=(secret,body)=>createHmac('sha256',Buffer.from(secret,'hex')).update('employer-registration-v1:'+body).digest('hex');
const attributes='; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=';
export function registrationProofCookie(accountId,secret,now=Date.now()){
 if(!validSecret(secret))throw TypeError('Invalid registration proof key');
 // Duplicate registrations get an equally shaped nonmatching proof, not a
 // cookie allowing them to activate a previously registered credential.
 const id=uuid.test(accountId||'')?accountId:randomUUID();
 const body=id+'.'+(Math.floor(now/1000)+TTL);
 return NAME+'='+body+'.'+signature(secret,body)+attributes+TTL;
}
export function readRegistrationProof(header,secret,now=Date.now()){
 if(typeof header!=='string'||header.length>8192||!validSecret(secret))return null;
 const values=header.split(';').map(s=>s.trim()).filter(s=>s.startsWith(NAME+'='));
 if(values.length!==1)return null;
 const [id,expiry,mac,...extra]=values[0].slice(NAME.length+1).split('.');
 if(extra.length||!uuid.test(id||'')||!/^\d{10}$/.test(expiry||'')||!/^\w{64}$/.test(mac||'')||!/^[a-f0-9]{64}$/.test(mac)||Number(expiry)<=Math.floor(now/1000))return null;
 const expected=signature(secret,id+'.'+expiry);
 return timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(mac,'hex'))?id:null;
}
export const clearRegistrationProofCookie=()=>NAME+'='+attributes+0;
