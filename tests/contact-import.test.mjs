import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const {parser,mapping,validate}=vm.runInNewContext(readFileSync(new URL('../src/components/contact-import.js',import.meta.url),'utf8')+'\n({parser:contactImportParser,mapping:contactImportMapping,validate:validateImportContact})',{TextEncoder,TextDecoder,Blob,DecompressionStream});
const plain=x=>JSON.parse(JSON.stringify(x));

test('quoted CSV, CRLF, BOM, escaped quotes and trailing optional fields',()=>{
 const rows=parser.parseText('\uFEFFFirst name,Last name,Department,Email\r\n"José","O\'Neil","Shipping, ""East""",\r\n"Anne\nMarie",Sample,,\r\n');
 assert.deepEqual(plain(rows),[['First name','Last name','Department','Email'],['José',"O'Neil",'Shipping, "East"',''],['Anne\nMarie','Sample','','']]);
});
test('recognizes delimiters outside quoted headers and preserves literal values',()=>{
 assert.deepEqual(plain(parser.parseText('"First,name"\tLast name\tDepartment\nA\tB\t=SUM(1,2)')),[['First,name','Last name','Department'],['A','B','=SUM(1,2)']]);
 assert.deepEqual(plain(parser.parseText('First name;Last name\nA;B')),[['First name','Last name'],['A','B']]);
 assert.throws(()=>parser.parseText('First,name\tLast\nA,B\tC'),/ambiguous/);
});
test('rejects invalid and unbounded tabular input',()=>{
 for(const [input,pattern] of [
  ['A,B\n"A,B',/Unclosed/],['A,B\n"A"x,B',/Unexpected/],['A,B\nA"x,B',/Unexpected/],
  ['A,B\nA',/same number/],['A,B\n',/at least one/],['A,B\nA,\0',/encoding/],
  [Array(101).fill('x').join(',')+'\nA,B',/100 columns/],
  ['A,B\n'+'A,B\n'.repeat(1001),/1,000/],
  ['A,B\n'+'X'.repeat(32768)+',B',/32,767/],
  ['A,B\n'+'é'.repeat(500000),/1 MB/],
 ])assert.throws(()=>parser.parseText(input),pattern);
 assert.equal(parser.parseText('A,B\n'+'A,B\n'.repeat(1000)).length,1001);
});
test('file allowlist, early size rejection, text encoding and fixed TSV delimiter',async()=>{
 let reads=0;
 for(const file of [{name:'x.xlsm',size:10},{name:'x.xls',size:10},{name:'x.csv',size:1000001},{name:'x.tsv',size:0}]){
  await assert.rejects(parser.parseFile({...file,arrayBuffer:async()=>{reads++;throw Error('unexpected read');}}),/Choose/);
 }
 assert.equal(reads,0);
 const utf16=Buffer.concat([Buffer.from([255,254]),Buffer.from('First name\tLast name\r\nZoë\tGarcía','utf16le')]);
 assert.deepEqual(plain(await parser.parseFile(new File([utf16],'EXPORT.TSV'))),[['First name','Last name'],['Zoë','García']]);
 await assert.rejects(parser.parseFile(new File([Uint8Array.of(0xff,0xff)],'invalid.csv')),/Unable to read/);
 await assert.rejects(parser.parseFile(new File(['not a workbook'],'invalid.xlsx')),/malformed Excel/);
});

test('recognizes exact common aliases without guessing duplicate or unrelated headers',()=>{
 const result=mapping.suggest([' Employee First Name ','EMPLOYEE SURNAME','E-mail Address','Dept. Name','Employee ID','Home address']);
 assert.deepEqual(plain(result),{columns:{first:'0',last:'1',email:'2',department:'3',full:''},ambiguous:[],mode:'separate'});
 const ambiguous=mapping.suggest(['First Name','Given Name','Employee Name','Work Email','Business Email','Location','Department Code']);
 assert.deepEqual(plain(ambiguous),{columns:{first:'',last:'',email:'',department:'',full:'2'},ambiguous:['First name','Email'],mode:'full'});
 assert.equal(mapping.suggest(['First name','Last name','Name']).mode,'separate');
 assert.equal(mapping.suggest(['Full name','Employee name']).columns.full,'');
});
test('separate name projection requires distinct in-range columns and retains only four fields',()=>{
 const rows=[['First','Last','Work email','Dept','Employee ID','Location'],[" Anne  Marie "," O’Neil-Smith "," anne@example.invalid "," Safety ","PRIVATE-ID","PRIVATE-LOCATION"]];
 const choice={mode:'separate',first:'0',last:'1',email:'2',department:'3'};
 const [result]=mapping.project(rows,choice);
 assert.deepEqual(plain(result.contact),{first:'Anne Marie',last:'O’Neil-Smith',email:'anne@example.invalid',department:'Safety'});
 assert.equal(result.reviewName,false);
 assert.deepEqual(plain(mapping.project(rows,{...choice,email:'',department:''})[0].contact),{first:'Anne Marie',last:'O’Neil-Smith',email:'',department:''});
 for(const override of [{last:'0'},{email:'1'},{first:''},{department:'6'},{first:'01'},{first:'-1'}])assert.throws(()=>mapping.project(rows,{...choice,...override}),/map|column/i);
});
test('full name conversion requires explicit format, leaves ambiguous names for manual review',()=>{
 const rows=[['Full name','Email','Private'],['Zoë García','zoe@example.invalid','SECRET'],['Ana María de la Cruz','','SECRET'],['Prince','','SECRET'],['Dr. Smith','','SECRET'],['John Jr.','','SECRET'],['Smith, Jane','','SECRET'],['','','SECRET']];
 const choice={mode:'full',full:'0',email:'1',department:''};
 assert.throws(()=>mapping.project(rows,choice),/format/);
 const result=mapping.project(rows,{...choice,style:'first-last'});
 assert.deepEqual(plain(result[0]),{contact:{first:'Zoë',last:'García',email:'zoe@example.invalid',department:''},originalName:'Zoë García',reviewName:true,manualName:false});
 for(const item of result.slice(1)){assert.equal(item.contact.first,'');assert.equal(item.contact.last,'');assert.equal(item.manualName,true);assert.equal(item.reviewName,true);}
 const comma=mapping.project([rows[0],['de la Cruz, Ana María','','SECRET'],['Smith, Jane, Jr.','','SECRET']],{...choice,style:'last-comma-first'});
 assert.deepEqual(plain(comma[0].contact),{first:'Ana María',last:'de la Cruz',email:'',department:''});
 assert.equal(comma[1].manualName,true);
 assert.equal(mapping.project(rows,{...choice,style:'manual'})[0].manualName,true);
 assert.throws(()=>mapping.project(rows,{...choice,style:'manual',email:'0'}),/different source column/);
 assert.ok(result.every(row=>!JSON.stringify(row.contact).includes('SECRET')));
});

test('local validation matches contact field constraints and normalizes the four fields',()=>{
 const base={first:'  Ana  María ',last:"O’Neil",email:' TEST@example.com ',department:' Safety '};
 assert.deepEqual(plain(validate(base)),{valid:true,errors:{},contact:{first:'Ana María',last:"O’Neil",email:'test@example.com',department:'Safety'}});
 assert.equal(validate({...base,email:'',department:''}).valid,true);
 for(const [key,value] of [['first',' '],['last','x'.repeat(81)],['email','a..b@example.com'],['email','a@-example.com'],['department','A\nB'],['department','x'.repeat(81)]])assert.ok(validate({...base,[key]:value}).errors[key],key);
});

test('mapping preserves unsupported controls for explicit field correction',()=>{
 const rows=parser.parseText('First name,Last name,Email,Department,Private\n"Anne\nMarie","Sample\tName","anne@example.invalid\t","\tSafety",PRIVATE-FIXTURE');
 const choice={mode:'separate',first:'0',last:'1',email:'2',department:'3'};
 const [projected]=mapping.project(rows,choice);
 assert.deepEqual(plain(projected.contact),{first:'Anne\nMarie',last:'Sample\tName',email:'anne@example.invalid\t',department:'\tSafety'});
 const validation=validate(projected.contact);
 assert.equal(validation.valid,false);
 assert.deepEqual(Object.keys(validation.errors),['first','last','email','department']);
 assert.ok(Object.values(validation.errors).every(e=>e.includes('unsupported characters')));
 assert.equal(validate({first:'Anne Marie',last:'Sample Name',email:'anne@example.invalid',department:'Safety'}).valid,true);
 assert.equal(validate({...projected.contact,first:'A',last:'B',email:'',department:'\n'}).valid,false);
 assert.equal(validate({...projected.contact,first:'A',last:'B',email:'',department:''}).valid,true);
 assert.equal(JSON.stringify(projected.contact).includes('PRIVATE-FIXTURE'),false);
});

test('full-name source controls require manual review rather than guessing a split',()=>{
 const choice={mode:'full',full:'0',email:'',department:''};
 const source=[['Full name'],['Zoë\tGarcía'],['García,\nZoë'],['Zoë García\u007f']];
 for(const style of ['first-last','last-comma-first','manual']){
  const results=mapping.project(source,{...choice,style});
  assert.ok(results.every(({contact,reviewName,manualName})=>reviewName&&manualName&&!contact.first&&!contact.last&&!validate(contact).valid));
 }
 // A corrected compound name still follows normal Unicode-aware validation.
 assert.equal(validate({first:'Zoë Marie',last:'García-Sample',email:'',department:''}).valid,true);
});
