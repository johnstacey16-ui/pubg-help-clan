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
        // Preserve the highest observed count per season, never add repeated scans.
        // Older v1 records only contain a single exclusion.
        const history = new Map();
        const remember = (id, count) => {
          if (typeof id !== 'string' || !/^[a-z0-9._-]{4,128}$/i.test(id) ||
              !Number.isSafeInteger(count) || count < 1 || count >= 300) return;
          history.set(id, Math.max(history.get(id) || 0,count));
        };
        if (Array.isArray(prior?.history)) {
          for (const row of prior.history) remember(row?.season,row?.strikes);
        }
        if (prior?.scan) remember(prior.season,prior.strikes);
        const sameScan = prior && prior.scan === (stats?.scannedAt || null) &&
          prior.strikes === stats?.strikes;
        const repeated = season && prior && prior.season !== season && sameScan;
        if (repeated) player.previousSeasonScan = true;
        if (!repeated && stats?.scannedAt) remember(season,stats.strikes);
        const historyRows = [...history].map(([season,strikes])=>({season,strikes}));
        if (historyRows.length) player.strikeHistory = historyRows;
        const held = prior && (!season || prior.season === season) &&
          (prior.excluded || prior.strikes >= 3);
        if (held || history.get(season) >= 3 || (!repeated && stats?.strikes >= 3))
          player.clanExcluded = true;
        if (!season || repeated || sameScan || !(stats?.strikes > 0)) continue;
        if (prior?.scan && stats.scannedAt && Date.parse(stats.scannedAt)<Date.parse(prior.scan)) continue;
        writes.push({
          cache_key:key(entry),
          payload:{season,scan:stats.scannedAt || null,strikes:stats.strikes,
            excluded:Boolean(player.clanExcluded),history:historyRows},
          fetched_at:new Date().toISOString(),
          expires_at:'9999-12-31T00:00:00.000Z'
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
