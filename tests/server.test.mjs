import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {invitations} from '../src/invitations.mjs';
test('invitations require configuration and permission and use fixed catalog links',async()=>{
 const env={INVITE_FROM:'team@example.com',RESEND_API_KEY:'test',PUBLIC_ORIGIN:'https://example.com',INVITE_CODE:'a'.repeat(32)}
 const catalog=[{id:'ground',name:'49 CFR'},{id:'air',name:'IATA'}]
 const sent=[]
 const handle=invitations(catalog,env,async(url,req)=>{
  sent.push(JSON.parse(req.body))
  return {ok:true}
 })
 const headers={'content-type':'application/json',origin:env.PUBLIC_ORIGIN,authorization:'Bearer '+env.INVITE_CODE}
 async function post(course,auth=headers.authorization,route=handle){
  let status
  await route({method:'POST',headers:{...headers,authorization:auth},async *[Symbol.asyncIterator](){
   yield JSON.stringify({course,email:'student@example.com',url:'https://other.example.com'})
  }},{writeHead(code){status=code},end(){}})
  return status
 }
 assert.equal(await post('ground','',invitations(catalog,{})),503)
 assert.equal(await post('ground',''),403)
 assert.equal(await post('unknown'),400)
 assert.equal(sent.length,0)
 assert.equal(await post('ground'),202)
 assert.equal(await post('air'),202)
 assert.ok(sent[0].text.includes('https://example.com/#ground'))
 assert.ok(sent[1].text.includes('planned'))
 assert.deepEqual(sent[0].to,['student@example.com'])
})
let child,base;
before(async()=>{
 const socket=createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
 const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 base='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
 for(let i=0;i<100;i++){try{if((await fetch(base+'/health')).ok)return}catch{}await new Promise(r=>setTimeout(r,50))}
 throw Error('Server failed to start');
});
after(()=>child?.kill());
test('hosted HTML references external images',async()=>{
 const html=await (await fetch(base)).text();
 // Public program cards are articles. Lesson articles must load separately.
 const {headings}=JSON.parse(readFileSync('courses/ground/curriculum.json','utf8'));
 for(const heading of Object.values(headings)){
  assert.equal(html.includes('aria-labelledby="'+heading+'"'),false,'Embedded lesson: '+heading);
 }
 const revision=html.match(/const courseRevision="([a-f0-9]+)"/)[1];
 const page=await (await fetch(base+'/pages/'+revision+'/ground.html')).text();
 assert.match(page,/media\/everyday-products\.png/);
 assert.match(page,/<article\b/);
 assert.doesNotMatch(html,/data:image\/png;base64,/);
 assert.equal(html,readFileSync('Course.html','utf8'));
});
test('compression and security headers',async()=>{
 const r=await fetch(base,{headers:{'Accept-Encoding':'gzip'}});
 assert.equal(r.headers.get('content-encoding'),'gzip');
 assert.equal(r.headers.get('x-frame-options'),'DENY');
 assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 await r.text();
});
test('image caching and conditional request',async()=>{
 const url=base+'/media/forms.png';const r=await fetch(url);
 assert.equal(r.headers.get('content-type'),'image/png');
 assert.ok(r.headers.get('etag'));await r.arrayBuffer();
 assert.equal((await fetch(url,{headers:{'If-None-Match':r.headers.get('etag')}})).status,304);
});
test('HEAD and unsupported routes',async()=>{
 const r=await fetch(base,{method:'HEAD'});assert.equal(await r.text(),'');
 assert.equal((await fetch(base+'/package.json')).status,404);
 assert.equal((await fetch(base,{method:'POST'})).status,405);
});

test('all curriculum fragments are served independently',async()=>{
 const html=await (await fetch(base)).text();
 const revision=html.match(/const courseRevision="([a-f0-9]+)"/)[1];
 const curriculum=JSON.parse(readFileSync('courses/ground/curriculum.json','utf8'));
 for(const route of curriculum.groups.flatMap(g=>g.pages)){
  const url=base+'/pages/'+revision+'/'+route+'.html';
  const response=await fetch(url);assert.equal(response.status,200);
  const body=await response.text();assert.equal((body.match(/<article\b/g)||[]).length,1);
  assert.ok(body.includes('id="'+curriculum.headings[route]+'"'));
 }
 assert.equal((await fetch(base+'/pages/invalid/ground.html')).status,404);
 assert.equal((await fetch(base+'/pages/'+revision+'/unknown.html')).status,404);
});

test('course revision endpoint matches the current shell and is not cached',async()=>{
 const shell=await fetch(base);const html=await shell.text();
 const revision=html.match(/const courseRevision="([a-f0-9]+)"/)[1];
 const response=await fetch(base+'/course-revision');
 assert.equal(response.status,200);assert.equal(await response.text(),revision);
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(shell.headers.get('cache-control'),'no-store');
});
