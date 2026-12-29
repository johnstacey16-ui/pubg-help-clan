'use strict';
(()=>{
  const options=[['en','English'],['yue-Hant','廣東話'],['zh-Hans','普通话']];
  const storageKey='help:language';
  const terms=window.pubgTerms,phrases=window.pubgPhrases;
  const originals=new WeakMap(),names=new Set();
  const clean=s=>s.trim().replace(/\s+/g,' ');
  const lookup=(map,k)=>Object.hasOwn(map,k)?map[k][index]:null;
  let language='en',index=-1;
  const bar=document.createElement('div');
  bar.className='help-languages';bar.setAttribute('role','group');
  bar.setAttribute('translate','no');bar.setAttribute('aria-label','Language · 語言 · 语言');
  for(const [code,label] of options){
    const b=document.createElement('button');
    b.type='button';b.lang=code;b.textContent=label;
    b.addEventListener('click',()=>select(code,true));bar.append(b);
  }
  (document.getElementById('app-workspace')||document.getElementById('content')||document.body).prepend(bar);
  // Protect literal identifiers even where a player has chosen a dictionary word.
  const skip='script,style,code,pre,textarea,input[type=hidden],[translate=no],.home-console,#home-title,select[id$="_weapon"],.weapon-name,.wp-name,#profile-name,.topbar-brand-name,.nav-logo,[data-weapon-name]';
  const identifiers=/^(?:PUBG|KRAFTON|DrBeryl\w*|DIOR-M24|Xbox|PSN|PlayStation|[A-Z]{1,4}\d+[A-Za-z\d.-]*|\d+x|AKM|SKS|Beryl M762|Micro UZI|Vector|Mini14|Groza|AUG|FAMAS|ACE32|Mosin Nagant|Kar98k|Win94|AWM|VSS|SLR|Mk12|MK14|DBS|DP-28|MG3|P90|MP5K|UMP45|Tommy Gun|Lynx AMR|Crossbow|Panzerfaust|Erangel|Miramar|Taego|Sanhok|Rondo|Deston|Vikendi|Karakin|Paramo|Haven)$/i;
  const icon=/^([^a-zA-Z0-9一-龥]*)(.*?)([ ↗↘↙↖→←↑↓✓★·:]+)?$/u;
  const tokenKeys=Object.keys(terms).filter(t=>t.length>=3&&!/[^a-z /%-]/.test(t)).sort((a,b)=>b.length-a.length);
  const tokens=new RegExp('\\b(?:'+tokenKeys.join('|')+')\\b','gi');
  const patterns=Object.entries(window.pubgPatterns).map(([source,pair])=>{
    const key=source.replace(/\d+(?:\.\d+)?/g,'#');
    const regex=new RegExp('^'+source.split('#').map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('(\\d+(?:\\.\\d+)?)')+'$','i');
    return {key,regex,pair};
  });
  function template(text){
    const key=text.replace(/\d+(?:\.\d+)?/g,'#');
    for(const p of patterns)if(key===p.key){
      const match=p.regex.exec(text);
      if(match){let i=1;return p.pair[index].replace(/#/g,()=>match[i++]);}
    }
    return null;
  }
  function translate(value){
    if(index<0||!/[A-Za-z]/.test(value))return value;
    const str=clean(value);
    if(identifiers.test(str)||/^([a-z]+[A-Z][a-zA-Z0-9]*|Item_.*|BP_.*)$/.test(str)||/https?:\/\//.test(str))return value;
    const k=str.toLowerCase();
    const [,prefix,core,suffix='']=str.match(icon);
    const key=core.toLowerCase();
    if(names.has(str)&&!Object.hasOwn(terms,k))return value;
    let out=lookup(terms,k)||template(k);
    if(!out&&Object.hasOwn(terms,key))out=prefix+lookup(terms,key)+suffix;
    if(!out&&core.includes(' · ')&&core.split(' · ').every(v=>Object.hasOwn(terms,v.toLowerCase())))out=prefix+core.split(' · ').map(v=>lookup(terms,v.toLowerCase())).join(' · ')+suffix;
    if(!out)out=lookup(phrases,k);
    if(!out&&Object.hasOwn(phrases,key))out=prefix+lookup(phrases,key)+suffix;
    if(!out){
      const pair=(cn,hk)=>index===0?cn:hk;
      const parts=str.split(' · ');
      if(parts.length>1)return value.replace(value.trim(),parts.map(part=>names.has(part)?part:translate(part)).join(' · '));
      out=str.replace(/Active includes anyone with rounds. Core needs a rating of 1,000\+. Ratings pending \((\d+)\/15 reference players\)./i,pair('有参赛记录即为活跃。核心评分需达 1,000。等待评分（样本 $1/15）。','有參賽紀錄就算活躍。核心評分要達 1,000。等候評分（樣本 $1/15）。'))
        .replace(/Active includes anyone with rounds. Core needs a rating of 1,000\+./i,pair('有参赛记录即为活跃。核心评分需达 1,000。','有參賽紀錄就算活躍。核心評分要達 1,000。'))
        .replace(/TPP squads in the last 20 matches/i,pair('最近 20 场中的 TPP 四排','最近 20 場入面嘅 TPP 四排'))
        .replace(/(\d+) of (\d+) plotted/i,pair('已显示 $1 / $2 人','已顯示 $1 / $2 人'))
        .replace(/(\d+) observed axes/i,pair('$1 项指标','$1 項指標'))
        .replace(/(\d+) eligible vs (\d+) live/i,pair('模拟 $1 人符合资格，实际 $2 人','模擬 $1 人符合資格，實際 $2 人'))
        .replace(/since previous snapshot/i,pair('较上次快照','同上次快照比較'))
        .replace(/(\d+) found/i,pair('找到 $1 项','搵到 $1 項'))
        .replace(/Tool (\d+) of (\d+)/i,'工具 $1 / $2')
        .replace(/^(\d+) of (\d+) players$/i,pair('$1 / $2 名玩家','$1 / $2 位玩家'))
        .replace(/^Showing (\d+–\d+) of (\d+) matching members/i,pair('显示 $1，共 $2 名匹配成员','顯示 $1，共 $2 位符合條件嘅成員'))
        .replace(/official members/gi,pair('名正式成员','位正式成員')).replace(/favourites on this device/gi,pair('个本机收藏','個本機收藏'))
        .replace(/Page (\d+) of (\d+)/gi,'第 $1 / $2 頁'.replace('頁',pair('页','頁')))
        .replace(/(\d+) (?:bot )?strikes?/gi,pair('违规 $1 次','違規 $1 次'))
        .replace(/(\d+) days?/gi,'$1 天').replace(/(\d+) rounds?/gi,pair('$1 场','$1 場'))
        .replace(/(\d+) shots?/gi,pair('$1 发','$1 發'))
        .replace(/(\d+) games?/gi,pair('$1 场','$1 場'))
        .replace(tokens,t=>names.has(t)?t:lookup(terms,t.toLowerCase())||t);
    }
    return value.slice(0,value.indexOf(value.trim()))+out+value.slice(value.trimEnd().length);
  }
  function update(node,field,raw,put){
    const m=originals.get(node)||new Map(),prior=m.get(field);
    const src=prior&&prior.view===raw?prior.source:raw;
    const view=translate(src);
    if(src!==view){m.set(field,{source:src,view});originals.set(node,m);}
    else m.delete(field);
    if(view!==raw)put(view);
  }
  function visit(node){
    if(node.nodeType===3){
      const el=node.parentElement;
      if(!el||!node.data.trim()||el.closest(skip))return;
      const text=clean(node.data);
      if(el.dataset?.profile===text||el.dataset?.favourite===text)return;
      if((el.closest('td,th,option,.compare-grid,.lookup-top,[data-readout],#profile-body')||el.tagName==='STRONG')&&
        (names.has(text)||names.has(text.split(' · ')[0])))return;
      if(el.tagName==='OPTION'&&!el.hasAttribute('value')&&index>=0)el.value=el.value;
      update(node,'text',node.data,v=>node.data=v);
      return;
    }
    if(node.nodeType!==1||node.matches(skip))return;
    for(const key of attrs){
      const raw=node.getAttribute(key);
      if(raw)update(node,key,raw,v=>node.setAttribute(key,v));
    }
    for(const child of node.childNodes)visit(child);
  }
  const attrs=['title','placeholder','aria-label','alt','label'];
  const monitor=new MutationObserver(records=>{
    monitor.disconnect();
    try{
      const roots=new Set();
      for(const r of records){
        if(r.type==='childList')for(const n of r.addedNodes)roots.add(n);
        else roots.add(r.target);
      }
      for(const node of roots)if(node.isConnected&&!node.parentElement?.closest(skip))visit(node);
    }finally{watch();}
  });
  function watch(){
    if(index>=0)monitor.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
  }
  function select(code,save){
    if(!options.some(o=>o[0]===code))code='en';
    monitor.disconnect();
    // Restore exact originals before translating the next language.
    if(index>=0){index=-1;visit(document.documentElement);}
    language=code;index=code==='en'?-1:code==='zh-Hans'?0:1;
    document.documentElement.lang=code;
    for(const button of bar.children)button.setAttribute('aria-pressed',String(button.lang===code));
    if(save)try{localStorage.setItem(storageKey,code);}catch{}
    if(index>=0)visit(document.documentElement);
    watch();
    window.dispatchEvent(new Event('help:language'));
  }
  function report(content){
    if(index<0)return content;
    const tags=[...names].sort((a,b)=>b.length-a.length);
    return content.split('\n').map(line=>{
      let safe=line;
      tags.forEach((tag,i)=>{safe=safe.replaceAll(tag,'\uE000'+i+'\uE001');});
      return safe.split('**').map(t=>translate(t)).join('**').replace(/\uE000(\d+)\uE001/g,(_,i)=>tags[i]);
    }).join('\n');
  }
  window.HelpLanguage={translate,report,english(el){return originals.get(el.firstChild)?.get('text')?.source||el.textContent;},register(list){for(const p of list||[])if(p?.name)names.add(p.name);}};
  let saved;try{saved=localStorage.getItem(storageKey);}catch{}
  select(saved,false);
})();
