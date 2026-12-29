'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBanReader } = require('../lib/player-reports');
const env = { PUBGCLANS_USERNAME:'test', PUBGCLANS_PASSWORD:'demo' };
const entry = i => ({id:'account.'+i,player:{platform:'psn'}});
const row = { player_id:'account.0', player_name:'Private', platform:'psn',
  ban_type:'TemporaryBan', banned_days:3 };

test('server-only ban reader splits, caches and validates reports by ID and platform',async()=>{
  let calls=0;
  const read=createBanReader(env,async(url,opts)=>{
    calls++;
    assert.equal(url.origin+url.pathname,'https://www.pubgclans.net/api/getbanhistory');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Basic dGVzdDpkZW1v');
    if(url.searchParams.has('player')){
      assert.equal(url.searchParams.get('player'),'account.100');
      return Response.json({player:{...row,player_id:'account.100',ban_type:'Innocent',banned_days:0}});
    }
    assert.equal(url.searchParams.get('players').split(',').length,100);
    return Response.json({players:[{...row,player_id:'account.1',platform:'xbox'},row,
      {...row,player_id:'account.2',banned_days:-1},
      {...row,player_id:'account.3',ban_type:'Unknown'},
      {...row,player_id:'account.4',ban_type:'Innocent'},
      {...row,player_id:'account.5',ban_type:'PermanentBan',banned_days:0},
      {...row,player_id:'account.6'},{...row,player_id:'account.6'}]});
  });
  const list=Array.from({length:101},(_,i)=>entry(i));
  await Promise.all([read(list),read([entry(0)])]);
  await read(list);
  assert.equal(calls,2);
  const results=list.map(e=>e.player.banHistory);
  assert.deepEqual(results[0],{status:'reported',type:'TemporaryBan',days:3});
  for(const i of [1,2,3,4,6])assert.equal(results[i].status,'unavailable');
  assert.equal(results[5].type,'PermanentBan');
  assert.equal(results[7].status,'untracked');
  assert.deepEqual(results[100],{status:'reported',type:'Innocent',days:0});
  assert.doesNotMatch(JSON.stringify(results),/account\.|Private|demo/);
});

test('missing credentials and failed requests cannot imply an innocent result',async()=>{
  const e=entry(0);
  await createBanReader({},assert.fail)([e]);
  assert.equal(e.player.banHistory,undefined);
  for(const status of [400,401,404,429,500]){
    await createBanReader(env,async()=>new Response(null,{status}))([e]);
    assert.deepEqual(e.player.banHistory,{status:status===404?'untracked':'unavailable'});
  }
});
