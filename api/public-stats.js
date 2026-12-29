'use strict';
const { createClient } = require('@supabase/supabase-js');
const { shapeWebStats } = require('../lib/web-stats');

// Public roster view. Daily observations and season exclusions come from server data.
// No client inputs select accounts or modify saved PUBG statistics.
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  // Share normal reads for one minute on Vercel only. Explicit reloads
  // re-read saved data without reusing a previous roster response.
  res.setHeader('Cache-Control', 'private, no-store');
  if(req.query?.roster!=='fresh')
    res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=60, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Origin', 'https://pubg-help-clan.vercel.app');
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY)
    return res.status(503).json({ error: 'Data source not configured' });
  try {
    const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    if(req.query?.history==='daily'){
      const snapshots=await require('../lib/clan-history').read(db);
      return res.status(200).json({schemaVersion:1,snapshots});
    }
    const data=await loadClan(db);
    return res.status(200).json({...data,rosterRevision:2});
  } catch (error) {
    console.error('Web dashboard snapshot error:', error.message);
    return res.status(503).json({ error: 'Saved PUBG statistics temporarily unavailable' });
  }
};


async function loadClan(db){
    const [roster, players, details] = await Promise.all([
      db.from('player_import_queue')
        .select('gamertag,is_clan_member,status,platform,pubg_account_id')
        .eq('is_clan_member', true).limit(1000),
      db.from('players')
        .select('id,gamertag,platform,pubg_account_id,total_kills,total_wins,matches_played,last_checked')
        .in('platform', ['xbox', 'psn']).limit(1000),
      db.from('player_lifetime_details')
        .select('player_id,game_mode_stats').limit(1000)
    ]);
    if (roster.error || players.error || details.error) throw new Error('Database read failed');
    const botEntries = [];
    const data = shapeWebStats({
      botEntries,
      roster: roster.data || [],
      players: players.data || [],
      details: details.data || []
    });
    await require('../lib/player-reports').attachPlayerReports(botEntries);
    await require('../lib/clan-strikes').applyClanStrikes(db, botEntries);
    await require('../lib/clan-home').attachSeasonModes(db, botEntries);
    try{
      await require('../lib/clan-history').snapshot(db,data);
      data.sharedHistory=true;
    }catch{console.warn('Clan history temporarily unavailable');}
    return data;
}
module.exports.loadClan=loadClan;
