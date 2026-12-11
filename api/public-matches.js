'use strict';
const { createClient } = require('@supabase/supabase-js');
const { cachedPlayerMatches } = require('../lib/web-match-intel');
const { publicTelemetry, publicRivalTrends } = require('../lib/web-telemetry');
const { publicClanMatchBoard } = require('../lib/web-clan-match-board');
const { publicClanMatchRecords } = require('../lib/web-clan-records');
const { publicClanActivity } = require('../lib/web-clan-activity');
const { publicMatchLobby } = require('../lib/web-match-lobby');
const { publicLobbyOpponents }=require('../lib/web-lobby-opponents');
const {publicHeadToHead}=require('../lib/web-head-to-head');
const {publicClanSquads}=require('../lib/web-clan-squads');
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=120');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
  const name=req.query?.name,route=req.query?.route;
  const platform=req.query?.platform??'auto';
  if(route!==undefined && !['telemetry','rivals','lobby','opponents','clan-board','clan-records','clan-activity','head-to-head','clan-squads'].includes(route))
    return res.status(400).json({error:'Unknown match route'});
  if(!['clan-board','clan-records','clan-activity','clan-squads'].includes(route) && (typeof name!=='string' || !name.trim() || name.length>100))
    return res.status(400).json({error:'Invalid PUBG gamertag'});
  if(!['auto','xbox','psn'].includes(platform))
    return res.status(400).json({error:'Invalid console selection'});
  if(!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY)
    return res.status(503).json({error:'Saved data source unavailable'});
  try{
    const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_KEY,{
      auth:{autoRefreshToken:false,persistSession:false}
    });
    const result=route==='clan-squads'?await publicClanSquads(db,{days:req.query?.days,before:req.query?.before,beforeId:req.query?.beforeId,asOf:req.query?.asOf}):
      route==='head-to-head'?await publicHeadToHead(db,{name,platform,other:req.query?.other,otherPlatform:req.query?.otherPlatform,days:req.query?.days}):
      route==='clan-activity'?await publicClanActivity(db,req.query?.days):
      route==='clan-records'?await publicClanMatchRecords(db,req.query?.days):
      route==='clan-board'?await publicClanMatchBoard(db,req.query?.days):
      route==='telemetry'?await publicTelemetry(db,{name,platform,match:req.query?.match}):
      route==='lobby'?await publicMatchLobby(db,{name,platform,match:req.query?.match}):
      route==='opponents'?await publicLobbyOpponents(db,{name,platform,
        days:req.query?.days,map:req.query?.map,mode:req.query?.mode,
        sort:req.query?.sort,opponent:req.query?.opponent}):
      route==='rivals'?await publicRivalTrends(db,{name,platform,
        days:req.query?.days,map:req.query?.map,mode:req.query?.mode,
        opponent:req.query?.opponent}):
      await cachedPlayerMatches(db,name,platform,req.query?.before,req.query?.beforeId);
    if(route)res.setHeader('Cache-Control','private, no-store');
    if(result.body?.retryAfterSeconds)res.setHeader('Retry-After',String(result.body.retryAfterSeconds));
    return res.status(result.status).json(result.body);
  }catch(error){
    console.error('Cached web match lookup failed:',error.message);
    return res.status(503).json({error:'Cached match records temporarily unavailable'});
  }
};
