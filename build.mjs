import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n');
const media=Object.fromEntries(readdirSync('media').filter(name=>/\.(png|jpg)$/.test(name)).map(name=>[
  name.split('.')[0],'data:image/'+(name.endsWith('.jpg')?'jpeg':'png')+';base64,'+readFileSync('media/'+name,'base64')
]));
const demos=JSON.parse(read('curriculum/demonstrations.json'));
let sequence=0;
const workbook = JSON.parse(read('curriculum/workbook.json'));
const exam = JSON.parse(read('curriculum/exam.json'));
const units = workbook.map((exercise,i)=>{
  const [title,...parts] = read('curriculum/'+String(i+1).padStart(2,'0')+'.txt').trim().split(/^## /m);
  const pages = parts.map(part=>{
    const [header,...text] = part.trim().split(/\n+/);
    const [heading,refs] = header.split(' | ');
    const check = text.pop().replace(/^\? /,'').split(' | ');
    if (!refs || check.length!==5 || text.length<3) throw Error(header);
    const index=sequence++;
    const demo=demos[index];
    if(!demo?.answer || demo.steps.length!==3 || !demo.steps[demo.pick] || !demo.source[2])throw Error(heading);
    return {heading,refs,text,check,index,demo};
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
 .replace('</style>',()=>read('curriculum/teach.css')+'</style>')
 .replace('LEARNING_APP',()=>[read('shared/exam.js'),read('curriculum/teach.js'),read('curriculum/app.js')].join('\n'))
 .replace('IMAGES_HERE',()=>JSON.stringify(media))
 .replace('COURSE_DATA',()=>JSON.stringify({units,exam}).replaceAll('<','\\u003c'));
writeFileSync('Course.html',course);
