import {createHash} from 'node:crypto';
const clean=(v,max)=>typeof v==='string'&&v.trim()&&[...v.trim()].length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
export function prepareGroundRelease(curriculum,revision,approval){
 if(!/^[a-f0-9]{16}$/.test(revision)||!curriculum||!Array.isArray(curriculum.modules)||curriculum.modules.length!==16
 ||!curriculum.modules.every((m,i)=>m.id===i+1)||!Array.isArray(curriculum.groups))throw Error('Complete approved DOT curriculum required');
 const exam=curriculum.finalExam;
 if(!exam||!Array.isArray(exam.modules)||exam.modules.length!==16||!exam.modules.every(m=>Array.isArray(m)&&m.length)
 ||!Array.isArray(exam.questions)||!exam.questions.length||exam.questions.length>250)throw Error('Approved final examination required');
 const completions=curriculum.groups.filter(g=>g.completion),expected=new Set(completions.map(g=>g.completion)),listed=exam.modules.flat();
 if(!expected.size||listed.length!==new Set(listed).size||expected.size!==listed.length||listed.some(route=>!expected.has(route)))throw Error('Incomplete final assessment mapping');
 const routes=[...new Set(completions.flatMap(g=>[...g.required,g.completion]))];
 if(!routes.length||routes.length>1000||routes.some(r=>typeof r!=='string'||!/^[a-z0-9-]{1,100}$/.test(r)||!curriculum.headings?.[r]))throw Error('Invalid required routes');
 const questions=exam.questions.map(q=>{
  if(!q||!clean(q.prompt,3000)||!clean(q.explanation,5000)||!Number.isInteger(q.module)||!exam.modules[q.module]||
  !Array.isArray(q.choices)||q.choices.length<2||q.choices.length>10||q.choices.some(x=>!clean(x,2000))||new Set(q.choices).size!==q.choices.length||!q.choices.includes(q.correct))throw Error('Invalid final examination item');
  return {prompt:q.prompt,choices:q.choices,correct:q.choices.indexOf(q.correct),explanation:q.explanation};
 });
 if(!approval||!clean(approval.title,200)||!clean(approval.provider,160)||!clean(approval.providerAddress,300)||!clean(approval.materials,300)||!clean(approval.approvalReference,300))throw Error('Real approved provider, materials and release evidence are required');
 return {course:'ground',revision,assessmentRevision:createHash('sha256').update(JSON.stringify(questions)).digest('hex'),routes,questions,title:approval.title.trim(),provider:approval.provider.trim(),providerAddress:approval.providerAddress.trim(),materials:approval.materials.trim(),approvalReference:approval.approvalReference.trim()};
}
