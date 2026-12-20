'use strict';
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.document)root.HeadToHead=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const num=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
 const fmt=(n,d=0)=>num(n)===null?'—':n.toLocaleString('en-GB',{maximumFractionDigits:d});
 const relationLabel=r=>({together:'Same team',against:'Different teams',unknown:'Unknown team'})[r]||'Unknown team';
 function filter(rows,relation,map,mode){
  return (Array.isArray(rows)?rows:[]).filter(r=>(!relation||r.relation===relation)&&(!map||r.map===map)&&(!mode||r.mode===mode));
 }
 function summary(rows){
  return ['kills','damage','placement','assists','knocks'].map(key=>{
   const paired=rows.filter(r=>num(r.left?.[key])!==null&&num(r.right?.[key])!==null);
   const left=paired.length?paired.reduce((n,r)=>n+r.left[key],0)/paired.length:null;
   const right=paired.length?paired.reduce((n,r)=>n+r.right[key],0)/paired.length:null;
   const lower=key==='placement';let leftBetter=0,rightBetter=0,ties=0;
   for(const r of paired){const a=r.left[key],b=r.right[key];if(a===b)ties++;else if(lower?a<b:a>b)leftBetter++;else rightBetter++;}
   return{key,observed:paired.length,left,right,leftBetter,rightBetter,ties};
  });
 }
 let pair=null,result=null,generation=0,ready=false;
 function setPlayers(a,b){
  if(!$('h2h-load'))return;
  const next=a&&b?{a:{name:a.name,platform:a.platform},b:{name:b.name,platform:b.platform}}:null;
  if(JSON.stringify(next)===JSON.stringify(pair))return;
  pair=next;clear();
 }
 function clear(){
  generation++;result=null;
  if(!$('h2h-load'))return;
  $('h2h-load').disabled=!pair||JSON.stringify(pair.a)===JSON.stringify(pair.b);
  if($('h2h-export'))$('h2h-export').disabled=true;
  $('h2h-status').textContent=pair?'Choose Read shared history for '+pair.a.name+' vs '+pair.b.name+'.':'Select two different saved players.';
  $('h2h-summary').innerHTML='';$('h2h-rows').innerHTML='';
  for(const id of ['h2h-map','h2h-mode'])$(id).innerHTML='<option value="">All</option>';
  $('h2h-relation').value='';
 }
 function options(id,key){
  const values=[...new Set(result.matches.map(m=>m[key]))].sort(),s=$(id);
  s.innerHTML='<option value="">All</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(key==='map'?(window.PubgReference?.mapName?.(v)||v):v)+'</option>').join('');
 }
 function filters(){return{relation:$('h2h-relation').value,map:$('h2h-map').value,mode:$('h2h-mode').value};}
 function selectedRows(){const f=filters();return result?filter(result.matches,f.relation,f.map,f.mode):[];}
 function paint(){
  if(!result)return;
  const rows=selectedRows();
  if($('h2h-export'))$('h2h-export').disabled=!rows.length;
  $('h2h-summary').innerHTML=summary(rows).map(s=>'<tr><th scope="row">'+esc(s.key==='placement'?'Average placement':s.key==='damage'?'Average damage':'Average '+s.key)+'</th><td>'+fmt(s.left,2)+'</td><td>'+fmt(s.right,2)+'</td><td>'+s.observed+' / '+rows.length+'</td><td>'+s.leftBetter+' / '+s.rightBetter+' / '+s.ties+'</td></tr>').join('');
  $('h2h-rows').innerHTML=rows.map(r=>'<tr><td>'+esc(r.playedAt.slice(0,16).replace('T',' '))+'</td><td>'+esc(window.PubgReference?.mapName?.(r.map)||r.map)+'</td><td>'+esc(r.mode)+'</td><td>'+relationLabel(r.relation)+'</td><td>'+fmt(r.left.kills)+' / '+fmt(r.right.kills)+'</td><td>'+fmt(r.left.damage,1)+' / '+fmt(r.right.damage,1)+'</td><td>'+fmt(r.left.placement)+' / '+fmt(r.right.placement)+'</td></tr>').join('')||'<tr><td colspan="7">No verified shared lobbies match these filters.</td></tr>';
  $('h2h-status').textContent=rows.length+' of '+result.matches.length+' verified shared lobbies shown · '+result.sharedReferences+' shared references from '+result.leftReferences+' / '+result.rightReferences+' scanned player records · '+result.lobbiesFound+' / '+result.lobbiesChecked+' lobbies found'+(result.referencesTruncated?' · Reference cap reached':'')+'.';
 }
 async function load(){
  if(!pair||$('h2h-load').disabled)return;
  const token=++generation,p=pair,days=$('h2h-days').value;
  result=null;$('h2h-summary').innerHTML='';$('h2h-rows').innerHTML='';
  if($('h2h-export'))$('h2h-export').disabled=true;
  $('h2h-load').disabled=true;$('h2h-status').textContent='Reading saved shared match history…';
  try{
   const q=new URLSearchParams({route:'head-to-head',name:p.a.name,platform:p.a.platform,other:p.b.name,otherPlatform:p.b.platform,days});
   const response=await fetch('/api/public-matches?'+q,{cache:'no-store',headers:{Accept:'application/json'}});
   if(!response.ok)throw Error('History unavailable');
   const body=await response.json();if(token!==generation)return;
   const same=(x,y)=>x?.name?.toLowerCase()===y.name.toLowerCase()&&x?.platform===y.platform;
   if(body.kind!=='head-to-head'||body.schemaVersion!==1||!Array.isArray(body.matches)||body.matches.length>50||!same(body.left,p.a)||!same(body.right,p.b)||body.days!==Number(days))throw Error('Unexpected history');
   result=body;options('h2h-map','map');options('h2h-mode','mode');paint();
  }catch(e){if(token===generation)$('h2h-status').textContent='Saved head-to-head history unavailable. Try again.';}
  finally{if(token===generation)$('h2h-load').disabled=false;}
 }
 function init(){
  if(ready||!$('h2h-load'))return;ready=true;
  $('h2h-load').addEventListener('click',load);
  $('h2h-export')?.addEventListener('click',()=>{
   const rows=selectedRows();if(!result||!rows.length||!window.StatsExport)return;
   window.StatsExport.download('pubg-shared-match-history.csv',window.StatsExport.headToHead(result,rows,filters()));
  });
  $('h2h-days').addEventListener('change',clear);
  for(const id of ['h2h-relation','h2h-map','h2h-mode'])$(id).addEventListener('change',paint);
 }
 return{setPlayers,init,filter,summary};
});
