'use strict';
// Compare verified saved accounts, never infer identity from display names.
const {escapeLike}=require('./pubg-utils');
const {selectSavedConsoleAccount}=require('./saved-console-account');
const {safePlayer,MAX_PLAYERS,MAX_TEAMS}=require('./web-match-lobby');
const ID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const REF_LIMIT=500,LOBBY_LIMIT=50;
const validName=n=>typeof n==='string'&&n===n.trim()&&n.length>0&&n.length<=100&&!/[,\u0000-\u001f\u007f]/.test(n);
const validConsole=p=>['xbox','psn'].includes(p);
const date=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))?new Date(s).toISOString():null;
const label=s=>typeof s==='string'&&s.trim()?s.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,100):'Unknown';
function sharedReferences(left,right){
 const valid=rows=>new Map((rows||[]).filter(r=>typeof r?.match_id==='string'&&ID.test(r.match_id)&&date(r.played_at))
  .map(r=>[r.match_id.toLowerCase(),date(r.played_at)]));
 const a=valid(left),b=valid(right);
 return [...a.keys()].filter(id=>b.has(id)).map(id=>({id,playedAt:a.get(id)}))
  .sort((x,y)=>Date.parse(y.playedAt)-Date.parse(x.playedAt)||x.id.localeCompare(y.id));
}
function compareLobby(row,leftId,rightId){
 const id=row?.match_id,root=row?.compact_match?.data;
 if(typeof id!=='string'||!ID.test(id)||typeof root?.id!=='string'||root.id.toLowerCase()!==id.toLowerCase()||leftId===rightId)return null;
 const source=Array.isArray(row.compact_match.included)?row.compact_match.included:[];
 const parts=source.filter(p=>p?.type==='participant'&&typeof p.id==='string').slice(0,MAX_PLAYERS);
 const a=parts.filter(p=>p.attributes?.stats?.playerId===leftId),b=parts.filter(p=>p.attributes?.stats?.playerId===rightId);
 if(a.length!==1||b.length!==1||a[0].id===b[0].id)return null;
 const teams=source.filter(p=>p?.type==='roster').slice(0,MAX_TEAMS);
 const rosterIndexes=part=>teams.map((r,i)=>({r,i})).filter(({r})=>{
  const ids=r.relationships?.participants?.data;
  return Array.isArray(ids)&&ids.slice(0,8).some(ref=>ref?.id===part.id);
 }).map(x=>x.i);
 const at=rosterIndexes(a[0]),bt=rosterIndexes(b[0]);
 const relation=at.length===1&&bt.length===1?(at[0]===bt[0]?'together':'against'):'unknown';
 const stats=p=>{const s=safePlayer(p,p.id);return{kills:s.kills,damage:s.damage,placement:s.placement,assists:s.assists,knocks:s.knocks};};
 const playedAt=date(row.played_at);if(!playedAt)return null;
 return{matchId:id.toLowerCase(),playedAt,map:label(root.attributes?.mapName),mode:label(root.attributes?.gameMode),
  relation,left:stats(a[0]),right:stats(b[0])};
}
async function read(query){
 const r=await query;if(r.error)throw Error('Saved head-to-head history unavailable');return r.data;
}
async function publicHeadToHead(db,{name,platform,other,otherPlatform,days='30'}={},now=Date.now()){
 if(!validName(name)||!validName(other)||!validConsole(platform)||!validConsole(otherPlatform)||
  !(typeof days==='string'&&/^(7|30|180)$/.test(days)||typeof days==='number'&&[7,30,180].includes(days)))
  return{status:400,body:{error:'Choose two saved console accounts and a 7, 30 or 180 day window'}};
 if(name.toLowerCase()===other.toLowerCase()&&platform===otherPlatform)return{status:400,body:{error:'Choose two different accounts'}};
 const resolve=async(n,p)=>selectSavedConsoleAccount(await read(db.from('players')
  .select('id,gamertag,platform,pubg_account_id').ilike('gamertag',escapeLike(n)).limit(10)),n,p);
 const [a,b]=await Promise.all([resolve(name,platform),resolve(other,otherPlatform)]);
 if(!a.player)return a;if(!b.player)return b;
 if(a.player.pubg_account_id===b.player.pubg_account_id)return{status:400,body:{error:'Choose two different accounts'}};
 const since=new Date(now-Number(days)*86400_000).toISOString(),until=new Date(now).toISOString();
 const refs=player=>read(db.from('clan_match_archive').select('match_id,played_at')
  .eq('player_id',player.id).gte('played_at',since).lte('played_at',until)
  .order('played_at',{ascending:false}).order('match_id',{ascending:false}).limit(REF_LIMIT+1));
 const [ar,br]=await Promise.all([refs(a.player),refs(b.player)]);
 const shared=sharedReferences(ar.slice(0,REF_LIMIT),br.slice(0,REF_LIMIT)),selected=shared.slice(0,LOBBY_LIMIT);
 const byId=new Map();
 // Small bounded queries keep PostgREST URL and response sizes manageable.
 for(let i=0;i<selected.length;i+=10){
  const ids=selected.slice(i,i+10).map(r=>r.id);
  const records=await read(db.from('pubg_match_lobby_archive').select('match_id,played_at,compact_match')
   .in('match_id',ids).gte('played_at',since).lte('played_at',until).limit(10));
  for(const row of records||[])if(ids.includes(row.match_id?.toLowerCase()))byId.set(row.match_id.toLowerCase(),row);
 }
 const matches=selected.map(r=>compareLobby(byId.get(r.id),a.player.pubg_account_id,b.player.pubg_account_id)).filter(Boolean);
 const who=p=>({name:p.gamertag,platform:p.platform});
 return{status:200,body:{schemaVersion:1,kind:'head-to-head',days:Number(days),left:who(a.player),right:who(b.player),
  leftReferences:Math.min(ar.length,REF_LIMIT),rightReferences:Math.min(br.length,REF_LIMIT),
  referenceLimit:REF_LIMIT,referencesTruncated:ar.length>REF_LIMIT||br.length>REF_LIMIT,
  sharedReferences:shared.length,lobbyLimit:LOBBY_LIMIT,lobbiesChecked:selected.length,lobbiesFound:byId.size,
  matches,source:'Saved official PUBG match lobby archive',
  note:'Only shared match IDs in both personal archives are considered, up to 500 references per player and the newest 50 shared lobby reports. Both participant account IDs must match. Team relationship uses official roster assignments; unknown is not against. Individual totals are not direct kills or damage against each other. Missing reports are not inferred; no PUBG requests.'}};
}
module.exports={publicHeadToHead,sharedReferences,compareLobby,REF_LIMIT,LOBBY_LIMIT};
