'use strict';
// Actual Google Chrome tests against local synthetic data. No external API calls.
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright-core');
const root=path.join(__dirname,'..');
const modes=['solo','duo','squad','solo-fpp','duo-fpp','squad-fpp'];
const members=Array.from({length:55},(_,i)=>({
 name:'Member '+String(i+1).padStart(2,'0'),platform:'xbox',verified:true,
 status:'matched',is_clan_member:true
}));
const fixture={rosterRevision:2,schemaVersion:1,
 players:members.map((p,i)=>({
  banHistory:i===0?{status:'reported',type:'TemporaryBan',days:3}:{status:'reported',type:'Innocent',days:0},
  clanSeason:'division.bro.official.console-44',
  seasonModes:i===54?{}:{squad:{kills:7,damageDealt:300-i},duo:{kills:2},ranked:{currentRankPoint:1234}},
  strikeHistory:i===0?[{season:'division.bro.official.console-42',strikes:3}]:[],
  botStats:i<4?{status:'scanned',percent:[12,12.01,2,22][i],strikes:[1,0,3,2][i],
   scannedAt:new Date(Date.now()-(i===3?8*86400000:60000)).toISOString()}:undefined,
  name:p.name,platform:'xbox',kills:200-i,wins:5+i,matches:120,
  kd:1.5,winRate:10,updatedAt:'2026-11-03T20:00:00Z',
  advanced:{damage:18000+i*100,assists:40,revives:15,top10:25},
  modes:Object.fromEntries(modes.map(m=>[m,{
   roundsPlayed:30,kills:35,wins:4,damageDealt:6500,
   assists:12,revives:4,top10s:7
  }]))
 })),
 roster:{total:55,verified:55,entries:members,states:{}},
 totals:{kills:10000,wins:300,matches:6000},platforms:{xbox:55,psn:0},
 modeOrder:modes,modeTotals:Object.fromEntries(modes.map(m=>[m,{
  matches:1000,kills:2000,wins:50,damage:55000,assists:150
 }])),lastSync:'2026-11-03T20:00:00Z'
};
const health={status:'ok',last_sync_attempt:'2026-11-03T20:00:00Z',
 season_collection:{latest_result:null,last_finished_at:null},
 cache_health:{schemaVersion:1,checkedAt:'2026-11-04T00:30:00Z',
  cache:{total:8,fresh:4,expired:4,newestFetchedAt:'2026-11-03T20:00:00Z',
   byCategory:{matches:3,player_profiles:1}},
  budget:{reservations:2,limit:10,windowSeconds:65},
  observations:{lifetimePlayers:51,seasonPlayers:1,seasonAttempts:0}}
};
function reply(res,code,body){
 res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
 res.end(JSON.stringify(body));
}
const server=http.createServer(async(req,res)=>{
 const uri=new URL(req.url,'http://127.0.0.1');
 // Vercel serves this analytics route in production; it is intentionally inert
 // in the offline Chrome fixture. Chrome also probes favicon.ico automatically.
 if(uri.pathname==='/_vercel/insights/script.js'){
  res.writeHead(204,{'Content-Type':'text/javascript'});res.end();return;
 }
 if(uri.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}

 if(uri.pathname==='/api/public-stats')return reply(res,200,fixture);
 if(uri.pathname==='/api/health')return reply(res,200,health);
 if(uri.pathname==='/api/public-insights'&&uri.searchParams.get('kind')==='survival')
  return reply(res,200,{schemaVersion:1,kind:'survival',name:members[0].name,
   platform:'xbox',savedAt:'2026-11-03T20:00:00Z',
   stats:{xp:14000,tier:2,level:75,totalMatchesPlayed:240}});
 if(uri.pathname==='/api/public-matches')
  return reply(res,200,{schemaVersion:1,matches:[],count:0});
 // Other pages may read optional endpoints: return a benign synthetic empty
 // payload rather than polluting the Chrome console with fixture 404 errors.
 if(uri.pathname==='/api/public-insights'&&uri.searchParams.get('route')==='clan-weapons')
  return reply(res,200,{
    schemaVersion:1,kind:'clan-weapons',verifiedMembers:2,resolvedConsoleAccounts:2,
    cachedMasteryPlayers:2,contributingPlayers:2,oldestSavedAt:'2026-11-05T10:00:00Z',
    newestSavedAt:'2026-11-07T09:00:00Z',
    note:'Real saved, source-isolated clan weapon report, no PUBG requests',
    weapons:[
      {name:'M416',playersWithRecord:2,sources:{
        official:{players:2,metrics:{
          kills:{value:31,observed:2},damage:{value:3300,observed:2},
          headshots:{value:5,observed:1},longestKill:{value:340,observed:2}},
          leaders:[{name:'Sample Member',platform:'xbox',kills:20,damage:2050},
            {name:'Teammate',platform:'psn',kills:11,damage:1250}]},
        competitive:{players:2,metrics:{kills:{value:9,observed:2}},
          leaders:[{name:'Teammate',platform:'psn',kills:6}]},
        total:{players:2,metrics:{kills:{value:1600,observed:2}},leaders:[]}
      }},
      {name:'BerylM762',playersWithRecord:1,sources:{
        official:{players:1,metrics:{kills:{value:0,observed:1}},
          leaders:[{name:'Sample Member',platform:'xbox',kills:0}]},
        competitive:{players:0,metrics:{},leaders:[]},
        total:{players:1,metrics:{kills:{value:100,observed:1}},leaders:[]}
      }}
    ]
  });
 if(uri.pathname.startsWith('/api/'))return reply(res,200,{
  schemaVersion:1,items:[],matches:[],rows:[],entries:[],error:'No synthetic records'
 });
 // Existing suite checks the combined toolkit. Discord direct links target
 // the *standalone* dashboard, so serve its real entrypoint separately.
 const uriPath=uri.pathname==='/standalone/'?'/index.html':
   (uri.pathname==='/'||uri.pathname==='/dashboard/'||uri.pathname==='/training/')
     ?'/training/index.html':path.posix.normalize(uri.pathname);
 if(uriPath!=='/index.html'&&(uriPath.includes('..')||
    !(/^\/(?:assets|design|training)\/[\w./-]+$/.test(uriPath))))
   return reply(res,404,{error:'Invalid asset'});
 try{
  const file=path.join(root,uriPath.substring(1)),bytes=await fs.readFile(file);
  const ext=path.extname(file),types={
   '.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'
  };
  res.writeHead(200,{'Content-Type':types[ext]||'text/plain'});
  res.end(bytes);
 }catch(error){reply(res,404,{error:'Asset unavailable'});}
});
async function click(page,name){
 if(page.viewportSize().width<=900)await page.locator('#mobile-nav-toggle').click();
 const link=page.locator('#menu-sections [data-section="'+name+'"]');
 const group=link.locator('..');
 if(!await group.evaluate(el=>el.open))await group.locator('summary').click();
 await link.click();
 const parent=await page.locator('#clan-page-select option[value="'+name+'"]').getAttribute('data-parent');
 await page.locator('#page-'+parent).waitFor({state:'visible',timeout:5000});
 assert.equal(await page.locator('#panel-clan').getAttribute('data-view'),name);
}
async function run(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true,
   args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const width of [390,1280]){
   const errors=[],page=await browser.newPage({viewport:{width,height:850}});
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
   page.on('response',response=>{
    if(response.status()>=400 && response.url().startsWith('http://127.0.0.1:'))
      errors.push('HTTP '+response.status()+' '+response.url());
   });
   // Simulate an old roster response from before season stats were included.
   const requests=[];
   await page.route('**/api/public-stats?*',route=>{
    const mode=new URL(route.request().url()).searchParams.get('roster');
    requests.push(mode);
    if(requests.length===1)return route.fulfill({json:{
     schemaVersion:1,players:[],roster:{total:51,entries:members.slice(0,51)}
    }});
    if(requests.length===2)return route.fulfill({json:{
     ...fixture,players:fixture.players.slice(0,34),
     roster:{...fixture.roster,total:34,verified:34,entries:members.slice(0,34)},
     platforms:{xbox:34,psn:0}
    }});
    return route.continue();
   });
   const response=await page.goto('http://127.0.0.1:'+server.address().port+'/dashboard/',{
    waitUntil:'networkidle'});
   assert.equal(response.status(),200);
   await page.locator('#notice').waitFor({state:'hidden',timeout:12000});
   assert.equal(await page.locator('#menu-sections details').count(),7,'7 labelled dashboard groups');
   assert.equal(await page.locator('#menu-sections [data-section]').count(),33,'original sections remain available');
   assert.equal(await page.locator('#clan-page-select option').count(),33);
   assert.equal(await page.locator('.overview-shortcut').count(),4);
   assert.ok(await page.locator('#page-clan').isVisible());
   assert.deepEqual(requests,['v2','fresh']);
   assert.equal(await page.locator('#home-total').textContent(),'34');
   assert.equal(await page.locator('#home-body tr').count(),34);
   assert.equal(await page.locator('#home-body tr:first-child td:nth-child(3)').innerText(),'7');
   await page.locator('#reload').evaluate(button=>button.click());
   await page.waitForFunction(()=>document.querySelector('#home-total').textContent==='55');
   assert.equal(requests[2],'fresh');
   const rules=page.locator('#page-clan .home-rules');
   assert.equal(await rules.locator('summary,button,a').count(),0);
   assert.ok(await rules.locator('div').isVisible());
   assert.match(await rules.innerText(),/above 12%/);
   assert.match(await rules.innerText(),/over 80% bots/);
   assert.match(await rules.innerText(),/rest of the season/);
   assert.equal(await page.locator('#home-body tr').count(),55);
   assert.equal(await page.locator('#home-body .bot-strike').count(),3);
   assert.match(await page.locator('#home-period').innerText(),/Season 44/);
   assert.equal(await page.locator('#home-body tr:first-child td:nth-child(3)').innerText(),'7');
   assert.equal(await page.locator('#home-body tr:last-child td:nth-child(3)').innerText(),'—');
   await page.locator('#home-modes [data-mode="ranked"]').click();
   assert.match(await page.locator('#home-body tr:first-child').innerText(),/1,234/);
   await page.locator('#home-filter').fill('member 03');
   assert.equal(await page.locator('#home-body tr').count(),1);
   await page.locator('#home-modes [data-mode="duo"]').click();
   assert.match(await page.locator('#home-period').innerText(),/duo/i);
   await page.locator('#home-filter').fill('');
   await page.locator('#home-heading [data-sort="kills"]').click();
   assert.equal(await page.locator('#home-body tr').count(),55);
   if(width===1280)await click(page,'overview');
   if(width===390){
    assert.equal(await page.locator('.clan-shortcuts').isVisible(),true);
    await page.locator('.clan-shortcuts [data-section="matches"]').click();
    await page.locator('#page-matches').waitFor({state:'visible'});
    assert.equal(await page.locator('#crumb').textContent(),'Match History');
    await click(page,'overview');
    await page.locator('#page-overview').waitFor({state:'visible'});
   }
   await page.locator('.overview-shortcut[data-match-jump="match-performance-panel"]').click();
   await page.locator('#page-matches').waitFor({state:'visible'});
   assert.equal(await page.locator('#match-performance-panel').count(),1);
   assert.equal(await page.locator('#recent-form-heading').count(),1);
   assert.equal(await page.locator('#match-session-heading').count(),1);
   assert.equal(await page.locator('#match-best-heading').count(),1);
   assert.equal(await page.locator('#match-time-heading').count(),1);
   assert.equal(await page.locator('#match-export-kind').count(),1);
   assert.equal(await page.locator('#h2h-export').count(),1);
   assert.equal(await page.locator('#clan-squad-export').count(),1);
   assert.equal(await page.locator('#clan-weekday-heading').count(),1);
   assert.equal(await page.locator('#h2h-heading').count(),1);
   assert.equal(await page.locator('.match-jump-nav [data-match-jump]').count(),6);
   const playerFirst=await page.evaluate(()=>
    !!(document.getElementById('match-performance-panel')
       .compareDocumentPosition(document.getElementById('clan-pulse-panel'))&
      Node.DOCUMENT_POSITION_FOLLOWING));
   assert.equal(playerFirst,true,'player form must precede clan reports');
   await page.locator('#page-matches [data-go="rivalries"]').click();
   assert.equal(await page.locator('#personal-rivals-panel').isVisible(),true);
   await click(page,'overview');
   await page.locator('.overview-shortcut[data-match-jump="clan-board-panel"]').click();
   await page.locator('#page-matches').waitFor({state:'visible'});
   assert.equal(await page.locator('#clan-board-panel').isVisible(),true);
   assert.equal(await page.locator('#clan-board-coverage').count(),1);
   assert.equal(await page.locator('#clan-squad-heading').count(),1);
   assert.equal(await page.locator('#clan-squad-older').isDisabled(),true);
   await page.locator('#clan-board-platform').selectOption('xbox');
   await page.locator('#clan-board-clear').click();
   assert.equal(await page.locator('#clan-board-platform').inputValue(),'');
   await click(page,'overview');
   const barHeight=await page.locator('#overview-chart .bar-actual').first()
    .evaluate(el=>parseFloat(getComputedStyle(el).height));
   assert.ok(barHeight>2,'Chart bars must render at real numeric heights under strict CSP');
   for(const tab of await page.locator('#clan-page-select option').evaluateAll(nodes=>nodes.map(n=>n.value)))
    await click(page,tab);
   await click(page,'players');
   assert.equal(await page.locator('#roster-table tr').count(),20);
   const robot=page.locator('#roster-table [data-profile="Member 01"] .bot-strike');
   assert.equal(await page.locator('#roster-table .bot-strike').count(),3);
   assert.equal(await page.locator('#ranking-table [data-profile="Member 01"] .bot-strike').count(),1);
   assert.equal(await page.locator('#ranking-table [data-profile="Member 03"], #top-five [data-profile="Member 03"]').count(),0);
   assert.equal(await page.locator('#ranking-table [data-profile="Member 02"], #top-five [data-profile="Member 02"]').count(),0);
   assert.equal(await page.locator('#ranking-table [data-profile="Member 04"]').count(),1,'expired weekly average resets');
   assert.match(await page.locator('#roster-table').innerText(),/Above 12% bots/);
   assert.match(await page.locator('#roster-table').innerText(),/excluded from clan leaderboards for the rest of this season/);
   for(const [id,expected] of [['01','🤖 1 strike'],['02',''],['03','🤖 3 strikes · Excluded'],['04','🤖 2 strikes']]){
    for(const host of ['#home-body','#roster-table']){
     const badge=page.locator(host+' [data-profile="Member '+id+'"] .bot-strike');
     assert.deepEqual(await badge.allTextContents(),expected?[expected]:[]);
    }
   }
   assert.match(await page.locator('#home-body .strike-excluded').innerText(),/Excluded/i);
   assert.match(await page.locator('#roster-table [data-profile="Member 03"] .bot-strike').getAttribute('aria-label'),/Excluded from clan leaderboards for the rest of this season/);
   assert.equal(await robot.count(),1);
   assert.equal(await robot.getAttribute('aria-label'),'1 bot strike');
   assert.equal(await page.locator('#roster-table .ban-history').count(),1);
   await robot.click();
   assert.match(await page.locator('#profile-body .ban-history').innerText(),/Temporary ban · 3 days reported/);
   assert.equal(await page.locator('#profile-name').innerText(),'Member 01 🤖 1 strike');
   assert.match(await page.locator('#profile-body .bot-history-warning').innerText(),/Season 42 .🤖 3 strikes/);
   await page.locator('#profile-close').click();
   await page.locator('#roster-next').click();
   assert.match(await page.locator('#roster-page-label').innerText(),/Page 2 of 3/);
   await click(page,'awards');
   assert.match(await page.locator('#cc-awards-grid').innerText(),/Sharpshooter/);
   await click(page,'health');
   await page.waitForFunction(()=>document.getElementById('health-metrics')
    .textContent.includes('Shared PUBG reservations'));
   assert.match(await page.locator('#health-metrics').innerText(),/2 \/ 10/);
   await click(page,'sources');
   assert.ok(await page.locator('#dictionary-kind option').count()>0);
   await click(page,'survival');

   await click(page,'weapons');
   await page.locator('#clan-weapon-load').click();
   await page.waitForFunction(()=>document.getElementById('clan-weapon-rows')?.textContent.includes('M416'));
   assert.match(await page.locator('#clan-weapon-coverage').innerText(),/Saved mastery responses: 2/);
   assert.match(await page.locator('#clan-weapon-leaders').innerText(),/Sample Member/);

   await page.waitForFunction(()=>document.getElementById('survival-data')
    .textContent.includes('14,000'));
   const languages=page.locator('.help-languages');
   assert.deepEqual(await languages.locator('button').allTextContents(),['English','廣東話','普通话']);
   const switchTo=lang=>languages.locator('[lang="'+lang+'"]').click({timeout:5000});
   await switchTo('yue-Hant');
   assert.match(await page.locator('#home-rules-title').textContent(),/機械人規則同上榜資格/);
   assert.equal(await page.locator('#home-total').textContent(),'55');
   const oldPlayer=await page.locator('#compare-one').inputValue();
   await click(page,'players');
   await page.locator('#search').fill('Member 01');
   assert.equal(await page.locator('#roster-table [data-profile="Member 01"]').count(),1);
   await switchTo('zh-Hans');
   assert.match(await page.locator('#home-rules-title').textContent(),/机器人规则与上榜资格/);
   assert.equal(await page.locator('#search').inputValue(),'Member 01');
   assert.equal(await page.locator('#compare-one').inputValue(),oldPlayer);
   assert.equal(await page.locator('#ranking-table [data-profile="Member 02"]').count(),0);
   assert.equal(await languages.locator('[aria-pressed=true]').textContent(),'普通话');
   assert.ok(await languages.evaluate(e=>e.scrollWidth<=e.clientWidth));
   await switchTo('en');
   assert.match(await page.locator('#home-rules-title').textContent(),/Bot Rules & Leaderboard Eligibility/);
   await switchTo('yue-Hant');
   await page.reload({waitUntil:'networkidle'});
   await page.locator('#notice').waitFor({state:'hidden',timeout:12000});
   assert.equal(await page.locator('html').getAttribute('lang'),'yue-Hant');
   assert.equal(await languages.locator('[aria-pressed=true]').textContent(),'廣東話');
   for(const id of ['panel-sensitivity','current-sensitivities','panel-combat','panel-ttk','panel-range','damage-guide','panel-hit-zone','panel-recoil2','panel-attach','panel-backpack','panel-clan']){
     await page.locator('[data-route="'+id+'"]').first().evaluate(n=>n.click());
     assert.ok(await languages.isVisible());
     await switchTo('zh-Hans');
     assert.match(await page.locator('#active-tool-heading').textContent(),/[一-龥]/);
     await switchTo('yue-Hant');
     assert.ok(await languages.evaluate(e=>e.scrollWidth<=e.clientWidth));
   }
   await switchTo('en');
   assert.equal(await page.locator('#active-tool-heading').textContent(),'Clan Dashboard');
   // Direct Discord links must select the actual saved player and report.
   await page.goto('http://127.0.0.1:'+server.address().port+
     '/standalone/#matches/player/Member%2001/form',{waitUntil:'networkidle'});
   await page.locator('#page-matches').waitFor({state:'visible'});
   assert.equal(await page.locator('#match-player').inputValue(),'Member 01');
   assert.equal(await page.locator('#match-performance-panel').isVisible(),true);
   assert.equal(await page.evaluate(()=>location.hash),
     '#matches/player/Member%2001/form');
   await page.goto('http://127.0.0.1:'+server.address().port+
     '/standalone/#matches/player/Member%2001/rivals',{waitUntil:'networkidle'});
   await page.locator('#page-matches').waitFor({state:'visible'});
   assert.equal(await page.locator('#match-player').inputValue(),'Member 01');
   assert.equal(await page.locator('#personal-rivals-panel').isVisible(),true);
   assert.deepEqual(errors,[],'Browser console errors at '+width+'px');
   console.log('CHROME PASS: '+width+'px; 33 views, saved player links, roster, awards, health, dictionary, survival');
   await page.close();
  }
  console.log('REAL CHROME SMOKE PASS; only local synthetic API fixtures');
 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
