'use strict';
// Explicit public-field exports from already loaded data. No network requests.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.document)root.StatsExport=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 const str=v=>typeof v==='string'?v:'';
 const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
 const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():'';
 const dateMs=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=8640000000000000?new Date(v).toISOString():'';
 function cell(v){
  // Text beginning with spreadsheet formula markers (including hidden leading
  // whitespace/control characters) must stay text. Preserve genuine numbers.
  let s=typeof v==='number'?(Number.isFinite(v)?String(v):''):typeof v==='boolean'?String(v):str(v);
  if(typeof v==='string'&&/^[\s\u0000-\u001f\u007f]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
 }
 function csv(headers,rows){
  return [headers,...rows].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
 }
 const FILTERS=['map','mode','outcome','order','teammate','from','to','minKills','minDamage'];
 const ownFields=['durationSeconds','placement','kills','damage','assists','knocks','headshots','revives','heals','boosts',
  'longestKillMeters','walkMeters','driveMeters','swimMeters','timeSurvivedSeconds','killPlace','killStreaks','roadKills','teamKills','vehicleDestroys','weaponsAcquired'];
 function playerReport(kind,{source,all,filtered,filters,lab,sessions,timing,timeOptions={}}){
  const loaded=lab.rows(all),selected=lab.rows(filtered);
  const sessionScope=kind==='sessions',scope=sessionScope?loaded:selected;
  const common=['player','platform','source','loadedMatches','includedMatches','moreArchivePages','scope',
   ...FILTERS.map(k=>'filter_'+k)];
  const meta=[str(source?.name),str(source?.platform),str(source?.source),loaded.length,scope.length,
   Boolean(source?.nextCursor),sessionScope?'all loaded matches (ignores search filters)':'filtered loaded matches',
   ...FILTERS.map(k=>sessionScope?'':str(filters?.[k]))];
  let headers,rows;
  if(kind==='matches'){
   headers=['playedAtUTC','mapId','mode','savedAtUTC','archived',...ownFields,'deathType','visibleTeammateNames'];
   rows=selected.map(m=>[iso(m.playedAt),str(m.map),str(m.mode),iso(m.savedAt),m.archived===true,
    ...ownFields.map(k=>num(m[k])),str(m.deathType),
    (Array.isArray(m.squad)?m.squad:[]).filter(p=>p&&p.isSelf!==true&&typeof p.name==='string').map(p=>p.name).join(' | ')]);
  }else if(kind==='sessions'){
   const r=sessions.analyse(loaded,lab);
   headers=['gapMinutes','datedMatches','undatedExcluded','firstStartUTC','lastStartUTC','games','knownPlacements','wins','killsObserved','kills','damageObserved','damage','damagePerGame','winRun','top10Run'];
   rows=r.sessions.map(s=>[sessions.GAP_MINUTES,r.dated,r.undated,dateMs(s.start),dateMs(s.end),s.games,s.placed,s.placed?s.wins:null,
    s.killsObserved,s.kills,s.damageObserved,s.damage,s.damagePerMatch,s.winStreak,s.top10Streak]);
  }else if(kind==='bests'){
   headers=['metric','value','observedMatches','matchStartUTC','mapId','mode'];
   rows=sessions.personalBests(selected,lab).map(r=>[r.key,r.value,r.observed,iso(r.match?.playedAt),str(r.match?.map),str(r.match?.mode)]);
  }else if(kind==='timing'){
   const {zone='UTC',group='day',metric='count',min=5}=timeOptions;
   const r=timing.personal(selected,lab,{zone,group});
   const ranked=timing.rank(r.rows,metric,min),eligible=new Set(ranked.map(x=>x.index));
   headers=['timeZone','groupBy','highlightMetric','minimumObservations','datedMatches','undatedExcluded','timeGroup','games',
    'knownPlacements','wins','winRatePct','killsObserved','killsPerGame','damageObserved','damagePerGame','avgPlacement','eligible','leadingGroup'];
   rows=r.rows.map(s=>[zone,group,metric,min,r.dated,r.undated,s.label,s.count,s.ranked,s.ranked?s.wins:null,s.winRate,
    s.killsObserved,s.killsPerMatch,s.damageObserved,s.damagePerMatch,s.avgPlace,eligible.has(s.index),ranked[0]?.index===s.index]);
  }else throw Error('Unknown player export');
  return csv([...common,...headers],rows.map(r=>[...meta,...r]));
 }
 function headToHead(result,rows,filters={}){
  const fields=['kills','damage','placement','assists','knocks'];
  const headers=['playerOne','platformOne','playerTwo','platformTwo','periodDays','referencesOne','referencesTwo',
   'referencesTruncated','sharedReferences','lobbiesChecked','lobbiesFound','verifiedLobbies','filteredLobbies',
   'filterRelationship','filterMap','filterMode','playedAtUTC','mapId','mode','relationship',
   ...fields.flatMap(k=>['one_'+k,'two_'+k])];
  const meta=[str(result.left?.name),str(result.left?.platform),str(result.right?.name),str(result.right?.platform),
   num(result.days),num(result.leftReferences),num(result.rightReferences),Boolean(result.referencesTruncated),
   num(result.sharedReferences),num(result.lobbiesChecked),num(result.lobbiesFound),result.matches.length,rows.length,
   str(filters.relation),str(filters.map),str(filters.mode)];
  return csv(headers,rows.map(r=>[...meta,iso(r.playedAt),str(r.map),str(r.mode),str(r.relation),
   ...fields.flatMap(k=>[num(r.left?.[k]),num(r.right?.[k])])]));
 }
 function squads(data,rows,filters={}){
  const headers=['periodDays','windowEndUTC','verifiedMembers','lobbiesScanned','lobbiesWithGroups','moreArchivePages','filteredCombinations',
   'filterSize','filterMap','filterMode','filterMember','minimumGames','sort','rank',
   ...Array.from({length:4},(_,i)=>['member'+(i+1),'platform'+(i+1)]).flat(),
   'games','knownPlacements','wins','winRatePct','avgPlacement','killsObserved','combinedKills','killsPerGame',
   'damageObserved','combinedDamage','damagePerGame','latestUTC'];
  const meta=[num(data.days),iso(data.asOf),num(data.verifiedMembers),num(data.lobbiesScanned),num(data.lobbiesWithGroups),
   Boolean(data.nextCursor),rows.length,num(filters.size),str(filters.map),str(filters.mode),str(filters.search),num(filters.min),str(filters.sort)];
  return csv(headers,rows.map((r,i)=>[...meta,i+1,
   ...Array.from({length:4},(_,k)=>[str(r.members[k]?.name),str(r.members[k]?.platform)]).flat(),
   r.games,r.knownPlacements,r.knownPlacements?r.wins:null,r.winRate,r.averagePlacement,
   r.killsObserved,r.killsObserved?r.kills:null,r.killsPerGame,r.damageObserved,r.damageObserved?r.damage:null,r.damagePerGame,iso(r.latest)]));
 }
 function download(name,content){
  // UTF-8 BOM helps Excel read international gamertags. Revoke on a later
  // task rather than while the browser is initiating the user-click download.
  const blob=new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.appendChild(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 }
 return{cell,csv,playerReport,headToHead,squads,download};
});
