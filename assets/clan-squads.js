'use strict';
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.document)root.ClanSquads=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const num=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
 const fmt=(n,d=0)=>num(n)===null?'—':n.toLocaleString('en-GB',{maximumFractionDigits:d});
 const fields=['games','knownPlacements','wins','placementTotal','killsObserved','kills','damageObserved','damage'];
 const mapName=v=>typeof window!=='undefined'?(window.PubgReference?.mapName?.(v)||v):v;
 function mergeRows(oldRows,newRows){
  const groups=new Map();
  for(const r of [...oldRows,...newRows]){
   if(!Array.isArray(r?.members)||r.members.length<2||r.members.length>4||
    r.members.some(m=>typeof m?.name!=='string'||!['xbox','psn'].includes(m.platform))||
    typeof r.map!=='string'||typeof r.mode!=='string'||fields.some(f=>num(r[f])===null)||
    r.knownPlacements>r.games||r.wins>r.knownPlacements||r.killsObserved>r.games||r.damageObserved>r.games)continue;
   const key=JSON.stringify([r.members,r.map,r.mode]);
   if(!groups.has(key)){groups.set(key,{...r});continue;}
   const g=groups.get(key);
   for(const f of fields)g[f]+=r[f];
   if(r.latest>g.latest)g.latest=r.latest;
  }
  return [...groups.values()];
 }
 function rankings(rows,{size=2,map='',mode='',search='',min=3,sort='games'}={}){
  const grouped=new Map(),needle=String(search).trim().toLowerCase();
  for(const r of rows){
   if(r.members.some(m=>globalThis.ClanEligible?.(m)===false)||r.members.length!==Number(size)||map&&r.map!==map||mode&&r.mode!==mode||
    needle&&!r.members.some(m=>m.name.toLowerCase().includes(needle)))continue;
   const key=JSON.stringify(r.members);
   if(!grouped.has(key)){grouped.set(key,{...r});continue;}
   const g=grouped.get(key);for(const f of fields)g[f]+=r[f];
   if(r.latest>g.latest)g.latest=r.latest;
  }
  const field=['games','winRate','killsPerGame','damagePerGame','averagePlacement'].includes(sort)?sort:'games';
  return [...grouped.values()].filter(r=>r.games>=min).map(r=>({...r,
   winRate:r.knownPlacements?100*r.wins/r.knownPlacements:null,
   averagePlacement:r.knownPlacements?r.placementTotal/r.knownPlacements:null,
   killsPerGame:r.killsObserved?r.kills/r.killsObserved:null,
   damagePerGame:r.damageObserved?r.damage/r.damageObserved:null
  })).sort((a,b)=>{
   const x=a[field],y=b[field];if(x===null)return y===null?0:1;if(y===null)return -1;
   return (field==='averagePlacement'?x-y:y-x)||b.games-a.games||JSON.stringify(a.members).localeCompare(JSON.stringify(b.members));
  });
 }
 let data=null,generation=0,loading=false,ready=false;
 function reset(){
  generation++;data=null;loading=false;
  $('clan-squad-older').disabled=true;$('clan-squad-load').disabled=false;
  if($('clan-squad-export'))$('clan-squad-export').disabled=true;
  $('clan-squad-status').textContent='Read saved clan squads to begin.';
  $('clan-squad-rows').innerHTML='';
  for(const id of ['clan-squad-map','clan-squad-mode'])$(id).innerHTML='<option value="">All</option>';
 }
 function choices(){
  for(const [id,key] of [['clan-squad-map','map'],['clan-squad-mode','mode']]){
   const s=$(id),old=s.value,values=[...new Set(data.rows.map(r=>r[key]))].sort();
   s.innerHTML='<option value="">All</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(key==='map'?mapName(v):v)+'</option>').join('');
   if(values.includes(old))s.value=old;
  }
 }
 function filters(){return{size:Number($('clan-squad-size').value),map:$('clan-squad-map').value,
   mode:$('clan-squad-mode').value,search:$('clan-squad-search').value,
   min:Number($('clan-squad-min').value)||3,sort:$('clan-squad-sort').value};}
 function render(){
  if(!data)return;
  const rows=rankings(data.rows,filters());
  if($('clan-squad-export'))$('clan-squad-export').disabled=!rows.length;
  $('clan-squad-status').textContent=data.lobbiesScanned+' saved lobbies scanned · '+data.lobbiesWithGroups+
   ' contained verified clan combinations · '+data.verifiedMembers+' matched clan accounts · '+rows.length+
   ' combinations match the filters · window ending '+data.asOf.slice(0,16).replace('T',' ')+' UTC'+(data.nextCursor?' · More archived lobbies available.':' · No further archive page reported.');
  $('clan-squad-rows').innerHTML=rows.slice(0,100).map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+
   r.members.map(m=>esc(m.name)+' <small>('+ (m.platform==='xbox'?'Xbox':'PSN')+')</small>').join('<br>')+
   '</td><td>'+r.games+'</td><td>'+fmt(r.knownPlacements?r.wins:null)+' / '+r.knownPlacements+
   '</td><td>'+fmt(r.winRate,1)+(r.winRate===null?'':'%')+'</td><td>'+fmt(r.averagePlacement,2)+
   '</td><td>'+fmt(r.killsPerGame,2)+' ('+r.killsObserved+')</td><td>'+fmt(r.damagePerGame,1)+' ('+r.damageObserved+')</td></tr>').join('')||
   '<tr><td colspan="8">No qualifying combinations in the loaded lobbies. Lower minimum games or load older lobbies.</td></tr>';
  if(rows.length>100)$('clan-squad-status').textContent+=' Showing first 100 ranked combinations.';
 }
 async function load(older=false){
  if(loading||older&&!data?.nextCursor)return;
  if(!older)reset();
  const token=++generation,days=Number($('clan-squad-days').value),start=older?data.nextCursor:null;
  loading=true;$('clan-squad-load').disabled=true;$('clan-squad-older').disabled=true;
  $('clan-squad-status').textContent='Reading saved official match rosters…';
  try{
   const q=new URLSearchParams({route:'clan-squads',days:String(days)});
   if(start){q.set('before',start.before);q.set('beforeId',start.beforeId);q.set('asOf',data.asOf);}
   const response=await fetch('/api/public-matches?'+q,{cache:'no-store',headers:{Accept:'application/json'}});
   if(!response.ok)throw Error('Archive unavailable');
   const p=await response.json();if(token!==generation)return;
   if(p.kind!=='clan-squads'||p.schemaVersion!==1||p.days!==days||!Array.isArray(p.rows)||
    typeof p.asOf!=='string'||typeof p.rosterVersion!=='string'||!Number.isInteger(p.lobbiesScanned)||p.lobbiesScanned<0||p.lobbiesScanned>50||
    start&&p.nextCursor?.before===start.before&&p.nextCursor?.beforeId===start.beforeId)throw Error('Invalid archive page');
   // Fixed date window and identity-set fingerprint prevent mixed-roster results.
   if(older&&(data.rosterVersion!==p.rosterVersion||data.asOf!==p.asOf))throw Error('Roster or window changed; reload first');
   data={...p,rows:mergeRows(older?data.rows:[],p.rows),
    lobbiesScanned:(older?data.lobbiesScanned:0)+p.lobbiesScanned,
    lobbiesWithGroups:(older?data.lobbiesWithGroups:0)+p.lobbiesWithGroups};
   choices();render();
  }catch(e){if(token===generation)$('clan-squad-status').textContent='Saved squad page unavailable. Existing results retained; try again or reload.';}
  finally{if(token===generation){loading=false;$('clan-squad-load').disabled=false;$('clan-squad-older').disabled=!data?.nextCursor;}}
 }
 function init(){
  if(ready||!$('clan-squad-load'))return;ready=true;
  $('clan-squad-load').addEventListener('click',()=>load(false));
  $('clan-squad-export')?.addEventListener('click',()=>{
   if(!data||!window.StatsExport)return;
   const settings=filters(),rows=rankings(data.rows,settings);
   if(rows.length)window.StatsExport.download('pubg-clan-squad-combinations.csv',window.StatsExport.squads(data,rows,settings));
  });
  $('clan-squad-older').addEventListener('click',()=>load(true));
  $('clan-squad-days').addEventListener('change',reset);
  for(const id of ['clan-squad-size','clan-squad-map','clan-squad-mode','clan-squad-min','clan-squad-sort','clan-squad-search'])
   $(id).addEventListener(id.endsWith('search')?'input':'change',render);
 }
 return{mergeRows,rankings,init};
});
