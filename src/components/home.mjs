import {catalog} from './catalog.mjs'

export const photos = {
 warehouse:7018658, 'road-freight':10071360, air:32642359, sea:11820859,
 forklift:1267329, truck:27508769, reports:8062272
}

const featured = [
 ['ground','road-freight','DOT / 49 CFR','Hazardous materials training'],
 ['air','air','IATA / ICAO','Air dangerous goods training'],
 ['sea','sea','IMDG Code','Maritime hazmat training'],
 ['forklift','forklift','Forklift Operator','Workplace safety theory']
]
const person='M17 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22v-2q0-5 9-5t9 5v2Z'
const group='M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 21v-2q0-6 7-6t7 6v2ZM6 6a3 3 0 1 0 0 6M18 6a3 3 0 1 1 0 6M6 14q-5 0-5 5h4M18 14q5 0 5 5h-4'
const screen='M2 3h20v14H2ZM12 17v4m-5 0h10'
const book='M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'
const graduate='M1 9 12 3l11 6-11 6ZM6 12v6q6 5 12 0v-6M22 10v8'
const check='M9 12l2 2 4-5M12 2l9 4q0 12-9 16Q3 18 3 6Z'
const clock='M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2'
const forklift='M2 16v-5h4V4h7l2 9h2V2m0 16h6M3 16h12M6 11h8M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0m7 1a2 2 0 1 1-4 0 2 2 0 1 1 4 0'

export function home(icon,asset){
 const photo=name=>asset(name+'.jpg','image/jpeg')
 const card=([id,image,title,description])=>{
  const c=catalog.find(item=>item.id===id)
  return `<article class="offer"><a href="#${c.target}">
   <img src="${photo(image)}" alt="" width="860" height="300">
   <div class="subject">${icon(id==='forklift'?forklift:c.symbol,38)}
    <div><h3>${title}</h3><p>${description}</p></div>
   </div>
   <span class="availability">${icon(clock,18)}${c.status}<span aria-hidden="true">→</span></span>
  </a></article>`
 }
 return `<section class="public-hero">
  <img class="hero-photo" src="${photo('warehouse')}" alt="" fetchpriority="high">
  <div class="wrap">
   <h1>Professional Training for <span>Hazardous Materials</span></h1>
   <p class="modes">DOT / 49 CFR <span>IATA / ICAO</span> IMDG <span>And More</span></p>
   <p class="intro">Online training for people who ship, receive, store and transport dangerous goods.</p>
   <div class="hero-actions">
    <a class="action" href="#course-guide">${icon('M2 3h20v18H2ZM10 8v8l6-4Z',22)}Browse Courses</a>
    <a class="action outline" href="#ground">Try a Free Preview</a>
   </div>
   <ul class="benefits">
    <li>${icon(graduate,40)}Hazmat<br>regulations</li>
    <li>${icon(screen,40)}Self-paced<br>lessons</li>
    <li>${icon(book,40)}Practice<br>questions</li>
   </ul>
  </div>
 </section>
 <section id="courses" class="wrap" tabindex="-1">
  <div class="catalog-title"><h2>Our Training Courses</h2><a href="#course-guide">View All Courses <span aria-hidden="true">→</span></a></div>
  <div class="offers">${featured.map(card).join('')}</div>
 </section>
 <div class="team-band">
  <section><img src="${photo('truck')}" alt=""><div>
   <h2>${icon(person,38)}For Individual Students</h2>
   <p>Find training for your job and the materials you handle.</p>
   <a class="action" href="#course-guide">Find Your Course <span aria-hidden="true">→</span></a>
  </div></section>
  <section><img src="${photo('reports')}" alt=""><div>
   <h2>${icon(group,42)}<a href="#employers">For Employers</a></h2>
   <p>Explore course assignments, student progress and sample training records.</p>
   <a class="action" href="#team">Employer Dashboard <span aria-hidden="true">→</span></a>
  </div></section>
 </div>
 <ul class="highlights wrap">
  <li>${icon(check,32)}Safety fundamentals</li><li>${icon(clock,32)}Resume at your own pace</li>
  <li>${icon(group,32)}For individuals &amp; teams</li><li>${icon(book,32)}Real workplace examples</li>
 </ul>`
}
