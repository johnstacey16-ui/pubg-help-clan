'use strict';
const {seasonRows,podium,flagged,exposure}=require('../assets/command-centre');
const prefix='clan:daily:v1:';
async function eligibleDiscord(db,players){
  const entries=players.map(p=>({id:p.pubg_account_id,player:{name:p.gamertag,platform:p.platform}}));
  await require('./player-reports').attachPlayerReports(entries);
  await require('./clan-strikes').applyClanStrikes(db,entries);
  return players.filter((p,i)=>{
    const row=entries[i].player;
    return !flagged(row)&&!(exposure(row)>12);
  });
}
async function read(db,limit=365){
  const {data,error}=await db.from('pubg_endpoint_cache').select('cache_key,payload')
    .like('cache_key',prefix+'%').order('cache_key',{ascending:false}).limit(limit);
  if(error)throw error;
  return data.map(r=>r.payload).filter(r=>r?.stamp&&Array.isArray(r.members)&&Array.isArray(r.leaders));
}
function attach(data,records){
  const key=p=>JSON.stringify([p.platform,p.name.toLowerCase()]);
  const today=new Date().toISOString().slice(0,10);
  const prior=records.find(r=>r.stamp.slice(0,10)<today);
  data.priorRoster=prior?.roster;
  data.priorDay=prior?.stamp;
  for(const p of data.players){
    const history=records.map(r=>r.members.find(m=>key(m)===key(p)&&m.season===p.clanSeason)).filter(Boolean);
    p.previousBot=history.find(m=>Number.isFinite(m.bot)&&Date.parse(m.scan)<Date.parse(p.botStats?.scannedAt))?.bot??null;
    const old=prior?.members.find(m=>key(m)===key(p)&&m.season===p.clanSeason);
    if(old)p.previousStats=old;
  }
}
async function snapshot(db,data){
  const records=await read(db,21);
  attach(data,records);
  const stamp=new Date().toISOString(),day=stamp.slice(0,10);
  if(records[0]?.stamp.slice(0,10)===day)return;
  const model=seasonRows(data);
  const ids=new Set(data.players.map(p=>p.clanSeason));
  if(ids.size!==1||![...ids][0]||!model.scored.some(r=>Number.isFinite(r.R)))return;
  const members=model.scored.map(r=>({name:r.p.name,platform:r.p.platform,season:r.p.clanSeason,
    rating:r.displayScore,rounds:r.R,kpr:r.kPR,bot:r.wBot,scan:r.p.botStats?.scannedAt}));
  const leaders=podium(model).filter(a=>a.winner).map(a=>({title:a.title,name:a.winner.p.name,
    platform:a.winner.p.platform,value:a.format(a.winner)}));
  const payload={season:[...ids][0],stamp,members,leaders,roster:data.roster.entries.map(r=>r.name)};
  const result=await db.from('pubg_endpoint_cache').upsert({cache_key:prefix+day,payload,fetched_at:stamp,
    expires_at:new Date(Date.now()+366*86400000).toISOString()},{onConflict:'cache_key',ignoreDuplicates:true});
  if(result.error)throw result.error;
}
module.exports={snapshot,read,eligibleDiscord};
