import {telemetryRange} from './telemetry-range.js';
import {replayFromRecord} from '../replay-data.js';
const reply=(data,status,cors)=>Response.json(data,{status,headers:{...cors,'cache-control':'private, no-store'}});
const validId=value=>typeof value==='string' && /^[\w.-]{1,64}$/.test(value);
const cursor=value=>{try{const o=JSON.parse(atob(value));return Number.isSafeInteger(o.at)&&validId(o.id)?o:null}catch{return null}};
const encode=o=>btoa(JSON.stringify(o));
function scope(url,range,player=null){
 const conditions=['at>=?','at<?'],args=[range.fromMs,range.toExclusiveMs];
 const source=url.searchParams.get('source');
 if(source){if(!['github','y8','itch','unknown'].includes(source))return null;conditions.push('source=?');args.push(source)}
 if(player){conditions.push('player=?');args.push(player)}
 return{sql:conditions.join(' AND '),args};
}
function playerQuery(DB,url,range,player=null){
 const selected=scope(url,range,player);if(!selected)return null;
 const q=url.searchParams.get('q')||'',completion=url.searchParams.get('completion')||'all';
 if(q.length>64||!['all','finished','unfinished'].includes(completion))return null;
 const conditions=['1'],args=[...selected.args];
 if(q){conditions.push('(instr(upper(COALESCE(name,\'\')),upper(?))>0 OR instr(upper(player),upper(?))>0)');args.push(q,q)}
 if(completion==='finished')conditions.push('finishes>0');
 if(completion==='unfinished')conditions.push('plays>0 AND finishes=0');
 if(!player&&url.searchParams.has('cursor')){const c=cursor(url.searchParams.get('cursor'));if(!c)return null;conditions.push('(lastAt<? OR (lastAt=? AND player>?))');args.push(c.at,c.at,c.id)}
 return DB.prepare(`WITH a AS MATERIALIZED (SELECT * FROM owner_activity WHERE ${selected.sql}),
 stats AS (SELECT player,MIN(at) AS periodFirstAt,MAX(at) AS lastAt,
 COUNT(DISTINCT date(at/1000+32400,'unixepoch')) AS activeDays,
 COUNT(DISTINCT CASE WHEN event='home' THEN session END) AS homes,
 COUNT(DISTINCT CASE WHEN event='start' OR kind='record' THEN run END) AS plays,
 COUNT(DISTINCT CASE WHEN event='finish' AND reason!='quit' THEN run END) AS finishes,
 COUNT(DISTINCT CASE WHEN event='finish' AND reason='quit' THEN run END) AS quits,
 COUNT(DISTINCT CASE WHEN event='retry' THEN run END) AS retries,
 SUM(event='error') AS errors,COUNT(DISTINCT CASE WHEN kind='record' THEN run END) AS savedRuns,
 MAX(score) AS bestScore,group_concat(DISTINCT source) AS sources FROM a GROUP BY player),
 latest AS (SELECT *,row_number() OVER(PARTITION BY player ORDER BY at DESC,kind DESC,id DESC) AS rn FROM a),
 measured AS (SELECT *,row_number() OVER(PARTITION BY player,run ORDER BY kind DESC,at DESC,id DESC) AS rn
 FROM a WHERE event='finish' AND performance IS NOT NULL AND run IS NOT NULL),
 fps AS (SELECT player,COUNT(*) AS samples,AVG(json_extract(performance,'$.averageFps')) AS averageFps FROM measured WHERE rn=1 GROUP BY player),
 last_measured AS (SELECT player,performance,row_number() OVER(PARTITION BY player ORDER BY at DESC) AS pos FROM measured WHERE rn=1),
 known_device AS (SELECT player,device,row_number() OVER(PARTITION BY player ORDER BY at DESC) AS pos FROM a WHERE device!='unknown'),
 combined AS (SELECT s.*,COALESCE(NULLIF(p.name,''),l.name) AS name,l.event AS lastEvent,l.reason AS lastReason,l.map,l.difficulty,
 COALESCE(d.device,'unknown') AS device,
 COALESCE(v.country,l.country) AS country,COALESCE(NULLIF(v.environment,'{}'),l.environment) AS environment,
 COALESCE(f.samples,0) AS samples,f.averageFps,
 lm.performance,
 (SELECT MIN(at) FROM (SELECT MIN(received_at) AS at FROM owner_runs WHERE player=s.player
 UNION ALL SELECT MIN(received_at) FROM telemetry_players WHERE player=s.player)) AS firstAt
 FROM stats s JOIN latest l ON l.player=s.player AND l.rn=1 LEFT JOIN fps f ON f.player=s.player LEFT JOIN last_measured lm ON lm.player=s.player AND lm.pos=1 LEFT JOIN known_device d ON d.player=s.player AND d.pos=1
 LEFT JOIN telemetry_players p ON p.session=(SELECT session FROM telemetry_players WHERE player=s.player ORDER BY received_at DESC,session LIMIT 1)
 LEFT JOIN telemetry_environments v ON v.session=p.session)
 SELECT * FROM combined WHERE ${conditions.join(' AND ')} ORDER BY lastAt DESC,player LIMIT ${player?'1':'51'}`).bind(...args);
}
const normalize=(r,range)=>({...r,environment:JSON.parse(r.environment||'{}'),performance:r.performance?JSON.parse(r.performance):null,isNew:r.firstAt>=range.fromMs});
export async function ownerPlayers(env,cors,url,detail=false){
 const range=telemetryRange(url.searchParams);if(!range)return reply({error:'bad_date_range'},400,cors);
 const player=detail?url.searchParams.get('player'):null;
 if(detail&&!validId(player))return reply({error:'bad_player'},400,cors);
 const query=playerQuery(env.DB,url,range,player);if(!query)return reply({error:'bad_filter'},400,cors);
 if(!detail){const result=await query.all(),rows=result.results,more=rows.length>50,players=rows.slice(0,50).map(r=>normalize(r,range));
  return reply({range,players,nextCursor:more?encode({at:players.at(-1).lastAt,id:players.at(-1).player}):null,
   note:'同じブラウザの匿名IDで集計します。端末変更・保存データ削除では別IDになります。初回は最初に受信した記録、終了通知の欠測は離脱確定ではありません。'},200,cors)}
 const selected=scope(url,range,player),args=[player,range.fromMs,range.toExclusiveMs],where=['player=?','received_at>=?','received_at<?'];
 if(url.searchParams.get('source')){where.push('source=?');args.push(url.searchParams.get('source'))}
 if(url.searchParams.has('cursor')){const c=cursor(url.searchParams.get('cursor'));if(!c)return reply({error:'bad_cursor'},400,cors);where.push('(received_at<? OR (received_at=? AND id>?))');args.push(c.at,c.at,c.id)}
 const [card,records,timeline]=await env.DB.batch([query,
  env.DB.prepare(`SELECT id,name,received_at AS receivedAt,played_at AS playedAt,map,difficulty,source,device,reason,t,score,replay,performance FROM owner_runs WHERE ${where.join(' AND ')} ORDER BY received_at DESC,id LIMIT 51`).bind(...args),
  env.DB.prepare(`WITH a AS (SELECT *,row_number() OVER(PARTITION BY COALESCE(run,id),event ORDER BY at DESC,kind DESC) AS rn FROM owner_activity WHERE ${selected.sql}) SELECT at,event,reason,error,map,difficulty,run FROM a WHERE rn=1 ORDER BY at DESC,id DESC LIMIT 100`).bind(...selected.args)]);
 if(!card.results.length)return reply({error:'not_found'},404,cors);
 const rows=records.results.slice(0,50).map(r=>({...r,performance:r.performance?JSON.parse(r.performance):null}));
 return reply({range,player:normalize(card.results[0],range),records:rows,timeline:timeline.results,
  recordsCursor:records.results.length>50?encode({at:rows.at(-1).receivedAt,id:rows.at(-1).id}):null,timelineLimit:100},200,cors);
}
export async function ownerReplay(env,cors,url){
 const id=url.searchParams.get('id');if(!validId(id))return reply({error:'bad_id'},400,cors);
 const row=await env.DB.prepare('SELECT r.json,r.score,r.played_at AS playedAt,r.received_at AS receivedAt FROM owner_runs o JOIN runs r ON r.id=o.id WHERE o.id=?').bind(id).first();
 if(!row)return reply({error:'not_found'},404,cors);
 const record=JSON.parse(row.json),ghost=replayFromRecord(record);
 if(!ghost)return reply({error:'unavailable'},404,cors);
 return reply({ghost,name:record.name||null,tag:'プレイヤー',score:row.score,playedAt:row.playedAt||row.receivedAt},200,cors);
}
// 全プレイヤー横断の保存済みプレイ一覧（管理画面の「全プレイ」）。owner_runs を新しい順に50件ずつ、
// 順位対象・都道府県・内訳・再生できる種類（full=完全／trail=旧い1秒軌跡／none=なし）を元の記録から読む。
// 本文（ghost・診断）は返さない。再生データは /admin/replay で1件ずつ取る。
const MAPS=['old-town','rock-canyon','temple'],DIFFS=['easy','normal','hard','extreme','expert','master','ultra','legacy','unknown'];
const PLACES=['all','kanagawa','jp_other','abroad','region_unknown'];
export async function ownerRecords(env,cors,url){
 const range=telemetryRange(url.searchParams);if(!range)return reply({error:'bad_date_range'},400,cors);
 const p=url.searchParams,map=p.get('map')||'',difficulty=p.get('difficulty')||'',place=p.get('place')||'all',source=p.get('source')||'',q=p.get('q')||'';
 const exclude=(p.get('exclude')||'').split(',').filter(Boolean);
 if((map&&!MAPS.includes(map))||(difficulty&&!DIFFS.includes(difficulty))||!PLACES.includes(place)||(source&&!['github','y8','itch','unknown'].includes(source))||q.length>64||exclude.length>40||!exclude.every(validId))return reply({error:'bad_filter'},400,cors);
 const region="json_extract(r.json,'$.region')",where=['o.received_at>=?','o.received_at<?'],args=[range.fromMs,range.toExclusiveMs];
 if(map){where.push('o.map=?');args.push(map)}
 if(difficulty){where.push('o.difficulty=?');args.push(difficulty)}
 if(source){where.push('o.source=?');args.push(source)}
 if(p.get('ranked')==='1')where.push("json_extract(r.json,'$.rankingEligible') IN (1,'true')");
 if(p.get('replay')==='1')where.push("(COALESCE(json_array_length(r.json,'$.ghost.samples'),0)>=2 OR COALESCE(json_array_length(r.json,'$.trail'),0)>=2)");
 if(place==='kanagawa')where.push(`${region}='Kanagawa'`);
 if(place==='jp_other')where.push(`o.country='JP' AND ${region} IS NOT NULL AND ${region}<>'Kanagawa'`);
 if(place==='abroad')where.push("o.country IS NOT NULL AND o.country<>'JP'");
 if(place==='region_unknown')where.push(`${region} IS NULL`);
 if(q){where.push("(instr(upper(COALESCE(o.name,'')),upper(?))>0 OR instr(upper(o.player),upper(?))>0)");args.push(q,q)}
 if(exclude.length){where.push(`o.player NOT IN (${exclude.map(()=>'?').join(',')})`);args.push(...exclude)}
 if(p.has('cursor')){const c=cursor(p.get('cursor'));if(!c)return reply({error:'bad_filter'},400,cors);where.push('(o.received_at<? OR (o.received_at=? AND o.id<?))');args.push(c.at,c.at,c.id)}
 const rows=(await env.DB.prepare(`SELECT o.id,o.received_at AS receivedAt,o.player,o.name,o.map,o.difficulty,o.reason,o.t,o.score,o.source,o.device,o.country,
 ${region} AS region,json_extract(r.json,'$.rankingEligible') AS ranked,json_extract(r.json,'$.input') AS input,json_extract(r.json,'$.lives') AS lives,
 json_extract(r.json,'$.score.kills') AS kills,json_extract(r.json,'$.stats.shots') AS shots,json_extract(r.json,'$.stats.hits') AS hits,json_extract(r.json,'$.stats.topSpeed') AS topSpeed,
 CASE WHEN COALESCE(json_array_length(r.json,'$.ghost.samples'),0)>=2 THEN 'full' WHEN COALESCE(json_array_length(r.json,'$.trail'),0)>=2 THEN 'trail' ELSE 'none' END AS replayKind
 FROM owner_runs o JOIN runs r ON r.id=o.id WHERE ${where.join(' AND ')} ORDER BY o.received_at DESC,o.id DESC LIMIT 51`).bind(...args).all()).results;
 const more=rows.length>50,list=rows.slice(0,50).map(r=>({...r,ranked:r.ranked===1||r.ranked==='true'}));
 return reply({range,records:list,nextCursor:more?encode({at:list.at(-1).receivedAt,id:list.at(-1).id}):null},200,cors);
}

// Same tab contract as NIGHTLINE. No ghost paths, hardware profiles or raw JSON.
export async function consoleData(env,cors,url){
 const params=url.searchParams, range=telemetryRange(params), page=Number(params.get('page')||0);
 const panel=params.get('panel'), limit=500;
 if(!range || range.kind!=='custom'||!Number.isSafeInteger(page)||page<0||page>2000)
   return reply({error:'bad_range'},400,cors);
 const {fromMs,toExclusiveMs}=range;
 const queries={
   runs:`SELECT r.id, r.player, r.name, r.received_at AS at, r.map AS course, r.difficulty AS mode,
      r.score, r.t AS seconds, r.device, r.source, r.country, r.build AS version,
      r.reason AS result, CASE WHEN r.replay THEN r.id END AS replay,
      json_extract(r.performance,'$.averageFps') AS fps,
      (SELECT MIN(x.received_at) FROM owner_runs x WHERE x.player=r.player) AS firstAt
      FROM owner_runs r WHERE r.received_at>=? AND r.received_at<? ORDER BY r.received_at DESC,r.id DESC`,
   health:`SELECT device,build AS version,map AS course,source,COUNT(*) AS samples,
      SUM(CASE WHEN reason='quit' THEN 1 ELSE 0 END) AS interrupted,
      SUM(json_extract(performance,'$.averageFps')<30) AS slow,
      AVG(json_extract(performance,'$.averageFps')) AS fps
      FROM telemetry_events WHERE received_at>=? AND received_at<? AND event='finish' AND performance IS NOT NULL
      GROUP BY device,build,map,source ORDER BY device,build,map,source`,
   flow:`SELECT build AS version,COUNT(DISTINCT CASE WHEN event='boot' THEN session END) AS boots,
      COUNT(DISTINCT CASE WHEN event='home' THEN session END) AS homes,
      COUNT(DISTINCT CASE WHEN event='start' THEN run END) AS starts,
      COUNT(DISTINCT CASE WHEN event='finish' AND reason<>'quit' THEN run END) AS finishes,
      COUNT(DISTINCT CASE WHEN event='finish' AND reason='quit' THEN run END) AS quits
      FROM telemetry_events WHERE received_at>=? AND received_at<? GROUP BY build ORDER BY build`,
   reports:`SELECT id, received_at AS at,build AS version,device,map AS course,'bug' AS kind,
      error || COALESCE(' · ' || reason,'') AS description, 'auto' AS status
      FROM telemetry_events WHERE received_at>=? AND received_at<? AND event='error'
      ORDER BY received_at DESC,id DESC`
 };
 if(!Object.hasOwn(queries,panel))return reply({error:'bad_panel'},400,cors);
 const result=await env.DB.prepare(queries[panel]+' LIMIT ? OFFSET ?').bind(fromMs,toExclusiveMs,limit+1,page*limit).all();
 return reply({rows:result.results.slice(0,limit),more:result.results.length>limit},200,cors);
}
