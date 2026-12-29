'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBotReader } = require('../lib/bot-stats');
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
