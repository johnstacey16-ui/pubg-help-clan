'use strict';
(function(){
  const el=id=>document.getElementById(id);
  const fields=[
    ['name','Player'],['damageDealt','Damage'],['kills','Kills'],['assists','Assists'],
    ['wins','Wins'],['top10s','Top 10s'],['roundsPlayed','Rounds played'],
    ['longestKill','Longest kill'],['revives','Revives'],['roundMostKills','Most kills'],['bots','Bot %']
  ];
  const identity=p=>JSON.stringify([p.platform,p.name.toLowerCase()]);
  let people=[],mode='squad',sort='damageDealt',direction=-1,seasonLabel,link,escape;
  const number=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
  function render(){
    const query=el('home-filter').value.trim().toLowerCase();
    const isRanked=mode==='ranked';
    const columns=isRanked?fields.map(f=>f[0]==='top10s'?['currentRankPoint','Rank points']:f):fields;
    const list=people.filter(p=>p.name.toLowerCase().includes(query)).map(p=>{
      const stats=p.seasonModes?.[mode];
      const bots=p.botStats?.status==='scanned'?p.botStats.percent:null;
      return {...stats,p,name:p.name,bots};
    });
    list.sort((a,b)=>{
      if(sort==='name')return direction*a.name.localeCompare(b.name);
      if((a[sort]==null)!==(b[sort]==null))return a[sort]==null?1:-1;
      return direction*((a[sort]??0)-(b[sort]??0))||a.name.localeCompare(b.name);
    });
    el('home-total').textContent=people.length;
    el('home-count').textContent=list.length+' of '+people.length+' players';
    el('home-period').textContent=seasonLabel+' · '+(isRanked?'Ranked squad':mode+' TPP');
    el('home-heading').innerHTML=columns.map(([id,label])=>{
      const active=sort===id;
      return '<th scope="col" aria-sort="'+(active?(direction===1?'ascending':'descending'):'none')+
        '"><button type="button" data-sort="'+id+'">'+label+(active?(direction===1?' ↑':' ↓'):'')+'</button></th>';
    }).join('');
    el('home-body').innerHTML=list.map(row=>{
      const p=row.p;
      const tag=p.platform==='psn'?'PS':p.platform==='xbox'?'XB':'—';
      const flag=p.banHistory?.status==='reported' && p.banHistory.type!=='Innocent';
      return '<tr><th scope="row"><span class="home-console">'+tag+'</span>'+
        (p.verified?link(p):escape(p.name)+' <small>Unverified</small>')+
        (flag?' <small title="See profile for details">Ban history</small>':'')+'</th>'+
        columns.slice(1).map(([key])=>'<td>'+(Number.isFinite(row[key])?
          number.format(row[key])+(key==='bots'?'%':key==='longestKill'?' m':''):'—')+'</td>').join('')+'</tr>';
    }).join('')||'<tr><td colspan="'+columns.length+'">No players match this search.</td></tr>';
    el('home-modes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  window.ClanHome={update(data,playerLink,escapeHtml){
    if(!link){
      el('home-filter').addEventListener('input',render);
      el('home-heading').addEventListener('click',e=>{
        const b=e.target.closest('button[data-sort]');
        if(!b)return;
        direction=sort===b.dataset.sort?-direction:b.dataset.sort==='name'?1:-1;
        sort=b.dataset.sort;
        render();
        el('home-heading').querySelector('[data-sort="'+sort+'"]').focus({preventScroll:true});
      });
      el('home-modes').addEventListener('click',e=>{
        const b=e.target.closest('button[data-mode]');
        if(!b)return;
        mode=b.dataset.mode;
        sort='damageDealt';direction=-1;
        render();
      });
    }
    link=playerLink;escape=escapeHtml;
    const players=new Map(data.players.map(p=>[identity(p),p]));
    people=data.roster.entries.map(r=>({...r,...(r.verified?players.get(identity(r)):{}),verified:r.verified}));
    el('home-consoles').textContent=data.platforms.xbox+' Xbox · '+data.platforms.psn+' PlayStation';
    const seasons=[...new Set(people.map(p=>p.clanSeason).filter(Boolean))];
    const number=seasons.length===1&&seasons[0].match(/-(\d+)$/);
    seasonLabel=number?'Season '+number[1]:seasons.length?'Current console season':'Season unavailable';
    render();
  }};
})();
