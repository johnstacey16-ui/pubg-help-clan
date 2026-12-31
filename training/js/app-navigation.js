// Navigation owns URLs and visibility. Calculator engines stay mounted.
(function(){
  'use strict';
  const get=id=>document.getElementById(id);
  const all=selector=>Array.from(document.querySelectorAll(selector));
  const tools=all('#app-toolnav [data-route]');
  const picker=get('clan-page-select'), sections=get('menu-sections');
  const search=get('menu-search'), toggle=get('mobile-nav-toggle');
  const main=get('app-main'), title=get('active-tool-heading');
  const clan='panel-clan', home='panel-sensitivity';
  const anchors={
    'panel-combat':['recoil-bias','combat-database','compare-weapons','how-thresholds-work','armor-guide'],
    'panel-sensitivity':['pixel-speed','variable-zoom','sensitivity-panel-scope','sensitivity-panel-vert','sensitivity-panel-res'],
    'damage-guide':['dg_calculation','dg_hit_area','dg_weapon_class','dg_combined'],
    'panel-recoil2':['rc-curves','rc-attachments','rc_chart','rc-spray','rc-values']
  };
  let route='', lastTool=home;
  const clanPage=id=>Array.from(picker.options).some(o=>o.value===id);
  for(const group of picker.querySelectorAll('optgroup')){
    const block=document.createElement('details'), heading=document.createElement('summary');
    block.className='field-group';
    heading.textContent=group.label;
    block.append(heading);
    for(const option of group.children){
      const button=document.createElement('button');
      button.type='button';
      button.dataset.section=option.value;
      button.textContent=option.text;
      block.append(button);
    }
    sections.append(block);
  }
  const groups=all('.field-group');
  const links=all('[data-section]');
  function expand(group){
    for(const item of groups)item.open=item===group;
  }
  for(const group of groups){
    group.querySelector('summary').addEventListener('click',event=>{
      event.preventDefault();
      expand(group.open?null:group);
    });
  }
  function mark(){
    for(const link of links){
      if(route===clan && link.dataset.section===picker.value)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    const target=route===clan?sections.querySelector('[aria-current]'):get('app-toolnav').querySelector('[aria-current]');
    if(!search.value)expand(target?.closest('details'));
  }
  new MutationObserver(mark).observe(get('crumb'),{childList:true});
  const aliases={
    'panel-sensitivity':'scope ads pixel speed zoom vertical resolution',
    'panel-combat':'combat db bias armour', 'panel-backpack':'inventory gear loadout',
    'panel-hit-zone':'combat lab hit zones','panel-recoil2':'spray curves',
    'player-profile':'search gamertag xbox psn',players:'members',matches:'form',
    leaderboard:'rankings',intel:'telemetry',rivalries:'rivals',lobbies:'lobby'
  };
  function filterMenu(){
    const query=search.value.trim().toLowerCase();
    let count=0;
    for(const group of groups){
      const label=group.querySelector('summary').textContent;
      let found=false;
      for(const button of group.querySelectorAll('button')){
        const key=button.dataset.route||button.dataset.section;
        button.hidden=![label,button.textContent,aliases[key]].join(' ').toLowerCase().includes(query);
        if(!button.hidden){found=true;count++;}
      }
      group.hidden=!found;
      if(query)group.open=found;
    }
    if(!query)mark();
    get('menu-status').textContent=!query?'':count?count+' found':'No results. Try “matches” or “scope”.';
    document.querySelector('.sidebar-scroll').scrollTop=0;
  }
  search.addEventListener('input',filterMenu);
  function menu(open,more=false){
    document.body.classList.toggle('sidebar-open',open);
    main.inert=open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',open?'Close toolkit navigation':'Open toolkit navigation');
    if(!open){search.value='';filterMenu();}
    (open?get('menu-close'):toggle).focus({preventScroll:true});
    if(more){
      const area=document.querySelector('.sidebar-scroll');
      area.scrollTop+=sections.getBoundingClientRect().top-area.getBoundingClientRect().top;
    }
  }
  const isOpen=()=>document.body.classList.contains('sidebar-open');
  toggle.addEventListener('click',()=>menu(!isOpen()));
  get('more-clan').addEventListener('click',()=>menu(true,true));
  for(const id of ['menu-close','sidebar-scrim'])get(id).addEventListener('click',()=>menu(false));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen())menu(false);});
  window.addEventListener('resize',()=>{if(innerWidth>900&&isOpen())menu(false);});

  function selectPanel(key){
    const button=tools.find(b=>b.dataset.route===key);
    const id=button.dataset.openPanel;
    route=key;
    if(key!==clan)lastTool=key;
    document.body.dataset.tool=key;
    for(const panel of all('.hub-main')){
      panel.classList.toggle('active',panel.id===id);
      panel.setAttribute('aria-hidden',String(panel.id!==id));
    }
    for(const item of tools){
      item.classList.toggle('active',item===button);
      if(item===button)item.setAttribute('aria-current','page');
      else item.removeAttribute('aria-current');
    }
    const label=button.querySelector('.nav-tool-name');
    title.textContent=window.HelpLanguage?.english(label)||label.textContent;
    const index=get('active-tool-index'), number=tools.indexOf(button)+1;
    index.textContent=String(number).padStart(2,'0')+' / '+tools.length;
    index.setAttribute('aria-label','Tool '+number+' of '+tools.length);
    document.dispatchEvent(new CustomEvent('help:panel-changed',{detail:{id,route:key}}));
  }
  function reveal(hash){
    if(hash==='recoil-bias'){
      document.querySelector('[data-combat-view="handling"][aria-pressed="false"]')?.click();
      const column=all('#wTable .colheader th').find(th=>(window.HelpLanguage?.english(th)||th.textContent).includes('H.Bias'));
      (column||get('combat-database'))?.scrollIntoView({block:'center',inline:'center'});
    }else get(hash)?.scrollIntoView({block:'start'});
  }
  function followHash(){
    const hash=location.hash.slice(1);
    const shared=/^(matches\/)?player\//.test(hash);
    const page=clanPage(hash)?hash:'clan';
    const anchor=Object.keys(anchors).find(key=>anchors[key].includes(hash));
    const next=anchor||tools.find(b=>b.dataset.route===hash)?.dataset.route||
      (shared||clanPage(hash)||location.pathname.startsWith('/dashboard')?clan:home);
    if(route!==next)selectPanel(next);
    const profile=get('profile');
    if(!shared&&profile?.open)profile.close();
    if(next===clan&&!shared&&picker.value!==page){
      picker.value=page;
      picker.dispatchEvent(new Event('change'));
    }
    mark();
    if(anchor)requestAnimationFrame(()=>reveal(hash));
    else if(!shared)window.scrollTo(0,0);
  }
  function navigate(key){
    const url=key===clan||key==='clan'?'/dashboard/':clanPage(key)?'/dashboard/#'+key:'/#'+key;
    if(location.pathname+location.search+location.hash!==url)history.pushState(null,'',url);
    if(isOpen())menu(false);
    followHash();
    title.focus({preventScroll:true});
  }
  for(const button of [...tools,...links]){
    button.addEventListener('click',()=>navigate(button.dataset.route||button.dataset.section));
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a');
    if(!link||event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const key=link.hash.slice(1);
    if(link.hasAttribute('data-return-tool')){event.preventDefault();navigate(lastTool);}
    else if(link.origin===location.origin && (Object.values(anchors).flat().includes(key)||tools.some(b=>b.dataset.route===key))){
      event.preventDefault();navigate(key);
    }
  });
  const copy=get('copy-view');
  let timer;
  copy.addEventListener('click',async()=>{
    const url=location.origin+location.pathname+location.hash;
    try{
      await navigator.clipboard.writeText(url);
      copy.textContent='Link copied';
      clearTimeout(timer);
      timer=setTimeout(()=>{copy.textContent='Copy link';},1800);
    }catch{window.prompt('Copy this link',url);}
  });
  window.addEventListener('popstate',followHash);
  window.addEventListener('hashchange',followHash);
  followHash();
  window.addEventListener('load',()=>{
    const hash=location.hash.slice(1);
    if(Object.values(anchors).flat().includes(hash))reveal(hash);
  });
})();
