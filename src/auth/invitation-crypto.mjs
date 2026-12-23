import {randomBytes,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
export const INVITATION_TTL_SECONDS=72*3600;
export function tokenDigest(token){
 if(typeof token!=='string'||token.length!==64||!/^[a-f0-9]+$/.test(token))throw new TypeError('Invalid invitation token');
 return createHash('sha256').update(token).digest();
}
export function newInvitation(){
 const token=randomBytes(32).toString('hex');
 return {token,hash:tokenDigest(token)};
}
function check(key,context){
 if(!Buffer.isBuffer(key)||key.length!==32||typeof context!=='string'||!context||context.length>256)throw new TypeError('Invalid encryption configuration');
}
export function sealPayload(payload,key,context){
 check(key,context);
 const data=Buffer.from(JSON.stringify(payload),'utf8');
 if(data.length>8192)throw new TypeError('Payload too large');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from(context));
 const ciphertext=Buffer.concat([cipher.update(data),cipher.final()]);
 return Buffer.concat([Buffer.from([1]),iv,cipher.getAuthTag(),ciphertext]);
}
export function openPayload(data,key,context){
 check(key,context);
 if(!Buffer.isBuffer(data)||data.length<30||data.length>8221||data[0]!==1)throw new TypeError('Invalid payload');
 const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(1,13));
 decipher.setAAD(Buffer.from(context));decipher.setAuthTag(data.subarray(13,29));
 return JSON.parse(Buffer.concat([decipher.update(data.subarray(29)),decipher.final()]).toString('utf8'));
}
