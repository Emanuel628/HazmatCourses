// Preview-only browser storage. Never use these records to issue certificates.
function readRecord(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function writeRecord(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
