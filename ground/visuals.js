const signs=['Explosive · bursting object','Flammable gas · flame','Flammable liquid · flame','Flammable solid · striped field','Oxidizer · flame over circle','Poison · skull','Radioactive I · trefoil','Corrosive · test tubes','Miscellaneous · vertical bars']
const images=signs.map((_,i)=>media['label'+(i+1)])
const diagramAlt=signs.map((s,i)=>s+' · Class '+(i+1))
const chartSource='https://www.oregon.gov/odot/MCT/Roadside_Inspector_Documents/DOT-Hazmat-Chart17.pdf'
const chartCredit='<a href="'+chartSource+'" target="_blank" rel="noopener">U.S. DOT Chart 17</a> · Recognition examples only. Do not print these as shipping displays.'
const liveRule=s=>'https://www.ecfr.gov/current/title-49/section-'+s
const link=(url,caption)=>'<a target="_blank" rel="noopener" href="'+url+'">'+caption+' ↗</a>'
function photoCredit(close=false){
 return 'Photo by Epolk · '+link('https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker'+(close?'_2':'')+'.jpg',close?'Ferric chloride Tanker 2':'Ferric chloride Tanker')+' · '+link('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0')
}
const colors=['Orange','Red','Red','Red and white','Yellow','White','White','Black and white','Black and white']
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
 return '<section class="hmt"><small>Live demonstration • § 172.101</small><h2>Follow one product across the table</h2><label>Training row<select id="chemical">'+hmtRows.map((r,i)=>'<option value="'+i+'">'+r[1]+' · PG '+r[4]+'</option>').join('')+'</select></label><p>Choose a cell to see how it affects the shipment. Read the highlighted cells in order to build the description.</p><div id="cells"></div><div id="cellHelp" role="status"></div><p><b>Shipping paper order • 4 → 2 → 3 → 5</b></p><div id="paperLine"></div><p class="fine">Selected rows with shortened headings and one authorized name per row. Blank cells appear as dashes. '+link(liveRule('172.101'),'Check the full table')+'</p></section>'
}
function activateHmt(n){
 const select=document.getElementById('chemical')
 if(!select)return
 const cells=document.getElementById('cells')
 const help=document.getElementById('cellHelp')
 const paper=document.getElementById('paperLine')
 let current=[3,1,6,8,10][n-22]
 const groups=[[0,6],[6,10],[10,14]]
 const group=document.createElement('select')
 group.setAttribute('aria-label','Visible table columns')
 group.innerHTML='<option>1–6 · Identity</option><option>7–8 · Packaging</option><option>9–10 · Other modes</option>'
 cells.before(group)
 group.onchange=()=>show(groups[group.selectedIndex][0])
 select.value=String([0,1,2,0,0][n-22])
 function show(index){
  current=index
  const r=hmtRows[Number(select.value)]
  group.selectedIndex=groups.findIndex(([lo,hi])=>index>=lo&&index<hi)
  const [lo,hi]=groups[group.selectedIndex]
  Array.from(cells.children).forEach((b,i)=>{
   b.hidden=i<lo||i>=hi
   b.setAttribute('aria-pressed',String(i===index))
  })
  const sec=['172.101','172.101','173.2','172.202','172.101','172.400','172.102','173.'+r[7].split(', ').at(-1),'173.'+r[8],'173.'+r[9],'173.27','173.27','176.63','176.84'][index]
  help.innerHTML='<b>'+hmtHeaders[index]+' · '+r[index]+'</b><p>'+hmtHelp[index]+'</p>'+link(liveRule(sec),'49 CFR § '+sec)
  paper.innerHTML=[3,1,2,4].map(k=>k===index?'<mark>'+r[k]+'</mark>':r[k]).join(', ')
 }
 select.onchange=()=>{
  const r=hmtRows[Number(select.value)]
  cells.replaceChildren()
  hmtHeaders.forEach((h,k)=>{
   const b=document.createElement('button')
   b.innerHTML='<span>'+h+'</span><b>'+r[k]+'</b>'
   b.onclick=()=>show(k)
   cells.append(b)
  })
  show(current)
 }
 select.onchange()
}

function scene(i){
 const index={0:0,4:6,14:6,15:6,16:7,18:8,38:30,39:33,40:35,42:33,47:41,48:42,49:43,50:44,51:45,52:49}[i]
 if(i>=25&&i<=29)return hmtPanel(i-3)
 if([17,41].includes(i))return '<figure class="boardGrid">'+[4,5].map(k=>'<div><img class="diamond" alt="'+diagramAlt[k]+'" src="'+images[k]+'">'+signs[k]+'</div>').join('')+'<figcaption>'+chartCredit+'</figcaption></figure>'
 return index===undefined?'':exhibit(index)
}
