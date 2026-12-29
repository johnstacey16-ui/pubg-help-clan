'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {snapshot,read}=require('../lib/clan-history');
const {seasonRows,podium,exposure,flagged}=require('../assets/command-centre');
const day=86400000;
function roster(){
  const players=Array.from({length:20},(_,i)=>({name:'Member'+i,platform:i%2?'xbox':'psn',
    clanSeason:'console-44',verified:true,botStats:{status:'scanned',percent:12,strikes:0,
      scannedAt:new Date(Date.now()-3600000).toISOString()},
    seasonModes:{squad:{roundsPlayed:100,top10s:30,revives:4,kills:10+i,wins:2,assists:12,damageDealt:13000+i}}}));
  return {players,roster:{total:players.length,entries:players}};
}
test('Weekly threshold, held strikes and season rollover remain distinct',()=>{
  const data=roster(),[a,b,c,d,e]=data.players;
  b.botStats.percent=12.01;
  c.clanExcluded=true;
  d.botStats.strikes=3;
  e.previousSeasonScan=true;e.botStats.strikes=3;
  assert.equal(exposure(a),12);
  assert.equal(flagged(b),false);
  assert.equal(flagged(d),true);
  assert.equal(flagged(e),false);
  const model=seasonRows(data);
  assert.deepEqual(model.scored.slice(0,5).map(x=>x.eligible),[true,false,false,false,false]);
  assert.equal(model.scored[1].tier,'Watch');
  assert.equal(model.scored[2].tier,'Bot farmers');
  assert.ok(podium(model).every(a=>!a.winner||a.winner.eligible));
  b.botStats.scannedAt=new Date(Date.now()-day*8).toISOString();
  assert.equal(exposure(b),null);
});
test('Shared snapshots only write once daily and separate seasons',async()=>{
  const records=[];
  const db={from(){return this},select(){return this},like(){return this},order(){return this},
    limit(n){return {data:records.slice(0,n)}},upsert(row,options){
      assert.equal(options.ignoreDuplicates,true);
      records.unshift(row);return {error:null};
    }};
  const data=roster();
  await snapshot(db,data);await snapshot(db,data);
  assert.equal(records.length,1);
  const [saved]=await read(db);
  assert.equal(saved.members.length,20);
  assert.equal(saved.leaders.length,6);
  assert.ok(Number.isFinite(saved.members[0].rating));
  saved.stamp=new Date(Date.now()-day).toISOString();
  const updated=roster();
  updated.players[0].botStats.scannedAt=new Date().toISOString();
  await snapshot(db,updated);
  assert.equal(updated.players[0].previousBot,12);
  assert.equal(updated.players[0].previousStats.rating,saved.members[0].rating);
  const next=roster();next.players.forEach(p=>p.clanSeason='console-45');
  await snapshot(db,next);
  assert.equal(next.players[0].previousStats,undefined);
  assert.equal(next.players[0].previousBot,null);
});
