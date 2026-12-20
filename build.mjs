import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n');
const image = (name,type) => 'data:image/'+type+';base64,'+readFileSync('work/'+name,'base64');
const labels = [411,417,419,420,426,430,436,442,446].map(id=>image(id+'.svg','svg+xml'));
const workbook = JSON.parse(read('curriculum/workbook.json'));
const exam = JSON.parse(read('curriculum/exam.json'));
const units = workbook.map((exercise,i)=>{
  const [title,...parts] = read('curriculum/'+String(i+1).padStart(2,'0')+'.txt').trim().split(/^## /m);
  const pages = parts.map(part=>{
    const [header,...text] = part.trim().split(/\n+/);
    const [heading,refs] = header.split(' | ');
    const check = text.pop().replace(/^\? /,'').split(' | ');
    if (!refs || check.length!==5 || text.length<3) throw Error(header);
    return {heading,refs,text,check};
  });
  return {title:title.trim().slice(2),exercise,pages};
});
if(units.length!==11 || units.flatMap(u=>u.pages).length!==50 || exam.length!==40) throw Error('Check course counts');
function readingTools(source) {
  return source
    .replace('</style>',()=>read('shared/reading.css')+'</style><a class="skip" href="#app">Skip to main content</a>')
    .replace('</header>',()=>'</header>'+read('shared/reading.html'))
    .replace('</main>',()=>'</main><script>'+read('shared/reading.js')+'</script>');
}
const instructor=readingTools(read('work/instructor-template.html'))
 .replace('<title>49 CFR • Warehouse hazmat</title>', '<title>Instructor guide • 49 CFR warehouse hazmat</title>')
 .replace(/_{3,}/g, line=>'<span aria-hidden="true">'+line+'</span>');
writeFileSync('Instructor.html',instructor);
const course = readingTools(read('work/template.html'))
 .replace('LEARNING_APP',()=>read('shared/exam.js')+'\n'+read('curriculum/app.js'))
 .replace('IMAGES_HERE',()=>JSON.stringify(labels))
 .replace('HERO_HERE',()=>image('warehouse.png','png'))
 .replace('COURSE_DATA',()=>JSON.stringify({units,exam}).replaceAll('<','\\u003c'));
writeFileSync('Course.html',course);
