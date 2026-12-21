// Keep the default learner's original keys. A tab can switch to a test alias without logging in.
const rosterKey='ground-local-roster-v1'
const tabKey='ground-preview-learner'
const defaultLearner={id:'',name:'This browser'}
const aliasPattern=/^[a-z0-9][a-z0-9 ._-]{0,39}$/i
function learners(){
 const entries=readRecord(rosterKey,[])
 return [defaultLearner,...(Array.isArray(entries)?entries:[]).filter(x=>
  typeof x?.id==='string'&&/^[a-f0-9]{24}$/.test(x.id)&&typeof x.name==='string'&&aliasPattern.test(x.name))]
}
function currentLearner(){
 try{return learners().find(x=>x.id===sessionStorage.getItem(tabKey))||defaultLearner}
 catch{return defaultLearner}
}
const learner=currentLearner()
const localKey=(key,id)=>key+':'+courseRevision+(id?':'+id:'')
const revisionKey=key=>localKey(key,learner.id)
function localId(){
 return Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
}
