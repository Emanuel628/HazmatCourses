import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const parser=vm.runInNewContext(readFileSync(new URL('../src/components/contact-import.js',import.meta.url),'utf8')+'\ncontactImportParser',{TextEncoder,TextDecoder,Blob,DecompressionStream});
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
