// Public route manifest. The legacy root shell remains compatible with existing links.
export const publicRoutes = [
 ['/courses','course-guide','Find my course','Explore hazardous materials, CDL hazmat and forklift training options.'],
 ['/courses/ground','ground','DOT / 49 CFR hazmat training','Read lessons on U.S. DOT hazardous materials shipping rules under 49 CFR.'],
 ['/cdl-exams','cdl-exams','Free CDL Hazmat practice exams','Practice original CDL hazardous materials questions with feedback.'],
 ['/courses/air','air','IATA / ICAO air training','Explore dangerous goods air transportation training topics and responsibilities.'],
 ['/courses/sea','sea','IMDG maritime training','Explore packaged dangerous goods transportation by vessel.'],
 ['/courses/cdl-prep','cdl-prep','CDL Hazmat Endorsement Exam Preparation','View planned study topics for the CDL hazardous materials endorsement knowledge test.'],
 ['/courses/cdl-practice','cdl-practice','CDL Hazmat Endorsement Practice Exams','Practice for the hazmat endorsement knowledge test with original questions and answer explanations.'],
 ['/courses/forklift','forklift','Forklift Operator Safety Training — Online Theory','Study forklift safety theory, inspections and load stability. Practical training and workplace evaluation are also required.'],
 ['/employers','employers','Training for teams','Explore hazardous materials training options for employers.'],
 ['/accessibility','accessibility','Accessibility','Adjust reading and accessibility preferences.'],
 ['/contact','contact','Contact','Contact Hazmat Courses about training.']
];
const escape = value => value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
 .replace(/<title>[^<]*<\/title>/,'<title>'+escape(title)+' | Hazmat Courses</title>')
 .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(description)+'">'+(origin?'<link rel="canonical" href="'+escape(origin+path)+'">':''))
 .replace(/href="#([a-z-]+)"/g,(all,route)=>links.has(route)?'href="'+links.get(route)+'"':all)
 .replace(/(src="|url\()media\//g,'$1/media/')
 .replace('<body>','<body data-public-route="'+id+'">');
}

// Keep the legacy shell intact while providing canonical homepage navigation.
export function homepageDocument(shell,origin){
 const links=new Map(publicRoutes.map(([url,route])=>[route,url]));
 return shell.replace(/href="#([a-z-]+)"/g,(all,route)=>links.has(route)?'href="'+links.get(route)+'"':all)
 .replace(/(src="|url\()media\//g,'$1/media/')
 .replace(/<\/head>/,(origin?'<link rel="canonical" href="'+escape(origin+'/')+'">':'')+'</head>');
}

export const isolatedPublicIds=new Set(['cdl-exams','course-guide','contact','employers','accessibility','air','sea','cdl-prep','cdl-practice','forklift']);
export function isolatedPublicDocument(document,entry,origin){
 const [path,id,title,description]=entry;
 const links=new Map(publicRoutes.map(([url,route])=>[route,url]));
 links.set('home','/');
 return document
 .replace(/<title>[^<]*<\/title>/,'<title>'+escape(title)+' | Hazmat Courses</title>')
 .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(description)+'">'+(origin?'<link rel="canonical" href="'+escape(origin+path)+'">':''))
 .replace(/href="#([a-z-]+)"/g,(all,route)=>route==='app'?all:'href="'+(links.get(route)||'/#'+route)+'"')
 .replace(/(src="|url\()media\//g,'$1/media/')
 .replace('<body data-isolated-public','<body data-public-route="'+id+'" data-isolated-public');
}
