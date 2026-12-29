import {catalog} from './catalog.mjs'

const featured = [
 ['ground','road-freight','DOT / 49 CFR','Ground shipper training'],
 ['air','air','IATA / ICAO','Air shipper training'],
 ['sea','sea','IMDG Code','Vessel shipper training'],
 ['forklift','forklift','Forklift Operator','Online forklift safety theory']
]
const person='M17 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22v-2q0-5 9-5t9 5v2Z'
const group='M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 21v-2q0-6 7-6t7 6v2ZM6 6a3 3 0 1 0 0 6M18 6a3 3 0 1 1 0 6M6 14q-5 0-5 5h4M18 14q5 0 5 5h-4'
const screen='M2 3h20v14H2ZM12 17v4m-5 0h10'
const book='M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'
const graduate='M1 9 12 3l11 6-11 6ZM6 12v6q6 5 12 0v-6M22 10v8'
const forklift='M2 16v-5h4V4h7l2 9h2V2m0 16h6M3 16h12M6 11h8M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0m7 1a2 2 0 1 1-4 0 2 2 0 1 1 4 0'

export function home(icon,asset,groundRoute){
 const photo=name=>asset(name+'.jpg','image/jpeg')
 const card=([id,image,title,description])=>{
  const c=catalog.find(item=>item.id===id)
  return `<article class="offer"><a href="#${id==='ground'?groundRoute:c.target}">
   <img src="${photo(image)}" alt="" width="860" height="300">
   <div class="subject">${icon(id==='forklift'?forklift:c.symbol,38)}
    <div><h3>${title}</h3><p>${description}</p></div>
   </div>
   <span class="availability">${c.status}<span aria-hidden="true">→</span></span>
  </a></article>`
 }
 return `<section class="public-hero">
  <img class="hero-photo" src="${photo('warehouse')}" alt="" fetchpriority="high">
  <div class="wrap"><div class="hero-copy">
   <h1>Hazardous Materials <span>Transportation Training</span></h1>
   <p class="modes">DOT / 49 CFR <span>IATA / ICAO</span> IMDG <span>Forklift Safety</span></p>
   <p class="intro">Online training for shipping, receiving and warehouse personnel. Study hazard classification, packaging, marking, labeling and shipping papers under DOT 49 CFR.</p>
   <div class="hero-actions">
    <a class="action" href="#course-guide">${icon('M2 3h20v18H2ZM10 8v8l6-4Z',22)}Browse Courses</a>
    <a class="action outline" href="#account">Create Account</a>
   </div>
   <ul class="benefits">
    <li>${icon(graduate,40)}Hazmat<br>regulations</li>
    <li>${icon(screen,40)}Self-paced<br>training</li>
    <li>${icon(book,40)}Practice<br>questions</li>
   </ul>
  </div></div>
 </section>
 <section class="wrap cdl-home" aria-labelledby="cdl-home-title"><div><p class="cdl-kicker">CDL endorsement preparation</p><h2 id="cdl-home-title">Free CDL Hazmat Practice Exams</h2><p>Prepare for the hazardous materials endorsement knowledge test with original practice questions and clear explanations of the regulations behind each answer.</p><a class="action" href="#cdl-exams">Take a Practice Exam <span aria-hidden="true">→</span></a></div><div class="cdl-home-facts"><h3>Practice at your own pace</h3><p>Try five practice questions without creating an account.</p><p>Create a free account to choose the difficulty and number of questions.</p><p><strong>80% passing target</strong> · Free practice</p></div></section>
 <section id="courses" class="wrap" tabindex="-1">
  <div class="catalog-title"><h2>Our Training Courses</h2><a href="#course-guide">View All Courses <span aria-hidden="true">→</span></a></div>
  <div class="offers">${featured.map(card).join('')}</div>
 </section>

 <div class="team-band">
  
  <section><img src="${photo('reports')}" alt=""><div>
   <h2>${icon(group,42)}For Employers</h2>
   <p>Keep employee contacts and training requests organized, and review available training records. Progress in the free training preview is saved in each learner’s browser.</p>
   <a class="action" href="#employers">Training for Employers <span aria-hidden="true">→</span></a>
  </div></section>
 </div>`
}
