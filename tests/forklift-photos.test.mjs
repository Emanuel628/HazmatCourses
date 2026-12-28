import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {forkliftPages} from '../src/forklift-pages.mjs';
const credits=JSON.parse(readFileSync('docs/forklift/photo-credits.json','utf8'));
const report=readFileSync('docs/forklift/photo-sourcing-results.md','utf8');
const modules=readdirSync('courses/forklift').filter(n=>/^module-\d+$/.test(n));
test('all installed forklift photos have local files, rich alt text, credits and exact registered placement',()=>{
 const seen=new Set(),assigned=new Map();
 for(const photo of credits){
  assert(!seen.has(photo.file)); seen.add(photo.file);
  assert(photo.author && photo.title && photo.rightsEvidence && photo.edits);
  assert.match(photo.source,/^https:\/\//);assert.match(photo.licenseUrl,/^https:\/\//);
  assert.match(photo.license,/^(CC BY|CC0|US public domain)/);
  assert(photo.width>0 && photo.height>0 && Math.max(photo.width,photo.height)<=1000);
  const file=readFileSync('media/'+photo.file);assert.equal(file.readUInt16BE(0),0xffd8);
  assert(statSync('media/'+photo.file).size<500_000);
  for(const assignment of photo.assignments){
   assert(!assigned.has(assignment.id));assigned.set(assignment.id,{...photo,...assignment});
  }
 }
 let count=0;
 const ids=new Set();
 for(const module of modules)for(const page of readdirSync('courses/forklift/'+module).filter(n=>/^\d+\.\d+-\d+\.html$/.test(n))){
  const path='courses/forklift/'+module+'/'+page;
  for(const match of readFileSync(path,'utf8').matchAll(/<figure data-photo-assignment="([^"]+)">([\s\S]*?)<\/figure>/g)){
   const [,id,body]=match;assert(!ids.has(id));ids.add(id);assert(report.includes('| '+id+' |'));
   if(!body.includes('<img')){assert(!assigned.has(id));continue;}
   const photo=assigned.get(id);assert(photo,id);assert.equal(photo.page,path);
   assert(body.includes('src="/media/'+photo.file+'"'));assert(body.includes('alt="'));assert(photo.alt.length>20);
   assert(body.includes('width="'+photo.width+'"'));assert(body.includes('height="'+photo.height+'"'));
   count++;
  }
 }
 assert.equal(count,assigned.size);
 assert.equal([...report.matchAll(/^\| FT-/gm)].length,130);
 const pages=forkliftPages('<html><head><title>Title</title></head><body><main id="app" tabindex="-1"></main></body></html>');
 for(const photo of assigned.values()){
  const route='/courses/forklift/learn/'+photo.page.split('/').at(-1).replace('.html','');
  assert(pages.get(route).includes('src="/media/'+photo.file+'"'));
 }
});
