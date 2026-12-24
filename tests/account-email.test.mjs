import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountActionMessage} from '../src/auth/account-email.mjs';
import {createAccountToken} from '../src/auth/account-tokens.mjs';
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
