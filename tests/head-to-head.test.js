'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compareLobby,sharedReferences,publicHeadToHead}=require('../lib/web-head-to-head');
const ui=require('../assets/head-to-head');
const id='00336e4b-d659-4497-bfc4-9f6dd705cc71',stamp='2026-12-01T10:00:00Z',left='account.LEFT123',right='account.RIGHT123';
const part=(id,account,kills,damage,place)=>({id,type:'participant',attributes:{stats:{name:'SameName',playerId:account,kills,damageDealt:damage,winPlace:place}}});
const roster=(...ids)=>({type:'roster',relationships:{participants:{data:ids.map(id=>({id}))}}});
function lobby(teams){return{match_id:id,played_at:stamp,compact_match:{data:{id,attributes:{mapName:'Baltic_Main',gameMode:'squad'}},included:[part('a',left,0,100,1),part('b',right,4,null,5),part('c','account.UNRELATED',99,1000,1),...teams]}};}
test('account IDs, not identical names, determine both participants and exact roster relationship',()=>{
 const same=compareLobby(lobby([roster('a','b')]),left,right);
 assert.equal(same.relation,'together');assert.equal(same.left.kills,0);assert.equal(same.right.kills,4);assert.equal(same.right.damage,null);
 assert.equal(compareLobby(lobby([roster('a'),roster('b')]),left,right).relation,'against');
 assert.equal(compareLobby(lobby([roster('a')]),left,right).relation,'unknown');
 assert.equal(compareLobby(lobby([roster('a','b'),roster('a')]),left,right).relation,'unknown');
 assert.equal(compareLobby(lobby([]),left,'account.MISSING'),null);
 assert.doesNotMatch(JSON.stringify(same),/account\.|SameName|UNRELATED/);
});
test('shared references are unique, valid and intersect both saved archives',()=>{
 const row={match_id:id,played_at:stamp};
 assert.equal(sharedReferences([row,row,{match_id:'invalid',played_at:stamp}],[row]).length,1);
 assert.deepEqual(sharedReferences([row],[]),[]);
});
test('paired averages ignore missing values and compare lower placement correctly',()=>{
 const same=compareLobby(lobby([roster('a','b')]),left,right);
 const sums=Object.fromEntries(ui.summary([same]).map(s=>[s.key,s]));
 assert.equal(sums.kills.left,0);assert.equal(sums.kills.rightBetter,1);
 assert.equal(sums.damage.observed,0);assert.equal(sums.damage.left,null);
 assert.equal(sums.placement.leftBetter,1);
 assert.equal(ui.filter([same],'against','','').length,0);
});
test('invalid names, platforms, windows and self comparison are rejected before reads',async()=>{
 const db={from(){throw Error('unexpected read');}};
 const good={name:'Alice',platform:'xbox',other:'Bob',otherPlatform:'psn'};
 for(const patch of [{other:'Bob,Else'},{platform:'auto'},{days:'31'},{other:'Alice',otherPlatform:'xbox'}])
  assert.equal((await publicHeadToHead(db,{...good,...patch})).status,400);
});
test('saved archive route resolves both consoles, verifies participant IDs and returns no account IDs',async()=>{
 const calls=[],players=[{id:1,gamertag:'SameName',platform:'xbox',pubg_account_id:left},{id:2,gamertag:'SameName',platform:'psn',pubg_account_id:right}];
 const db={from(table){calls.push(table);return{select(){return this},ilike(){return this},eq(){return this},gte(){return this},lte(){return this},order(){return this},in(){return this},async limit(){
  return{data:table==='players'?players:table==='clan_match_archive'?[{match_id:id,played_at:stamp}]:[lobby([roster('a'),roster('b')])],error:null};
 }}}};
 const r=await publicHeadToHead(db,{name:'SameName',platform:'xbox',other:'SameName',otherPlatform:'psn',days:'30'},Date.parse('2026-12-11T00:00:00Z'));
 assert.equal(r.status,200);assert.equal(r.body.matches.length,1);assert.equal(r.body.matches[0].relation,'against');
 assert.equal(r.body.left.platform,'xbox');assert.equal(r.body.right.platform,'psn');
 assert.deepEqual(calls.sort(),['clan_match_archive','clan_match_archive','players','players','pubg_match_lobby_archive']);
 assert.doesNotMatch(JSON.stringify(r.body),/account\.|pubg_account_id|compact_match/);
});
