'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const exp=require('../assets/stats-export'),lab=require('../assets/match-lab'),sessions=require('../assets/match-sessions'),timing=require('../assets/match-time');
const source={name:'=Player',platform:'xbox',source:'Saved archive',nextCursor:{before:'secret-cursor'}};
const all=Array.from({length:125},(_,i)=>({id:'match-'+i,playedAt:new Date(Date.UTC(2026,11,7,0,i)).toISOString(),map:'Baltic_Main',
 mode:'squad',kills:i===0?0:2,damage:null,placement:1,squad:[{name:'@Friend',isSelf:false}],pubg_account_id:'account.SECRET',telemetryURL:'secret-url'}));
const args={source,all,filtered:lab.filter(all,{minKills:'2'}),filters:{minKills:'2'},lab,sessions,timing};
test('formula-safe CSV text, quoted names, numeric zero and missing values',()=>{
 assert.equal(exp.cell('=SUM(1,2)'),'"\'=SUM(1,2)"');
 assert.equal(exp.cell('  @name'),'"\'  @name"');
 assert.equal(exp.cell('\tname'),'"\'\tname"');
 assert.equal(exp.cell('Name,"quoted"'),'"Name,""quoted"""');
 assert.equal(exp.cell(0),'"0"');assert.equal(exp.cell(null),'""');
 assert.equal(exp.cell(undefined),'""');assert.equal(exp.cell(-2),'"-2"');
});
test('individual export includes every filtered loaded record, not just first hundred',()=>{
 const c=exp.playerReport('matches',args);
 assert.equal(c.trimEnd().split('\r\n').length,125);
 assert.match(c,/"loadedMatches","includedMatches","moreArchivePages"/);
 assert.match(c,/"125","124","true","filtered loaded matches"/);
 assert.match(c,/"'=Player"/);
 assert.doesNotMatch(c,/account\.SECRET|secret-cursor|secret-url/);
 const zero=exp.playerReport('matches',{...args,filtered:[all[0]]});
 assert.match(zero,/"1","0","",""/);
});
test('sessions ignore filters explicitly, personal bests and timing use filtered rows',()=>{
 const s=exp.playerReport('sessions',args);
 assert.match(s,/all loaded matches \(ignores search filters\)/);
 assert.match(s,/"125","125","true"/);
 assert.match(s,/"gapMinutes"/);
 const b=exp.playerReport('bests',args);
 assert.match(b,/"125","124","true"/);assert.match(b,/"kills","2","124"/);
 const t=exp.playerReport('timing',{...args,timeOptions:{zone:'Europe/London',group:'hour',metric:'killsPerMatch',min:5}});
 assert.equal(t.trimEnd().split('\r\n').length,25);assert.match(t,/Europe\/London/);
});
test('comparison export records filters, paired values and blanks without account IDs',()=>{
 const row={playedAt:'2026-12-07T00:00:00Z',map:'Baltic_Main',mode:'squad',relation:'against',left:{kills:0,damage:null},right:{kills:5,damage:100},account:'account.SECRET'};
 const data={left:{name:'A',platform:'xbox'},right:{name:'B',platform:'psn'},days:30,matches:[row],referencesTruncated:true};
 const c=exp.headToHead(data,[row],{relation:'against'});
 assert.match(c,/"referencesTruncated"/);assert.match(c,/"against","0","5","","100"/);
 assert.doesNotMatch(c,/account\.SECRET/);
});
test('squad export supports all filtered rows and keeps incomplete totals blank',()=>{
 const r={members:[{name:'A',platform:'xbox'},{name:'B',platform:'psn'}],games:4,knownPlacements:0,wins:0,winRate:null,averagePlacement:null,killsObserved:1,kills:0,killsPerGame:0,damageObserved:0,damage:0,damagePerGame:null};
 const data={days:30,asOf:'2026-12-07T00:00:00Z',verifiedMembers:51,lobbiesScanned:50,lobbiesWithGroups:20,nextCursor:{}};
 const c=exp.squads(data,Array.from({length:101},()=>r),{size:2,min:3});
 assert.equal(c.trimEnd().split('\r\n').length,102);
 assert.match(c,/"4","0","","","","1","0","0","0","","",""/);
});
test('both shells include export controls and load the shared exporter',()=>{
 const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 for(const p of ['index.html','training/index.html'])for(const id of ['match-export','match-export-kind','h2h-export','clan-squad-export'])
  assert.equal(read(p).split('id="'+id+'"').length,2);
 assert.match(read('index.html'),/assets\/stats-export\.js/);
 assert.match(read('training/js/clan-dashboard-loader.js'),/assets\/stats-export\.js/);
});
