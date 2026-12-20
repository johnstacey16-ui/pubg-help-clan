'use strict';
// Bounded, cache-only analysis of official roster assignments and matched clan IDs.
const {safePlayer,number}=require('./web-match-lobby');
const {createHash}=require('node:crypto');
const PAGE=50,ID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ACCOUNT=/^account\.[a-z0-9_-]{3,150}$/i;
const date=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))?new Date(s).toISOString():null;
const text=s=>typeof s==='string'&&s.trim()?s.slice(0,100):'Unknown';
const consoleName=p=>['xbox','psn'].includes(p);
function verifiedMembers(queue){
 const byAccount=new Map(),ambiguous=new Set();
 for(const r of queue||[]){
  if(r?.is_clan_member!==true||r.status!=='matched'||!consoleName(r.platform)||
   typeof r.pubg_account_id!=='string'||!ACCOUNT.test(r.pubg_account_id)||
   typeof r.gamertag!=='string'||!r.gamertag.trim()||r.gamertag.length>100)continue;
  const member={name:r.gamertag,platform:r.platform};
  if(byAccount.has(r.pubg_account_id))ambiguous.add(r.pubg_account_id);
  byAccount.set(r.pubg_account_id,member);
 }
 for(const id of ambiguous)byAccount.delete(id);
 // A public console/name key must map to only one saved account.
 const count=new Map(),key=m=>JSON.stringify([m.platform,m.name.toLowerCase()]);
 for(const member of byAccount.values())count.set(key(member),(count.get(key(member))||0)+1);
 for(const [id,m] of byAccount)if(count.get(key(m))!==1)byAccount.delete(id);
 return byAccount;
}
function combinations(items,size){
 const out=[];
 function visit(start,chosen){
  if(chosen.length===size){out.push(chosen);return;}
  for(let i=start;i<=items.length-(size-chosen.length);i++)visit(i+1,[...chosen,items[i]]);
 }
 visit(0,[]);return out;
}
function observations(row,members){
 const source=row?.compact_match,root=source?.data,playedAt=date(row?.played_at);
 if(!playedAt||typeof row.match_id!=='string'||!ID.test(row.match_id)||
   typeof root?.id!=='string'||root.id.toLowerCase()!==row.match_id.toLowerCase()||
   !Array.isArray(source.included))return [];
 const parts=source.included.filter(p=>p?.type==='participant'&&typeof p.id==='string').slice(0,150);
 const rosters=source.included.filter(p=>p?.type==='roster').slice(0,150);
 const idCounts=new Map(),accountCounts=new Map(),assigned=new Map();
 const inc=(map,k)=>map.set(k,(map.get(k)||0)+1);
 for(const p of parts){inc(idCounts,p.id);inc(accountCounts,p.attributes?.stats?.playerId);}
 const teams=rosters.map(r=>{
  const refs=r.relationships?.participants?.data;
  const ids=new Set((Array.isArray(refs)?refs.slice(0,8):[]).map(x=>x?.id).filter(x=>typeof x==='string'));
  for(const id of ids)inc(assigned,id);
  return{r,ids};
 });
 const results=[];
 for(const {r,ids} of teams){
  const team=parts.filter(p=>ids.has(p.id)&&idCounts.get(p.id)===1&&assigned.get(p.id)===1&&
   accountCounts.get(p.attributes?.stats?.playerId)===1&&members.has(p.attributes?.stats?.playerId))
   .map(p=>({member:members.get(p.attributes.stats.playerId),stats:safePlayer(p,p.id)}));
  // PUBG console squad combinations of two to four clan members. A pair can
  // also be a subset of a larger squad; no claims about non-clan teammates.
  if(team.length<2||team.length>4)continue;
  const rank=number(r.attributes?.stats?.rank);
  const placement=Number.isInteger(rank)&&rank>=1&&rank<=150?rank:null;
  for(let size=2;size<=team.length;size++)for(const group of combinations(team,size)){
   const names=group.map(p=>p.member).sort((a,b)=>a.platform.localeCompare(b.platform)||a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
   const sum=key=>group.every(p=>p.stats[key]!==null)?group.reduce((n,p)=>n+p.stats[key],0):null;
   results.push({members:names,placement,kills:sum('kills'),damage:sum('damage'),playedAt,
    map:text(root.attributes?.mapName),mode:text(root.attributes?.gameMode)});
  }
 }
 return results;
}
function aggregate(rows,members){
 const groups=new Map(),seen=new Set();let lobbiesWithGroups=0;
 for(const row of rows||[]){
  if(typeof row?.match_id!=='string'||seen.has(row.match_id.toLowerCase()))continue;
  seen.add(row.match_id.toLowerCase());
  const events=observations(row,members);
  if(events.length)lobbiesWithGroups++;
  for(const e of events){
   const key=JSON.stringify([e.members,e.map,e.mode]);
   if(!groups.has(key))groups.set(key,{members:e.members,map:e.map,mode:e.mode,games:0,
    knownPlacements:0,wins:0,placementTotal:0,killsObserved:0,kills:0,damageObserved:0,damage:0,latest:e.playedAt});
   const g=groups.get(key);g.games++;
   if(e.placement!==null){g.knownPlacements++;g.wins+=Number(e.placement===1);g.placementTotal+=e.placement;}
   if(e.kills!==null){g.killsObserved++;g.kills+=e.kills;}
   if(e.damage!==null){g.damageObserved++;g.damage+=e.damage;}
   if(e.playedAt>g.latest)g.latest=e.playedAt;
  }
 }
 return{rows:[...groups.values()],lobbiesWithGroups};
}
function cursor(before,beforeId){
 if(before===undefined&&beforeId===undefined)return null;
 if(typeof before!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(before)||
  !date(before)||typeof beforeId!=='string'||!ID.test(beforeId))return false;
 return{before,beforeId};
}
async function read(query){
 const r=await query;if(r.error||!Array.isArray(r.data))throw Error('Saved squad records unavailable');return r.data;
}
async function publicClanSquads(db,{days='30',before,beforeId,asOf}={},now=Date.now()){
 const start=cursor(before,beforeId);
 const anchor=asOf===undefined?now:typeof asOf==='string'&&date(asOf)===asOf?Date.parse(asOf):NaN;
 if(!Number.isFinite(anchor)||anchor>now||anchor<now-86400_000||(start&&asOf===undefined))
  return{status:400,body:{error:'Invalid or expired squad archive window; reload the first page'}};
 if(start===false||!(typeof days==='string'&&/^(7|30|180)$/.test(days)||typeof days==='number'&&[7,30,180].includes(days)))
  return{status:400,body:{error:'Choose a supported squad history window and cursor'}};
 const queue=await read(db.from('player_import_queue').select('gamertag,platform,pubg_account_id,status,is_clan_member')
  .eq('is_clan_member',true).eq('status','matched').limit(1000));
 const members=verifiedMembers(queue);
 const rosterVersion=createHash('sha256').update(JSON.stringify([...members.entries()].sort((a,b)=>a[0].localeCompare(b[0])))).digest('hex');
 const since=new Date(anchor-Number(days)*86400_000).toISOString(),until=new Date(anchor).toISOString();
 let query=db.from('pubg_match_lobby_archive').select('match_id,played_at,compact_match')
  .gte('played_at',since).lte('played_at',until).order('played_at',{ascending:false}).order('match_id',{ascending:false});
 if(start)query=query.or('played_at.lt.'+start.before+',and(played_at.eq.'+start.before+',match_id.lt.'+start.beforeId+')');
 const raw=await read(query.limit(PAGE+1)),page=raw.slice(0,PAGE),last=page.at(-1);
 const nextCursor=raw.length>PAGE?cursor(last?.played_at,last?.match_id):null;
 if(nextCursor===false)throw Error('Invalid squad archive cursor');
 const result=aggregate(page,members);
 // No participant account IDs, raw lobbies, outsiders or other source data leave the server.
 return{status:200,body:{schemaVersion:1,kind:'clan-squads',days:Number(days),verifiedMembers:members.size,
  asOf:until,rosterVersion,lobbiesScanned:page.length,lobbiesWithGroups:result.lobbiesWithGroups,nextCursor,rows:result.rows,
  note:'Observed pairs, trios and groups of four current matched clan accounts on official saved rosters. Group totals require all selected members to have the metric. Placement is official team rank; subsets may include other squad members. A lobby may contribute multiple combinations. No PUBG requests.'}};
}
module.exports={publicClanSquads,verifiedMembers,observations,aggregate,combinations,cursor,PAGE};
