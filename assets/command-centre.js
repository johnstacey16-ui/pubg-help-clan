'use strict';
// Browser-only presentation of saved official data and isolated external CSV
// previews. Never posts imported rows to a database or third-party server.
(function(){
  var E=window.ClanAnalytics;
  if(!E)return;
  var state={data:null,progress:null,progressBusy:false,progressDone:false,
    progressDays:3,progressRequest:0,progressLoadingDays:null,
    progressError:false,progressCache:new Map(),
    before:null,after:null,sourceNames:{before:null,after:null}};
  var $=id=>document.getElementById(id);
  var html=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  var fmt=v=>v===null||v===undefined?'—':Number(v).toLocaleString('en-GB',{maximumFractionDigits:2});
  var dec=(v,d=2)=>v===null||v===undefined?'—':Number(v).toFixed(d);
  var date=s=>s&&Number.isFinite(Date.parse(s))?
    new Date(s).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'Not observed';
  var cohort=()=>state.data?.players||[];
  var eligibleForBoard=p=>{
    const member=cohort().find(row=>identity(row)===identity(p))||p;
    return window.ClanEligible?.(member)!==false && !flagged(member) && !(exposure(member)>12);
  };
  var rankedName=p=>html(p.name)+(window.PubgStrikeBadge?.(p)||'');
  function minimum(){return Number($('cc-min-matches').value)||30;}
  function weight(){
    var amount=Number($('cc-team-weight').value)||100;
    return{assistPerMatch:0.11*amount/100,
      revivePerMatch:0.09*amount/100};
  }
  function renderAwards(){
    if(!state.data)return;
    var awards=E.awards(cohort().filter(eligibleForBoard),minimum());
    $('cc-awards-note').textContent='Official clan only · minimum '+minimum()+
      ' lifetime matches · results use actual saved PUBG statistics';
    $('cc-awards-grid').innerHTML=awards.map((award,i)=>{
      var p=award.winner;
      return '<article class="cc-award"><span class="cc-award-icon">'+
        ['🎯','⚡','🤝','💊','🏆','🛡️'][i]+'</span>'+
        '<h3>'+html(award.title)+'</h3><p class="small muted">'+html(award.metricLabel)+'</p>'+
        (p?'<strong>'+rankedName(p)+'</strong><p>'+dec(p.value,3)+
          (['winRate','top10Rate'].includes(award.metric)?' ratio':' per match')+
          ' · '+fmt(p.matches)+' matches</p>':
          '<p class="muted">No eligible real data yet</p>')+
        '<small>'+award.eligiblePlayers+' eligible profiles</small></article>';
    }).join('');
  }
  function renderScores(){
    if(!state.data)return;
    var ranked=E.score(cohort().filter(eligibleForBoard),{minMatches:minimum(),weights:weight()});
    var valid=ranked.filter(p=>p.rating!==null);
    $('cc-score-note').textContent=valid.length+
      ' rated players · estimated 0–100 relative clan percentiles, not an official PUBG rating. '+
      'At least five eligible players and four real metrics are required.';
    $('cc-scores').innerHTML=ranked.map((p,i)=>{
      var rating=p.rating===null?'—':p.rating;
      return '<tr><td>'+(i+1)+'</td><td>'+rankedName(p)+'</td><td>'+html(p.role)+
        '</td><td><strong>'+rating+'</strong></td><td>'+html(p.sampleBand)+
        '</td><td>'+p.observedMetrics+'/6</td></tr>';
    }).join('')||'<tr><td colspan="6">No verified players yet</td></tr>';
    var issues=E.quality(cohort());
    $('cc-quality-note').textContent=issues.length+' saved-data checks identified · these are review flags, not misconduct findings.';
    $('cc-quality').innerHTML=issues.slice(0,60).map(x=>
      '<tr><td>'+html(x.name)+'</td><td>'+html(x.issue)+'</td></tr>'
    ).join('')||'<tr><td colspan="2">No quality checks flagged</td></tr>';
    $('cc-data-integrity').textContent='Checked '+cohort().length+
      ' verified clan profiles. External files and unverified bot percentages are excluded.';
  }
  function setWindowLabel(){
    for(const id of ['cc-progress-window','cc-momentum-window']){
      var select=$(id);if(select)select.value=String(state.progressDays);
    }
  }
  function renderMomentum(){
    var target=$('cc-momentum-grid'),note=$('cc-momentum-note');
    if(!target||!note)return;
    setWindowLabel();
    if(state.progressBusy){
      note.textContent='Reading genuine '+state.progressDays+'-day snapshot comparisons…';
      target.innerHTML='';return;
    }
    if(!state.progressDone||state.progress?.windowDays!==state.progressDays){
      note.textContent=state.progressError?'Observed snapshot records temporarily unavailable.':
        'No genuine observed data loaded for this window.';
      target.innerHTML='';return;
    }
    var rows=E.progress(state.progress.rows);
    var awards=E.progressAwards(rows.filter(eligibleForBoard),3);
    var compared=rows.filter(r=>r.previousAt!==null).length;
    var eligible=awards[0]?.eligiblePlayers||0;
    note.textContent=compared+' verified players have actual snapshot pairs '+
      state.progress.minDays+'–'+state.progress.maxDays+' days apart · '+
      eligible+' have 3+ newly recorded games with valid nondecreasing counters. '+
      'Unofficial window-only momentum, not career consistency.';
    target.innerHTML=awards.map(item=>{
      var p=item.winner;
      var value=p?(item.key==='deltaKpr'?dec(p.deltaKpr,2):fmt(p[item.key])):'—';
      return '<article class="cc-award">'+
        '<h3>'+html(item.title)+'</h3>'+
        '<p class="small muted">'+html(item.unit)+'</p>'+
        (p?'<strong>'+rankedName(p)+'</strong><p>'+value+
          ' · '+fmt(p.deltaMatches)+' added games</p>'+
          '<small>Observed '+html(date(p.previousAt))+' → '+
          html(date(p.latestAt))+'</small>':
          '<p class="muted">No eligible real result for this window</p>')+
        '<small>'+item.eligiblePlayers+' eligible players (min 3 new games)</small>'+
        '</article>';
    }).join('');
  }
  function renderProgress(){
    var target=$('cc-progress'),note=$('cc-progress-note');
    if(!target||!note)return;
    setWindowLabel();
    if(state.progressBusy){
      note.textContent='Reading genuine '+state.progressDays+'-day saved observations…';
      target.innerHTML='';return;
    }
    if(!state.progressDone||state.progress?.windowDays!==state.progressDays){
      note.textContent=state.progressError?'Observed snapshot records temporarily unavailable.':
        'History not loaded yet.';
      target.innerHTML='';return;
    }
    var rows=E.progress(state.progress.rows||[]);
    var observed=rows.filter(r=>r.state==='observed');
    var reset=rows.filter(r=>r.state==='counter_changed');
    var awaiting=rows.filter(r=>r.state==='baseline_only');
    note.textContent=observed.length+' players added genuine games with valid comparison pairs '+
      state.progress.minDays+'–'+state.progress.maxDays+' days apart · '+
      awaiting.length+' awaiting earlier snapshots · '+reset.length+
      ' counter changes need review. These are cumulative counter differences, not invented individual match stats.';
    target.innerHTML=rows.map(p=>
      '<tr><td>'+html(p.name)+'</td><td>'+
      (p.state==='observed'?fmt(p.deltaKills):'—')+'</td><td>'+
      (p.state==='observed'?fmt(p.deltaWins):'—')+'</td><td>'+
      (p.state==='observed'?fmt(p.deltaMatches):'—')+'</td><td>'+
      (p.deltaKpr===null?'—':dec(p.deltaKpr,2))+'</td><td>'+
      html(p.state.replaceAll('_',' '))+'</td><td>'+
      html(date(p.previousAt))+' → '+html(date(p.latestAt))+'</td></tr>'
    ).join('')||'<tr><td colspan="7">No saved lifetime observations yet</td></tr>';
  }
  async function getProgress(force){
    var days=state.progressDays;
    if(state.progressBusy&&state.progressLoadingDays===days&&!force)return;
    if(state.progressDone&&!force&&state.progress?.windowDays===days)return;
    var cached=state.progressCache.get(days);
    if(!force&&cached&&Date.now()-cached.cachedAt<90000){
      state.progress=cached.data;state.progressBusy=false;state.progressDone=true;
      renderProgress();renderMomentum();return;
    }
    var token=++state.progressRequest;
    state.progressLoadingDays=days;state.progressError=false;
    state.progressBusy=true;state.progressDone=false;
    state.progress=null;renderProgress();renderMomentum();
    try{
      var response=await fetch('/api/public-progress?days='+days,
        {cache:'no-store',headers:{Accept:'application/json'}});
      if(!response.ok)throw Error('Observed progress HTTP '+response.status);
      var result=await response.json();
      if(result.schemaVersion!==1||result.kind!=='observed-progress'||
        result.windowDays!==days||!Array.isArray(result.rows))
        throw Error('Unexpected observed progress history');
      if(token!==state.progressRequest)return;
      state.progress=result;state.progressDone=true;state.progressError=false;
      state.progressCache.set(days,{data:result,cachedAt:Date.now()});
    }catch(error){
      if(token!==state.progressRequest)return;
      state.progressDone=false;state.progress=null;state.progressError=true;
    }finally{
      if(token===state.progressRequest){
        state.progressBusy=false;state.progressLoadingDays=null;
        renderProgress();renderMomentum();
      }
    }
  }
  function changeProgressWindow(value){
    var days=Number(value);
    if(![1,3,7,14].includes(days))return;
    if(days===state.progressDays)return;
    state.progressDays=days;state.progressDone=false;state.progressError=false;
    state.progress=null;setWindowLabel();
    void getProgress(false);
  }
  function drawRadar(target,a,b,mode,players){
    var host=$(target);
    if(!host)return;
    if(!a||!b||!E){host.textContent='';return;}
    const seasonal=host.dataset.season==='yes';
    const toggle=document.createElement('button');
    toggle.type='button';toggle.className='secondary';
    toggle.textContent=seasonal?'Radar · Season Squad TPP → use selected mode':'Radar · Selected mode → use season Squad TPP';
    toggle.onclick=()=>{
      host.dataset.season=seasonal?'no':'yes';
      drawRadar(target,a,b,mode,players);
    };
    const fields=['damagePerMatch','kpr','winRate','top10Rate','revivePerMatch','aggression'];
    const feature=p=>{
      const f=seasonal?E.features({modes:p.seasonModes},'squad'):E.features(p,mode);
      if(!f)return {};
      return {...f,aggression:isNum(f.kpr)&&isNum(f.assistPerMatch)?f.kpr+f.assistPerMatch:null};
    };
    const pool=(players||[]).filter(p=>!flagged(p)).map(p=>({id:identity(p),f:feature(p)}));
    const rank=(p,f,k)=>{
      const values=pool.filter(row=>row.id!==identity(p)).map(row=>row.f[k]).filter(isNum);
      return values.length&&isNum(f[k])?pctRank(values,f[k]):null;
    };
    const fa=feature(a),fb=feature(b);
    const axis=fields.map(field=>({field,value1:rank(a,fa,field),value2:rank(b,fb,field)}))
      .filter(x=>x.value1!==null&&x.value2!==null);
    axis.forEach((x,i)=>x.angle=-Math.PI/2+i*2*Math.PI/axis.length);
    if(axis.length<3){
      host.innerHTML='<p class="small muted">Radar chart needs at least 3 shared real metrics and 2 saved comparison players. Missing axes are not estimated.</p>';
      host.prepend(toggle);
      return;
    }
    var cx=170,cy=150,r=105;
    var pt=(angle,level)=>{
      var rad=r*level/100;
      return[(cx+Math.cos(angle)*rad).toFixed(1),(cy+Math.sin(angle)*rad).toFixed(1)].join(',');
    };
    var labels={kpr:'K/Rd',damagePerMatch:'DMG/Rd',
      winRate:'Win rate',aggression:'Aggr.',
      revivePerMatch:'Revives',top10Rate:'Top 10 rate'};
    var grid=[25,50,75,100].map(level=>
      '<polygon points="'+axis.map(x=>pt(x.angle,level)).join(' ')+
      '" fill="none" stroke="#41536d" stroke-width="1"/>').join('');
    var spokes=axis.map(x=>
      '<line x1="'+cx+'" y1="'+cy+'" x2="'+pt(x.angle,100).replace(',','" y2="')+
      '" stroke="#41536d" stroke-width="1"/>').join('');
    var polygon=(field,stroke,fill)=>'<polygon points="'+
      axis.map(x=>pt(x.angle,x[field])).join(' ')+
      '" fill="'+fill+'" fill-opacity=".2" stroke="'+stroke+
      '" stroke-width="2.5" stroke-linejoin="round"/>';
    var labelsSvg=axis.map(x=>{
      var pos=pt(x.angle,124).split(',');
      return '<text x="'+pos[0]+'" y="'+pos[1]+
        '" text-anchor="middle" fill="#d2ddf0" font-size="11">'+html(labels[x.field])+'</text>';
    }).join('');
    host.innerHTML='<svg viewBox="0 0 340 310" role="img" aria-label="Relative clan percentile radar comparison of '+html(a.name)+' and '+html(b.name)+'">'+
      grid+spokes+polygon('value1','#0a84ff','#0a84ff')+
      polygon('value2','#ff9f0a','#ff9f0a')+labelsSvg+'</svg>'+
      '<p class="small muted">Percentiles within the saved clan cohort · '+
      '<span>'+html(a.name)+'</span> vs <span>'+
      html(b.name)+'</span> · '+axis.length+' observed axes</p>'+
      '<details><summary>Percentiles by metric</summary>'+axis.map(x=>'<p class="small">'+labels[x.field]+' · '+x.value1+' vs '+x.value2+'</p>').join('')+
      '<p class="small">Aggr. = kills plus assists per round. Each player is compared with other active players in this mode, excluding seasonal 🤖 flags.</p></details>';
    host.prepend(toggle);
    host.querySelectorAll('p span').forEach((span,i)=>span.style.color=i?'#ff9f0a':'#459fff');
  }
  function renderData(){
    if(!state.data)return;
    $('cc-export-note').textContent='Export '+cohort().length+
      ' verified clan profiles from existing saved PUBG lifetime data.';
    for(const name of ['before','after']){
      var source=state[name],label=$('cc-'+name+'-status');
      label.textContent=!source?'No local CSV loaded':
        'Local-only '+state.sourceNames[name]+' · '+source.rows.length+
        ' rows · '+source.warnings.length+' source warnings';
    }
    var body=$('cc-local-comparison');
    if(!state.before||!state.after){
      body.innerHTML='<tr><td colspan="6">Load two local CSV snapshots to compare them without changing the live clan database.</td></tr>';
      $('cc-scatter').innerHTML='';
      return;
    }
    var rows=E.compareSnapshots(state.before.rows,state.after.rows);
    body.innerHTML=rows.map(r=>
      '<tr><td>'+html(r.name)+'</td><td>'+html(r.state)+
      '</td><td>'+fmt(r.kills)+'</td><td>'+fmt(r.matches)+
      '</td><td>'+dec(r.kpr)+'</td><td>'+
      (r.botPctChange==null?'Unavailable':dec(r.botPctChange)+' percentage points (source only)')+
      '</td></tr>'
    ).join('');
    drawScatter();
  }
  function drawScatter(){
    var rows=state.after?.rows.filter(p=>p.botpct!==null&&
      p.botpct!==undefined&&p.matches>=1&&p.kills!==null)||[];
    var box=$('cc-scatter');
    if(!rows.length){
      box.innerHTML='<p class="small muted">No bot-exposure source column supplied. The official PUBG API does not provide this metric to this tool.</p>';
      return;
    }
    var max=Math.max(1,...rows.map(x=>x.kills/x.matches));
    var plots=rows.map(p=>{
      var x=46+490*p.botpct/100,y=220-175*(p.kills/p.matches)/max;
      return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+
        '" r="4" fill="#ff9f0a"><title>'+html(p.name)+' · Source-reported exposure '+
        p.botpct+'% · '+dec(p.kills/p.matches)+' kills/match</title></circle>';
    }).join('');
    box.innerHTML='<svg viewBox="0 0 580 260" role="img" aria-label="Local imported source exposure percentage against kills per round">'+
      '<line x1="46" y1="220" x2="536" y2="220" stroke="#8094b1"/>'+
      '<line x1="46" y1="35" x2="46" y2="220" stroke="#8094b1"/>'+
      plots+'<text x="290" y="248" text-anchor="middle" fill="#c7d5ec" font-size="12">Source-reported bot exposure (%)</text>'+
      '<text x="15" y="30" fill="#c7d5ec" font-size="11">Kills/match</text></svg>'+
      '<p class="small muted">External CSV values only; no PUBG verification, no bot-farmer or misconduct labels.</p>';
  }
  function download(name,csv){
    var blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
    var url=URL.createObjectURL(blob);
    try{
      var link=document.createElement('a');
      link.href=url;link.download=name;link.click();
    }finally{URL.revokeObjectURL(url);}
  }
  async function readLocal(kind,file){
    var label=$('cc-'+kind+'-status');
    if(!file){return;}
    if(file.size>256*1024){label.textContent='Rejected: CSV exceeds 256 KB';return;}
    try{
      var parsed=E.parseCSV(await file.text());
      if(parsed.errors.length){
        label.textContent='Rejected: '+parsed.errors.slice(0,3).join(' · ');
        state[kind]=null;renderData();return;
      }
      state[kind]=parsed;state.sourceNames[kind]=file.name.slice(0,120);
      renderData();
    }catch(error){label.textContent='Local CSV could not be read.';}
  }
  function init(){
    for(const id of ['cc-progress-window','cc-momentum-window']){
      $(id).addEventListener('change',function(){changeProgressWindow(this.value);});
    }
    for(const id of ['cc-min-matches','cc-team-weight']){
      $(id).addEventListener('input',function(){
        $('cc-min-output').textContent=minimum();
        $('cc-weight-output').textContent=$('cc-team-weight').value+'%';
        if(state.data){renderAwards();renderScores();}
      });
    }
    $('cc-export').addEventListener('click',function(){
      if(state.data)download('official-clan-saved-lifetime.csv',E.exportCSV(cohort()));
    });
    for(const kind of ['before','after']){
      $('cc-'+kind+'-file').addEventListener('change',function(){
        readLocal(kind,this.files?.[0]);
      });
    }
  }
  const CFG={
    MIN_ROUNDS:15,BOT_THRESH:12,WINSOR:0.95,CLEAN_PERF_BASELINE:50,ZSCORE_SCALE:14,
    PRIOR_ROUNDS:35,MAD_K:1.4826,BAND_THRESH:1.0,REF_POOL_MIN:15,ROSTER_CAP:100,
    DISPLAY_RANGE:250,DISPLAY_BASE:1000,
    W:{dmg:0.20,k:0.30,w:0.30,t:0.10,rv:0.10}
  };
  const median = a=>{if(!a.length)return 0;const s=[...a].sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
  const mad = (a,med)=>median(a.map(v=>Math.abs(v-med)));
  const robustZ = (v,cap,med,madv)=>madv===0?0:(Math.min(v,cap)-med)/(CFG.MAD_K*madv);
  const winsorise = a=>{if(!a.length)return{arr:[],cap:0};const s=[...a].sort((a,b)=>a-b);const cap=s.length<20?s[Math.max(0,s.length-2)]:s[Math.max(0,Math.ceil(s.length*CFG.WINSOR)-1)];return{arr:a.map(v=>Math.min(v,cap)),cap};};
  const pctRank = (a,val)=>{if(!a.length)return 50;const s=[...a].sort((a,b)=>a-b),i=s.findIndex(v=>v>=val);return i<0?100:Math.round(((i+s.filter(v=>v===val).length/2)/s.length)*100);};
  function classifyRole(p,mKPR,mRevR,mAR,refOk){
    if(p.R===0)return{role:"Inactive",roleIcon:"⚪"};
    if(!refOk||p.kPR===null||p.revR===null||p.aggIdx===null||p.t10R===null||!isNum(p.R))return{role:"Insufficient Data",roleIcon:"❔"};
    const ar=p.A/p.R;
    const t10Frac=p.T/p.R;
    if(p.kPR>mKPR*1.25&&p.revR<mRevR*0.9&&ar<mAR*1.1)return{role:"Fragger",roleIcon:"⚔️"};
    if(p.revR>mRevR*1.3||ar>mAR*1.5)return{role:"Support",roleIcon:"💊"};
    if(t10Frac>0.50&&p.kPR<mKPR*0.9)return{role:"Survivor",roleIcon:"🛡️"};
    return{role:"Hybrid",roleIcon:"🔄"};
  }
  function scoreCohort(base){
    const ref=base.filter(p=>p.eligible);
    const refOk=ref.length>=CFG.REF_POOL_MIN;
    let mD=0,madD=0,capD=0,mK=0,madK=0,capK=0,mW=0,madW=0,capW=0,mT=0,madT=0,capT=0,mRV=0,madRV=0,capRV=0;
    let mKPR=1.0,mRevR=0.3,mAR=0.3;
    if(refOk){
      const wd=winsorise(ref.map(p=>p.dmgPR)),wk=winsorise(ref.map(p=>p.kPR));
      const ww=winsorise(ref.map(p=>p.winR)),wt=winsorise(ref.map(p=>p.t10R));
      const wrv=winsorise(ref.map(p=>p.revR));
      capD=wd.cap;mD=median(wd.arr);madD=mad(wd.arr,mD);
      capK=wk.cap;mK=median(wk.arr);madK=mad(wk.arr,mK);
      capW=ww.cap;mW=median(ww.arr);madW=mad(ww.arr,mW);
      capT=wt.cap;mT=median(wt.arr);madT=mad(wt.arr,mT);
      capRV=wrv.cap;mRV=median(wrv.arr);madRV=mad(wrv.arr,mRV);
      mKPR=median(ref.map(p=>p.kPR));
      mRevR=median(ref.map(p=>p.revR));
      mAR=median(ref.map(p=>p.R>0?p.A/p.R:0));
    }

    const withPerf=base.map(p=>{
      const hasAllMetrics=p.dmgPR!==null&&p.kPR!==null&&p.winR!==null&&p.t10R!==null&&p.revR!==null;
      let cleanPerf;
      if(!hasAllMetrics){
        cleanPerf=null;
      }else if(!refOk){
        cleanPerf=50;
      }else{
        const zD=robustZ(p.dmgPR,capD,mD,madD),zK=robustZ(p.kPR,capK,mK,madK);
        const zW=robustZ(p.winR,capW,mW,madW),zT=robustZ(p.t10R,capT,mT,madT);
        const zRV=robustZ(p.revR,capRV,mRV,madRV);
        cleanPerf=Math.max(0,CFG.CLEAN_PERF_BASELINE+(zD*CFG.W.dmg+zK*CFG.W.k+zW*CFG.W.w+zT*CFG.W.t+zRV*CFG.W.rv)*CFG.ZSCORE_SCALE);
      }
      return{...p,cleanPerf};
    });

    const refPerf=withPerf.filter(p=>p.eligible);
    const clanMedian=refPerf.length>=CFG.REF_POOL_MIN?median(refPerf.map(p=>p.cleanPerf)):50;

    const withTrusted=withPerf.map(p=>({...p,
      trustedVal:(isNum(p.R)&&p.R>0&&p.cleanPerf!==null)?(p.R*p.cleanPerf+CFG.PRIOR_ROUNDS*clanMedian)/(p.R+CFG.PRIOR_ROUNDS):null
    }));

    const tvRef=[...withTrusted.filter(p=>p.eligible)
      .map(p=>p.trustedVal)].sort((a,b)=>a-b);
    const tvMed=median(tvRef.length?tvRef:[50]);
    const p15v=tvRef[Math.max(0,Math.floor(tvRef.length*0.15))]||tvMed;
    const p85v=tvRef[Math.min(tvRef.length-1,Math.floor(tvRef.length*0.85))]||tvMed;
    const tvSpread=Math.max(0.5,(p85v-p15v)/2);

    const scored=withTrusted.map(p=>{
      const trustedVal=p.trustedVal;
      const displayScore=trustedVal===null?null:Math.max(100,Math.min(1900,
        Math.round(CFG.DISPLAY_BASE+(trustedVal-tvMed)/tvSpread*CFG.DISPLAY_RANGE)
      ));
      const{role,roleIcon}=classifyRole(p,mKPR,mRevR,mAR,refOk);
      return {...p,role,roleIcon,displayScore:refOk?displayScore:null,trustedVal};
    });
    return {scored,refOk,count:ref.length};
  }
  const isNum=Number.isFinite;
  const identity=p=>JSON.stringify([p.platform,String(p.name||'').toLowerCase()]);
  const flagged=p=>!!p.clanExcluded||(!p.previousSeasonScan&&p.botStats?.strikes>=3);
  function exposure(p){
    const b=p.botStats;
    if(p.previousSeasonScan||b?.status!=='scanned'||!isNum(b.percent)||b.percent<0||b.percent>100)return null;
    const age=Date.now()-Date.parse(b.scannedAt);
    return age>=-300000&&age<7*86400000?b.percent:null;
  }
  // Retain only the last two distinct observations per member for this browser.
  function previousScan(p,value){
    if(value===null||!p.clanSeason)return null;
    try{
      const key='ccc:scan:'+identity(p),time=Date.parse(p.botStats.scannedAt);
      const old=JSON.parse(localStorage.getItem(key)||'null');
      const prior=old?.season===p.clanSeason?old:null;
      if(prior?.time===time)return prior.before;
      if(prior?.time>time)return null;
      const before=prior?.value??null;
      localStorage.setItem(key,JSON.stringify({time,value,before,season:p.clanSeason}));
      return before;
    }catch{return null;}
  }
  // Compare official member names only, independently of verification or platform changes.
  function rosterChanges(roster){
    if(!roster.entries.length||roster.total!==roster.entries.length)return '';
    try{
      const key='ccc:official-roster:v1';
      const now=roster.entries.map(r=>r.name.toLowerCase()).sort();
      const saved=JSON.parse(localStorage.getItem(key)||'null');
      const same=JSON.stringify(saved?.now)===JSON.stringify(now);
      const previous=same?saved.previous:saved?.now;
      if(!same)localStorage.setItem(key,JSON.stringify({now,previous}));
      if(!Array.isArray(previous))return '';
      const added=now.filter(n=>!previous.includes(n)),absent=previous.filter(n=>!now.includes(n));
      return '<details><summary>New '+added.length+' · Absent '+absent.length+'</summary>'+
        '<p class="small">Since the last roster change seen on this device. Name changes can appear in both lists.</p>'+
        '<p>New · '+html(added.join(', ')||'—')+'</p><p>Absent · '+html(absent.join(', ')||'—')+'</p></details>';
    }catch{return '';}
  }
  function seasonRows(data){
    const members=new Set(data.roster.entries.filter(r=>r.verified).map(identity));
    const base=data.players.filter(p=>members.has(identity(p))).map(p=>{
      const stats=p.seasonModes?.squad||{},R=stats.roundsPlayed;
      const f=E.features({modes:{squad:stats}},'squad');
      const wBot=exposure(p),before=previousScan(p,wBot);
      const delta=isNum(before)&&wBot!==null?wBot-before:null;
      const isBotFarmer=flagged(p);
      const banned=p.banHistory?.status==='reported'&&['TemporaryBan','PermanentBan'].includes(p.banHistory.type);
      const aggIdx=isNum(f.kpr)&&isNum(f.assistPerMatch)?f.kpr+f.assistPerMatch:null;
      const reasons=[];
      if(isBotFarmer)reasons.push('Season exclusion');
      if(banned)reasons.push('Reported ban');
      if(wBot===null)reasons.push('No current scan');
      else if(wBot>CFG.BOT_THRESH)reasons.push('Over 12% bots');
      if(!isNum(R))reasons.push('Season data pending');
      else if(R<CFG.MIN_ROUNDS)reasons.push('Under 15 rounds');
      else if(![f.kpr,f.damagePerMatch,f.winRate,f.top10Rate,f.revivePerMatch,aggIdx].every(isNum))reasons.push('Incomplete stats');
      return {p,R,A:f.assists,T:f.top10,wBot,before,delta,isBotFarmer,reasons,eligible:!reasons.length,
        kPR:f.kpr,dmgPR:f.damagePerMatch,winR:f.winRate===null?null:f.winRate*100,
        t10R:f.top10Rate===null?null:f.top10Rate*100,revR:f.revivePerMatch,aggIdx};
    });
    const model=scoreCohort(base);
    model.changes=rosterChanges(data.roster);
    for(const r of model.scored){
      r.tier=r.isBotFarmer?'Bot farmers':!isNum(r.R)?'Pending':r.R===0?'Dead':
        r.wBot===null?'Pending':r.wBot>12?'Watch':r.R<15?'Developing':
        !r.eligible?'Review':r.displayScore>=1000?'Core':'Contributors';
    }
    return model;
  }
  const profile=p=>'<button type="button" class="player-button" data-profile="'+html(p.name)+'" data-profile-platform="'+html(p.platform)+'">'+rankedName(p)+'</button>';
  function mount(id,anchor){
    let box=$(id);
    if(!box&&anchor){
      box=document.createElement('section');box.id=id;box.className='card panel';
      anchor.before(box);
    }
    return box;
  }
  function seasonAwards(model){
    const box=mount('season-podium',$('cc-awards-note'));
    if(!box)return;
    const pool=model.scored.filter(r=>r.eligible);
    const awards=[
      ['🏆 Overall Leader','trustedVal','rating',r=>r.displayScore],
      ['🎯 Kill Leader','kPR','kills / round',r=>dec(r.kPR)],
      ['💥 Damage Leader','dmgPR','damage / round',r=>dec(r.dmgPR,0)],
      ['💊 Support MVP','revR','revives / round',r=>dec(r.revR)],
      ['🔥 Aggression Leader','aggIdx','kills + assists / round',r=>dec(r.aggIdx)],
      ['🎖 Most Consistent','t10R','top 10 rate',r=>dec(r.t10R,1)+'%'],
      ['📉 Largest Rolling Bot% Decrease','delta','bot exposure',r=>fmt(r.before)+'% → '+fmt(r.wBot)+'%']
    ];
    box.innerHTML='<h2>Season awards · Squad TPP</h2><p class="small">'+pool.length+' qualify · 15+ rounds, full stats, a scan within 7 days at ≤12%, no season exclusion or reported ban.</p>'+
      '<div class="cc-awards-grid">'+awards.map(([title,k,label,format])=>{
        const decrease=k==='delta',waiting=k==='trustedVal'&&!model.refOk;
        const w=pool.filter(r=>isNum(r[k])&&(!decrease||r.delta<0)).sort((a,b)=>(decrease?1:-1)*(a[k]-b[k])||b.R-a.R)[0];
        return '<article class="cc-award"><h3>'+title+'</h3>'+
          (waiting?'Rating pool '+model.count+'/15':w?profile(w.p)+'<p>'+format(w)+' · '+label+'</p><small>'+w.R+' rounds · '+w.roleIcon+' '+w.role+'</small>':
            decrease?'No decrease across two scans on this device':'No eligible players')+'</article>';
      }).join('')+'</div><details><summary>Why players missed out</summary>'+
      model.scored.filter(r=>!r.eligible).map(r=>'<p>'+profile(r.p)+' · '+r.reasons.join(' · ')+'</p>').join('')+'</details><h2>Lifetime awards</h2>';
    box.querySelectorAll('article').forEach(card=>card.style.borderTop='2px solid #ffd60a');
  }
  function summary(model,home){
    const box=mount(home?'season-home':'season-roster',home?document.querySelector('#page-clan .home-controls'):document.querySelector('#page-players .filters')?.parentElement);
    if(!box)return;
    const rows=model.scored;
    const groups=['All','Active','Core','Contributors','Developing','Watch','Bot farmers','Spikes','Dead','Pending','Review'];
    const matches=(r,g)=>g==='All'||(g==='Active'?r.R>0:g==='Spikes'?r.before!=null&&r.before<15&&r.delta>30:r.tier===g);
    const colours=['#ddd','#9ecaff','#ff9f0a','#30d158','#6abaff','#ffd60a','#ce93ff','#ff6961','#b2b2b7','#bbb','#ffd60a'];
    box.innerHTML='<h2>Squad TPP · This season</h2><div>'+groups.map((g,i)=>
      '<button type="button" class="secondary" data-group="'+g+'">'+g+' <b>'+rows.filter(r=>matches(r,g)).length+'</b></button>').join('')+
      '</div><p class="small muted">Verified roster · Active includes anyone with rounds. Core needs a rating of 1,000+.'+
      (model.refOk?'':' Ratings pending ('+model.count+'/15 reference players).')+'</p>'+
      '<details><summary>How groups work</summary><p class="small">Developing · 1–14 rounds. Contributors · 15+ rounds below Core or waiting for ratings. Watch · above 12% bots. Bot farmers · seasonal 🤖 exclusion only. Dead · zero rounds. Pending · missing stats or scan. Review · incomplete metrics or reported ban. Spikes · over 30 percentage points up from below 15% across two observed scans on this device.</p></details>'+
      model.changes+'<div data-chart></div><div data-members aria-live="polite"></div>';
    const chart=box.querySelector('[data-chart]'),list=box.querySelector('[data-members]');
    const controls=box.querySelector('[data-group]').parentElement;
    Object.assign(controls.style,{display:'flex',gap:'6px',flexWrap:'wrap'});
    box.querySelectorAll('[data-group]').forEach((button,i)=>button.style.color=colours[i]);
    function choose(group){
      const selected=rows.filter(r=>matches(r,group));
      box.querySelectorAll('[data-group]').forEach(b=>{
        const on=b.dataset.group===group;
        b.setAttribute('aria-pressed',String(on));b.style.outline=on?'1px solid currentColor':'';
      });
      if(!home)scatter(chart,selected);
      list.innerHTML=group==='All'?'':selected.map(r=>'<p class="small">'+profile(r.p)+' · '+r.tier+' · '+fmt(r.R)+' rds · '+r.roleIcon+' '+r.role+
        (r.displayScore!=null?' · '+r.displayScore:'')+(r.wBot!=null?' · '+fmt(r.wBot)+'% bots':'')+'</p>').join('')||'<p>No members in this group.</p>';
    }
    box.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>choose(b.dataset.group));
    choose('All');
  }
  function scatter(box,rows){
    const pts=rows.filter(r=>r.wBot!==null&&isNum(r.kPR));
    box.innerHTML='<h3>Kills per round vs bot exposure</h3><p class="small">Season K/Rd · TPP squads in the last 20 matches · '+pts.length+' of '+rows.length+' plotted</p>';
    if(!pts.length){box.innerHTML+='<p>Waiting for both a current scan and season rounds.</p>';return;}
    const top=Math.max(1,Math.ceil(Math.max(...pts.map(r=>r.kPR))));
    const x=v=>36+4*v,y=v=>214-188*v/top;
    const colour=r=>r.isBotFarmer?'#bb72ff':r.eligible?'#30d158':r.wBot>25?'#ff2d55':'#ff9f0a';
    const detail=r=>r.p.name+' · '+r.role+' · '+fmt(r.wBot)+'% bots · '+dec(r.kPR)+' K/Rd · '+r.R+' rounds';
    box.innerHTML+='<p class="small">🟢 Eligible　🟠 Watch / unqualified　🔴 Over 25%　🟣 🤖</p>'+
      '<svg viewBox="0 0 460 258" fill="#becade" font-size="12" text-anchor="middle">'+
      [0,1,2,3,4].map(i=>'<path stroke="#324057" stroke-dasharray="3 3" d="M36 '+y(top*i/4)+'h400 M'+x(i*25)+' 26v188"/><text x="17" y="'+(y(top*i/4)+4)+'">'+fmt(top*i/4)+'</text><text x="'+x(i*25)+'" y="233">'+i*25+'%</text>').join('')+
      '<path d="M84 20V214" stroke="#ffd60a" stroke-dasharray="4 4"/><text x="84" y="15" fill="#ffd60a">12%</text><text x="22" y="15">K/Rd</text><text x="236" y="251">Bot exposure</text>'+
      pts.map((r,i)=>'<circle tabindex="0" role="button" aria-label="'+html(detail(r))+'" data-dot="'+i+'" cx="'+x(r.wBot)+'" cy="'+y(r.kPR)+'" r="5" fill="'+colour(r)+'" fill-opacity=".85"><title>'+html(detail(r))+'</title></circle>').join('')+'</svg>'+
      '<p data-readout class="small" aria-live="polite">Select a dot to view the player.</p><label>Plotted players <select><option value="">Choose player</option>'+
      pts.map((r,i)=>'<option value="'+i+'">'+html(r.p.name)+' · '+html(r.p.platform)+'</option>').join('')+'</select></label>';
    Object.assign(box.querySelector('svg').style,{width:'100%',maxHeight:'350px',background:'#0c111d',borderRadius:'12px',cursor:'pointer'});
    box.querySelector('select').style.maxWidth='100%';
    const show=r=>box.querySelector('[data-readout]').innerHTML=profile(r.p)+' · '+html(detail(r).split(' · ').slice(1).join(' · '));
    box.querySelector('select').onchange=e=>{if(e.target.value!=='')show(pts[e.target.value]);};
    box.querySelectorAll('[data-dot]').forEach((dot,i)=>{
      dot.onfocus=dot.onmouseenter=dot.onclick=()=>show(pts[i]);
      dot.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();show(pts[i]);}};
    });
  }
  function render(page,data){
    state.data=data;
    if(data?.roster?.entries&&['players','clan','awards'].includes(page)){
      const model=seasonRows(data);
      if(page==='awards')seasonAwards(model);
      else summary(model,page==='clan');
    }
    if(page==='awards'){renderAwards();renderMomentum();void getProgress(false);}
    else if(page==='analysis'){
      renderScores();renderProgress();void getProgress(false);
    }else if(page==='data-tools')renderData();
  }
  init();
  window.CommandCentre={render,radar:drawRadar};
})();
