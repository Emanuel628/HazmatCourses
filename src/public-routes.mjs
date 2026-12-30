// Public route manifest. The legacy root shell remains compatible with existing links.
export const publicRoutes = [
 ['/courses','course-guide','Find my course','Explore hazardous materials, CDL hazmat and forklift training options.'],
 ['/courses/ground','ground','DOT 49 CFR Hazmat Ground Shipper Training','Study classification, packaging, marking, labeling and shipping papers under U.S. DOT hazardous materials regulations.'],
 ['/cdl-exams','cdl-exams','Free CDL Hazmat practice exams','Practice original CDL hazardous materials questions with feedback.'],
 ['/courses/air','air','IATA/ICAO Dangerous Goods Air Shipper Training','View planned air shipment training topics, including packing instructions, quantity limits and dangerous goods documentation.'],
 ['/courses/sea','sea','IMDG Dangerous Goods Vessel Shipper Training','View planned vessel shipment training topics, including marine pollutants, packaging, stowage and segregation.'],
 ['/courses/cdl-prep','cdl-prep','CDL Hazmat Endorsement Exam Preparation','View planned study topics for the CDL hazardous materials endorsement knowledge test.'],
 ['/courses/cdl-practice','cdl-practice','CDL Hazmat Endorsement Practice Exams','Practice for the hazmat endorsement knowledge test with original questions and answer explanations.'],
 ['/courses/forklift','forklift','Forklift Operator Safety Training — Online Theory','Study forklift safety theory, inspections and load stability. Practical training and workplace evaluation are also required.'],
 ['/employers','employers','Manage employee training without monthly fees','Free employer accounts for hazmat training assignments, records and renewal planning. No monthly subscription fees.'],
 ['/accessibility','accessibility','Accessibility','Adjust reading and accessibility preferences.'],
 ['/faq','faq','Frequently asked questions','Answers about course availability, training access, certificates and employer training.'],
 ['/image-credits','image-credits','Image credits','Photography sources and licensing credits for 9 Diamonds.'],
 ['/contact','contact','Contact','Contact 9 Diamonds about training.']
];
const escape = value => value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Social metadata is generated only for public documents.
function socialMetadata(title,description,path,origin){
 const tags=[['og:type','website'],['og:site_name','9 Diamonds'],['og:title',title],['og:description',description]];
 if(origin)tags.push(['og:url',origin+path],['og:image',origin+'/media/warehouse.jpg'],['og:image:alt','Warehouse storage and shipping operations']);
 return tags.map(([key,value])=>'<meta property="'+key+'" content="'+escape(value)+'">').join('')+
 '<meta name="twitter:card" content="'+(origin?'summary_large_image':'summary')+'">'+
 '<meta name="twitter:title" content="'+escape(title)+'">'+
 '<meta name="twitter:description" content="'+escape(description)+'">'+(origin?'<meta name="twitter:image" content="'+escape(origin+'/media/warehouse.jpg')+'">':'');
}
export function publicOrigin(value){
 if(!value)return null;
 const url=new URL(value);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('PUBLIC_ORIGIN must be an HTTP(S) origin');
 return url.origin;
}
export function publicDocument(shell,entry,origin,content=''){
 const [path,id,title,description]=entry;
 const marker=shell.match(new RegExp('<div class="wrap(?: page)?" id="'+id+'" hidden>'))?.[0];
 if(!marker)throw Error('Missing public page '+id);
 const links=new Map(publicRoutes.map(([url,route])=>[route,url]));
 links.set('home','/');
 return shell.replace('<div id="home">','<div id="home" hidden>')
 .replace(marker,()=>marker.replace(' hidden','')+content)
 .replace(/<title>[^<]*<\/title>/,'<title>'+escape(title)+' | 9 Diamonds</title>')
 .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(description)+'">'+(origin?'<link rel="canonical" href="'+escape(origin+path)+'">':'')+socialMetadata(title+' | 9 Diamonds',description,path,origin))
 .replace(/href="#([a-z-]+)"/g,(all,route)=>links.has(route)?'href="'+links.get(route)+'"':all)
 .replace(/(src="|url\()media\//g,'$1/media/')
 .replace('<body>','<body data-public-route="'+id+'">');
}

// Keep the legacy shell intact while providing canonical homepage navigation.
export function homepageDocument(shell,origin,{application=false}={}){
 const links=new Map(publicRoutes.map(([url,route])=>[route,url]));
 if(!application)links.set('home','/');
 return shell.replace(/href="#([a-z-]+)"/g,(all,route)=>links.has(route)?'href="'+links.get(route)+'"':!application&&route!=='app'?'href="/app#'+route+'"':all)
 .replace(/(src="|url\()media\//g,'$1/media/')
 .replace(/<\/head>/,()=>application?'</head>':(origin?'<link rel="canonical" href="'+escape(origin+'/')+'">':'')+socialMetadata(shell.match(/<title>([^<]*)<\/title>/)?.[1]||'9 Diamonds',shell.match(/<meta name="description" content="([^"]*)">/)?.[1]||'','/',origin)+'</head>');
}

export function studentAccountLinks(html){
 return html.replace(/href="(?:\/app|\/)?#student-(login|register)"/g,(_,view)=>'href="/student-account'+(view==='register'?'?view=register':'')+'"');
}

export const isolatedPublicIds=new Set(['cdl-exams','course-guide','contact','employers','accessibility','faq','image-credits','air','sea','cdl-prep','cdl-practice','forklift']);
export function isolatedPublicDocument(document,entry,origin){
 const [path,id,title,description]=entry;
 const links=new Map(publicRoutes.map(([url,route])=>[route,url]));
 links.set('home','/');
 return document
 .replace(/<title>[^<]*<\/title>/,'<title>'+escape(title)+' | 9 Diamonds</title>')
 .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(description)+'">'+(origin?'<link rel="canonical" href="'+escape(origin+path)+'">':'')+socialMetadata(title+' | 9 Diamonds',description,path,origin))
 .replace(/href="#([a-z-]+)"/g,(all,route)=>route==='app'?all:'href="'+(links.get(route)||'/app#'+route)+'"')
 .replace(/(src="|url\()media\//g,'$1/media/')
 .replace('<body data-isolated-public','<body data-public-route="'+id+'" data-isolated-public');
}
