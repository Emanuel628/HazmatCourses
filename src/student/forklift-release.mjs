import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
// Fingerprint lesson source, not the unrelated DOT curriculum build. A
// changed instructional page requires a new explicit release record.
export function forkliftRevision(root=new URL('../../courses/forklift/',import.meta.url)){
 const hash=createHash('sha256');
 const modules=readdirSync(root).filter(name=>/^module-0[1-7]$/.test(name)).sort();
 if(modules.length!==7)throw Error('Incomplete forklift curriculum');
 for(const module of modules){
  const dir=new URL(module+'/',root);
  const pages=readdirSync(dir).filter(name=>/^\d+\.\d+-\d+\.html$/.test(name)).sort();
  if(!pages.length)throw Error('Missing forklift module');
  for(const page of pages)hash.update(module+'/'+page+'\0').update(readFileSync(new URL(page,dir))).update('\0');
 }
 // Also bind future curriculum and exam-bank JSON sources at the course root.
 for(const name of readdirSync(root).filter(name=>/^[a-z0-9_-]+\.json$/.test(name)).sort())hash.update(name+'\0').update(readFileSync(new URL(name,root))).update('\0');
 return hash.digest('hex').slice(0,16);
}
const clean=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
export function validateForkliftBank(bank){
 const critical=Array.from({length:13},(_,i)=>'SC'+String(i+1).padStart(2,'0'));
 if(!Array.isArray(bank)||bank.length!==40||new Set(bank.map(q=>q?.id)).size!==40||new Set(bank.map(q=>q?.prompt)).size!==40||
  !bank.every(q=>q&&/^FK-\d{2}$/.test(q.id)&&Number.isInteger(q.module)&&q.module>=1&&q.module<=6&&(q.critical===null||critical.includes(q.critical))&&clean(q.prompt,3000)&&clean(q.explanation,5000)&&Array.isArray(q.choices)&&q.choices.length===4&&new Set(q.choices).size===4&&q.choices.every(x=>clean(x,2000))&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4)||
  new Set(bank.map(q=>q.module)).size!==6||!critical.every(id=>bank.filter(q=>q.critical===id).length===1))throw Error('Expected 40 unique forklift questions covering six modules and all 13 safety-critical objectives');
 return bank;
}
export function prepareForkliftRelease(approval,root=new URL('../../courses/forklift/',import.meta.url)){
 const revision=forkliftRevision(root);
 const questions=validateForkliftBank(JSON.parse(readFileSync(new URL('final-exam-bank.json',root),'utf8')));
 const assessmentRevision=createHash('sha256').update(JSON.stringify(questions)).digest('hex');
 if(!approval||approval.revision!==revision||approval.assessmentRevision!==assessmentRevision||
  !clean(approval.title,200)||!clean(approval.provider,160)||!clean(approval.providerAddress,300)||!clean(approval.materials,300)||!clean(approval.approvalReference,300))throw Error('Exact forklift revision, assessment hash and real approval metadata are required');
 const routes=readdirSync(root).filter(x=>/^module-0[1-7]$/.test(x)).sort().flatMap(m=>readdirSync(new URL(m+'/',root)).filter(x=>/^\d+\.\d+-\d+\.html$/.test(x)).sort().map(x=>'forklift-'+x.replace('.html','').replace('.','-')));
 return {course:'forklift',revision,assessmentRevision,routes,questions,title:approval.title.trim(),provider:approval.provider.trim(),providerAddress:approval.providerAddress.trim(),materials:approval.materials.trim(),approvalReference:approval.approvalReference.trim()};
}
