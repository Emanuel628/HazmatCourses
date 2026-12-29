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
