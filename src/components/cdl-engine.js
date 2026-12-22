// Shared by the offline guest preview and bank validation tests.
function cdlEngine(random = Math.random) {
  const topics = {
    R:'Responsibilities', H:'Hazard identification', P:'Shipping papers',
    M:'Labels, marks and placards', B:'Packaging and bulk', L:'Loading and segregation',
    D:'Driving, parking and attendance', T:'Routes and rail crossings',
    E:'Emergency response and reporting', S:'Security', I:'Inspections and special operations'
  };
  function shuffle(values) {
    const copy = [...values];
    for (let i=copy.length-1; i>0; i--) {
      const j = Math.floor(random()*(i+1));
      [copy[i],copy[j]] = [copy[j],copy[i]];
    }
    return copy;
  }
  function select(pool, count, previous = []) {
    if (![5,10,15,35].includes(count) || pool.length<count) throw Error('Unavailable exam length');
    const recent = new Set(previous.map(q=>q.id));
    const candidates = pool.filter(q=>!recent.has(q.id));
    const remaining = shuffle(candidates.length>=count ? candidates : pool);
    const selected = [];
    const used = new Set();
    while (selected.length<count) {
      const index = remaining.findIndex(q=>!used.has(q.topic));
      if (index<0) { used.clear(); continue; }
      const [item] = remaining.splice(index,1);
      used.add(item.topic);
      const a = shuffle([item.correct,...item.alternatives]);
      selected.push({...item,topic:topics[item.topic],a,key:a.indexOf(item.correct)});
      if (used.size===Object.keys(topics).length) used.clear();
    }
    return selected;
  }
  function selectFinal(banks, previous = []) {
    const pools = [banks.easy,banks.medium,banks.difficult];
    if (pools.some(p=>!Array.isArray(p)||p.length<10)) throw Error('Final exam unavailable');
    const ids=pools.flat().map(q=>q.id);
    if(new Set(ids).size!==ids.length) throw Error('Duplicate question IDs');
    const recent=new Set(previous.map(q=>q.id));
    const concept=q=>q.concept||q.ref||q.id;
    // Match ten slots per difficulty to globally distinct concepts.
    const slots=pools.flatMap((pool,d)=>Array.from({length:10},()=>({d,pool})));
    function match(excludeRecent){
      const candidates=pools.map(pool=>shuffle(pool.filter(q=>!excludeRecent||!recent.has(q.id))));
      const owners=new Map(), chosen=[];
      function assign(i,seen){
        for(const q of candidates[slots[i].d]){
          const c=concept(q);
          if(seen.has(c))continue;
          seen.add(c);
          const owner=owners.get(c);
          if(owner===undefined||assign(owner,seen)){
            owners.set(c,i);chosen[i]=q;return true;
          }
        }
        return false;
      }
      for(const i of shuffle(slots.map((_,i)=>i)))if(!assign(i,new Set()))return null;
      return chosen;
    }
    const chosen=match(true)||match(false);
    if(!chosen)throw Error('Insufficient distinct exam concepts');
    return shuffle(chosen.map(item=>{
      const a=shuffle([item.correct,...item.alternatives]);
      return {...item,topic:topics[item.topic],a,key:a.indexOf(item.correct)};
    }));
  }
  function grade(bank, answers) {
    if (!bank.length || bank.some((q,i)=>!Number.isInteger(answers[i]) || !q.a[answers[i]]))
      throw Error('Answer every question before submitting.');
    const score = bank.filter((q,i)=>q.key===answers[i]).length;
    return {score,percent:Math.round(100*score/bank.length),passed:score*5>=bank.length*4};
  }
  return {topics,select,selectFinal,grade};
}
