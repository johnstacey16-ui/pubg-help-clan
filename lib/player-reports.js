'use strict';

// Only pass IDs resolved from saved console accounts. Never forward client queries.
function createReader(endpoint, field, parse, env = process.env, request = globalThis.fetch) {
  const cache = new Map();
  const pending = new Map();
  const unavailable = { status: 'unavailable' };

  async function batch(ids) {
    const auth = Buffer.from(env.PUBGCLANS_USERNAME + ':' + env.PUBGCLANS_PASSWORD).toString('base64');
    const url = new URL('https://www.pubgclans.net/api/' + endpoint);
    url.searchParams.set(ids.length === 1 ? 'player' : 'players', ids.join(','));
    const results = new Map(ids.map(id => [id, { status: 'untracked' }]));
    const response = await request(url, {
      headers: { Authorization: 'Basic ' + auth, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(2500)
    });
    if (response.status === 404) return results;
    if (!response.ok) throw new Error('Player data unavailable');
    const body = await response.json();
    const rows = ids.length === 1 && body.player ? [body.player] : body.players;
    if (!Array.isArray(rows)) throw new Error('Invalid player response');
    const seen = new Set();
    for (const row of rows) {
      const id = row?.player_id;
      if (!results.has(id)) continue;
      results.set(id, seen.has(id) ? unavailable : (parse(row) || unavailable));
      seen.add(id);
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
    for (const { id, player } of entries) {
      const value = cache.get(id)?.value || unavailable;
      if (value.platform) {
        const { platform, ...record } = value;
        player[field] = platform === player.platform ? record : unavailable;
      } else player[field] = value;
    }
  };
}

function parseBot({ bot_percent: percent, bot_strikes: strikes, last_bot_scan: scan }) {
  if (!Number.isSafeInteger(strikes) || strikes < 0) return;
  if (scan === null) return { status: 'never', strikes };
  if (typeof scan === 'string' && Number.isFinite(Date.parse(scan)) &&
      Number.isFinite(percent) && percent >= 0 && percent <= 100)
    return { status: 'scanned', strikes, percent, scannedAt: new Date(scan).toISOString() };
}

function parseBan({ platform, ban_type: type, banned_days: days }) {
  if (!['xbox','psn'].includes(platform) || !Number.isSafeInteger(days) || days < 0) return;
  if (!['Innocent','TemporaryBan','PermanentBan'].includes(type)) return;
  if (type === 'Innocent' && days !== 0) return;
  return { platform, status: 'reported', type, days };
}

const createBotReader = (env, request) => createReader('getbotstats','botStats',parseBot,env,request);
const createBanReader = (env, request) => createReader('getbanhistory','banHistory',parseBan,env,request);
const bots = createBotReader();
const bans = createBanReader();
async function attachPlayerReports(entries) {
  await Promise.all([bots(entries), bans(entries)]);
}
module.exports = { createBotReader, createBanReader, attachPlayerReports };
