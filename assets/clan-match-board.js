'use strict';
// Read-only clan match archive rankings. A game shared by two clan members
// counts twice in player observations, once in the unique match count.
// Only server-aggregated, service-role-sanitized numbers reach this script.
(function(root,factory){
  const mod=factory();
  if(typeof module==='object'&&module.exports)module.exports=mod;
  if(root&&root.document)root.ClanMatchBoard=mod;
})(typeof window!=='undefined'?window:globalThis,function(){
  const $=id=>document.getElementById(id);
  // Display-only translation. Keep source map IDs unchanged for API filtering.
  const displayMap=value=>{
    const dictionary=typeof window!=='undefined'?window.PubgReference:null;
    return dictionary?.mapName?dictionary.mapName(value):value;
  };
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[c]);
  const integer=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
  const fmt=(n,d=0)=>integer(n)===null?'—':n.toLocaleString('en-GB',{maximumFractionDigits:d});
  const pct=n=>integer(n)===null?'—':fmt(n,1)+'%';
  const duration=n=>integer(n)===null?'—':
    Math.floor(n/60)+'m '+String(Math.floor(n%60)).padStart(2,'0')+'s';
  const fields=['games','placed','wins','top10','killsObserved','kills',
    'damageObserved','damage','assistsObserved','assists',
    'knocksObserved','knocks','survivalObserved','survivalSeconds','placementTotal'];
  function aggregate(rows,{map='',mode=''}={}){
    const grouped=new Map();
    for(const r of Array.isArray(rows)?rows:[]){
      if(!r||map&&r.map!==map||mode&&r.mode!==mode||
        !['xbox','psn'].includes(r.platform)||!r.name)continue;
      const key=r.platform+':'+r.name.toLowerCase();
      if(!grouped.has(key)){
        const item={key,name:r.name,platform:r.platform,latest:null};
        for(const f of fields)item[f]=0;
        grouped.set(key,item);
      }
      const item=grouped.get(key);
      for(const f of fields)item[f]+=integer(r[f])??0;
      if(typeof r.latest==='string'&&(!item.latest||r.latest>item.latest))
        item.latest=r.latest;
    }
    return [...grouped.values()].map(r=>({
      ...r,winRate:r.placed?100*r.wins/r.placed:null,
      top10Rate:r.placed?100*r.top10/r.placed:null,
      killsPerGame:r.killsObserved?r.kills/r.killsObserved:null,
      damagePerGame:r.damageObserved?r.damage/r.damageObserved:null,
      averageSurvival:r.survivalObserved?r.survivalSeconds/r.survivalObserved:null,
      averagePlacement:r.placed?r.placementTotal/r.placed:null,
      assistsPerGame:r.assistsObserved?r.assists/r.assistsObserved:null,
      knocksPerGame:r.knocksObserved?r.knocks/r.knocksObserved:null,
      observedKills:r.killsObserved?r.kills:null,
      observedDamage:r.damageObserved?r.damage:null,
      observedWins:r.placed?r.wins:null
    }));
  }
  const rankingFields=Object.freeze({
    games:'games',wins:'placed',winRate:'placed',top10Rate:'placed',
    killsPerGame:'killsObserved',damagePerGame:'damageObserved',averageSurvival:'survivalObserved',
    latest:'games',averagePlacement:'placed',assistsPerGame:'assistsObserved',
    knocksPerGame:'knocksObserved',observedKills:'killsObserved',observedDamage:'damageObserved'
  });
  function metricValue(row,field){
    if(field==='latest')return typeof row.latest==='string'&&Number.isFinite(Date.parse(row.latest))?Date.parse(row.latest):null;
    return integer(field==='wins'?row.observedWins:row[field]);
  }
  function observedFor(row,sort){
    const field=Object.hasOwn(rankingFields,sort)?rankingFields[sort]:'killsObserved';
    return integer(row[field])??0;
  }
  function orderRows(rows,sort='killsPerGame'){
    const field=Object.hasOwn(rankingFields,sort)?sort:'killsPerGame';
    return [...rows].sort((a,b)=>{
      const x=metricValue(a,field),y=metricValue(b,field);
      if(x===null)return y===null?a.name.localeCompare(b.name)||a.platform.localeCompare(b.platform):1;
      if(y===null)return -1;
      return (field==='averagePlacement'?x-y:y-x)||b.games-a.games||a.name.localeCompare(b.name)||a.platform.localeCompare(b.platform);
    });
  }
  function threshold(value){
    if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()==='')return null;
    const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;
  }
  function selectRows(rows,{platform='',min=3,search='',sort='killsPerGame',
    minKills='',minDamage='',minWinRate='',minCoverage=0}={}){
    const needle=String(search||'').trim().toLowerCase();
    const minimum=Math.max(1,threshold(min)??3),coverage=Math.min(100,threshold(minCoverage)??0);
    const requirements=[['killsPerGame',threshold(minKills)],['damagePerGame',threshold(minDamage)],['winRate',threshold(minWinRate)]];
    return orderRows(rows.filter(r=>globalThis.ClanEligible?.(r)!==false&&r.games>=minimum&&(!platform||r.platform===platform)&&
      (!needle||r.name.toLowerCase().includes(needle))&&
      requirements.every(([key,n])=>n===null||(integer(r[key])!==null&&r[key]>=n))&&
      (!coverage||observedFor(r,sort)*100>=coverage*r.games)&&
      (!coverage||metricValue(r,Object.hasOwn(rankingFields,sort)?sort:'killsPerGame')!==null)),sort);
  }
  function listMaps(rows,mode=''){
    const totals=new Map();
    for(const r of Array.isArray(rows)?rows:[]){
      if(mode&&r.mode!==mode)continue;
      totals.set(r.map,(totals.get(r.map)||0)+(integer(r.games)||0));
    }
    return [...totals].map(([name,count])=>({name,count}))
      .sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  }
  function csvCell(v){
    let text=String(v??'');
    if(/^\s*[=+\-@\t\r]/.test(text))text="'"+text;
    return '"'+text.replace(/"/g,'""')+'"';
  }
  function exportCsv(rows,days,map,mode,filters={}){
    const headers=['periodDays','mapFilter','modeFilter','name','platform',
      'observedGames','knownFinishes','wins','winRatePct','top10RatePct',
      'killsObserved','kills','killsPerObservedMatch','damageObserved',
      'damage','damagePerObservedMatch','survivalObserved',
      'avgSurvivalSeconds','averagePlacement','assistsObserved','assists','assistsPerObservedMatch',
      'knocksObserved','knocks','knocksPerObservedMatch','rankingMetric','rankingMetricObserved',
      'platformFilter','nameFilter','minimumGames','minimumKillsPerGame','minimumDamagePerGame',
      'minimumWinRatePct','minimumRankingCoveragePct'];
    const cells=r=>[days,displayMap(map||'All maps'),mode||'All modes',r.name,r.platform,
      r.games,r.placed,r.observedWins,r.winRate,r.top10Rate,r.killsObserved,r.observedKills,
      r.killsPerGame,r.damageObserved,r.observedDamage,r.damagePerGame,
      r.survivalObserved,r.averageSurvival,r.averagePlacement,r.assistsObserved,
      r.assistsObserved?r.assists:null,r.assistsPerGame,r.knocksObserved,r.knocksObserved?r.knocks:null,r.knocksPerGame,
      filters.sort||'killsPerGame',observedFor(r,filters.sort||'killsPerGame'),filters.platform||'All',
      filters.search||'',filters.min??'',filters.minKills??'',filters.minDamage??'',filters.minWinRate??'',filters.minCoverage??''];
    return [headers.map(csvCell).join(','),...rows.map(r=>cells(r).map(csvCell).join(','))].join('\r\n')+'\r\n';
  }
  const choices=[
    ['games','Recorded player-matches','integer'],
    ['winRate','Win %','percent'],
    ['top10Rate','Top-10 %','percent'],
    ['killsPerGame','Kills / observed match','decimal'],
    ['damagePerGame','Damage / observed match','decimal'],
    ['averageSurvival','Average survival','duration'],
    ['averagePlacement','Average placement','decimal'],
    ['assistsPerGame','Assists / observed match','decimal'],
    ['knocksPerGame','Knocks / observed match','decimal']
  ];
  function showMetric(field,n){
    if(field==='percent')return pct(n);
    if(field==='duration')return duration(n);
    return fmt(n,field==='decimal'?2:0);
  }
  let stored=null,loadedAt=0,pending=null,lastRequest=0,ready=false;
  function render(){
    if(!stored||!$('clan-board-table'))return;
    const all=stored.rows;
    for(const [id,field,allText] of [
      ['clan-board-map','map','All maps'],['clan-board-mode','mode','All modes']]){
      const sel=$(id),current=sel.value;
      const values=[...new Set(all.map(r=>r[field]))].sort((a,b)=>a.localeCompare(b));
      sel.innerHTML='<option value="">'+allText+'</option>'+
        values.map(x=>'<option value="'+esc(x)+'">'+esc(field==='map'?displayMap(x):x)+'</option>').join('');
      sel.value=values.includes(current)?current:'';
    }
    rerender();
  }
  function filters(){
    return {platform:$('clan-board-platform')?.value||'',min:Number($('clan-board-min').value)||3,
      search:$('clan-board-search').value.trim(),sort:$('clan-board-sort').value,
      minKills:$('clan-board-min-kills')?.value||'',minDamage:$('clan-board-min-damage')?.value||'',
      minWinRate:$('clan-board-min-win')?.value||'',minCoverage:$('clan-board-coverage')?.value||'0'};
  }
  function rerender(){
    if(!stored)return;
    const map=$('clan-board-map').value,mode=$('clan-board-mode').value,
      settings=filters();
    const groups=aggregate(stored.rows,{map,mode});
    const sorted=selectRows(groups,settings);
    const observed=groups.reduce((n,r)=>n+r.games,0);
    const withGames=groups.length;
    const kpis=[
      ['Verified clan players',stored.clanPlayers],
      ['Players with saved matches',withGames],
      ['Player-match observations',observed],
      ['Distinct matches in full window',stored.distinctMatches]
    ];
    $('clan-board-kpis').innerHTML=kpis.map(([label,value])=>
      '<div class="clan-board-kpi"><small>'+esc(label)+'</small><strong>'+
      fmt(value)+'</strong></div>').join('');
    $('clan-board-note').textContent=stored.periodDays+'-day rolling archive · '+
      withGames+' players observed in the selected map/mode · '+sorted.length+
      ' meet all search filters. Rankings use observed values only; the coverage column shows recorded values for the selected ranking metric. The map chart and comparison selectors use the wider map/mode sample. Total distinct matches covers the full '+
      stored.periodDays+'-day window before map/mode filtering. One shared game can '+
      'produce multiple player-match observations. Not lifetime or skill-adjusted rankings.';
    $('clan-board-table').innerHTML=sorted.map((r,i)=>
      '<tr><td>'+String(i+1)+'</td><td><button type="button" class="player-button" data-clan-compare="'+
      esc(r.key)+'">'+esc(r.name)+(window.PubgStrikeBadge?.(r)||'')+'</button><small class="clan-board-platform">'+
      (r.platform==='xbox'?'Xbox':'PlayStation')+'</small></td>'+
      '<td>'+fmt(r.games)+'</td><td>'+fmt(r.placed)+'</td>'+
      '<td>'+fmt(r.observedWins)+'</td><td>'+pct(r.winRate)+'</td>'+
      '<td>'+pct(r.top10Rate)+'</td><td>'+fmt(r.killsPerGame,2)+'</td>'+
      '<td>'+fmt(r.damagePerGame,1)+'</td><td>'+duration(r.averageSurvival)+'</td>'+
      '<td>'+fmt(r.averagePlacement,2)+'</td><td>'+fmt(r.assistsPerGame,2)+'</td>'+
      '<td>'+fmt(r.knocksPerGame,2)+'</td><td>'+fmt(r.observedKills)+'</td><td>'+fmt(r.observedDamage,1)+'</td>'+
      '<td>'+esc(r.latest?new Date(r.latest).toISOString().slice(0,10):'—')+'</td>'+
      '<td>'+fmt(observedFor(r,settings.sort))+' / '+fmt(r.games)+'</td></tr>'
    ).join('')||'<tr><td colspan="17" class="empty">No clan players meet these filters. Reduce the thresholds or choose another map, mode or period.</td></tr>';
    const mapList=listMaps(stored.rows,mode);
    const max=Math.max(1,...mapList.map(x=>x.count));
    $('clan-board-map-bars').innerHTML=mapList.slice(0,12).map(x=>
      '<div class="clan-board-map-row"><span>'+esc(displayMap(x.name))+'</span>'+
      '<div class="clan-board-track"><div data-width="'+
      Math.round(x.count/max*100)+'"></div></div><strong>'+fmt(x.count)+'</strong></div>'
    ).join('')||'<p class="small muted">No archived maps in this period.</p>';
    $('clan-board-map-bars').querySelectorAll('[data-width]').forEach(el=>{
      el.style.width=el.dataset.width+'%';
    });
    const options=groups.sort((a,b)=>a.name.localeCompare(b.name))
      .map(r=>'<option value="'+esc(r.key)+'">'+esc(r.name)+
       ' ('+(r.platform==='xbox'?'Xbox':'PSN')+', '+fmt(r.games)+' games)</option>').join('');
    for(const id of ['clan-board-compare-a','clan-board-compare-b']){
      const sel=$(id),old=sel.value;
      sel.innerHTML=options; if(groups.some(r=>r.key===old))sel.value=old;
    }
    if(groups.length>1&&$('clan-board-compare-a').value===$('clan-board-compare-b').value){
      $('clan-board-compare-b').value=groups.find(x=>x.key!==$('clan-board-compare-a').value).key;
    }
    renderCompare(groups);
    const csv=$('clan-board-export');
    csv.disabled=!sorted.length;
    csv.dataset.rowcount=String(sorted.length);
  }
  function renderCompare(groups){
    if(!groups)groups=aggregate(stored?.rows||[],{
      map:$('clan-board-map').value,mode:$('clan-board-mode').value
    });
    const left=groups.find(x=>x.key===$('clan-board-compare-a').value),
      right=groups.find(x=>x.key===$('clan-board-compare-b').value);
    if(!left||!right||left.key===right.key){
      $('clan-board-compare').innerHTML='<p class="small muted">Choose two different saved clan players to compare their observed records.</p>';
      return;
    }
    $('clan-board-compare').innerHTML='<p class="small muted">'+
      esc(left.name)+' ('+fmt(left.games)+' saved games) vs '+
      esc(right.name)+' ('+fmt(right.games)+' saved games). Unequal and small samples '+
      'are shown, not corrected or used to declare a winner.</p>'+
      '<div class="clan-board-compare-grid">'+choices.map(([key,label,unit])=>
        '<div class="clan-board-pair"><strong>'+esc(showMetric(unit,left[key]))+
        '</strong><span>'+esc(label)+'</span><strong>'+
        esc(showMetric(unit,right[key]))+'</strong></div>').join('')+'</div>';
  }
  async function load(force=false){
    if(!$('clan-board-kpis'))return;
    const days=Number($('clan-board-days').value)||30;
    if(!force&&stored&&stored.periodDays===days&&Date.now()-loadedAt<60000){
      render();return;
    }
    if(pending&&pending.days===days&&!force)return pending.promise;
    const token=++lastRequest;
    $('clan-board-status').textContent='Reading saved '+days+'-day clan match history…';
    $('clan-board-refresh').disabled=true;
    const work=(async()=>{
      try{
        const response=await fetch('/api/public-matches?route=clan-board&days='+days,{
          cache:'no-store',headers:{Accept:'application/json'}
        });
        if(!response.ok)throw Error('History HTTP '+response.status);
        const result=await response.json();
        if(!result||result.schemaVersion!==1||
          result.kind!=='clan-match-board'||!Array.isArray(result.rows))
          throw Error('Invalid saved clan comparison response');
        if(token!==lastRequest)return;
        stored=result;loadedAt=Date.now();
        $('clan-board-status').textContent='Saved comparison ready · '+fmt(result.playerMatchObservations)+
          ' player-match observations across '+fmt(result.distinctMatches)+' unique matches.';
        render();
      }catch(error){
        if(token!==lastRequest)return;
        $('clan-board-status').textContent='Saved clan match comparisons are temporarily unavailable. '+
          'No new PUBG data was requested.';
      }finally{
        if(token===lastRequest){
          $('clan-board-refresh').disabled=false;
          pending=null;
        }
      }
    })();
    pending={days,promise:work};
    return work;
  }
  function init(){
    if(ready||!$('clan-board-kpis'))return;
    ready=true;
    $('clan-board-days').addEventListener('change',()=>load(true));
    $('clan-board-refresh').addEventListener('click',()=>load(true));
    for(const id of ['clan-board-map','clan-board-mode','clan-board-sort',
       'clan-board-min','clan-board-search'])$(id).addEventListener(
       id==='clan-board-search'?'input':'change',rerender);
    for(const id of ['clan-board-platform','clan-board-min-kills','clan-board-min-damage','clan-board-min-win','clan-board-coverage'])
      $(id)?.addEventListener(id.includes('-min-')?'input':'change',rerender);
    $('clan-board-clear')?.addEventListener('click',()=>{
      for(const id of ['clan-board-platform','clan-board-min-kills','clan-board-min-damage','clan-board-min-win'])if($(id))$(id).value='';
      if($('clan-board-coverage'))$('clan-board-coverage').value='0';
      rerender();
    });
    for(const id of ['clan-board-compare-a','clan-board-compare-b'])
      $(id).addEventListener('change',()=>renderCompare());
    $('clan-board-table').addEventListener('click',event=>{
      const button=event.target.closest?.('[data-clan-compare]');
      if(!button)return;
      $('clan-board-compare-a').value=button.dataset.clanCompare;
      const second=$('clan-board-compare-b');
      if(second.value===button.dataset.clanCompare){
        const alternative=[...second.options].find(x=>x.value!==button.dataset.clanCompare);
        if(alternative)second.value=alternative.value;
      }
      renderCompare();
      $('clan-board-compare-panel').scrollIntoView({behavior:'smooth',block:'start'});
    });
    $('clan-board-export').addEventListener('click',()=>{
      if(!stored)return;
      const map=$('clan-board-map').value,mode=$('clan-board-mode').value,
        settings=filters();
      const selected=selectRows(aggregate(stored.rows,{map,mode}),settings);
      if(!selected.length)return;
      const csv=exportCsv(selected,stored.periodDays,map,mode,settings);
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;
      a.download='pubg-clan-saved-matches-'+stored.periodDays+'d.csv';
      a.click();setTimeout(()=>URL.revokeObjectURL(url),0);
    });
  }
  return{aggregate,orderRows,selectRows,observedFor,listMaps,exportCsv,init,load,render,rerender,
    duration,pct};
});
