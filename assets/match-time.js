'use strict';
// Descriptive, saved-match timing only. No API requests, tracking or inferred play time.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.document)root.MatchTime=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 const WEEK=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 const hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00–'+String(i).padStart(2,'0')+':59');
 const UK=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'long',hour:'2-digit',hourCycle:'h23'});
 const numeric=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
 const fmt=(n,d=0)=>numeric(n)===null?'—':n.toLocaleString('en-GB',{maximumFractionDigits:d});
 const pct=n=>n===null?'—':fmt(n,1)+'%';
 function buckets(stamp,zone='UTC'){
  if(typeof stamp!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/i.test(stamp))return null;
  const d=new Date(stamp);if(!Number.isFinite(d.getTime()))return null;
  if(zone==='Europe/London'){
   const parts=Object.fromEntries(UK.formatToParts(d).map(p=>[p.type,p.value]));
   const day=WEEK.indexOf(parts.weekday),hour=Number(parts.hour);
   return day>=0&&Number.isInteger(hour)&&hour>=0&&hour<24?{day,hour}:null;
  }
  if(zone!=='UTC')return null;
  return{day:(d.getUTCDay()+6)%7,hour:d.getUTCHours()};
 }
 function personal(items,lab,{zone='UTC',group='day'}={}){
  const all=lab.rows(items),hourly=group==='hour';
  const labels=hourly?hours:WEEK,groups=labels.map(()=>[]);
  let undated=0;
  for(const match of all){
   const time=buckets(match.playedAt,zone);
   if(!time){undated++;continue;}
   groups[hourly?time.hour:time.day].push(match);
  }
  return{dated:all.length-undated,undated,rows:groups.map((items,index)=>({
   index,label:labels[index],...lab.summary(items)
  }))};
 }
 // Do not include the current partial date in weekday-normalized comparisons.
 // Sum distinct daily match counts; shared players remain separate observations.
 function clanWeekdays(days){
  const rows=WEEK.map((label,index)=>({label,index,dates:0,distinctMatches:0,playerMatches:0,
   kills:0,killsObserved:0,damage:0,damageObserved:0,knownPlacements:0,playerWins:0}));
  const complete=(Array.isArray(days)?days:[]).slice(0,-1);
  for(const d of complete){
   if(typeof d?.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.day))continue;
   const t=buckets(d.day+'T00:00:00Z');if(!t)continue;
   const r=rows[t.day];r.dates++;
   for(const key of ['distinctMatches','playerMatches','kills','killsObserved','damage','damageObserved','knownPlacements','playerWins'])
    r[key]+=numeric(d[key])??0;
  }
  return rows.map(r=>({...r,gamesPerDay:r.dates?r.distinctMatches/r.dates:null,
   killsPerGame:r.killsObserved?r.kills/r.killsObserved:null,
   damagePerGame:r.damageObserved?r.damage/r.damageObserved:null,
   winRate:r.knownPlacements?100*r.playerWins/r.knownPlacements:null}));
 }
 const metrics={count:'count',winRate:'ranked',killsPerMatch:'killsObserved',damagePerMatch:'damageObserved',avgPlace:'ranked'};
 function rank(rows,metric,min){
  const selected=Object.hasOwn(metrics,metric)?metric:'count';
  const observed=metrics[selected];
  return rows.filter(r=>r.count>=min&&r[observed]>=min&&numeric(r[selected])!==null)
   .slice().sort((a,b)=>(selected==='avgPlace'?a[selected]-b[selected]:b[selected]-a[selected])||b.count-a.count||a.index-b.index);
 }
 const $=id=>document.getElementById(id);
 let source=null,ready=false;
 function paint(){
  if(!source||!$('match-time-rows'))return;
  const {items,lab}=source,zone=$('match-time-zone').value,group=$('match-time-group').value;
  const metric=$('match-time-metric').value,min=Number($('match-time-min').value)||5;
  const result=personal(items,lab,{zone,group}),ranked=rank(result.rows,metric,min),best=ranked[0];
  const bestValue=best?(metric==='winRate'?pct(best[metric]):fmt(best[metric],2)):'';
  $('match-time-status').textContent=result.dated+' dated filtered matches · '+result.undated+
   ' missing/invalid timestamps excluded · '+(zone==='Europe/London'?'UK local time (GMT/BST)':'UTC')+
   '. '+(best?'Leading observed '+(group==='hour'?'hour: ':'weekday: ')+best.label+' ('+bestValue+
   ', '+best[metrics[metric]]+' recorded values).':'No time group meets the selected metric sample minimum.')+
   ' Descriptive only; map, mode and other search filters may affect results.';
  const eligible=new Set(ranked.map(r=>r.index));
  $('match-time-rows').innerHTML=result.rows.map(r=>'<tr><th scope="row">'+r.label+
   (best?.index===r.index?' ★':'')+'</th><td>'+r.count+'</td><td>'+
   (r.ranked?r.wins+' / '+r.ranked:'—')+'</td><td>'+pct(r.winRate)+'</td><td>'+
   fmt(r.killsPerMatch,2)+' ('+r.killsObserved+')</td><td>'+fmt(r.damagePerMatch,1)+' ('+
   r.damageObserved+')</td><td>'+fmt(r.avgPlace,2)+'</td><td>'+
   (eligible.has(r.index)?'Eligible':'Below minimum')+'</td></tr>').join('');
 }
 function render(items,lab){source={items,lab};paint();}
 function reset(){
  source=null;
  if($('match-time-rows'))$('match-time-rows').innerHTML='';
  if($('match-time-status'))$('match-time-status').textContent='Choose a saved player.';
 }
 function renderClan(days){
  if(!$('clan-weekday-rows'))return;
  $('clan-weekday-rows').innerHTML=clanWeekdays(days).map(r=>'<tr><th scope="row">'+r.label+
   '</th><td>'+r.dates+'</td><td>'+r.distinctMatches+'</td><td>'+fmt(r.gamesPerDay,2)+
   '</td><td>'+r.playerMatches+'</td><td>'+pct(r.winRate)+' ('+r.knownPlacements+
   ')</td><td>'+fmt(r.killsPerGame,2)+' ('+r.killsObserved+')</td><td>'+
   fmt(r.damagePerGame,1)+' ('+r.damageObserved+')</td></tr>').join('');
 }
 function init(){
  if(ready||!$('match-time-rows'))return;ready=true;
  for(const id of ['match-time-zone','match-time-group','match-time-metric','match-time-min'])
   $(id).addEventListener('change',paint);
 }
 return{buckets,personal,clanWeekdays,rank,render,reset,renderClan,init};
});
