'use strict';
const { currentId } = require('./clan-season-sync');

// A separate namespace keeps clan decisions out of official PUBG responses.
// Read only saved identities and season indexes. No browser-supplied writes.
async function applyClanStrikes(db, entries) {
  const valid = entries.filter(e => /^account\.[a-z0-9_-]{1,96}$/i.test(e.id) &&
    ['xbox','psn'].includes(e.player.platform));
  if (!valid.length) return;
  const cache = () => db.from('pubg_endpoint_cache');
  const key = e => 'clan:strikes:v1:' + e.player.platform + '/' + e.id;
  const index = platform => 'pubg:v1:' + platform + '/seasons';
  try {
    const seasons = await cache().select('cache_key,payload')
      .in('cache_key', [index('xbox'),index('psn')]);
    if (seasons.error) throw seasons.error;
    const ids = new Map(seasons.data.map(r => [r.cache_key,currentId(r.payload)]));
    for (let offset=0; offset<valid.length; offset+=80) {
      const group = valid.slice(offset,offset+80);
      const saved = await cache().select('cache_key,payload').in('cache_key',group.map(key));
      if (saved.error) throw saved.error;
      const previous = new Map(saved.data.map(r => [r.cache_key,r.payload]));
      const writes = [];
      for (const entry of group) {
        const player = entry.player;
        const season = ids.get(index(player.platform));
        const prior = previous.get(key(entry));
        const stats = player.botStats;
        if (season) player.clanSeason = season;
        if (prior && (!season || prior.season === season)) {
          player.clanExcluded = true;
          if (!season || !(stats?.strikes >= 3) ||
              (prior.scan === (stats.scannedAt || null) && prior.strikes === stats.strikes)) continue;
        }
        if (!(stats?.strikes >= 3)) continue;
        // A repeated scan from the last season cannot start another suspension.
        if (prior && prior.scan === (stats.scannedAt || null) && prior.strikes === stats.strikes) {
          player.previousSeasonScan = true;
          continue;
        }
        player.clanExcluded = true;
        if (season) writes.push({
          cache_key:key(entry), payload:{season,scan:stats.scannedAt || null,strikes:stats.strikes},
          fetched_at:new Date().toISOString(),
          expires_at:new Date(Date.now()+365*86400000).toISOString()
        });
      }
      if (writes.length) {
        const result = await cache().upsert(writes,{onConflict:'cache_key'});
        if (result.error) throw result.error;
      }
    }
  } catch {
    // Keep observed strikes usable if the separate season cache is offline.
    console.warn('Clan season strike history temporarily unavailable');
  }
}
module.exports = { applyClanStrikes };
