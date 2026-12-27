import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoreForkliftAssessment,FORKLIFT_ASSESSMENT_VERSION} from '../src/employer/forklift-assessment.mjs';

const KEY='ADCBBADCCBADDCBAADCBBADCCBADDCBAADCBBADC'.split('');

test('perfect score passes',()=>{
 const result=scoreForkliftAssessment(KEY);
 assert.equal(result.correct,40);
 assert.equal(result.total,40);
 assert.equal(result.passed,true);
 assert.deepEqual(result.criticalMissed,[]);
});

test('32 correct with all critical passes',()=>{
 const critical=new Set([0,5,14,20,21,22,28,29,30,31,32,36,37]);
 const nonCritical=[...Array(40).keys()].filter(i=>!critical.has(i));
 const answers=[...KEY];
 for(const i of nonCritical.slice(0,8))answers[i]=String.fromCharCode(65+(answers[i].charCodeAt(0)-65+1)%4);
 const result=scoreForkliftAssessment(answers);
 assert.equal(result.correct,32);
 assert.equal(result.passed,true);
 assert.deepEqual(result.criticalMissed,[]);
});

test('critical miss fails even with high score',()=>{
 const answers=[...KEY];
 answers[0]='B'; // SC01 is index 0, correct is A
 const result=scoreForkliftAssessment(answers);
 assert.equal(result.correct,39);
 assert.equal(result.passed,false);
 assert.deepEqual(result.criticalMissed,['SC01']);
});

test('rejects invalid answers',()=>{
 assert.throws(()=>scoreForkliftAssessment([]),/INVALID_ASSESSMENT/);
 assert.throws(()=>scoreForkliftAssessment(Array(40).fill('E')),/INVALID_ASSESSMENT/);
 assert.throws(()=>scoreForkliftAssessment(Array(39).fill('A')),/INVALID_ASSESSMENT/);
});

test('version constant is set',()=>{
 assert.equal(FORKLIFT_ASSESSMENT_VERSION,'forklift-final-v1');
});
