// Local course completions only. Expiration must come from the issuing course.
const awardKey='local-course-awards-v1'
function courseAwards(){
 const saved=readRecord(awardKey,[])
 return Array.isArray(saved)?saved.filter(a=>a&&typeof a.name==='string'&&typeof a.course==='string'&&
  /^\d{4}-\d{2}-\d{2}$/.test(a.completed)&&(!a.due||/^\d{4}-\d{2}-\d{2}$/.test(a.due))):[]
}
function saveCourseAward(courseId,revision,completed,due=null){
 const course=trainingCatalog.find(c=>c.id===courseId)
 const awards=courseAwards()
 if(!course||awards.some(a=>a.person===learner.id&&a.courseId===courseId&&a.revision===revision))return
 const award={person:learner.id,name:learner.name,courseId,course:course.name,revision,completed,due}
 if(!writeRecord(awardKey,[...awards,award]))warnStorage()
}
