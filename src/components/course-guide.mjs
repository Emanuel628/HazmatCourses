const groups = [
  {
    title: 'Prepare hazardous materials for shipment',
    intro: 'Follow the shipment from pickup to delivery. A package that travels by truck and plane may involve both sets of rules. Confirm which tasks you perform with your supervisor.',
    cards: [
      ['ground', 'Ship by highway', 'Start here if you pack, label or load hazardous materials for U.S. highway shipments. The free preview introduces everyday products, hazards and risks. It does not certify you.'],
      ['air', 'Ship by air', 'Choose this path if you prepare dangerous goods for an airline. Air shipments have specific packing instructions, quantity limits and paperwork.'],
      ['sea', 'Ship by vessel', 'Choose this path for packaged dangerous goods sent by sea. The International Maritime Dangerous Goods Code covers packing, stowage and separation of incompatible goods.']
    ]
  },
  {
    title: 'Study for a driver endorsement',
    intro: 'Preparing for the hazardous materials endorsement on a commercial driver’s license (CDL)? These study aids do not replace required Entry-Level Driver Training or the state knowledge test.',
    cards: [
      ['cdl-prep', 'Learn the material', 'Choose the review course if you want to study driver duties, shipping papers, placards and emergency awareness before practicing.'],
      ['cdl-practice', 'Practice exam questions', 'Choose practice exams if you have studied the material and want to check your understanding and identify topics to revisit.']
    ]
  },
  {
    title: 'Operate warehouse equipment',
    intro: 'Forklift operation is a separate job skill. A worker who also prepares hazardous materials for transport may need both types of training.',
    cards: [
      ['forklift', 'Operate a forklift', 'Review truck stability, load capacity and pedestrian safety. Online theory alone cannot qualify an operator. Practical training and a workplace performance evaluation are also required.']
    ]
  }
]

export function courseGuide(routes,icon,asset){
  const catalog=new Map(routes.map(route=>[route.id,route]))
  return `<div class="pathway">
    <p class="path-lead">Choose the work you do. If you have several duties, check each group that applies to you.</p>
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
          <img class="path-photo" src="${asset(image+'.jpg','image/jpeg')}" alt="" width="1000" height="560" loading="lazy"><span class="path-top">${icon(symbol,28)}<span class="path-status${preview?' available':''}">${preview?'Free DOT preview':status}</span></span>
          <h3>${task}</h3><strong>${name}</strong><span>${description}</span>
          <span class="path-link">${action} <span aria-hidden="true">→</span></span>
        </a>`
      }).join('')}</div>
    </section>`).join('')}
    </div>
    <div class="path-callout"><div><h2>Planning for several employees?</h2><p>Match training to each person’s duties and explore the employer workspace.</p></div><a class="action" href="#employers">Training for teams</a></div>
    <details class="path-sources"><summary>Training rules and industry references</summary>
      <a href="https://www.phmsa.dot.gov/about-phmsa/hazardous-materials-training-requirements">U.S. hazmat training requirements</a>
      <a href="https://www.icao.int/dangerous-goods/Technical-Instructions">International Civil Aviation Organization (ICAO) Technical Instructions</a>
      <a href="https://www.iata.org/dgr">International Air Transport Association (IATA) Dangerous Goods Regulations</a>
      <a href="https://www.imo.org/en/ourwork/safety/pages/dangerousgoods-default.aspx">International Maritime Dangerous Goods (IMDG) Code</a>
      <a href="https://www.fmcsa.dot.gov/registration/commercial-drivers-license/entry-level-driver-training-eldt">Entry-Level Driver Training requirements</a>
      <a href="https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.178">Forklift training requirements under 29 CFR 1910.178(l)</a>
    </details>
  </div>`
}
