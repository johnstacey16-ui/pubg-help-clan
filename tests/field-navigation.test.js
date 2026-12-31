'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=path=>fs.readFileSync(path,'utf8');
const html=read('training/index.html');
const nav=read('training/js/app-navigation.js');
const site=read('assets/site.js');
const options=Array.from(html.matchAll(/<option value="([^"]+)" data-parent="([^"]+)">([^<]*)</g),
  ([,value,parent,text])=>({value,dataset:{parent},text}));
const routes=Array.from(html.matchAll(/data-route="([^"]+)" data-open-panel="([^"]+)"/g),
  ([,route,openPanel])=>({dataset:{route,openPanel}}));

test('Every toolkit route maps to one mounted engine, including shared controls',()=>{
  assert.equal(new Set(routes.map(r=>r.dataset.route)).size,11);
  for(const {dataset:{route,openPanel}} of routes){
    assert.ok(html.includes('id="'+openPanel+'" class="hub-main'),route);
    assert.ok(html.includes('id="'+route+'"'),route);
  }
  assert.equal((html.match(/class="card combat-engine-controls">/g)||[]).length,2);
  assert.doesNotMatch(html,/data-(page|section)="roadmap"/);
  assert.deepEqual(Array.from(html.matchAll(/data-section="([^"]+)"/g),m=>m[1]),
    ['clan','players','leaderboard','matches']);
  assert.ok(html.includes('id="more-clan"'));
});

test('Cold toolkit URLs and internal anchors select their owning view',()=>{
  const state={tools:routes,home:'panel-sensitivity',clan:'panel-clan',location:{pathname:'/'},
    selectPanel:key=>{state.selected=key;},clanPage:()=>false,route:null,
    get:()=>null,mark:()=>{},requestAnimationFrame:()=>{},window:{scrollTo(){}},picker:{value:'clan'}};
  vm.runInNewContext(nav.slice(nav.indexOf('const anchors='),nav.indexOf('let route='))+
    nav.slice(nav.indexOf('function followHash'),nav.indexOf('function navigate')),state);
  for(const [hash,key] of [['','panel-sensitivity'],...routes.map(({dataset:{route}})=>[route,route]),
    ['rc-spray','panel-recoil2'],['dg_combined','damage-guide'],['recoil-bias','panel-combat'],
    ['variable-zoom','panel-sensitivity'],['player/xbox/name','panel-clan']]){
    state.location.hash='#'+hash;
    state.followHash();
    assert.equal(state.selected,key,hash);
  }
});

test('All dashboard links resolve and each switch exposes one parent page',()=>{
  const pages=Array.from(html.matchAll(/class="page" id="(page-[^"]+)"/g),m=>({id:m[1]}));
  const elements={'clan-page-select':{options},'panel-clan':{dataset:{}},crumb:{}};
  const $=key=>elements[key];
  const state={$,current:'overview',insightNames:{},seasonName:null,data:null,window:{scrollTo(){}},document:{getElementById:$,
    querySelectorAll:selector=>selector==='.page'?pages:[]}};
  vm.runInNewContext(site.slice(site.indexOf('var visibleSection'),site.indexOf('function chart(')),state);
  assert.equal(new Set(options.map(o=>o.value)).size,33);
  for(const option of options){
    const location={pathname:'/',hash:'#'+option.value,replace(url){this.redirect=url;}};
    vm.runInNewContext(read('training/legacy-dashboard-hashes.js'),{window:{location}});
    assert.equal(location.redirect,'/dashboard/'+location.hash);
    state.go(option.value,true);
    assert.equal(elements['panel-clan'].dataset.view,option.value);
    assert.deepEqual(pages.filter(p=>!p.hidden).map(p=>p.id),['page-'+option.dataset.parent]);
  }
  let requests=0;
  state.data={};
  state.matchName='Player';
  state.loadCachedMatches=()=>{requests++;state.lastMatchChoice=state.matchName;};
  for(const page of ['matches','rivalries','scouting','lobbies','intel','match-lab'])state.go(page,true);
  assert.equal(requests,1);
  state.matchName='Another player';
  state.go('matches',true);
  assert.equal(requests,2);
});
