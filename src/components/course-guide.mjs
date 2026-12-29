const groups = [
  {
    title: 'Prepare hazardous materials for shipment',
    intro: 'Choose training based on how you ship hazardous materials and the work you perform. If you prepare shipments for more than one mode of transportation, you may need training for each mode.',
    cards: [
      ['ground', 'Ship by highway', 'Study the U.S. hazardous materials regulations for highway shipments, including classification, packaging, marking, labeling, placarding and shipping papers.'],
      ['air', 'Ship by air', 'For personnel preparing dangerous goods for air transport. Study the principles of classification, packing instructions, quantity limitations, marking, labeling and documentation under the ICAO Technical Instructions and IATA Dangerous Goods Regulations.'],
      ['sea', 'Ship by vessel', 'For personnel preparing packaged dangerous goods for shipment by vessel. Study classification, marine pollutants, packaging, marking, labeling, dangerous goods documentation, stowage and segregation under the IMDG Code.']
    ]
  },
  {
    title: 'Study for a driver endorsement',
    intro: 'Prepare for your CDL hazardous materials endorsement knowledge test with focused study and practice. These study aids complement your preparation and do not replace required entry-level driver training (ELDT) or state testing.',
    cards: [
      ['cdl-prep', 'Study for the knowledge test', 'Study driver responsibilities, hazard identification, shipping papers, placards, loading and unloading, safe driving practices and emergency procedures.'],
      ['cdl-practice', 'Practice exam questions', 'Start with a free five-question practice exam. With a student account, choose a difficulty level and take a 5-, 15- or 35-question exam, or a randomized 30-question final practice exam. Review your answers to see which subjects need more study.']
    ]
  },
  {
    title: 'Operate warehouse equipment',
    intro: 'Study forklift safety online. Operators also need practical training and workplace performance evaluation as required by OSHA.',
    cards: [
      ['forklift', 'Operate a forklift', 'Learn about equipment inspections, controls, load capacity, stability, pedestrian safety and loading dock hazards. Online theory supports, but does not replace, required practical training and workplace performance evaluation.']
    ]
  }
]

export function courseGuide(routes,icon,asset){
  const catalog=new Map(routes.map(route=>[route.id,route]))
  return `<div class="pathway">
    <p class="path-lead">Find training based on your job duties, the type of shipments you prepare or the equipment you operate. CDL hazmat endorsement study and practice are also available in the catalog.</p>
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
