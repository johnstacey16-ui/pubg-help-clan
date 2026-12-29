'use strict';

// Only pass IDs resolved from saved console accounts. Never forward client queries.
function createBotReader(env = process.env, request = globalThis.fetch) {
  const cache = new Map();
  const pending = new Map();
  const unavailable = { status: 'unavailable' };

  async function batch(ids) {
    const auth = Buffer.from(env.PUBGCLANS_USERNAME + ':' + env.PUBGCLANS_PASSWORD).toString('base64');
    const url = new URL('https://www.pubgclans.net/api/getbotstats');
    url.searchParams.set(ids.length === 1 ? 'player' : 'players', ids.join(','));
    const results = new Map(ids.map(id => [id, { status: 'untracked' }]));
    const response = await request(url, {
      headers: { Authorization: 'Basic ' + auth, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(2500)
    });
    if (response.status === 404) return results;
    if (!response.ok) throw new Error('Bot stats unavailable');
    const body = await response.json();
    const rows = ids.length === 1 && body.player ? [body.player] : body.players;
    if (!Array.isArray(rows)) throw new Error('Invalid bot response');
    for (const row of rows) {
      if (!results.has(row?.player_id)) continue;
      const { player_id: id, bot_percent: percent, bot_strikes: strikes, last_bot_scan: scan } = row;
      if (!Number.isSafeInteger(strikes) || strikes < 0) results.set(id, unavailable);
      else if (scan === null) results.set(id, { status: 'never', strikes });
      else if (typeof scan === 'string' && Number.isFinite(Date.parse(scan)) &&
               Number.isFinite(percent) && percent >= 0 && percent <= 100)
        results.set(id, { status: 'scanned', strikes, percent, scannedAt: new Date(scan).toISOString() });
      else results.set(id, unavailable);
    }
    return results;
  }

  return async function attach(entries) {
    if (!env.PUBGCLANS_USERNAME || !env.PUBGCLANS_PASSWORD) return;
    const ids = [...new Set(entries.map(e => e.id).filter(id =>
      typeof id === 'string' && /^account\.[a-z0-9_-]{1,96}$/i.test(id)))];
    const missing = ids.filter(id => !pending.has(id) && !(cache.get(id)?.until > Date.now()));
    while (missing.length) {
      const group = missing.splice(0, 100);
      const job = batch(group).catch(() => new Map()).then(results => {
        for (const id of group) {
          const value = results.get(id) || unavailable;
          cache.set(id, { value, until: Date.now() + (value === unavailable ? 60000 : 900000) });
          pending.delete(id);
        }
        while (cache.size > 3000) cache.delete(cache.keys().next().value);
      });
      for (const id of group) pending.set(id, job);
    }
    await Promise.all(new Set(ids.map(id => pending.get(id))));
    for (const { id, player } of entries) player.botStats = cache.get(id)?.value || unavailable;
  };
}

module.exports = { createBotReader, attachBotStats: createBotReader() };
