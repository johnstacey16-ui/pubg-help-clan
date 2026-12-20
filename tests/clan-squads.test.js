'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {verifiedMembers,observations,aggregate,publicClanSquads}=require('../lib/web-clan-squads');
const ui=require('../assets/clan-squads');
const id='00336e4b-d659-4497-bfc4-9f6dd705cc71',stamp='2026-12-01T10:00:00Z';
const member=(name,account,platform='xbox',status='matched')=>({gamertag:name,pubg_account_id:'account.'+account,platform,status,is_clan_member:true});
const queue=[member('Alpha','ALPHA'),member('Beta','BETA','psn'),member('Gamma','GAMMA'),member('Pending','PEND','xbox','pending')];
const members=verifiedMembers(queue);
const part=(id,account,kills,damage)=>({id,type:'participant',attributes:{stats:{name:'SameName',playerId:'account.'+account,kills,damageDealt:damage}}});
const roster=(rank,...ids)=>({type:'roster',attributes:{stats:{rank}},relationships:{participants:{data:ids.map(id=>({id}))}}});
function lobby(teams){return{match_id:id,played_at:stamp,compact_match:{data:{id,attributes:{mapName:'Baltic_Main',gameMode:'squad'}},included:[
 part('a','ALPHA',0,100),part('b','BETA',3,200),part('c','GAMMA',2,null),part('d','PEND',99,1000),...teams]}};}
test('same-team matched account identities yield pair and trio subsets without pending members',()=>{
 const r=observations(lobby([roster(1,'a','b','c','d')]),members);
 assert.equal(r.length,4);
 assert.equal(r.filter(x=>x.members.length===2).length,3);
 const trio=r.find(x=>x.members.length===3);
 assert.equal(trio.kills,5);assert.equal(trio.damage,null);assert.equal(trio.placement,1);
 assert.doesNotMatch(JSON.stringify(r),/account\.|SameName|Pending/);
});
test('opposing or multiply assigned participants do not create combinations',()=>{
 assert.equal(observations(lobby([roster(1,'a'),roster(2,'b')]),members).length,0);
 assert.equal(observations(lobby([roster(1,'a','b'),roster(2,'a')]),members).length,0);
 assert.equal(verifiedMembers([...queue,member('Other','ALPHA')]).has('account.ALPHA'),false);
});
test('deduplication and per-field coverage survive page merging and map filtering',()=>{
 const page=aggregate([lobby([roster(1,'a','b','c')]),lobby([roster(1,'a','b','c')])],members);
 assert.equal(page.lobbiesWithGroups,1);
 const rows=ui.mergeRows(page.rows,page.rows);
 const pairs=ui.rankings(rows,{size:2,min:1,search:'beta',sort:'killsPerGame'});
 assert.equal(pairs.length,2);assert.equal(pairs[0].games,2);
 assert.equal(pairs[0].killsPerGame,5);assert.equal(pairs[0].damagePerGame,null);
 assert.equal(pairs[1].damagePerGame,300);
 assert.equal(ui.rankings(rows,{size:3,min:1,map:'Desert_Main'}).length,0);
});
test('invalid windows and cursors are rejected before database reads',async()=>{
 const db={from(){throw Error('unexpected query');}};
 for(const opts of [{days:'31'},{before:'bad',beforeId:id},{beforeId:id}])
  assert.equal((await publicClanSquads(db,opts)).status,400);
});
test('bounded archived lobby query returns only public aggregate rows',async()=>{
 const calls=[];
 const db={from(table){calls.push(table);return{select(){return this},eq(){return this},gte(){return this},lte(){return this},order(){return this},or(){return this},async limit(n){
 calls.push(n);return{data:table==='player_import_queue'?queue:[lobby([roster(1,'a','b')])],error:null};}};}};
 const r=await publicClanSquads(db,{days:'30'},Date.parse('2026-12-11T00:00:00Z'));
 assert.equal(r.status,200);assert.equal(r.body.lobbiesScanned,1);assert.equal(r.body.rows.length,1);
 assert.equal(r.body.verifiedMembers,3);assert.equal(r.body.nextCursor,null);
 assert.deepEqual(calls,['player_import_queue',1000,'pubg_match_lobby_archive',51]);
 assert.doesNotMatch(JSON.stringify(r.body),/account\.|compact_match|SameName/);
});

test('continuation requires a fixed valid window and rejects expired or future dates',async()=>{
 const db={from(){throw Error('unexpected query');}},now=Date.parse('2026-12-11T00:00:00Z');
 for(const opts of [{before:stamp,beforeId:id},{asOf:'2026-12-09T00:00:00.000Z'},{asOf:'2026-12-12T00:00:00.000Z'}])
  assert.equal((await publicClanSquads(db,opts,now)).status,400);
});
