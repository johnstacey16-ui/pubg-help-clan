'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBotReader } = require('../lib/player-reports');
const env = { PUBGCLANS_USERNAME: 'test', PUBGCLANS_PASSWORD: 'demo' };
const entry = i => ({ id: 'account.' + i, player: {} });
const row = { player_id:'account.0', bot_strikes:3, bot_percent:0, last_bot_scan:null };

test('batch and single lookups share requests and redact IDs', async () => {
  let calls = 0;
  const read = createBotReader(env, async (url, options) => {
    calls++;
    assert.equal(options.headers.Authorization, 'Basic dGVzdDpkZW1v');
    if (url.searchParams.has('player')) {
      assert.equal(url.searchParams.get('player'), 'account.100');
      return Response.json({player:{...row,player_id:'account.100',last_bot_scan:'2026-12-05T18:32:27Z'}});
    }
    assert.equal(url.searchParams.get('players').split(',').length,100);
    return Response.json({players:[row]});
  });
  const entries = Array.from({length:101}, (_,i)=>entry(i));
  await Promise.all([read(entries), read([entry(0)])]);
  await read(entries);
  assert.equal(calls,2);
  assert.deepEqual(entries[0].player.botStats,{status:'never',strikes:3});
  assert.equal(entries[1].player.botStats.status,'untracked');
  assert.equal(entries[100].player.botStats.percent,0);
  assert.ok(entries.every(e=>!JSON.stringify(e.player).includes('account.')));
});

test('missing credentials, errors and omitted accounts never imply zero bots', async () => {
  const e = entry(0);
  await createBotReader({}, assert.fail)([e]);
  assert.deepEqual(e.player,{});
  for (const status of [400,401,404,500]) {
    await createBotReader(env,async()=>new Response(null,{status}))([e]);
    assert.deepEqual(e.player.botStats,{status:status===404?'untracked':'unavailable'});
  }
});

test('clan exclusions last until the saved console season changes', async () => {
  const { applyClanStrikes } = require('../lib/clan-strikes');
  const cache = new Map();
  const season = id => cache.set('pubg:v1:xbox/seasons',{
    data:[{id,attributes:{isCurrentSeason:true}}]
  });
  const db = {from(table){
    assert.equal(table,'pubg_endpoint_cache');
    return {
      select(){return this;},
      in(field,keys){
        return {data:keys.filter(k=>cache.has(k)).map(k=>({cache_key:k,payload:cache.get(k)}))};
      },
      upsert(rows){
        for(const row of rows)cache.set(row.cache_key,row.payload);
        return {};
      }
    };
  }};
  async function scan(strikes,scannedAt='2026-12-05T18:32:27Z',platform='xbox'){
    const player={platform,botStats:{strikes,scannedAt}};
    await applyClanStrikes(db,[{id:'account.abc',player}]);
    assert.doesNotMatch(JSON.stringify(player),/account\.abc/);
    return player;
  }
  season('season.1');
  const two=await scan(2);
  assert.ok(!two.clanExcluded);
  assert.deepEqual(two.strikeHistory,[{season:'season.1',strikes:2}]);
  assert.ok((await scan(3)).clanExcluded);
  assert.ok((await scan(0)).clanExcluded);
  assert.ok((await scan(undefined)).clanExcluded);
  assert.ok(!(await scan(0,null,'psn')).clanExcluded);
  season('season.2');
  assert.ok((await scan(3)).previousSeasonScan);
  assert.ok(!(await scan(0)).clanExcluded);
  const next=await scan(3,'2026-12-29T18:00:00Z');
  assert.ok(next.clanExcluded);
  assert.deepEqual(next.strikeHistory,[{season:'season.1',strikes:3},{season:'season.2',strikes:3}]);
  assert.deepEqual((await scan(1,'2026-12-29T20:00:00Z')).strikeHistory,next.strikeHistory);
  season('season.3');
  const admin=await scan(300,'2026-12-30T18:00:00Z');
  assert.ok(admin.clanExcluded);
  assert.deepEqual(admin.strikeHistory,next.strikeHistory);
  assert.deepEqual((await scan(undefined)).strikeHistory,next.strikeHistory);
});
