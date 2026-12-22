const groups = [
  {
    title: 'Prepare hazardous materials for shipment',
    intro: 'Build the knowledge needed to prepare hazardous materials for transportation. Choose training based on your shipping methods and job responsibilities. If your shipments travel by multiple modes, more than one course may apply.',
    cards: [
      ['ground', 'Ship by highway', 'Develop a practical understanding of U.S. hazardous materials transportation regulations. Explore hazard identification, classification, packaging, markings, labels, placards and shipping documentation through structured lessons, practical examples and knowledge assessments.'],
      ['air', 'Ship by air', 'For personnel preparing dangerous goods for air transport. Study the principles of classification, packing instructions, quantity limitations, marking, labeling and documentation under the ICAO Technical Instructions and IATA Dangerous Goods Regulations.'],
      ['sea', 'Ship by vessel', 'For personnel preparing packaged dangerous goods for vessel transport. Explore classification, marine pollutants, packaging, marking, labeling, dangerous goods documentation, stowage and segregation under the IMDG Code.']
    ]
  },
  {
    title: 'Study for a driver endorsement',
    intro: 'Prepare for your CDL hazardous materials endorsement knowledge test with focused study and practice. These study aids complement your preparation and do not replace required Entry-Level Driver Training or state testing.',
    cards: [
      ['cdl-prep', 'Learn the material', 'Build your knowledge of driver responsibilities, hazard identification, shipping papers, placards, loading and unloading, safe transportation practices and emergency procedures. Focus your study on the subjects relevant to the hazardous materials endorsement knowledge test.'],
      ['cdl-practice', 'Practice exam questions', 'Practice with 350 original multiple-choice questions across three difficulty levels. Start with a free five-question exam or use the student practice area to select 5, 15 or 35 questions, or a randomized 30-question final practice exam. Review answer explanations and subject-level results to identify areas for improvement.']
    ]
  },
  {
    title: 'Operate warehouse equipment',
    intro: 'Build a foundation in safe powered industrial truck operation. Choose forklift theory training to complement supervised practical instruction and workplace evaluation.',
    cards: [
      ['forklift', 'Operate a forklift', 'Develop foundational knowledge of equipment inspections, operating controls, load capacity, stability, pedestrian safety, loading docks and workplace hazards. Online theory supports, but does not replace, required practical training and workplace performance evaluation.']
    ]
  }
]

export function courseGuide(routes,icon,asset){
  const catalog=new Map(routes.map(route=>[route.id,route]))
  return `<div class="pathway">
    <p class="path-lead">Find the right training for your responsibilities and professional goals. Explore hazardous materials transportation, CDL endorsement preparation and forklift safety courses in one place.</p>
    <div class="path-filters" role="group" aria-label="Filter by task">
      ${['All courses','Prepare shipments','Study for a CDL endorsement','Operate a forklift'].map((label,i)=>
        `<button type="button" aria-pressed="${i===0}" data-path="${i}">${label}</button>`).join('')}
    </div>
    <div class="path-count" role="status"></div>
    <div class="course-guide">
    ${groups.map(({title,intro,cards},index)=>`<section data-group="${index+1}">
      <h2>${title}</h2><p>${intro}</p>
      <div class="path-grid">${cards.map(([id,task,description])=>{
        const {name,status,symbol,target,action,image}=catalog.get(id)
        const preview=id==='ground'
        return `<a class="path-card" href="#${target}">
          <img class="path-photo" src="${asset(image+'.jpg','image/jpeg')}" alt="" width="1000" height="560" loading="lazy"><span class="path-top">${icon(symbol,28)}<span class="path-status${preview?' available':''}">${preview?'DOT training':status}</span></span>
          <h3>${task}</h3><strong>${name}</strong><span>${description}</span>
          <span class="path-link">${action} <span aria-hidden="true">→</span></span>
        </a>`
      }).join('')}</div>
    </section>`).join('')}
    </div><details class="path-sources"><summary>Training rules and industry references</summary>
      <a href="https://www.phmsa.dot.gov/about-phmsa/hazardous-materials-training-requirements">U.S. hazmat training requirements</a>
      <a href="https://www.icao.int/dangerous-goods/Technical-Instructions">International Civil Aviation Organization (ICAO) Technical Instructions</a>
      <a href="https://www.iata.org/dgr">International Air Transport Association (IATA) Dangerous Goods Regulations</a>
      <a href="https://www.imo.org/en/ourwork/safety/pages/dangerousgoods-default.aspx">International Maritime Dangerous Goods (IMDG) Code</a>
      <a href="https://www.fmcsa.dot.gov/registration/commercial-drivers-license/entry-level-driver-training-eldt">Entry-Level Driver Training requirements</a>
      <a href="https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.178">Forklift training requirements under 29 CFR 1910.178(l)</a>
    </details>
  </div>`
}
