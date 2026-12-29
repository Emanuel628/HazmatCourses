const items = [
 ['ground','DOT 49 CFR Hazmat Ground Shipper Training','Ground transportation','Training available','Shipping, receiving and warehouse personnel who prepare hazardous materials for highway shipment in the U.S.','M2 17V5h13v12H8m-5 0H2m13-9h4l3 5v4h-1m-5 0h-1m1-4h6M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
 ['air','IATA/ICAO Dangerous Goods Air Shipper Training','Air transportation','Planned','Teams preparing dangerous goods for shipment by air.','M3 13l4 1 4-4-8-5 2-2 10 3 4-4q4-2 3 2l-5 5 3 10-2 2-5-8-4 4 1 4-2 1-2-4-5-3z'],
 ['sea','IMDG Dangerous Goods Vessel Shipper Training','Vessel transportation','Planned','Personnel preparing packaged dangerous goods for shipment by vessel.','M2 12l10-4 10 4-3 6m-14 0-3-6m4-2V5h12v5M10 5V2h4v3m-2 4v8M2 21q2 1 5-1 3 2 5 0 3 2 5 0 3 2 5 1']
];
items.push(
 ['cdl-prep','CDL Hazmat Endorsement Exam Preparation','Driver education','Coming soon','Study the knowledge needed for the hazardous materials endorsement, including driver responsibilities, shipping papers, placards and emergency awareness.','M3 5h18v14H3zM7 9h10M7 13h7'],
 ['cdl-practice','CDL Hazmat Endorsement Practice Exams','Exam preparation','Free practice available','Practice answering hazmat endorsement questions, review explanations and identify subjects that need more study.','M5 3h14v18H5zM8 8h8M8 12h8M8 16h5'],
 ['forklift','Forklift Operator Safety Training — Online Theory','Workplace safety','Theory preview','Learn about inspections, stability, load capacity, pedestrians and safe operating principles. Practical training and workplace evaluation are also required.','M3 17V5h9v12M12 13h5V3m0 14h5M5 19h1m8 0h1']
);

const details = {
  "ground": {
    "image": "highway-detail",
    "alt": "Cargo truck traveling on a highway",
    "action": "Start training",
    "outline": "<p class=\"program-benefit\">Learn the U.S. DOT requirements for preparing hazardous materials for shipment by highway.</p><h2>Who should take it?</h2><p>Shipping, receiving, packaging, loading and logistics personnel whose duties affect transportation safety.</p><h2>What you will study</h2><ul><li>Recognize hazardous materials and understand the nine hazard classes</li><li>Use the U.S. Hazardous Materials Regulations to find requirements that apply to a shipment</li><li>Identify requirements for classification, packaging, marking, labeling, placarding and shipping papers</li><li>Practice applying shipping requirements through examples and assessments</li></ul><p class=\"program-note\">Employers must ensure training, testing and certification appropriate to each employee’s assigned functions.</p>"
  },
  "air": {
    "image": "air",
    "alt": "Ground crew and a belt loader beside an aircraft",
    "action": "View air training details",
    "outline": "<p class=\"program-benefit\">Study the requirements for preparing dangerous goods for air shipment under the ICAO Technical Instructions and IATA Dangerous Goods Regulations.</p><h2>Who should take it?</h2><p>Air cargo shippers, freight forwarders and personnel preparing dangerous goods for aircraft transport.</p><h2>What you will study</h2><ul><li>Classification and air transport restrictions</li><li>Packing instructions, quantity limitations and packaging selection</li><li>Marking, labeling and dangerous goods documentation</li><li>Acceptance checks and function-specific responsibilities</li></ul><p class=\"program-note\">Training must match the functions performed by each employee.</p>"
  },
  "sea": {
    "image": "sea",
    "alt": "Container ship sailing through open water",
    "action": "View vessel training details",
    "outline": "<p class=\"program-benefit\">Study the IMDG Code requirements for shipping packaged dangerous goods by vessel.</p><h2>Who should take it?</h2><p>Ocean freight shippers, container packing teams and maritime logistics personnel.</p><h2>What you will study</h2><ul><li>Hazard classification and marine pollutants</li><li>Packaging, marking, labeling and placarding</li><li>Dangerous goods declarations and container packing documentation</li><li>Stowage and segregation of incompatible goods</li></ul>"
  },
  "cdl-prep": {
    "image": "driver",
    "alt": "Driver seen through a truck cab window",
    "action": "View exam preparation details",
    "outline": "<p class=\"program-benefit\">Study the shipping and driving rules covered by the CDL hazardous materials endorsement knowledge test.</p><h2>Who should take it?</h2><p>Commercial drivers preparing for the CDL hazardous materials endorsement.</p><h2>What you will study</h2><ul><li>Hazard identification, shipping papers and placard recognition</li><li>Loading, unloading and driver responsibilities</li><li>Driving, parking, routing and railroad crossings</li><li>Emergency response, security awareness and focused knowledge-test review</li></ul><p class=\"program-note\">Study aid only. This course does not satisfy required entry-level driver training (ELDT), state testing or other endorsement requirements.</p>"
  },
  "cdl-practice": {
    "image": "study",
    "alt": "Student taking notes beside a laptop",
    "action": "View exam practice details",
    "outline": "<p class=\"program-benefit\">Practice for the hazmat endorsement knowledge test and review explanations for your answers.</p><h2>Who should take it?</h2><p>Commercial drivers preparing for the hazardous materials endorsement knowledge test.</p><h2>What you will study</h2><ul><li>Original multiple-choice questions across three difficulty levels</li><li>Free five-question practice exam</li><li>Student practice exams with 5, 15 or 35 questions and a randomized 30-question final practice exam</li><li>Answer explanations, subject-level performance and review of missed questions</li></ul><p class=\"program-note\">Practice questions are study aids, not official examination questions or qualifying ELDT training.</p>"
  },
  "forklift": {
    "image": "flatbed",
    "alt": "Forklift beside a loaded flatbed trailer",
    "action": "View forklift details",
    "outline": "<p class=\"program-benefit\">Study forklift inspections, safe operating procedures and common workplace hazards.</p><h2>Who should take it?</h2><p>New operators, warehouse personnel and employers organizing powered industrial truck training.</p><h2>What you will study</h2><ul><li>Pre-use inspections, equipment controls and safe operating principles</li><li>Load capacity, stability and attachments</li><li>Pedestrian awareness, ramps, loading docks and workplace hazards</li><li>Parking, charging and refueling procedures</li></ul><p class=\"program-note\">Online theory can contribute to the formal instruction portion of operator training. OSHA 29 CFR 1910.178(l) also requires practical training and workplace performance evaluation. Employers must ensure operators are trained and evaluated and certify the required training and evaluation.</p>"
  }
}
export const catalog=items.map(([id,name,mode,status,audience,symbol])=>({
 id,name,mode,status,audience,symbol,...details[id],
 target:id,
 preview:id==='ground'?'ground':null
}))
// Keep the legacy tuple interface for the preview and invitation code.
export const routes=catalog.map(c=>[c.id,c.name,c.mode,c.status,c.audience,c.symbol])

function previewOutline(curriculum,summary){
 const modules=curriculum.modules.map(m=>{
  const groups=curriculum.groups.filter(g=>g.module===m.id)
  return `<details><summary>${m.title}</summary><ul>${groups.map(g=>
   `<li><a href="#${g.pages[0]}">${g.title}</a></li>`).join('')}</ul></details>`
 })
 return `<p>Study ${summary} at your own pace.</p>
 <a class="action" href="#${curriculum.groups[0].pages[0]}">Start training</a>
 <h2>Course curriculum</h2>${modules.join('')}
 <p>Review each lesson and its recap. Pass each module assessment with at least 80% to complete the available course modules. Lesson knowledge checks are optional. You can retry module assessments and review and print practice records.</p>`
}

export function courseDetails(c,asset,curriculum,summary){
 return `<p class="kicker">${c.mode} · ${c.status}</p>
 ${c.preview?previewOutline(curriculum,summary):''}
 ${c.id==='forklift'?'<a class="action" href="/courses/forklift/learn">Explore theory lessons</a><p>Theory preview. Course completion records are not currently issued. Completing online theory alone does not qualify you to operate a forklift independently.</p>':''}
 ${c.id==='cdl-practice'?'<a class="action" href="#cdl-exams">Take a practice exam</a>':''}
 <div class="course-detail"><div>${c.outline}</div>
 <img class="optional-photo" src="${asset(c.image+'.jpg','image/jpeg')}" alt="${c.alt}" width="1000" height="560" loading="lazy"></div>`
}
