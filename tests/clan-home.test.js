'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {attachSeasonModes}=require('../lib/clan-home');
test('clan home joins only the active season for each verified account and console',async()=>{
  const entries=['psn','xbox'].map(platform=>({id:'account.abc',player:{
    platform,clanSeason:'division.bro.official.console-44',modes:{squad:{kills:900}}
  }}));
  entries.push({id:'account.missing',player:{platform:'psn'}});
  const db={from(name){
    assert.equal(name,'pubg_endpoint_cache');
    return {select(){return this;},in(column,keys){
      assert.equal(keys.length,4);
      assert.ok(keys.every(key=>key.includes('/seasons/division.bro.official.console-44')));
      return {data:keys.filter(k=>k.includes(':psn/')).map(cache_key=>({
        cache_key,payload:{data:{attributes:{
          gameModeStats:{squad:{kills:2,roundMostKills:1,private:'secret'},solo:{wins:0}},
          rankedGameModeStats:{squad:{kills:8,currentRankPoint:1234}}
        }}}
      }))};
    }};
  }};
  await attachSeasonModes(db,entries);
  assert.deepEqual(entries[0].player.seasonModes,{
    solo:{wins:0},squad:{kills:2,roundMostKills:1},ranked:{kills:8,currentRankPoint:1234}
  });
  assert.equal(entries[1].player.seasonModes,undefined);
  assert.equal(entries[2].player.seasonModes,undefined);
  assert.equal(entries[0].player.modes.squad.kills,900);
});
