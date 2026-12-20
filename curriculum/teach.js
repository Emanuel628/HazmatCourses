const chartSource='https://www.oregon.gov/odot/MCT/Roadside_Inspector_Documents/DOT-Hazmat-Chart17.pdf'
const chartCredit='<a href="'+chartSource+'" target="_blank" rel="noopener">U.S. DOT Chart 17</a> · Recognition examples only. Do not print these as shipping displays.'
const liveRule=s=>'https://www.ecfr.gov/current/title-49/section-'+s
const link=(url,caption)=>'<a target="_blank" rel="noopener" href="'+url+'">'+caption+' ↗</a>'
function photoCredit(close=false){
 return 'Photo by Epolk · '+link('https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker'+(close?'_2':'')+'.jpg',close?'Ferric chloride Tanker 2':'Ferric chloride Tanker')+' · '+link('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0')
}
const colors=['Orange','Red','Red','Red and white','Yellow','White','White','Black and white','Black and white']
colors.forEach((color,i)=>diagramAlt[i]=color+' · '+diagramAlt[i])
const boards={
 explosive:'Explosives · Orange with bursting symbol and 1',
 gas:'Flammable gas · Red with flame and 2',
 nonflammable:'Non-flammable gas · Green with cylinder and 2',
 flammable:'Flammable · Red with flame and 3',
 combustible:'Combustible · Red with flame and 3',
 solid:'Flammable solid · Red and white stripes with 4',
 wet:'Dangerous when wet · Blue with flame and 4',
 oxidizer:'Oxidizer · Yellow with flame over a circle and 5.1',
 poison:'Poison · White with skull and 6',
 radioactive:'Radioactive · Yellow and white with trefoil and 7',
 corrosive:'Corrosive · Black and white with test tubes and 8',
 miscellaneous:'Class 9 · Stripes above an underlined 9',
 dangerous:'Dangerous · Red with a white band, no class number'
}
function gallery(keys){
 return '<figure class="boardGrid">'+keys.split(' ').map(k=>{
 const [name,desc]=boards[k].split(' · ')
 return '<div><img class="diamond" src="'+media[k]+'" alt="'+desc+'"><b>'+name+'</b><br>'+desc+'</div>'
 }).join('')+'<figcaption>Vehicle placards · '+chartCredit+'</figcaption></figure>'
}
function figure(key,alt,caption){
 return '<figure class="exhibit"><img src="'+media[key]+'" alt="'+alt+'"><figcaption>'+caption+'</figcaption></figure>'
}
function exhibit(n){
 const panels={
  0:['highway','Rear view of a tank truck carrying a 2582 Class 8 placard on a California highway.','Follow the markings from a real truck back to the shipper’s records. The tank illustrates identification. The packing exercises use non-bulk boxes.'],
  8:['tanker','White tank with 8218 on its body. The diamond at lower left shows test tubes, 2582 in a white band and 8 at its lower tip.','Read from the symbol down to the class number. The material ID sits in the center band.'],
  33:['marks','DOT examples of orientation arrows, overpack lettering, identification numbers, limited quantity and other transport marks.','Read across the first row for orientation and overpack marks. The next row shows ID displays.'],
  35:['arrows','Paired upright arrows in red or black.','Red or black arrows point to the top of the package.'],
  30:['limited','Limited quantity diamond with black tips, alongside the air mark containing Y.','The left example is the ordinary ground mark. The Y example carries separate conditions.'],
  43:['number','Orange panel and authorized display examples for four-digit ID numbers.','Look for the same four digits in different authorized display formats.'],
  49:['tanker','A Class 8 diamond bearing 2582 on the rear of a tank.','A rear view alone cannot verify all the required faces. This bulk vehicle illustrates visibility, separate from the non-bulk case.']
 }
 const sets={6:'gas nonflammable flammable',7:'solid wet oxidizer',14:'flammable dangerous',41:'explosive wet radioactive',42:'flammable corrosive dangerous',44:'solid corrosive',45:'flammable combustible',48:'corrosive poison'}
 if(sets[n])return gallery(sets[n])
 if(!panels[n])return ''
 const [key,alt,caption]=panels[n]
 return figure(key,alt,caption+' '+(['highway','tanker'].includes(key)?photoCredit(key==='tanker'):chartCredit))
}
function atlas(){
 return '<details class="atlas"><summary>Color reference • Labels, placards and marks</summary><p>Read the symbol, words and number together. Package labels and vehicle placards serve different purposes. Use the current HMR to select a display. The source chart is a visual reference and includes historic examples.</p>'+
 '<h2>Package labels</h2>'+figure('labels','Chart 17 package labels grouped by classes 1 to 9. Individual examples follow.',chartCredit)+
 '<div class="boardGrid">'+images.map((src,i)=>'<div><img class="diamond" alt="'+diagramAlt[i]+'" src="'+src+'"><b>Class '+(i+1)+'</b><br>'+colors[i]+' · '+signs[i]+'</div>').join('')+'</div>'+
 '<h2>Vehicle placards</h2>'+figure('placards','Chart 17 vehicle placards sorted by hazard class, followed by individual descriptions.',chartCredit)+gallery(Object.keys(boards).join(' '))+
 '<h2>Markings</h2>'+exhibit(33)+'</details>'
}
const hmtHeaders=['1 · Symbols','2 · Proper name','3 · Class','4 · ID','5 · PG','6 · Label','7 · Provisions','8A · Exceptions','8B · Non-bulk','8C · Bulk','9A · Passenger','9B · Cargo air','10A · Stowage','10B · Other']
const hmtRows=[
 ['—','Acetone','3','UN1090','II','3','IB2, T4, TP1','150','202','242','5 L','60 L','B','—'],
 ['—','Isopropanol','3','UN1219','II','3','IB2, T4, TP1','4b, 150','202','242','5 L','60 L','B','—'],
 ['—','Sodium hydroxide solution','8','UN1824','II','8','B2, IB2, N34, T7, TP2','154','202','242','1 L','30 L','A','52'],
 ['—','Ferric chloride, solution','8','UN2582','III','8','B15, IB3, T4, TP1','154','203','241','5 L','60 L','A','53, 58']
]
const hmtHelp=[
 'A dash means the cell is blank. Symbols such as G or W have instructions in paragraph (b). A blank cell does not remove the hazard.',
 'Match the verified chemical identity and qualifiers. This excerpt uses one authorized name where alternatives exist.',
 'Read the primary hazard. The number is a class, not a ranking of severity.',
 'Copy the prefix and all four digits. This field goes first in the basic description.',
 'Copy the assigned Roman numeral. Use only the group established for this material.',
 'Use this code to find the package label. Check additional label requirements separately.',
 'Read each code in § 172.102. The sodium hydroxide example includes N34, restricting normal contact with aluminum.',
 'This is a possible exception path. Verify every condition before using it.',
 'For ordinary regulated non-bulk packaging, put 173 before this number and follow the link below.',
 'This reference applies to bulk packaging. Check the definition before choosing the path.',
 'This quantity applies to passenger aircraft or passenger rail under the stated rules. It is not the truck limit.',
 'Read the maximum per package for cargo aircraft only. This field does not give complete air authorization.',
 'Use the vessel stowage category with the applicable Part 176 rules.',
 'These are additional vessel stowage codes. A dash indicates an empty cell in this example.'
]
function hmtPanel(n){
 if(n<22||n>26)return ''
 return '<section class="hmt"><small>Live demonstration • § 172.101</small><h2>Follow one product across the table</h2><label>Training row<select id="chemical">'+hmtRows.map((r,i)=>'<option value="'+i+'">'+r[1]+' · PG '+r[4]+'</option>').join('')+'</select></label><p>Choose a cell to see how it affects the shipment. Follow columns 4, 2, 3 and 5 to build the description.</p><div id="cells"></div><button id="columns" aria-controls="cells"></button><div id="cellHelp" role="status"></div><p><b>Shipping paper order • 4 → 2 → 3 → 5</b></p><div id="paperLine"></div><p class="fine">Selected rows with shortened headings and one authorized name per row. Blank cells appear as dashes. '+link(liveRule('172.101'),'Check the full table')+'</p></section>'
}
function activateHmt(n){
 const select=document.getElementById('chemical')
 if(!select)return
 const cells=document.getElementById('cells')
 const help=document.getElementById('cellHelp')
 const paper=document.getElementById('paperLine')
 let current=[3,1,6,8,10][n-22]
 select.value=String([0,1,2,0,0][n-22])
 function show(index){
  current=index
  const r=hmtRows[Number(select.value)]
  Array.from(cells.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
  const sec=['172.101','172.101','173.2','172.202','172.101','172.400','172.102','173.'+r[7].split(', ').at(-1),'173.'+r[8],'173.'+r[9],'173.27','173.27','176.63','176.84'][index]
  help.innerHTML='<b>'+hmtHeaders[index]+' · '+r[index]+'</b><p>'+hmtHelp[index]+'</p>'+link(liveRule(sec),'49 CFR § '+sec)
  paper.innerHTML=[3,1,2,4].map(k=>k===index?'<mark>'+r[k]+'</mark>':r[k]).join(', ')
 }
 const columns=document.getElementById('columns')
 let expanded=n!==22
 function displayColumns(){
  Array.from(cells.children).forEach((b,i)=>b.hidden=!expanded&&i>=6)
  columns.textContent=expanded?'Focus on columns 1–6':'Show columns 7–10 as well'
  columns.setAttribute('aria-expanded',String(expanded))
  if(!expanded&&current>=6)show(3)
 }
 columns.onclick=()=>{expanded=!expanded;displayColumns()}
 select.onchange=()=>{
  const r=hmtRows[Number(select.value)]
  cells.replaceChildren()
  hmtHeaders.forEach((h,k)=>{
   const b=document.createElement('button')
   b.innerHTML='<span>'+h+'</span><b>'+r[k]+'</b>'
   b.onclick=()=>show(k)
   cells.append(b)
  })
  displayColumns()
  show(current)
 }
 select.onchange()
}
function lessonStart(p){
 const d=p.demo
 return '<div class="intro"><small>01 · Start here</small><h2>'+d.title+'</h2><p>'+d.term+'</p></div>'+exhibit(p.index)
}
function lessonWalk(p){
 const [sec,par,quote]=p.demo.source
 return '<section class="coach"><small>03 · Demonstration</small><h2>'+p.demo.title+'</h2>'+
 '<div class="path">'+p.demo.steps.map(([k],n)=>'<button type="button" data-step="'+n+'"><span>Step '+(n+1)+'</span>'+k+'</button>').join('')+'</div>'+
 '<div id="teaching" aria-live="polite"></div><button type="button" id="walkNext">Show next step</button></section>'+
 '<section class="rule"><small>04 · Read the regulation</small><h2>'+link(liveRule(sec),'49 CFR § '+sec+par)+'</h2><blockquote>'+quote+'</blockquote><p>Excerpt from the eCFR, current through December 17, 2026. Open the section, locate '+(par?'paragraph '+par:'the quoted language')+' and read the surrounding conditions and exceptions.</p></section>'+
 hmtPanel(p.index)+
 '<div id="practice"><section><small>05 · Guided practice</small><h2>'+p.demo.prompt+'</h2><div id="guided"></div><div id="guidance" role="status"></div></section>'+
 '<section id="transfer" hidden><small>06 · Independent practice</small><h2>Apply the same rule</h2><form><label>'+p.demo.task+'<input id="entry" required maxlength="90" autocomplete="off" spellcheck="false"></label><button class="primary">Check my work</button><div role="status" id="explain"></div></form></section></div>'
}
const cleanAnswer=value=>String(value).trim().toUpperCase().replace(/\s/g,'').replace(/^§/,'')
function matches(value,answer){
 const actual=cleanAnswer(value)
 return actual!==''&&answer.split('|').some(v=>{
  const expected=cleanAnswer(v)
  if(/^\d+(\.\d+)?$/.test(expected))return /^\d+(\.\d+)?$/.test(actual)&&Number(actual)===Number(expected)
  return expected===actual
 })
}
function teach(p,done){
 activateHmt(p.index)
 const d=p.demo
 const stepButtons=[...document.querySelectorAll('.path button')]
 const teaching=document.getElementById('teaching'),next=document.getElementById('walkNext')
 const practice=document.getElementById('practice'),guided=document.getElementById('guided')
 const guidance=document.getElementById('guidance'),transfer=document.getElementById('transfer')
 const entry=document.getElementById('entry'),explain=document.getElementById('explain')
 const assessment=document.getElementById('assessment')
 const seen=new Set()
 let position=0
 practice.hidden=!done
 assessment.hidden=!done
 transfer.hidden=!done
 function select(n){
  position=n
  seen.add(n)
  stepButtons.forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(i===n))
    b.firstChild.textContent='Step '+(i+1)+(seen.has(i)?' ✓':'')
  })
  teaching.innerHTML='<h3>'+d.steps[n][0]+'</h3><p>'+d.steps[n][1]+'</p>'
  if(p.index===22&&document.getElementById('chemical').value==='0')document.querySelectorAll('#cells button')[[1,3,4][n]].click()
  if(seen.size===3){
   practice.hidden=false
   next.textContent='Read the rule and practice ↓'
  }
 }
 stepButtons.forEach((b,i)=>b.onclick=()=>select(i))
 next.onclick=()=>{
  if(seen.size===3)return focusReadingTarget(document.querySelector('.rule h2'))
  select(position<2&&!seen.has(position+1)?position+1:stepButtons.findIndex((b,i)=>!seen.has(i)))
 }
 select(0)
 const hmt=p.index===22
 const answers=hmt?['Column 2','Column 3','Column 4','Column 5']:d.steps.map(s=>s[0])
 if(hmt)guided.previousElementSibling.textContent='Which column identifies the material’s UN identification number?'
 answers.forEach((name,i)=>{
  const b=document.createElement('button')
  b.className='choice';b.textContent=name
  b.onclick=()=>{
   const success=i===d.pick
   guidance.textContent=(success?'Correct. ':'Try again. ')+(hmt?hmtHelp[i+1]:d.steps[i][1])
   if(success){
    transfer.hidden=false
    transfer.querySelector('h2').setAttribute('aria-describedby','guidance')
    focusReadingTarget(transfer.querySelector('h2'))
   }
  }
  guided.append(b)
 })
 transfer.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const ok=matches(entry.value,d.answer)
  explain.textContent=(ok?'Correct. ':'Try again. ')+d.hint
  entry.setAttribute('aria-invalid',String(!ok))
  entry.setAttribute('aria-describedby','explain')
  if(!ok){entry.focus();return}
  assessment.hidden=false
  const heading=assessment.querySelector('h2')
  heading.setAttribute('aria-describedby','explain')
  focusReadingTarget(heading)
 }
}
const gates=[
 [['Days to complete initial training under the supervised exception','90'],['Number of required elements in the employee record','5']],
 [['Class number on the flammable liquid label','3'],['Fiberboard box code','4G']],
 [['Latest NRC notice time for this covered event, in HH:MM on a 24-hour clock','21:15'],['Days from discovery for the written report','30']],
 [['Does the single 3,001 L example meet this specific PG II trigger? Enter YES or NO.','YES'],['Days for updated in-depth training after the required plan revision takes effect','90']],
 [['A, original group in Roman numerals','II'],['B, group in Roman numerals','III'],['Constituent mass in kg','12']],
 [['ID with prefix for the selected sodium hydroxide solution','UN1824'],['Non-bulk special provision restricting aluminum in this row','N34']],
 [['Gross kg after adding 0.8 kg','12.2'],['Maximum inner capacity in L for the ordinary ground PG II acetone limited quantity route','1']],
 [['Second product ID with prefix for Isopropanol','UN1219'],['Minimum letter height in mm for the required OVERPACK mark','12']],
 [['Combined product liters after cancellation','16'],['General non-waste shipper paper retention in years','2']],
 [['Case A aggregate gross kg','470'],['Can DANGEROUS alone cover case B? Enter YES or NO.','NO']],
 [['Revised acetone liters','180'],['Final aggregate gross kg','450'],['Release with a loose pallet? Enter YES or NO.','NO']]
]
function caseChecks(i){
 return '<section id="caseChecks"><h2>Verify your worksheet</h2><p>Enter these results from your work before comparing with the instructor’s solution. Your trainer evaluates written reasoning and hands-on work.</p>'+gates[i].map(([name])=>'<label>'+name+'<input autocomplete="off" maxlength="60" required><span></span></label>').join('')+'<div role="status"></div></section>'
}
function verifyCase(i){
 const checks=document.getElementById('caseChecks')
 if(!checks)return false
 let first
 checks.querySelectorAll('input').forEach((input,j)=>{
  const ok=matches(input.value,gates[i][j][1])
  input.setAttribute('aria-invalid',String(!ok))
  input.nextElementSibling.textContent=ok?'Correct':'Recheck this answer using the case data.'
  if(!ok&&!first)first=input
 })
 checks.querySelector('[role=status]').textContent=first?'Correct the flagged entries before continuing.':'All checkpoint answers are correct.'
 if(first)first.focus()
 return !first
}
