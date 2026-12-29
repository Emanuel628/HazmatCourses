import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountActionMessage} from '../src/auth/account-email.mjs';
import {createAccountToken} from '../src/auth/account-tokens.mjs';
import {resendSender} from '../src/email/resend.mjs';
import {transactionalMessage} from '../src/email/transactional.mjs';
import {renewalMessage} from '../src/employer/notifications.mjs';
import {sealPayload} from '../src/auth/invitation-crypto.mjs';
import {randomBytes} from 'node:crypto';

test('account action emails use fixed HTTPS destinations and stored recipient',()=>{
 for(const purpose of ['verify_email','reset_password']){
  const action={...createAccountToken(purpose),email:'learner@example.com'};
  const message=accountActionMessage(action,'https://training.example.com');
  assert.equal(message.to,action.email);
  const url=new URL(message.text.split('\n').find(line=>line.startsWith('https://')));
  assert.equal(url.pathname,purpose==='verify_email'?'/verify-email':'/reset-password');
  assert.equal(url.search,'');
  assert.equal(url.hash,'#token='+action.token);
  assert.throws(()=>accountActionMessage(action,'http://training.example.com'),TypeError);
  assert.throws(()=>accountActionMessage(action,'https://training.example.com/other'),TypeError);
  assert.throws(()=>accountActionMessage({...action,email:'bad\n@example.com'},'https://training.example.com'),TypeError);
 }
});


test('student and employer account emails link to separate account actions in both formats',()=>{
 for(const role of ['student','employer']){
  for(const purpose of ['verify_email','reset_password']){
   const action={...createAccountToken(purpose),email:'learner@example.com',role};
   const message=accountActionMessage(action,'https://training.example.com');
   const url=message.text.split('\n').find(line=>line.startsWith('https://'));
   assert.equal(new URL(url).pathname,(role==='student'?'/student':'')+(purpose==='verify_email'?'/verify-email':'/reset-password'));
   assert.equal(new URL(url).hash,'#token='+action.token);
   assert.match(message.subject,/^Nine Diamonds:/);
   assert.ok(message.subject.includes(role+' account'));
   assert.ok(message.html.includes('href="'+url+'"'));
   assert.ok(message.html.includes(purpose==='verify_email'?'24 hours':'30 minutes'));
   assert.doesNotMatch(message.html,/<img|<script|<iframe/i);
  }
 }
});

test('renewal templates escape contact names and retain planning disclaimer',()=>{
 const key=randomBytes(32);
 const expected={email:'learner@example.com',first:'<img src=x onerror=alert(1)>',course:'ground',date:'2026-12-29'};
 const job={id:'job',entitlement_id:'entitlement',recipient_contact_id:'contact',encrypted_payload:sealPayload(expected,key,'tenant:renewal-v2:platform:entitlement:contact')};
 const message=renewalMessage(job,'tenant',key,expected);
 assert.ok(message.text.includes(expected.first));
 assert.ok(message.html.includes('&lt;img src=x onerror=alert(1)&gt;'));
 assert.doesNotMatch(message.html,/<img/i);
 assert.match(message.text,/not a determination that your training or certification has expired/);
 assert.match(message.html,/not a determination that your training or certification has expired/);
 assert.equal(message.idempotencyKey,'job');
 assert.throws(()=>renewalMessage(job,'tenant',key,{...expected,email:'wrong@example.com'}));
});

test('transactional action rejects unsafe URLs and escapes dynamic content',()=>{
 const fields={to:'learner@example.com',subject:'Example',heading:'<Test>',paragraphs:['A & B'],action:{label:'Open <link>',url:'https://example.com/#a&b'}};
 const message=transactionalMessage(fields);
 assert.match(message.html,/&lt;Test&gt;/);
 assert.match(message.html,/A &amp; B/);
 assert.match(message.html,/href="https:\/\/example.com\/#a&amp;b"/);
 for(const url of ['javascript:alert(1)','http://example.com','https://user:pass@example.com']){
  assert.throws(()=>transactionalMessage({...fields,action:{...fields.action,url}}));
 }
});

test('Resend receives both formats, configured support reply-to and unchanged idempotency key',async()=>{
 const sent=[];
 const send=async(url,request)=>{sent.push({url,...request});return {ok:true}};
 const message=accountActionMessage({...createAccountToken('verify_email'),email:'learner@example.com',role:'student'},'https://training.example.com');
 const signal=AbortSignal.timeout(1000);
 await resendSender({apiKey:'fixture-key',from:'Nine Diamonds <notifications@example.com>',replyTo:'Support@Example.com',send})(message,{idempotencyKey:'account-email-job',signal});
 const payload=JSON.parse(sent[0].body);
 assert.equal(sent[0].url,'https://api.resend.com/emails');
 assert.equal(sent[0].headers['Idempotency-Key'],'account-email-job');
 assert.equal(sent[0].signal,signal);
 assert.deepEqual(payload,{from:'Nine Diamonds <notifications@example.com>',to:[message.to],subject:message.subject,text:message.text,html:message.html,reply_to:'support@example.com'});
 for(const replyTo of [undefined,'invalid@example.com\nBcc: other@example.com']){
  await resendSender({apiKey:'fixture-key',from:'notifications@example.com',replyTo,send})({to:'review@example.com',subject:'Report',text:'Concern'});
  const last=sent.at(-1);
  assert.equal(JSON.parse(last.body).reply_to,undefined);
  assert.equal(JSON.parse(last.body).html,undefined);
  assert.equal(last.headers['Idempotency-Key'],undefined);
 }
 await assert.rejects(resendSender({apiKey:'fixture-key',from:'notifications@example.com',send:async()=>({ok:false,text(){throw new Error('private provider response')}})})(message),{message:'Email delivery failed'});
});
