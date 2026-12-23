import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';

const [mode, target = 'baseline/build.json'] = process.argv.slice(2);
if (!['record', 'compare'].includes(mode)) throw new Error('Usage: node scripts/build-baseline.mjs record|compare [manifest]');
const env = {...process.env};
delete env.CONTACT_EMAIL;
function walk(dir) {
  return readdirSync(dir, {withFileTypes:true}).flatMap(e => {
    const path = join(dir,e.name).replaceAll('\\','/');
    return e.isDirectory() ? walk(path) : [path];
  });
}
function build() {
  for (const args of [[], ['--offline']]) execFileSync(process.execPath,['build.mjs',...args],{env,stdio:'inherit'});
  const files = ['Course.html','Course.offline.html',...walk('generated/pages'),...walk('generated/public')].sort();
  const revision = path => {
    const match = readFileSync(path,'utf8').match(/const courseRevision=("[^"]+");/);
    if (!match) throw new Error('Missing courseRevision in '+path);
    return JSON.parse(match[1]);
  };
  const courseRevision = revision('Course.html');
  if (revision('Course.offline.html') !== courseRevision) throw new Error('Offline revision mismatch');
  return {courseRevision,files:Object.fromEntries(files.map(p=>[p,createHash('sha256').update(readFileSync(p)).digest('hex')]))};
}
function compare(expected,actual) {
  let changed = false;
  if(expected.courseRevision!==actual.courseRevision){console.error('Changed courseRevision:',expected.courseRevision,actual.courseRevision);changed=true;}
  for(const p of [...new Set([...Object.keys(expected.files),...Object.keys(actual.files)])].sort()){
    const kind = !(p in actual.files)?'Missing':!(p in expected.files)?'New':expected.files[p]!==actual.files[p]?'Changed':null;
    if(kind){console.error(kind+': '+p);changed=true;}
  }
  if(changed) process.exit(1);
  console.log('Identical: '+Object.keys(actual.files).length+' files; courseRevision '+actual.courseRevision);
}
const first=build();
if(mode==='record'){
  compare(first,build());
  mkdirSync(dirname(target),{recursive:true});
  writeFileSync(target,JSON.stringify(first,null,2)+'\n');
}else compare(JSON.parse(readFileSync(target,'utf8')),first);
