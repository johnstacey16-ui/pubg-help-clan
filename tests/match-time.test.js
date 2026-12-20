'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const time=require('../assets/match-time'),lab=require('../assets/match-lab');
test('UTC and UK calendar boundaries, summer time and repeated autumn hour',()=>{
 assert.deepEqual(time.buckets('2026-07-05T23:30:00Z','UTC'),{day:6,hour:23});
 assert.deepEqual(time.buckets('2026-07-05T23:30:00Z','Europe/London'),{day:0,hour:0});
 assert.deepEqual(time.buckets('2026-12-07T00:00:00Z','Europe/London'),{day:0,hour:0});
 assert.deepEqual(time.buckets('2026-10-25T00:30:00Z','Europe/London'),{day:6,hour:1});
 assert.deepEqual(time.buckets('2026-10-25T01:30:00Z','Europe/London'),{day:6,hour:1});
 for(const v of [null,'bad','2026-12-07T01:00:00'])assert.equal(time.buckets(v),null);
});
test('groups unique filtered matches, preserves observed zero and excludes missing dates',()=>{
 const games=[{id:'a',playedAt:'2026-12-07T18:00:00Z',kills:0,damage:0,placement:1},
 {id:'b',playedAt:'2026-12-07T18:59:00Z',kills:null,damage:100,placement:null},
 {id:'c',playedAt:'2026-12-08T19:00:00Z',kills:3,damage:300,placement:7},
 {id:'d',playedAt:null,kills:100}];
 const r=time.personal([...games,games[0]],lab,{group:'hour'});
 assert.equal(r.dated,3);assert.equal(r.undated,1);assert.equal(r.rows.length,24);
 assert.equal(r.rows[18].count,2);assert.equal(r.rows[18].killsPerMatch,0);
 assert.equal(r.rows[18].killsObserved,1);assert.equal(r.rows[18].damagePerMatch,50);
 assert.equal(time.rank(r.rows,'killsPerMatch',2).length,0);
 assert.equal(time.rank(r.rows,'damagePerMatch',2)[0].index,18);
 assert.equal(time.rank(r.rows,'avgPlace',1)[0].index,18);
 assert.equal(r.rows[0].winRate,null);
 assert.equal(time.personal(lab.filter(games,{minKills:'3'}),lab).dated,1);
});
test('weekday averages are weighted by observed games and exclude partial today',()=>{
 const day=(day,games,playerMatches,kills,killsObserved)=>({day,distinctMatches:games,playerMatches,kills,killsObserved,damage:0,damageObserved:0,knownPlacements:0,playerWins:0});
 const r=time.clanWeekdays([day('2026-12-07',2,4,8,4),day('2026-12-08',0,0,0,0),
 day('2026-12-14',4,8,24,8),day('2026-12-15',99,99,99,99)]);
 assert.equal(r[0].dates,2);assert.equal(r[0].gamesPerDay,3);assert.equal(r[0].playerMatches,12);
 assert.equal(r[0].killsPerGame,32/12);assert.equal(r[0].damagePerGame,null);
 assert.equal(r[1].dates,1);assert.equal(r[1].gamesPerDay,0);assert.equal(r[1].winRate,null);
 assert.equal(r[2].gamesPerDay,null);
});
test('both dashboard shells load the shared timing view and provide its controls',()=>{
 const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 for(const p of ['index.html','training/index.html'])for(const id of ['match-time-zone','match-time-group','match-time-metric','match-time-min','match-time-rows','match-time-status','clan-weekday-rows'])
  assert.equal(read(p).split('id="'+id+'"').length,2);
 assert.match(read('index.html'),/assets\/match-time\.js/);
 assert.match(read('training/js/clan-dashboard-loader.js'),/assets\/match-time\.js/);
});
