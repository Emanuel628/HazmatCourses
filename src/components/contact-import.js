// Browser-only file and clipboard parsing. Never evaluate formulas or submit raw data.
const contactImportParser=(()=>{
 const LIMIT=Object.freeze({file:1000000,rows:1001,columns:100,cell:32767,entry:4000000,expanded:12000000,entries:256});
 class ImportError extends Error {}
 const reject=message=>{throw new ImportError(message)};
 const malformed=()=>reject('Unsupported or malformed Excel workbook. Save as CSV and try again.');
 function table(rows){
  if(rows.length<2)reject('Include a header and at least one employee.');
  if(rows.length>LIMIT.rows)reject('Maximum 1,000 employee rows.');
  const width=rows[0].length;
  if(width>LIMIT.columns)reject('Maximum 100 columns.');
  if(rows.some(r=>r.length!==width))reject('Every row must have the same number of columns as the header.');
  if(rows.some(r=>r.some(v=>v.length>LIMIT.cell)))reject('A cell exceeds the 32,767-character limit.');
  return rows;
 }
 // Count delimiters only outside quoted fields in the first nonblank logical record.
 function delimiter(text){
  let quoted=false,counts=[0,0,0],seen=false;
  for(let i=0;i<text.length;i++){
   const ch=text[i];
   if(ch==='"'){if(quoted&&text[i+1]==='"')i++;else quoted=!quoted;seen=true;continue;}
   if(quoted)continue;
   const index=[',','\t',';'].indexOf(ch);
   if(index>=0){counts[index]++;seen=true;}
   else if(ch==='\n'||ch==='\r'){if(seen)break;counts=[0,0,0];}
   else if(ch.trim())seen=true;
  }
  const max=Math.max(...counts);
  if(max&&counts.filter(n=>n===max).length>1)reject('The delimiter is ambiguous. Use comma-separated CSV or tab-separated TSV.');
  return [',','\t',';'][counts.indexOf(max)];
 }
 function parseText(text,separator){
  if(typeof text!=='string'||text.length>LIMIT.file||new TextEncoder().encode(text).length>LIMIT.file)reject('Maximum input size is 1 MB.');
  text=text.replace(/^\uFEFF/,'');
  if(text.includes('\0'))reject('Invalid text encoding. Save as UTF-8 CSV or TSV.');
  separator=separator||delimiter(text);
  const rows=[];let row=[],value='',quoted=false,closed=false;
  function cell(){row.push(value);value='';closed=false;if(row.length>LIMIT.columns)reject('Maximum 100 columns.');}
  function line(){cell();if(row.some(v=>v.trim()))rows.push(row);row=[];if(rows.length>LIMIT.rows)reject('Maximum 1,000 employee rows.');}
  for(let i=0;i<text.length;i++){
   const ch=text[i];
   if(quoted){if(ch==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=ch;}
   else if(ch===separator){cell();continue;}
   else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;line();continue;}
   else if(closed)reject('Unexpected text after a quoted field.');
   else if(ch==='"'){if(value)reject('Unexpected quote in field.');quoted=true;}
   else value+=ch;
   if(value.length>LIMIT.cell)reject('A cell exceeds the 32,767-character limit.');
  }
  if(quoted)reject('Unclosed quoted field.');
  if(value||row.length||closed)line();
  return table(rows);
 }
 const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
 function crc32(bytes){let value=0xffffffff;for(const b of bytes)value=(value>>>8)^crcTable[(value^b)&255];return (value^0xffffffff)>>>0;}
 async function parseWorkbook(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break;}
  if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))malformed();
  const count=u16(end+10),start=u32(end+16);
  if(!count||count>LIMIT.entries||start+u32(end+12)!==end)malformed();
  const entries=new Map(),ranges=[];let pos=start,total=0;
  for(let i=0;i<count;i++){
   if(pos+46>end||u32(pos)!==0x02014b50)malformed();
   const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),size=u32(pos+24),n=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),offset=u32(pos+42);
   // Only UTF-8, data descriptor and deflate option flags are supported.
   if(pos+46+n+extra+comment>end||flags&~0x080e||![0,8].includes(method)||u16(pos+34)||size>LIMIT.entry||(total+=size)>LIMIT.expanded||(!method&&packed!==size))malformed();
   const name=decoder.decode(bytes.subarray(pos+46,pos+46+n));
   if(!name||name.startsWith('/')||name.includes('\\')||/[\u0000-\u001f]/.test(name)||name.replace(/\/$/,'').split('/').some(p=>!p||p==='.'||p==='..')||entries.has(name)||/vbaProject|externalLinks|embeddings|macrosheets|activeX/i.test(name))malformed();
   if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+8)!==method||u16(offset+6)!==flags)malformed();
   const localName=u16(offset+26),data=offset+30+localName+u16(offset+28);
   if(data+packed>start||decoder.decode(bytes.subarray(offset+30,offset+30+localName))!==name)malformed();
   let finish=data+packed;
   if(flags&8){
    // Data descriptor follows the compressed data, with an optional signature.
    if(finish+12>start)malformed();
    if(u32(finish)===0x08074b50){finish+=4;if(finish+12>start)malformed();}
    if(u32(finish)!==crc||u32(finish+4)!==packed||u32(finish+8)!==size)malformed();
    finish+=12;
   }else if(u32(offset+14)!==crc||u32(offset+18)!==packed||u32(offset+22)!==size)malformed();
   ranges.push([offset,finish]);entries.set(name,{data,packed,size,method,crc});pos+=46+n+extra+comment;
  }
  ranges.sort((a,b)=>a[0]-b[0]);
  if(pos!==end||ranges.some((range,i)=>i>0&&range[0]<ranges[i-1][1]))malformed();
  async function xml(name){
   const e=entries.get(name);if(!e)malformed();
   const raw=bytes.subarray(e.data,e.data+e.packed);let content=raw;
   if(e.method===8){
    const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks=[];let length=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>e.size||length>LIMIT.entry)malformed();chunks.push(value);}}finally{await reader.cancel();}
    content=new Uint8Array(length);let at=0;for(const chunk of chunks){content.set(chunk,at);at+=chunk.length;}
   }
   if(content.length!==e.size||crc32(content)!==e.crc)malformed();
   const text=decoder.decode(content);
   if(/<!DOCTYPE|<!ENTITY/i.test(text))malformed();
   const doc=new DOMParser().parseFromString(text,'application/xml');
   if(doc.getElementsByTagNameNS('*','parsererror').length)malformed();
   return doc;
  }
  const tags=(doc,name)=>[...doc.getElementsByTagNameNS('*',name)];
  const types=await xml('[Content_Types].xml');
  if(tags(types,'Override').some(el=>/macroEnabled|vbaProject|macroSheet/i.test(el.getAttribute('ContentType')||'')))malformed();
  const workbook=await xml('xl/workbook.xml'),sheets=tags(workbook,'sheet');
  if(sheets.length!==1)reject('Use an Excel workbook containing exactly one worksheet, or save the desired sheet as CSV.');
  const relId=sheets[0].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const rels=await xml('xl/_rels/workbook.xml.rels'),matches=tags(rels,'Relationship').filter(r=>r.getAttribute('Id')===relId);
  if(!relId||matches.length!==1)malformed();
  const rel=matches[0];
  if(rel.getAttribute('TargetMode')==='External'||!rel.getAttribute('Type')?.endsWith('/worksheet'))malformed();
  const target=rel.getAttribute('Target')||'',path=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(!/^xl\/worksheets\/[a-zA-Z0-9_.-]+\.xml$/.test(path))malformed();
  const shared=entries.has('xl/sharedStrings.xml')?tags(await xml('xl/sharedStrings.xml'),'si').map(si=>tags(si,'t').map(t=>t.textContent).join('')):[];
  if(shared.some(value=>value.length>LIMIT.cell))reject('A cell exceeds the 32,767-character limit.');
  const sheet=await xml(path),rows=[];
  const data=tags(sheet,'sheetData');
  if(data.length!==1)malformed();
  let previous=0;
  for(const row of tags(data[0],'row')){
   const rowNumber=Number(row.getAttribute('r'));
   if(!/^[1-9]\d*$/.test(row.getAttribute('r')||'')||!Number.isSafeInteger(rowNumber)||rowNumber>1048576||rowNumber<=previous)malformed();
   previous=rowNumber;
   const values=[],used=new Set();
   for(const cell of tags(row,'c')){
    const ref=/^([A-Z]{1,3})([1-9]\d*)$/.exec(cell.getAttribute('r')||'');
    if(!ref||Number(ref[2])!==rowNumber)malformed();
    let col=0;for(const ch of ref[1])col=col*26+ch.charCodeAt(0)-64;
    if(col>LIMIT.columns)reject('Maximum 100 columns.');
    if(used.has(col))malformed();used.add(col);
    if(tags(cell,'f').length)reject('Formula cells are not supported. Copy and paste values into a new workbook first.');
    const type=cell.getAttribute('t'),value=tags(cell,'v')[0]?.textContent||'';
    if(type==='s'&&(!/^\d+$/.test(value)||Number(value)>=shared.length))malformed();
    if(type==='e')reject('The workbook contains an Excel error cell. Correct it or save as CSV.');
    const result=type==='s'?shared[Number(value)]:type==='inlineStr'?tags(cell,'t').map(t=>t.textContent).join(''):value;
    if(result.length>LIMIT.cell)reject('A cell exceeds the 32,767-character limit.');
    values[col-1]=result;
   }
   if(values.some(v=>v?.trim()))rows.push(values);
   if(rows.length>LIMIT.rows)reject('Maximum 1,000 employee rows.');
  }
  if(!rows.length)reject('Include a header and at least one employee.');
  const width=rows[0].length;
  if(rows.some(r=>r.length>width))reject('Every row must fit within the header columns.');
  return table(rows.map(r=>Array.from({length:width},(_,i)=>r[i]||'')));
 }
 async function parseFile(file){
  const ext=/\.(xlsx|csv|tsv)$/i.exec(file.name||'')?.[1].toLowerCase();
  if(!ext)reject('Choose an XLSX, CSV or TSV file.');
  if(!file.size||file.size>LIMIT.file)reject('Choose a nonempty file no larger than 1 MB.');
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(bytes.length!==file.size||bytes.length>LIMIT.file)reject('The file could not be read safely.');
   if(ext==='xlsx')return await parseWorkbook(bytes);
   const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
   return parseText(new TextDecoder(encoding,{fatal:true}).decode(bytes),ext==='tsv'?'\t':undefined);
  }catch(error){
   if(error instanceof ImportError)throw error;
   if(ext==='xlsx')malformed();
   reject('Unable to read this file. Save as UTF-8 CSV or TSV and try again.');
  }
 }
 return Object.freeze({parseText,parseFile});
})();

// Preserve unsupported characters through mapping so the row validator sees the
// original value. Whitespace normalization is only safe after that check.
function hasImportControlCharacters(value){return /[\u0000-\u001f\u007f]/.test(value);}

// Only explicit, exact header aliases are suggested. No fuzzy or positional guesses.
const contactImportMapping=(()=>{
 const keys=Object.freeze(['first','last','email','department']);
 const aliases=Object.freeze({
  first:['firstname','givenname','forename','employeefirstname','employeegivenname','legalfirstname','first'],
  last:['lastname','surname','familyname','employeelastname','employeesurname','employeefamilyname','legallastname','last'],
  email:['email','emailaddress','workemail','workemailaddress','businessemail','businessemailaddress','employeeemail','employeeemailaddress','mailaddress'],
  department:['department','dept','departmentname','deptname','employeedepartment','organizationaldepartment'],
  full:['fullname','employeename','employeefullname','name','legalfullname','employeelegalname']
 });
 const labels={first:'First name',last:'Last name',email:'Email',department:'Department',full:'Full name'};
 const normalizeHeader=value=>value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
 const cleanName=value=>value.trim().replace(/\s+/gu,' ');
 const mappedValue=(value,normalize)=>hasImportControlCharacters(value)?value:normalize(value);
 function suggest(headers){
  const normalized=headers.map(normalizeHeader),columns={},ambiguous=[];
  for(const key of [...keys,'full']){
   const matches=normalized.flatMap((header,index)=>aliases[key].includes(header)?[String(index)]:[]);
   columns[key]=matches.length===1?matches[0]:'';
   if(matches.length>1)ambiguous.push(labels[key]);
  }
  // A single full-name suggestion is useful when distinct names are not both available.
  // The employer must still select the source format and review each derived name.
  return {columns,ambiguous,mode:columns.first!==''&&columns.last!==''?'separate':columns.full!==''?'full':'separate'};
 }
 function splitName(value,style){
  if(hasImportControlCharacters(value))return {first:'',last:'',manual:true};
  const raw=cleanName(value);
  if(style==='first-last'){
   const parts=raw.split(' ');
   // Do not guess at compound names, titles, suffixes, or comma-delimited ordering.
   const title=/^(?:mr|mrs|ms|miss|dr|prof|rev|sir)\.?$/i,suffix=/^(?:jr|sr|II|III|IV|V)\.?$/i;
   if(parts.length===2&&parts.every(Boolean)&&!raw.includes(',')&&!title.test(parts[0])&&!suffix.test(parts[1]))return {first:parts[0],last:parts[1],manual:false};
  }
  if(style==='last-comma-first'){
   const parts=raw.split(',').map(cleanName);
   if(parts.length===2&&parts.every(Boolean))return {first:parts[1],last:parts[0],manual:false};
  }
  return {first:'',last:'',manual:true};
 }
 function project(rows,mapping){
  const {mode,style}=mapping;
  if(!['separate','full'].includes(mode))throw Error('Choose how names are stored in your spreadsheet.');
  if(mode==='full'&&!['first-last','last-comma-first','manual'].includes(style))throw Error('Choose the full-name format before previewing.');
  const required=mode==='full'?['full']:['first','last'],fields=[...required,'email','department'];
  const width=rows[0]?.length||0;
  if(required.some(key=>mapping[key]===''))throw Error(mode==='full'?'Map a full-name column.':'Map both first and last name columns.');
  const used=fields.map(key=>mapping[key]).filter(value=>value!=='');
  if(used.some(value=>typeof value!=='string'||!/^\d+$/.test(value)||String(Number(value))!==value||Number(value)>=width))throw Error('Choose valid source columns.');
  if(new Set(used).size!==used.length)throw Error('Use a different source column for each mapped field.');
  return rows.slice(1).map(row=>{
   const cell=key=>mapping[key]===''?'':row[Number(mapping[key])];
   const originalName=mode==='full'?cell('full'):'';
   const name=mode==='full'?splitName(originalName,style):{first:mappedValue(cell('first'),cleanName),last:mappedValue(cell('last'),cleanName),manual:false};
   return {contact:{first:name.first,last:name.last,email:mappedValue(cell('email'),value=>value.trim()),department:mappedValue(cell('department'),value=>value.trim())},originalName,reviewName:mode==='full',manualName:name.manual};
  });
 }
 return Object.freeze({suggest,project});
})();

// Match contactInput's field bounds and email syntax; server remains authoritative.
function validateImportContact(row){
 const errors={},contact={};
 for(const key of ['first','last','email','department']){
  const value=row[key],title={first:'First name',last:'Last name',email:'Email',department:'Department'}[key],limit=key==='email'?254:80;
  const clean=value.trim().replace(/\s+/g,' ');
  if(hasImportControlCharacters(value))errors[key]=title+' contains unsupported characters. Re-enter the field without control characters.';
  else if((key==='first'||key==='last')&&!clean)errors[key]=title+' is required.';
  else if([...clean].length>limit)errors[key]=title+' exceeds '+limit+' characters.';
  if(key==='email'&&clean&&!errors[key]){
   const email=clean.toLowerCase(),[local,domain]=email.split('@');
   if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email)||local.length>64||local.startsWith('.')||local.endsWith('.')||local.includes('..')||domain.split('.').some(label=>label.length>63||label.startsWith('-')||label.endsWith('-')||!label))errors[key]='Enter a valid email address or leave it blank.';
  }
  contact[key]=key==='email'?clean.toLowerCase():clean;
 }
 return {contact,errors,valid:!Object.keys(errors).length};
}
