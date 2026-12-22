import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')
const engine = runInNewContext(read('src/components/cdl-engine.js')+'\ncdlEngine()')
const pool = JSON.parse(read('courses/cdl/easy.json'))

test('CDL Easy blueprint, references and unique questions',()=>{
  const counts={R:25,H:25,P:25,M:40,B:20,L:30,D:25,T:15,E:25,S:10,I:10}
  assert.equal(pool.length,250)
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

for(const size of [5,25,50])test('CDL '+size+' question selection and passing boundary',()=>{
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
