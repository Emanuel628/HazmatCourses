import test from 'node:test';
import assert from 'node:assert/strict';
import {contactInput,contactService} from '../src/employer/contacts.mjs';
test('contact allowlist and normalization',()=>{
 assert.deepEqual(contactInput({first:' María ',last:'de la Cruz',email:'TEST@example.com'}),['María','de la Cruz','test@example.com',null,null]);
 for(const input of [{first:'A',last:'B',salary:100},{first:'',last:'B'},{first:'A',last:'B',email:'bad'},{first:'A\nB',last:'C'}])assert.throws(()=>contactInput(input),/INVALID_CONTACT/);
});
test('scope is derived from session and stale updates roll back',async()=>{
 const calls=[];let authenticated=true;
 const client={async query(sql,params){calls.push([sql,params]);if(sql.includes('FROM sessions'))return authenticated?{rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]}:{rowCount:0,rows:[]};if(sql.startsWith('INSERT INTO employee_contacts'))return {rowCount:1,rows:[{id:'fixture'}]};if(sql.startsWith('UPDATE employee_contacts'))return {rowCount:0,rows:[]};return {rows:[]}},release(broken){calls.push(['release',broken])}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64);
 assert.deepEqual(await service.create(token,{first:'A',last:'B'}),{id:'fixture'});
 assert.equal(calls[1][1][0].length,32);
 assert.deepEqual(calls[2][1],['tenant']);
 assert.equal(calls[4][1][0],'tenant');
 assert.deepEqual(calls[5][1],['tenant','actor','contacts.created',1]);
 await assert.rejects(service.update(token,'00000000-0000-4000-8000-000000000001','1',{first:'A',last:'B'}),/CONTACT_CONFLICT/);
 assert.equal(calls.at(-2)[0],'ROLLBACK');
 authenticated=false;
 await assert.rejects(service.create(token,{first:'A',last:'B'}),/UNAUTHENTICATED/);
 assert.equal(calls.at(-2)[0],'ROLLBACK');
});

test('bulk deletion rolls back partial matches and requires recent authentication',async()=>{
 const calls=[];let recent=false;
 const client={async query(sql,params){calls.push([sql,params]);if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor',recent_auth:recent}]};if(sql.startsWith('DELETE FROM employee_contacts'))return {rowCount:1,rows:[]};return {rows:[],rowCount:0}},release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64);
 await assert.rejects(service.deleteSelected(token,[{id:'00000000-0000-4000-8000-000000000001',version:'1'},{id:'00000000-0000-4000-8000-000000000002',version:'1'}]),/CONTACT_CONFLICT/);
 assert.equal(calls.at(-1)[0],'ROLLBACK');
 await assert.rejects(service.deleteAll(token,'DELETE',1),/REAUTH_REQUIRED/);
 recent=true;
 assert.deepEqual(await service.deleteAll(token,'DELETE',1),{deleted:1});
 assert.equal(calls.at(-1)[0],'COMMIT');
 await assert.rejects(service.importContacts(token,[{first:'A',last:'B',location:'Forbidden'}]),/INVALID_IMPORT/);
});
