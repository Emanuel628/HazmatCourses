import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')
const engine = runInNewContext(read('src/components/cdl-engine.js')+'\ncdlEngine()')
const pool = JSON.parse(read('courses/cdl/easy.json'))

test('CDL Easy blueprint, references and unique questions',()=>{
  const counts={"R":4,"H":22,"P":17,"M":24,"B":8,"L":20,"D":22,"T":12,"E":13,"S":1,"I":7}
  assert.equal(pool.length,150)
  assert.equal(new Set(pool.map(q=>q.id)).size,pool.length)
  assert.equal(new Set(pool.map(q=>q.q.toLowerCase().replace(/[^a-z0-9]/g,''))).size,pool.length)
  for(const q of pool){
    assert.match(q.id,/^E\d{3}$/)
    assert.match(q.ref,/^\d{3}\.\d+[a-z]?(?:\([a-z0-9]+\))*$/)
    assert.ok(q.why && q.q.endsWith('?') && engine.topics[q.topic],q.id)
    assert.equal(q.alternatives.length,2)
    assert.equal(new Set([q.correct,...q.alternatives]).size,3)
    counts[q.topic]--
  }
  assert.ok(Object.values(counts).every(n=>n===0))
})

for(const size of [5,15,35])test('CDL '+size+' question selection and passing boundary',()=>{
  let prior=[]
  for(let n=0;n<25;n++){
    const exam=engine.select(pool,size,prior)
    assert.equal(exam.length,size)
    assert.equal(new Set([...prior,...exam].map(q=>q.id)).size,prior.length+size)
    assert.equal(new Set(exam.slice(0,5).map(q=>q.topic)).size,5)
    for(const q of exam)assert.equal(q.a[q.key],q.correct)
    assert.throws(()=>engine.grade(exam,[]))
    const minimum=size*0.8
    for(const score of [minimum-1,minimum,size]){
      const result=engine.grade(exam,exam.map((q,i)=>i<score?q.key:(q.key+1)%3))
      assert.equal(result.score,score)
      assert.equal(result.passed,score>=minimum)
    }
    prior=exam
  }
})

test('CDL active banks cover every topic and archived banks preserve unique IDs and prompts',()=>{
  const active = ['easy','medium','difficult'].map(name=>JSON.parse(read('courses/cdl/'+name+'.json')))
  assert.deepEqual(active.map(bank=>bank.length),[150,150,50])
  for(const bank of active){
    assert.deepEqual(new Set(bank.map(q=>q.topic)),new Set(Object.keys(engine.topics)))
    for(const q of bank){
      assert.match(q.ref,/^\d{3}\.\d+[a-z]?(?:\([a-z0-9]+\))*$/i)
      assert.ok(q.q.endsWith('?') && q.why.trim() && q.concept.trim(),q.id)
      assert.equal(q.alternatives.length,2,q.id)
      assert.equal(new Set([q.correct,...q.alternatives].map(a=>a.trim().toLowerCase())).size,3,q.id)
    }
  }
  const archived = ['courses/cdl/easy-reserve.json','courses/warehouse/cdl-reuse.json'].map(path=>JSON.parse(read(path)))
  const all = [...active,...archived].flat()
  assert.equal(new Set(all.map(q=>q.id)).size,all.length)
  assert.equal(new Set(all.map(q=>q.q.toLowerCase().replace(/[^a-z0-9]/g,''))).size,all.length)
})

test('registration CTA limits glow to 4.95 seconds and honors reduced motion',()=>{
  const css=read('Course.html').match(/<style>([\s\S]*?)<\/style>/)[1]
  assert.match(css,/animation:cdl-register-pulse 1\.65s ease-in-out 3;/)
  assert.match(css,/prefers-reduced-motion:reduce[^\n]*\.cdl-register-pulse\{animation:none\}/)
  assert.match(read('src/components/cdl-exams.html'),/class="action cdl-register-pulse"/)
})

 test('mixed final selects ten per difficulty and passes at 24 of 30',()=>{
 const medium=JSON.parse(read('courses/cdl/medium.json'));
 const difficult=JSON.parse(read('courses/cdl/difficult.json'));
 const banks={easy:pool,medium,difficult};
 let prior=[];
 for(let i=0;i<25;i++){
 const exam=engine.selectFinal(banks,prior);
 assert.equal(exam.length,30);
 assert.equal(new Set(exam.map(q=>q.concept)).size,30);
 assert.equal(new Set([...prior,...exam].map(q=>q.id)).size,prior.length+30);
 for(const p of Object.values(banks))assert.equal(exam.filter(q=>p.some(x=>x.id===q.id)).length,10);
 for(const q of exam)assert.equal(q.a[q.key],q.correct);
 for(const score of [23,24,30])assert.equal(engine.grade(exam,exam.map((q,i)=>i<score?q.key:(q.key+1)%3)).passed,score>=24);
 prior=exam;
 }
 assert.throws(()=>engine.selectFinal({...banks,difficult:[]}));
 })

 test('balanced extended mixed exam',()=>{
 const banks={easy:pool,medium:JSON.parse(read('courses/cdl/medium.json')),difficult:JSON.parse(read('courses/cdl/difficult.json'))};
 for(const count of [30,50]){let prior=[];for(let i=0;i<20;i++){const exam=engine.selectFinal(banks,prior,count);assert.equal(exam.length,count);assert.equal(new Set(exam.map(q=>q.concept)).size,count);assert.equal(new Set(exam.map(q=>q.topic)).size,11);assert.equal(new Set([...prior,...exam].map(q=>q.id)).size,prior.length+count);prior=exam;}}
 })
