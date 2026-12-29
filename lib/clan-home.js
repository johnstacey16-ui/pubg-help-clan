'use strict';
const {whitelistStats} = require('./web-stats');

// Use the same console season index as clan eligibility, never a lifetime fallback.
async function attachSeasonModes(db,entries) {
  const targets=new Map();
  for(const {id,player} of entries){
    if(!player.clanSeason || !/^account\.[a-z0-9_-]+$/i.test(id))continue;
    const base='pubg:v1:'+player.platform+'/players/'+id+'/seasons/'+player.clanSeason;
    targets.set(base,{player,ranked:false});
    targets.set(base+'/ranked',{player,ranked:true});
  }
  const keys=[...targets.keys()];
  for(let start=0;start<keys.length;start+=40){
    const group=keys.slice(start,start+40);
    try{
      const {data,error}=await db.from('pubg_endpoint_cache')
        .select('cache_key,payload').in('cache_key',group);
      if(error)continue;
      for(const row of data||[]){
        const target=targets.get(row.cache_key);
        if(!target)continue;
        const {player,ranked}=target;
        const attrs=row.payload?.data?.attributes;
        const modes=ranked?attrs?.rankedGameModeStats:attrs?.gameModeStats;
        for(const mode of ranked?['squad']:['solo','duo','squad']){
          const raw=modes?.[mode];
          if(!raw)continue;
          const stats=whitelistStats(raw);
          if(ranked && Number.isFinite(raw.currentRankPoint))stats.currentRankPoint=raw.currentRankPoint;
          player.seasonModes??={};
          player.seasonModes[ranked?'ranked':mode]=stats;
        }
      }
    }catch{
      console.warn('Current season cache unavailable for roster batch');
    }
  }
}
module.exports={attachSeasonModes};
