// Preview-only browser storage. Never use these records to issue certificates.
// Live course practice is isolated in memory; never display another learner's
// browser-local records or attach them to an authenticated account.
const livePracticeRecords=new Map();
const livePracticeKey=key=>window.__HAZMAT_STUDENT_LIVE__===true&&/:[a-f0-9]{16}(?::|$)/.test(key);
function readRecord(key,fallback){if(livePracticeKey(key))return livePracticeRecords.has(key)?structuredClone(livePracticeRecords.get(key)):fallback;try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function writeRecord(key,value){if(livePracticeKey(key)){livePracticeRecords.set(key,structuredClone(value));return true}try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
