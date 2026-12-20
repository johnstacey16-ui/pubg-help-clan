'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const lab=require('../assets/match-lab'),sessions=require('../assets/match-sessions');
const game=(id,mins,placement,kills,damage)=>({id,playedAt:new Date(Date.UTC(2026,10,30,0,mins)).toISOString(),placement,kills,damage});
test('sessions preserve the inclusive 90-minute boundary and split on longer gaps',()=>{
 const games=[game('a',0,1,2,100),game('b',90,1,3,200),game('c',181,1,0,0),
 game('d',200,null,null,null),game('e',220,1,1,100),{id:'unknown',playedAt:null,placement:1}];
 const before=games.slice(),r=sessions.analyse([...games, games[0]],lab);
 assert.equal(r.sessions.length,2);assert.equal(r.dated,5);assert.equal(r.undated,1);
 assert.deepEqual(r.sessions.map(s=>s.games),[3,2]);
 assert.equal(r.longestWin,2);assert.equal(r.longestTop10,2);
 assert.equal(r.sessions[0].winStreak,1,'unknown placement breaks run');
 assert.equal(r.sessions[0].damageObserved,2);assert.equal(r.sessions[0].damage,100);
 assert.deepEqual(games,before);
});
test('unknown finishes remain unknown, observed non-wins yield zero',()=>{
 assert.equal(sessions.analyse([game('a',0,null,0,0)],lab).longestWin,null);
 assert.equal(sessions.analyse([game('a',0,20,0,0)],lab).longestWin,0);
 assert.equal(sessions.analyse([],lab).longestTop10,null);
});
test('personal bests preserve zero, skip missing and resolve ties by newest date',()=>{
 const a=game('a',0,1,5,null),b=game('b',20,2,5,0),c=game('c',40,4,null,null);
 const r=Object.fromEntries(sessions.personalBests([a,b,c],lab).map(x=>[x.key,x]));
 assert.equal(r.kills.value,5);assert.equal(r.kills.match.id,'b');assert.equal(r.kills.observed,2);
 assert.equal(r.damage.value,0);assert.equal(r.damage.observed,1);assert.equal(r.headshots.value,null);
 assert.equal(sessions.personalBests(lab.filter([a,b,c],{outcome:'win'}),lab)[0].match.id,'a');
});
test('variation requires at least five observed values and includes zero',()=>{
 const all=Array.from({length:5},(_,i)=>game('a'+i,i,1,i,0));
 assert.deepEqual(sessions.variation(all,'damage',lab),{observed:5,mean:0,sd:0});
 assert.equal(sessions.variation(all,'kills',lab).sd,Math.sqrt(2));
 assert.equal(sessions.variation(all.slice(1),'kills',lab).sd,null);
});
test('both HTML shells provide sessions and records with a shared browser module',()=>{
 const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 for(const p of ['index.html','training/index.html'])for(const id of [
 'match-session-rows','match-session-sort','match-session-prev','match-session-next','match-session-page',
 'match-session-status','match-best-rows','match-variation'])assert.equal(read(p).split('id="'+id+'"').length,2);
 assert.match(read('index.html'),/assets\/match-sessions\.js/);
 assert.match(read('training/js/clan-dashboard-loader.js'),/assets\/match-sessions\.js/);
});
