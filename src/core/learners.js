// Keep the default learner's original keys. A tab can switch to a test alias without logging in.
const rosterKey='ground-local-roster-v1'
const tabKey='ground-preview-learner'
const defaultLearner={id:'',name:'This browser'}
const aliasPattern=/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]{0,59}$/u
function learners(){
 const entries=readRecord(rosterKey,[])
 const list=Array.isArray(entries)?entries:[]
 const browser=list.find(x=>x?.id==='')
 return [{...defaultLearner,courses:browser?.courses,email:browser?.email},...list.filter(x=>
  typeof x?.id==='string'&&/^[a-f0-9]{24}$/.test(x.id)&&typeof x.name==='string'&&aliasPattern.test(x.name))]
}
function assignedIds(person){
 // Before catalog assignments, every saved alias was created for the ground preview.
 return Array.isArray(person.courses)?person.courses:['ground']
}
function assignedCourses(person){
 const ids=assignedIds(person)
 return trainingCatalog.filter(course=>ids.includes(course.id))
}
function currentLearner(){
 if(window.__HAZMAT_STUDENT_LIVE__===true)return defaultLearner;
 try{return learners().find(x=>x.id===sessionStorage.getItem(tabKey))||defaultLearner}
 catch{return defaultLearner}
}
const learner=currentLearner()
const localKey=(key,id)=>key+':'+courseRevision+(id?':'+id:'')
const revisionKey=key=>localKey(key,learner.id)
function localId(){
 return Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
}
