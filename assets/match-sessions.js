'use strict';
// Descriptive statistics of loaded, distinct saved matches, never a complete play log.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.document)root.MatchSessions=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 const GAP_MINUTES=90,PAGE_SIZE=15;
 const metrics=[
  ['kills','Most kills',0],['damage','Highest damage',1],['headshots','Most headshots',0],
  ['assists','Most assists',0],['knocks','Most knocks',0],['revives','Most revives',0],
  ['longestKillMeters','Longest kill',1,' m'],['timeSurvivedSeconds','Longest survival',0,'time'],
  ['roadKills','Most road kills',0],['vehicleDestroys','Vehicles destroyed',0]
 ];
 const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e10?v:null;
 const stamp=m=>typeof m?.playedAt==='string'?Date.parse(m.playedAt):NaN;
 const date=v=>Number.isFinite(v)?new Date(v).toISOString().slice(0,16).replace('T',' ')+' UTC':'Unknown date';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 function analyse(items,lab){
  const all=lab.rows(items),dated=all.filter(m=>Number.isFinite(stamp(m)))
    .sort((a,b)=>stamp(a)-stamp(b)||a.id.localeCompare(b.id));
  const groups=[];
  for(const m of dated){
   const last=groups[groups.length-1],time=stamp(m);
   if(!last||time-last.end>GAP_MINUTES*60000)
    groups.push({start:time,end:time,records:[m]});
   else{last.end=time;last.records.push(m);}
  }
  let longestWin=0,longestTop10=0,known=0;
  const sessions=groups.map(g=>{
   const s=lab.summary(g.records);let win=0,top=0,bestWin=0,bestTop=0;
   for(const m of g.records){
    const place=number(m.placement);
    const valid=Number.isInteger(place)&&place>=1;
    if(valid)known++;
    win=valid&&place===1?win+1:0;
    top=valid&&place<=10?top+1:0;
    bestWin=Math.max(bestWin,win);bestTop=Math.max(bestTop,top);
   }
   longestWin=Math.max(longestWin,bestWin);longestTop10=Math.max(longestTop10,bestTop);
   return{start:g.start,end:g.end,games:s.count,placed:s.ranked,
     wins:s.wins,kills:s.kills,killsObserved:s.killsObserved,damage:s.damage,
     damageObserved:s.damageObserved,damagePerMatch:s.damagePerMatch,
     winStreak:s.ranked?bestWin:null,top10Streak:s.ranked?bestTop:null};
  }).reverse();
  return{sessions,dated:dated.length,undated:all.length-dated.length,
    longestWin:known?longestWin:null,longestTop10:known?longestTop10:null};
 }
 function personalBests(items,lab){
  const all=lab.rows(items);
  return metrics.map(([key,label,digits,unit])=>{
   const observed=all.filter(m=>number(m[key])!==null);
   observed.sort((a,b)=>b[key]-a[key]||(Number.isFinite(stamp(b))?stamp(b):-Infinity)-
     (Number.isFinite(stamp(a))?stamp(a):-Infinity)||a.id.localeCompare(b.id));
   const match=observed[0]||null;
   return{key,label,digits,unit,observed:observed.length,match,value:match?match[key]:null};
  });
 }
 function variation(items,key,lab){
  const values=lab.rows(items).map(m=>number(m[key])).filter(v=>v!==null);
  if(values.length<5)return{observed:values.length,mean:null,sd:null};
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  return{observed:values.length,mean,sd:Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/values.length)};
 }
 const $=id=>document.getElementById(id);
 let state=null,page=0,ready=false;
 function paintSessions(){
  if(!state||!$('match-session-rows'))return;
  const {result,lab}=state,sort=$('match-session-sort').value;
  const ordered=[...result.sessions];
  if(['games','wins','damage','kills'].includes(sort))ordered.sort((a,b)=>
   (b[sort]??-1)-(a[sort]??-1)||b.start-a.start);
  const pages=Math.max(1,Math.ceil(ordered.length/PAGE_SIZE));
  page=Math.min(Math.max(0,page),pages-1);
  const visible=ordered.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
  $('match-session-rows').innerHTML=visible.map(s=>'<tr><td>'+esc(date(s.start))+
   '<small class="muted"> → '+esc(date(s.end))+'</small></td><td>'+s.games+'</td><td>'+
   (s.placed?s.wins+' / '+s.placed:'—')+'</td><td>'+esc(lab.fmt(s.kills))+
   ' ('+s.killsObserved+' observed)</td><td>'+esc(lab.fmt(s.damage,1))+
   ' ('+s.damageObserved+' observed)</td><td>'+esc(lab.fmt(s.damagePerMatch,1))+
   '</td><td>'+esc(lab.fmt(s.winStreak))+'</td></tr>').join('')||
   '<tr><td colspan="7">No dated saved matches available.</td></tr>';
  $('match-session-page').textContent=ordered.length?
    (page*PAGE_SIZE+1)+'–'+(page*PAGE_SIZE+visible.length)+' of '+ordered.length+' observed sessions':
    'No sessions available.';
  $('match-session-prev').disabled=page===0;
  $('match-session-next').disabled=page>=pages-1;
 }
 function render(all,filtered,lab){
  if(!$('match-session-rows'))return;
  const result=analyse(all,lab);
  state={result,lab};page=0;
  $('match-session-status').textContent=result.dated+' dated matches · '+result.undated+
   ' undated excluded · '+result.sessions.length+' observed sessions. Longest recorded win run: '+
   lab.fmt(result.longestWin)+' · Top-10 run: '+lab.fmt(result.longestTop10)+
   '. These runs are among saved games only, within a session, across modes.';
  paintSessions();
  $('match-best-rows').innerHTML=personalBests(filtered,lab).map(r=>{
   const m=r.match,v=r.unit==='time'?lab.duration(r.value):
     lab.fmt(r.value,r.digits)+(r.value!==null&&r.unit?r.unit:'');
   const map=m?(window.PubgReference?.mapName?.(m.map)||m.map||'Unknown map'):'—';
   return '<tr><th scope="row">'+esc(r.label)+'</th><td>'+esc(v)+'</td><td>'+r.observed+
    ' / '+lab.rows(filtered).length+'</td><td>'+esc(m?date(stamp(m)):'—')+'</td><td>'+
    esc(map)+'</td><td>'+(m&&/^[a-f0-9-]{36}$/i.test(m.id)?
      '<button class="secondary" type="button" data-best-match="'+esc(m.id)+'">View lobby</button>':'—')+
    '</td></tr>';
  }).join('');
  const kills=variation(filtered,'kills',lab),damage=variation(filtered,'damage',lab);
  $('match-variation').textContent='Match-to-match spread (standard deviation; not a skill rating): kills '+
   lab.fmt(kills.sd,2)+' ('+kills.observed+' observed), damage '+lab.fmt(damage.sd,1)+
   ' ('+damage.observed+' observed). At least five observed values per metric are required.';
 }
 function reset(){
  state=null;page=0;
  for(const id of ['match-session-rows','match-best-rows'])if($(id))$(id).innerHTML='';
  if($('match-session-status'))$('match-session-status').textContent='Choose a saved player.';
  if($('match-session-page'))$('match-session-page').textContent='No sessions available.';
  if($('match-variation'))$('match-variation').textContent='';
  for(const id of ['match-session-prev','match-session-next'])if($(id))$(id).disabled=true;
 }
 function init(){
  if(ready||!$('match-session-rows'))return;
  ready=true;
  $('match-session-sort').addEventListener('change',()=>{page=0;paintSessions();});
  $('match-session-prev').addEventListener('click',()=>{page--;paintSessions();});
  $('match-session-next').addEventListener('click',()=>{page++;paintSessions();});
  $('match-best-rows').addEventListener('click',e=>{
   const id=e.target.closest?.('[data-best-match]')?.dataset.bestMatch;
   const select=$('lobby-match');
   if(!id||!select||![...select.options].some(o=>o.value===id))return;
   select.value=id;select.dispatchEvent(new Event('change'));
   $('lobby-panel')?.scrollIntoView({behavior:'smooth',block:'start'});
  });
 }
 return{analyse,personalBests,variation,render,reset,init,GAP_MINUTES};
});
