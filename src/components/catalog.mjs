const items = [
 ['ground','49 CFR','Ground transportation','Free preview','U.S. warehouse teams preparing hazardous materials for shipment by highway.','M2 17V5h13v12H8m-5 0H2m13-9h4l3 5v4h-1m-5 0h-1m1-4h6M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
 ['air','IATA / ICAO','Air transportation','Planned','Teams preparing dangerous goods for shipment by air.','M3 13l4 1 4-4-8-5 2-2 10 3 4-4q4-2 3 2l-5 5 3 10-2 2-5-8-4 4 1 4-2 1-2-4-5-3z'],
 ['sea','IMDG','Sea transportation','Planned','Teams preparing packaged dangerous goods for transport by sea.','M2 12l10-4 10 4-3 6m-14 0-3-6m4-2V5h12v5M10 5V2h4v3m-2 4v8M2 21q2 1 5-1 3 2 5 0 3 2 5 0 3 2 5 1']
];
items.push(
 ['cdl-prep','CDL Hazmat crash course','Driver education','Coming soon','Study the knowledge needed for the hazardous materials endorsement, including driver responsibilities, shipping papers, placards and emergency awareness.','M3 5h18v14H3zM7 9h10M7 13h7'],
 ['cdl-practice','CDL Hazmat practice exams','Exam preparation','Coming soon','Practice original knowledge questions with explanations and review of weak subject areas.','M5 3h14v18H5zM8 8h8M8 12h8M8 16h5'],
 ['forklift','Forklift operator theory','Workplace safety','Coming soon','Learn about inspections, stability, load capacity, pedestrians and safe operating principles. Practical training and workplace evaluation are also required.','M3 17V5h9v12M12 13h5V3m0 14h5M5 19h1m8 0h1']
);

const details = {
  "ground": {
    "image": "https://images.pexels.com/photos/15595843/pexels-photo-15595843.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1000",
    "alt": "Cargo truck traveling on a highway",
    "action": "View DOT course outline",
    "outline": "<p class=\"program-benefit\">Understand the U.S. Hazardous Materials Regulations and how they apply to everyday shipping decisions.</p><h2>Who should take it?</h2><p>For shipping, receiving, packaging and logistics personnel who directly affect hazardous materials transportation safety.</p><h2>Planned full-course topics</h2><ul><li>Hazard classes and identification</li><li>Packaging selection and package markings</li><li>Labels, placards and shipping papers</li><li>Safety, security awareness and function-specific responsibilities</li></ul><p class=\"program-note\">Module 1 and the first two lessons of Module 2 are free to explore. Full training is in development; employers remain responsible for applicable training, testing, certification and records.</p>"
  },
  "air": {
    "image": "https://images.pexels.com/photos/32642359/pexels-photo-32642359.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1000",
    "alt": "Ground crew and a belt loader beside an aircraft",
    "action": "View air training details",
    "outline": "<p class=\"program-benefit\">Develop an understanding of the additional restrictions and responsibilities associated with air shipments.</p><h2>Who should take it?</h2><p>For air cargo shippers, freight forwarders and personnel preparing dangerous goods for air transport.</p><h2>Planned learning topics</h2><ul><li>Classification and air transport restrictions</li><li>Packing instructions and quantity limitations</li><li>Marking, labeling and documentation</li><li>Acceptance checks and role-specific responsibilities</li></ul><p class=\"program-note\">Planned curriculum; enrollment is not open. Training must match the person's assigned functions.</p>"
  },
  "sea": {
    "image": "https://images.pexels.com/photos/11820859/pexels-photo-11820859.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1000",
    "alt": "Container ship sailing through open water",
    "action": "View maritime details",
    "outline": "<p class=\"program-benefit\">Understand the principles of preparing packaged dangerous goods for international vessel transport.</p><h2>Who should take it?</h2><p>For ocean freight shippers, container packing teams and maritime logistics personnel.</p><h2>Planned learning topics</h2><ul><li>Marine pollutants and classification</li><li>Packaging, marking and labeling</li><li>Dangerous goods declarations</li><li>Stowage and segregation principles</li></ul><p class=\"program-note\">Planned curriculum; enrollment is not open.</p>"
  },
  "cdl-prep": {
    "image": "https://images.pexels.com/photos/28518939/pexels-photo-28518939.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1000",
    "alt": "Driver seen through a truck cab window",
    "action": "View crash course details",
    "outline": "<p class=\"program-benefit\">Review driver-specific responsibilities and build confidence before taking your state examination.</p><h2>Who should take it?</h2><p>For commercial drivers preparing for the hazardous materials endorsement knowledge examination.</p><h2>Planned learning topics</h2><ul><li>Shipping papers and placard recognition</li><li>Loading, unloading and driver responsibilities</li><li>Parking, routing and emergency awareness</li><li>Focused review of common knowledge-test topics</li></ul><p class=\"program-note\">Study aid only; does not replace mandatory ELDT, state testing or other endorsement requirements.</p>"
  },
  "cdl-practice": {
    "image": "https://images.pexels.com/photos/7129007/pexels-photo-7129007.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1000",
    "alt": "Student taking notes beside a laptop",
    "action": "View exam practice details",
    "outline": "<p class=\"program-benefit\">Practice applying concepts instead of memorizing a single set of answers.</p><h2>Who should take it?</h2><p>For drivers who want to identify gaps in their knowledge before taking the endorsement examination.</p><h2>Planned learning topics</h2><ul><li>Original multiple-choice practice questions</li><li>Explanations for correct and incorrect answers</li><li>Planned randomized exam simulations</li><li>Review by subject and repeat practice</li></ul><p class=\"program-note\">Planned study tool; no official exam questions or guaranteed passing score.</p>"
  },
  "forklift": {
    "image": "https://images.pexels.com/photos/18699606/pexels-photo-18699606.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1000",
    "alt": "Forklift beside a loaded flatbed trailer",
    "action": "View forklift details",
    "outline": "<p class=\"program-benefit\">Build foundational knowledge of safe forklift operation before supervised practical instruction.</p><h2>Who should take it?</h2><p>For warehouse personnel, new operators and employers developing powered industrial truck training programs.</p><h2>Planned learning topics</h2><ul><li>Pre-use inspection and equipment controls</li><li>Load capacity, stability and attachments</li><li>Pedestrian awareness, ramps and loading docks</li><li>Parking, charging, refueling and workplace hazards</li></ul><p class=\"program-note\">Online theory alone is not certification. Practical training and workplace evaluation are required under OSHA 29 CFR 1910.178(l).</p>"
  }
}
export const catalog=items.map(([id,name,mode,status,audience,symbol])=>({
 id,name,mode,status,audience,symbol,...details[id],
 target:id==='ground'?'ground-overview':id,
 preview:id==='ground'?'ground':null
}))
// Keep the legacy tuple interface for the preview and invitation code.
export const routes=catalog.map(c=>[c.id,c.name,c.mode,c.status,c.audience,c.symbol])

export function homeCatalog(icon){
 const groups=[['U.S. highway shipping','ground'],['Air and sea shipping','air','sea'],['Driver endorsement preparation','cdl-prep','cdl-practice'],['Warehouse equipment','forklift']]
 return groups.map(([label,...ids])=>`<section class="offer-group"><h3>${label}</h3>
 <div class="offers">${ids.map(id=>{
  const c=catalog.find(item=>item.id===id)
  return `<article class="offer">
    <div class="offer-top">${icon(c.symbol)}<h4>${c.name}</h4><span>${c.status}</span></div>
    <p>${c.audience}</p><a href="#${c.target}">${c.action} →</a>
  </article>`
 }).join('')}</div></section>`).join('')
}
export function courseDetails(c){
 return `<p class="kicker">${c.mode} · ${c.status}</p>
 ${c.preview?'<p>Explore Module 1 and lessons 2.1 and 2.2. This preview does not issue certification.</p><a class="action" href="#ground">Start free Module 1</a>':''}
 <div class="course-detail"><div>${c.outline}</div>
 <img class="optional-photo" src="${c.image}" alt="${c.alt}" width="1000" height="560" loading="lazy" referrerpolicy="no-referrer"></div>
 <a class="path-link" href="#course-guide">Compare training by task</a>`
}
