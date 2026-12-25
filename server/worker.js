import { recordMap, replayFromRecord, validateGhost } from '../replay-data.js';
import rankedRules from '../ranked-rules.js';
import survivalScore from '../survival-score.js';
import playerName from '../player-name.js';
const sharedRules = rules => ['corridor-shared-score-v9', 'corridor-threat-score-v10', 'corridor-time-score-v11', 'corridor-balanced-score-v12', 'corridor-balanced-score-v13', 'corridor-balanced-score-v14', 'corridor-balanced-score-v15', rankedRules.version, rankedRules.templeVersion].includes(rules);
import {ownerRunStatement} from './player-facts.js';
import {consoleData,ownerPlayers,ownerReplay,ownerRecords} from './players.js';
import {validateEnvironment} from './telemetry.js';
import { originAllowed, corsOrigin } from './origins.js';
import { receiveTelemetry, telemetryOverview } from './telemetry.js';
// GunRun 試作 — プレイ記録の受け口（Cloudflare Workers + D1）
//   POST /runs            ゲームが1プレイ分のJSONを送る（誰でも）
//   GET  /runs            記録の一覧（要 ADMIN_TOKEN）  ?since=ISO&build=...&limit=200&full=1
//   GET  /runs/<id>       1件の完全な記録（要 ADMIN_TOKEN）
//   GET  /ranking         公開ランキング（誰でも）  ?me=<端末ID> で自分の順位も返す
const MAX_BYTES = 600_000;       // 移動・任意の戦闘情報・診断を含む1プレイの上限
const MAX_PER_MINUTE = 20;       // 同じ端末IDからの送信上限

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", ...extra } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const cors = {
      "Access-Control-Allow-Origin": corsOrigin(origin, allowed),
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      "Access-Control-Allow-Headers": "content-type, authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/telemetry' && req.method === 'POST') return await receiveTelemetry(req, env, cors, origin, allowed);
      if (['/admin/players','/admin/player','/admin/replay','/admin/records'].includes(url.pathname) && req.method==='GET') {
        if (!canReadOverview(req,env)) return json({error:'unauthorized'},401,{...cors,'cache-control':'private, no-store'});
        return url.pathname==='/admin/replay' ? await ownerReplay(env,cors,url) : url.pathname==='/admin/records' ? await ownerRecords(env,cors,url) : await cachedAdmin(env,cors,url,()=>ownerPlayers(env,cors,url,url.pathname==='/admin/player'));
      }
      if (url.pathname === '/admin/console' && req.method === 'GET') {
        if (!canReadOverview(req, env)) return json({error:'unauthorized'},401,{...cors,'cache-control':'private, no-store'});
        return await cachedAdmin(env,cors,url,()=>consoleData(env,cors,url));
      }
      if (url.pathname === '/admin/overview' && req.method === 'GET') {
        if (!canReadOverview(req, env)) return json({ error: 'unauthorized' }, 401, { ...cors, 'cache-control': 'private, no-store' });
        return await cachedAdmin(env, cors, url, () => telemetryOverview(env, cors, url));
      }
      if (url.pathname === "/runs" && req.method === "POST") return await receive(req, env, cors, origin, allowed);
      if (url.pathname === "/runs" && req.method === "GET") return await list(req, env, cors, url);
      if (url.pathname === "/ranking" && req.method === "GET") return await ranking(env, cors, url);
      if (url.pathname === "/stats/clear" && req.method === "GET") return await clearStats(env, cors, url);
      if (url.pathname === "/recent" && req.method === "GET") return await recent(env, cors, url);
      if (url.pathname === "/stats/plays" && req.method === "GET") return await playStats(env, cors);
      const ghost = url.pathname.match(/^\/ghosts\/([\w-]+)$/);
      if (ghost && req.method === "GET") return await publicGhost(env, cors, url, ghost[1]);
      const m = url.pathname.match(/^\/runs\/([\w-]+)$/);
      if (m && req.method === "GET") return await one(req, env, cors, m[1]);
      if (url.pathname === "/") return json({ ok: true, service: "gunrun-runs", build: "2026-12-25-bare-bonus-flag", bareBonus: 1, recordProtocol: 2, separateBoards: Object.keys(rankedRules.separate), mergedBoard: 1, clearBoard: 1, clearStats: 1, rankingTop: RANKING_TOP, replayDetail: 1, ownerLogin: 1, environmentTelemetry: 1, customDateRange: 1, dbEfficiency: 1, playerConsole:1, recentPlays: 1, playStats: 1, rankCache: 2, adminCache: 1, rankedRules: rankedRules.version, templeRankedRules: rankedRules.templeVersion }, 200, cors);
      return json({ error: "not_found" }, 404, cors);
    } catch (e) {
      return json({ error: "server_error" }, 500, cors);
    }
  },
};

// Arithmetic consistency, not a claim of server-authoritative game simulation.
function validRankedScore(record) {
  const b = record.score;
  const legacyThreat = record.challenge.version === 'corridor-threat-score-v10';
  const legacyTime = record.challenge.version === 'corridor-time-score-v11';
  // v12/v13 clients still cached during rollout: 100 points per 30 s of survival; kills 100 (v12) / 30 (v13).
  const balanced = { 'corridor-balanced-score-v12': { scoring: 'time-survival-v2', kill: 100 }, 'corridor-balanced-score-v13': { scoring: 'time-survival-v3', kill: 30 } }[record.challenge.version];
  const legacyBalanced = !!balanced;
  if (b?.scoring !== (legacyThreat ? 'threat-survival-v1' : legacyTime ? 'time-survival-v1' : legacyBalanced ? balanced.scoring : 'time-survival-v4') ||
      (legacyThreat && (!Number.isFinite(b.pressureSeconds) || b.pressureSeconds < 0 || b.pressureSeconds > b.elapsed * 3 + 1e-7)) ||
      !Number.isFinite(b.elapsed) || Math.abs(b.elapsed - record.t) > .10001 ||
      b.elapsed < 0 || b.elapsed > 120 ||
      !Number.isFinite(b.damageUnits) || b.damageUnits < 0 ||
      !Number.isInteger(b.kills) || b.kills < 0 || b.kills !== (record.stats?.kills || 0)) return false;
  // A separate board (超ベリーハード) is scored with its base level's factor (extreme → hard ×1.2).
  const difficulty = ['easy', 'normal', 'hard'].indexOf(rankedRules.scoreAs(record.challenge.id));
  const factor = 1 + difficulty * .1;
  // Old cached clients retain their own board during the release transition.
  // These legacy points never participate in the v14 board.
  const expected = legacyThreat || legacyTime ? {
    difficulty: factor,
    survival: Math.floor((legacyThreat ? b.pressureSeconds : b.elapsed) * 120 * factor + 1e-7),
    damage: Math.floor(b.damageUnits * 2 * factor + 1e-7),
    kill: Math.floor(b.kills * 100 * factor + 1e-7),
  } : legacyBalanced ? {
    difficulty: factor,
    survival: Math.floor(b.elapsed * (100 / 30) * factor + 1e-7),
    damage: Math.floor(b.damageUnits * 2 * factor + 1e-7),
    kill: Math.floor(b.kills * (balanced?.kill ?? 100) * factor + 1e-7),
  } : survivalScore.evaluate(b.elapsed, b.kills, difficulty, { ...b,
    // Zero-valued stats are omitted from the stored record, so a missing key means 0. Jump-gun launches are movement.
    gunShots: Math.max(0, (record.stats?.shots || 0) - (record.stats?.jumpGunLaunches || 0)) });
  // 起こり得ない倒した数・ダメージ（点の辻褄は合っていても）は順位に入れない。今の版（旧市街・寺）だけ。前の版の板はそのまま。
  if ([rankedRules.version, rankedRules.templeVersion].includes(record.challenge.version) &&
      !survivalScore.plausible(record.challenge.id, b.elapsed, b.kills, b.damageUnits)) return false;
  if (legacyThreat || legacyTime || legacyBalanced) expected.total = expected.survival + expected.damage + expected.kill;
  const keys = ['difficulty', 'survival', 'damage', 'kill', 'total'];
  if (!legacyThreat && !legacyTime && !legacyBalanced) keys.push('gunShots', 'parkour', 'parkourBonus');
  return keys.every(key => b[key] === expected[key]);
}

async function receive(req, env, cors, origin, allowed) {
  if (!originAllowed(origin, allowed)) return json({ error: "origin" }, 403, cors);
  const text = await req.text();
  if (text.length > MAX_BYTES) return json({ error: "too_large" }, 413, cors);
  let a;
  try { a = JSON.parse(text); } catch { return json({ error: "bad_json" }, 400, cors); }
  if (!a || typeof a !== "object" || !Number.isFinite(a.t) || a.t < 0 || a.t > 300 || typeof a.reason !== "string") return json({ error: "bad_shape" }, 400, cors);
  if (a.challenge?.id === 'intro') return json({ error: 'intro_not_recorded' }, 400, cors);
  // The nickname is shown publicly, so only a name that passes the shared rule is kept.
  const nickname = playerName.normalize(a.name); if (nickname) a.name = nickname; else delete a.name;
  // Keep the result even when it cannot participate in the fixed competition.
  // Eligibility is server-owned; a client-supplied flag is never trusted.
  a.mapKey = recordMap(a);
  if (sharedRules(a.challenge?.version) && a.challenge.id !== 'legacy') {
    // Separate boards (超ベリーハード) exist only from the current rules on; older trial runs stay unranked.
    const separate = Object.hasOwn(rankedRules.separate, a.challenge.id);
    const templeRules = a.challenge.version === rankedRules.templeVersion;
    // 遊びの決まりを変える URL の切り替えを付けたラン（rule-flags.js が channel:dev にする）は、受け取りの返事でも対象外と返す。
    a.rankingEligible = a.channel !== 'dev' && (!templeRules || a.mapKey === 'temple') && !!rankedRules.eligible(a) &&
      (!separate || a.challenge.version === rankedRules.version || templeRules) &&
      (a.challenge.version === 'corridor-shared-score-v9' || validRankedScore(a));
    a.stars = 0;
  }
  a.environment=validateEnvironment(a.environment)||{};
  const geo=req.cf?.country;
  a.country=typeof geo==='string' && /^[A-Z]{2}$/.test(geo) && geo!=='XX'?geo:null;
  // Region (prefecture in Japan) is only the Cloudflare IP-geo guess from the direct request; it stays in the
  // stored run JSON (admin-only), never from the body and never in public responses. Old runs have none.
  const regionOf=v=>typeof v==='string' && v.length>0 && v.length<=64 && /^[\p{L}\p{N} .'\-]+$/u.test(v)?v:null;
  a.region=regionOf(req.cf?.region);
  a.regionCode=regionOf(req.cf?.regionCode);
  if (a.ghost != null) {
    const ghost = validateGhost(a.ghost, recordMap(a), a.t);
    if (!ghost) a.replayError = 'bad_ghost';
    a.ghost = ghost;
  }

  const player = String(a.player || "anon").slice(0, 40);
  const requestedId = typeof a.clientRunId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a.clientRunId) ? a.clientRunId.toLowerCase() : null;
  const receipt = row => {
    const stored = JSON.parse(row.json);
    return json({ok:true,id:row.id,recordProtocol:2,receipt:{clientRunId:stored.clientRunId || null,map:recordMap(stored),difficulty:stored.challenge?.id || 'legacy',rules:stored.challenge?.version || 'unity-v1',t:row.t,score:row.score,reason:row.reason,replay:!!stored.ghost,...(sharedRules(stored.challenge?.version) && stored.challenge.id !== 'legacy' ? {ranked:stored.rankingEligible === true} : {})}},200,cors);
  };
  const matching = row => {
    const old = JSON.parse(row.json);
    return row.player === player && old.at === a.at && old.reason === a.reason && old.t === a.t && old.score?.total === a.score?.total && recordMap(old) === recordMap(a) && old.challenge?.id === a.challenge?.id && old.challenge?.version === a.challenge?.version;
  };
  if (requestedId) {
    const existing = await env.DB.prepare('SELECT id,player,t,score,reason,json FROM runs WHERE id = ?').bind(requestedId).first();
    if (existing) return matching(existing) ? receipt(existing) : json({error:'run_id_conflict'},409,cors);
  }
  const now = new Date();
  const since = new Date(now.getTime() - 60_000).toISOString();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM runs WHERE player = ? AND received_at > ?").bind(player, since).first();
  if (row && row.n >= MAX_PER_MINUTE) return json({ error: "rate_limited" }, 429, cors);

  const id = requestedId || crypto.randomUUID();
  const sc = a.score && typeof a.score === "object" ? a.score.total : null;
  const st = a.stats && typeof a.stats === "object" ? a.stats : {};
  const scr = Array.isArray(a.screen) ? a.screen : [];
  const insertRun = env.DB.prepare(
    "INSERT INTO runs (id, received_at, played_at, build, player, reason, t, stars, score, kills, gun_kills, input, screen_w, screen_h, json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING"
  ).bind(
    id, now.toISOString(), typeof a.at === "string" ? a.at.slice(0, 40) : null,
    typeof a.build === "string" ? a.build.slice(0, 40) : null, player,
    a.reason.slice(0, 20), a.t, Number.isFinite(a.stars) ? a.stars : null, Number.isFinite(sc) ? sc : null,
    Number.isFinite(st.kills) ? st.kills : null, Number.isFinite(st.gunKills) ? st.gunKills : null,
    typeof a.input === "string" ? a.input.slice(0, 10) : null,
    Number.isFinite(scr[0]) ? Math.round(scr[0]) : null, Number.isFinite(scr[1]) ? Math.round(scr[1]) : null,
    JSON.stringify(a)
  );
  await env.DB.batch([insertRun,ownerRunStatement(env.DB,id)]);
  // ランキングのためた結果を古くする（rank_cache。失敗しても記録は保存済み＝次の記録が届いたときに一緒に入る）。
  if (['time', 'caught', 'fell'].includes(a.reason) && Number.isFinite(sc)) {
    try { await env.DB.prepare('INSERT INTO rank_gen (map, gen) VALUES (?, 1) ON CONFLICT(map) DO UPDATE SET gen = gen + 1').bind(a.mapKey).run(); } catch {}
  }
  // A successful response is issued only after reading back the stored result.
  const stored = await env.DB.prepare('SELECT id,player,t,score,reason,json FROM runs WHERE id = ?').bind(id).first();
  if (!stored || !matching(stored)) return json({error:'receipt_mismatch'},409,cors);
  return receipt(stored);
}

function isAdmin(req, env) {
  const h = req.headers.get("Authorization") || "";
  return !!env.ADMIN_TOKEN && h === "Bearer " + env.ADMIN_TOKEN;
}

// The private Sites dashboard gets only aggregate telemetry, never raw runs.
// Sites authenticates its owner; identity headers on this public Worker are not trusted.
function canReadOverview(req, env) {
  if (isAdmin(req, env)) return true;
  const token = env.OWNER_OVERVIEW_TOKEN;
  if (typeof token !== 'string' || token.length < 32) return false;
  const actual = req.headers.get('Authorization') || '', expected = 'Bearer ' + token;
  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

async function list(req, env, cors, url) {
  if (!isAdmin(req, env)) return json({ error: "unauthorized" }, 401, cors);
  const since = url.searchParams.get("since") || "1970-01-01";
  const build = url.searchParams.get("build");
  const limit = Math.min(1000, Math.max(1, parseInt(url.searchParams.get("limit") || "200", 10) || 200));
  const full = url.searchParams.get("full") === "1";
  const cols = "id, received_at, played_at, build, player, reason, t, stars, score, kills, gun_kills, input, screen_w, screen_h" + (full ? ", json" : "");
  let sql = `SELECT ${cols} FROM runs WHERE received_at >= ?`;
  const args = [since];
  if (build) { sql += " AND build = ?"; args.push(build); }
  sql += " ORDER BY received_at DESC LIMIT ?"; args.push(limit);
  const r = await env.DB.prepare(sql).bind(...args).all();
  return json({ count: r.results.length, runs: r.results }, 200, cors);
}

async function one(req, env, cors, id) {
  if (!isAdmin(req, env)) return json({ error: "unauthorized" }, 401, cors);
  const r = await env.DB.prepare("SELECT json FROM runs WHERE id = ?").bind(id).first();
  if (!r) return json({ error: "not_found" }, 404, cors);
  return new Response(r.json, { status: 200, headers: { "content-type": "application/json; charset=utf-8", ...cors } });
}

// ランキング：端末ごとの最高記録。corridor-score-v3以降のチャレンジは得点順（v7は3段階、旧版は6段階）、旧版・自由調整はクリア優先。
// 対象は本番（map）の記録のみ（ミッションは score が null）。dev版（build が -dev で終わる）と途中終了（quit）は除く。
// 12/20 から全難易度共通の板に超ベリーハード（separate）も載せる（本人の判断。点はハードと同じ ×1.2、行に難易度を出す）。
// 専用の板（difficulty=extreme）は、古い版のページのために残す。前の版（超ベリーハードの無い規則）には extreme の順位対象の記録は無い。
const SHARED_BOARD_IDS = [...rankedRules.shared, ...Object.keys(rankedRules.separate)].map(id => `'${id}'`).join(',');
// 公開ランキングで返す上位の数（ホームは 50 位までスクロールで見せる。自分の順位は別に返す）。
const RANKING_TOP = 50;
// クリア順（mode=clear）：いちばん難しいクリア難易度の順、同じ難易度なら先にクリアした順（12/20、本人「難易度クリア順とかの欄も欲しい」）。
// 同じ日のその 2：本人「クリアモード別の欄に順位あるのおかしくない？」→ ページは順位の番号を出さず、難易度の見出しごとに並べる。
// 1 人 1 行で、その人がクリアした一番上の難易度の、初めてのクリアを載せる（日付・得点・ゴーストもその記録）。並びの時刻は受け取った時刻。
// 3 段の版でも超ベリーハードを載せる（ハードより上）。前の版には超ベリーハードの順位対象の記録が無いので、見え方は変わらない。
const CLEAR_BOARD_IDS = ['easy', 'normal', 'hard', ...Object.keys(rankedRules.separate)].map(id => `'${id}'`).join(',');
function rankCte(clear, three = false, shared = false) { return `
WITH s AS (
  SELECT id, player, score, t, played_at, received_at, (reason = 'time') AS cleared,
         COALESCE(json_extract(json, '$.challenge.id'), 'legacy') AS difficulty,
         CASE WHEN json_extract(json, '$.challenge.version') IN ('corridor-shared-score-v9', 'corridor-threat-score-v10', 'corridor-time-score-v11', 'corridor-balanced-score-v12', 'corridor-balanced-score-v13', 'corridor-balanced-score-v14', 'corridor-balanced-score-v15', '${rankedRules.version}', '${rankedRules.templeVersion}') THEN 0 WHEN reason != 'time' THEN 0 WHEN stars > 0 THEN MIN(3, CAST(stars AS INTEGER)) ELSE
           1 + (score >= COALESCE(json_extract(json, '$.settings.star2'), 430)) + (score >= COALESCE(json_extract(json, '$.settings.star3'), 470)) END AS stars,
         (COALESCE(json_array_length(json, '$.ghost.samples'),0) >= 2 OR COALESCE(json_array_length(json, '$.trail'),0) >= 2) AS replay,
         ${clear ? `CASE json_extract(json, '$.challenge.id') WHEN 'easy' THEN 0 WHEN 'normal' THEN 1 WHEN 'hard' THEN 2 WHEN 'expert' THEN 3 WHEN 'extreme' THEN 3 WHEN 'master' THEN 4 WHEN 'ultra' THEN 5 END` : `(CASE WHEN json_extract(json, '$.challenge.version') IN ('corridor-score-v3', 'corridor-cap12-v4', 'corridor-health-v5', 'corridor-crowd6-v6', 'corridor-three-v7', 'corridor-parkour-v8', 'corridor-shared-score-v9', 'corridor-threat-score-v10', 'corridor-time-score-v11', 'corridor-balanced-score-v12', 'corridor-balanced-score-v13', 'corridor-balanced-score-v14', 'corridor-balanced-score-v15', '${rankedRules.version}', '${rankedRules.templeVersion}') AND json_extract(json, '$.challenge.id') != 'legacy' THEN 0 WHEN reason = 'time' THEN 1000000 ELSE 0 END) + score`} AS k
  FROM runs
  WHERE reason IN ('time','caught','fell') AND score IS NOT NULL AND (build IS NULL OR build NOT LIKE '%-dev')
    AND COALESCE(json_extract(json, '$.channel'), 'production') != 'dev'
    AND (COALESCE(json_extract(json, '$.challenge.version'), '') NOT IN ('corridor-shared-score-v9', 'corridor-threat-score-v10', 'corridor-time-score-v11', 'corridor-balanced-score-v12', 'corridor-balanced-score-v13', 'corridor-balanced-score-v14', 'corridor-balanced-score-v15', '${rankedRules.version}', '${rankedRules.templeVersion}')
         OR json_extract(json, '$.challenge.id') = 'legacy' OR json_extract(json, '$.rankingEligible') = 1)
    AND COALESCE(json_extract(json, '$.mapKey'), CASE WHEN json_extract(json, '$.map.id') = 'rock_canyon_v1' OR json_extract(json, '$.mapVersion') = 'rock-canyon-v1'
              THEN 'rock-canyon' ELSE 'old-town' END) = ?
    ${shared ? `AND json_extract(json, '$.challenge.id') IN (${SHARED_BOARD_IDS}) AND json_extract(json, '$.challenge.version') = ?` : clear ? `AND reason = 'time' AND json_extract(json, '$.challenge.id') IN (${three ? CLEAR_BOARD_IDS : "'easy','normal','hard','expert','master','ultra'"}) AND json_extract(json, '$.challenge.version') = ?` : `AND COALESCE(json_extract(json, '$.challenge.id'), 'legacy') = ? AND (? = 'legacy' OR json_extract(json, '$.challenge.version') = ?)`}
), b AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY player ORDER BY k DESC, ${clear ? 'received_at ASC, id ASC' : 't DESC, received_at DESC, id DESC'}) AS rn FROM s
), r AS (
  SELECT id, player, replay, cleared, score, difficulty, stars, played_at, received_at, ROUND(t) AS t, ${clear ? 'ROW_NUMBER() OVER (ORDER BY k DESC, received_at ASC, id ASC)' : 'RANK() OVER (ORDER BY k DESC)'} AS pos FROM b WHERE rn = 1
)`; }

const RANK_CTE = rankCte(false), CLEAR_RANK_CTE = rankCte(true), THREE_CLEAR_RANK_CTE = rankCte(true, true), SHARED_SCORE_RANK_CTE = rankCte(false, true, true);

function rankQuery(mode, map, difficulty, rules) {
  if (mode === 'score' && sharedRules(rules) && difficulty === 'all') return {sql: SHARED_SCORE_RANK_CTE, args: [map, rules]};
  return mode === 'clear' ? { sql: ['corridor-three-v7', 'corridor-parkour-v8', 'corridor-shared-score-v9', 'corridor-threat-score-v10', 'corridor-time-score-v11', 'corridor-balanced-score-v12', 'corridor-balanced-score-v13', 'corridor-balanced-score-v14', 'corridor-balanced-score-v15', rankedRules.version, rankedRules.templeVersion].includes(rules) ? THREE_CLEAR_RANK_CTE : CLEAR_RANK_CTE, args: [map, rules] }
    : { sql: RANK_CTE, args: [map, difficulty, difficulty, rules] };
}

function publicTime(row) {
  const { receivedAt, ...result } = row;
  result.playedAt = null;
  for (const value of [row.playedAt, receivedAt]) {
    if (typeof value === 'string' && value.trim() && Number.isFinite(Date.parse(value))) {
      result.playedAt = new Date(value).toISOString(); break;
    }
  }
  return result;
}

const DIFFICULTIES = ['easy', 'normal', 'hard', 'expert', 'master', 'ultra', 'legacy'];
const RULES = ['unity-v1', 'corridor-v2', 'corridor-score-v3', 'corridor-cap12-v4', 'corridor-health-v5', 'corridor-crowd6-v6', 'corridor-three-v7', 'corridor-parkour-v8', 'corridor-shared-score-v9', 'corridor-threat-score-v10', 'corridor-time-score-v11', 'corridor-balanced-score-v12', 'corridor-balanced-score-v13', 'corridor-balanced-score-v14', 'corridor-balanced-score-v15', rankedRules.version, rankedRules.templeVersion];
const validDifficulty = (rules, difficulty) => (sharedRules(rules) ? ['all', 'easy', 'normal', 'hard', 'legacy', ...((rules === rankedRules.version || rules === rankedRules.templeVersion) ? Object.keys(rankedRules.separate) : [])] : ['corridor-three-v7', 'corridor-parkour-v8'].includes(rules) ? ['easy', 'normal', 'hard', 'legacy'] : DIFFICULTIES).includes(difficulty);

// 国コードは受け取り時に Cloudflare の IP 推定で保存した 2 文字（大文字）。形が合わない・不明は null。
const publicCountry = v => (typeof v === 'string' && /^[A-Z]{2}$/.test(v) && v !== 'XX' ? v : null);

// 12/20：ランキングの結果を D1 にためる（D1 の無料枠＝1 日 500 万行の読み取りの 83% に達したため）。
// 12/22：記録が届くたびに板の記録を全部読み直していた（旧市街で 1 回 約 3,500 行 × 1 日 約 300 件 × 同時の呼び出し）ので、
// ためた結果に「前回より後に届いた記録」だけを足す形にした。記録の総数が増えても、1 件届いたときの読み取りは増えない。
// - rank_cache の 1 行＝1 つの板：端末ごとの最高記録を順位の順に並べた物（rows）と、どこまで読んだか（seen）。
// - そのマップの世代（rank_gen）が同じ間は、そのまま使う。進んでいたら seen の 5 分前から後だけを runs から読んで混ぜる
//   （5 分は、受け取った時刻と書き込みの前後のため。同じ記録を 2 回混ぜても結果は同じ）。
// - 24 時間に 1 回は全部から作り直す（過去の記録を手で直したときは rank_cache を空にする）。
// - rank_cache・rank_gen が無い・壊れているときは、毎回全部から計算する（server/rank-cache-schema.sql）。
const RANK_CACHE_TTL = 24 * 3600 * 1000, RANK_OVERLAP = 5 * 60 * 1000;
const rankKey = (mode, map, difficulty, rules) => ['v2', mode, map, mode === 'clear' ? 'all' : difficulty, rules].join('|');
// 1 人 1 行。`p`（端末 ID）は Worker の中だけで使い、応答には出さない。名前はその端末の最新のもの（最高記録の後で付けた名前も出る）。
const R = { player: 0, id: 1, pos: 2, cleared: 3, score: 4, difficulty: 5, stars: 6, t: 7, playedAt: 8, receivedAt: 9, replay: 10, name: 11, country: 12, k: 13, rawT: 14 };
async function bestRows(DB, mode, map, difficulty, rules, since = null) {
  const query = rankQuery(mode, map, difficulty, rules);
  const cte = query.sql.slice(0, query.sql.lastIndexOf('), r AS (')) + ')';
  const sql = since === null ? cte : cte.replace('FROM runs\n  WHERE ', 'FROM runs INDEXED BY runs_received\n  WHERE received_at >= ? AND ');
  const { results } = await DB.prepare(sql + `
    SELECT player, id, 0 AS pos, cleared, score, difficulty, stars, ROUND(t) AS t, played_at, received_at, replay,
      COALESCE((SELECT json_extract(n.json,'$.name') FROM runs n WHERE n.player=b.player AND json_extract(n.json,'$.name') IS NOT NULL ORDER BY n.received_at DESC LIMIT 1),
        (SELECT json_extract(o.json,'$.name') FROM runs o WHERE o.id=b.id)) AS name,
      (SELECT json_extract(c.json,'$.country') FROM runs c WHERE c.id=b.id) AS country, k, t AS rawT
    FROM b WHERE rn = 1`).bind(...(since === null ? [] : [since]), ...query.args).all();
  return results.map(r => [r.player, r.id, 0, r.cleared, r.score, r.difficulty, r.stars, r.t, r.played_at, r.received_at, r.replay, r.name, r.country, r.k, r.rawT]);
}
const down = (a, b) => (a < b ? 1 : a > b ? -1 : 0);
// SQL の b（端末ごとの 1 行の選び方）と同じ順。負なら a が上。
const betterRow = (mode, a, b) => down(a[R.k], b[R.k]) || (mode === 'clear'
  ? -down(a[R.receivedAt], b[R.receivedAt]) || -down(a[R.id], b[R.id])
  : down(a[R.rawT], b[R.rawT]) || down(a[R.receivedAt], b[R.receivedAt]) || down(a[R.id], b[R.id]));
// 並べて順位を付ける（SQL の r と同じ）：得点の板は同点なら同じ順位、クリアの板は先にクリアした人が上。
function placeRows(mode, rows) {
  rows.sort((a, b) => down(a[R.k], b[R.k]) || (mode === 'clear'
    ? -down(a[R.receivedAt], b[R.receivedAt]) : down(a[R.score], b[R.score])) || -down(a[R.id], b[R.id]));
  rows.forEach((row, i) => { row[R.pos] = mode !== 'clear' && i && rows[i - 1][R.k] === row[R.k] ? rows[i - 1][R.pos] : i + 1; });
  return rows;
}
async function mergeRows(DB, rows, mode, map, difficulty, rules, since) {
  const best = new Map(rows.map(row => [row[R.player], row]));
  for (const row of await bestRows(DB, mode, map, difficulty, rules, since)) {
    const old = best.get(row[R.player]);
    if (!old || old[R.id] === row[R.id] || betterRow(mode, row, old) < 0) best.set(row[R.player], row);
  }
  // 順位に入らない記録（別のマップ・途中終了など）で付けた名前も、ここで追いつく。
  const { results } = await DB.prepare(`SELECT player, json_extract(json,'$.name') AS name FROM runs INDEXED BY runs_received
    WHERE received_at >= ? AND json_extract(json,'$.name') IS NOT NULL ORDER BY received_at`).bind(since).all();
  for (const { player, name } of results) { const row = best.get(player); if (row) row[R.name] = name; }
  return [...best.values()];
}
const cacheWrite = (DB, key, map, gen, at, body) => DB.prepare(`INSERT INTO rank_cache (key, map, gen, at, body) VALUES (?,?,?,?,?)
  ON CONFLICT(key) DO UPDATE SET gen = excluded.gen, at = excluded.at, body = excluded.body WHERE excluded.gen >= rank_cache.gen`)
  .bind(key, map, gen, at, JSON.stringify(body)).run();
// 返り値は順位の順に並んだ行（R の並び）。
async function rankRows(env, mode, map, difficulty, rules) {
  const key = rankKey(mode, map, difficulty, rules), started = Date.now();
  let state;
  // Read the generation before computing: a run that lands while this computes raises the generation past the stored one,
  // so the next request looks again (never a cached board that misses a stored run).
  try {
    state = await env.DB.prepare('SELECT g.gen AS cur, c.body, c.at, c.gen FROM (SELECT COALESCE((SELECT gen FROM rank_gen WHERE map = ?), 0) AS gen) g LEFT JOIN rank_cache c ON c.key = ?').bind(map, key).first();
  } catch { return placeRows(mode, await bestRows(env.DB, mode, map, difficulty, rules)); }
  let rows = null, at = started;
  if (state.body && started - state.at < RANK_CACHE_TTL) {
    try {
      const body = JSON.parse(state.body);
      if (state.gen === state.cur) return body.rows;
      rows = await mergeRows(env.DB, body.rows, mode, map, difficulty, rules, new Date(body.seen - RANK_OVERLAP).toISOString());
      at = state.at;
    } catch { rows = null; at = started; }
  }
  rows = placeRows(mode, rows || await bestRows(env.DB, mode, map, difficulty, rules));
  try { await cacheWrite(env.DB, key, map, state.cur, at, { seen: started, rows }); } catch {}
  return rows;
}

// 時間でだけ古くなる結果（クリア率・管理画面の集計）も同じ表にためる。workers.dev では Cloudflare の Cache API が
// 効かず（12/22 に本番で確認：6 秒後の 2 回めも数え直していた）、Worker のメモリは台ごとに別で消えやすいため。
async function timedResult(env, key, map, ttl, compute, fresh = false) {
  if (!fresh) {
    try {
      const hit = await env.DB.prepare('SELECT body, at FROM rank_cache WHERE key = ?').bind(key).first();
      if (hit && Date.now() - hit.at < ttl) return JSON.parse(hit.body);
    } catch {}
  }
  const value = await compute();
  if (value !== null) { try { await cacheWrite(env.DB, key, map, 0, Date.now(), value); } catch {} }
  return value;
}
// 管理画面の集計（一覧・個別・概要）：同じ条件は 5 分ためる。`fresh=1` で数え直す。1 回で計測の全行を何度も読むため。
// 認証の後だけで使う。全プレイの一覧（/admin/records）と再生は軽いので、ためない（届いた記録がすぐ見える）。
const ADMIN_CACHE_TTL = 5 * 60 * 1000;
async function cachedAdmin(env, cors, url, compute) {
  const params = new URLSearchParams(url.searchParams), fresh = params.get('fresh') === '1';
  params.delete('fresh'); params.sort();
  let failed = null;
  const value = await timedResult(env, `admin|${url.pathname}?${params}`, 'admin', ADMIN_CACHE_TTL, async () => {
    try { await env.DB.prepare("DELETE FROM rank_cache WHERE map = 'admin' AND at < ?").bind(Date.now() - ADMIN_CACHE_TTL).run(); } catch {}
    const response = await compute();
    if (response.status !== 200) { failed = response; return null; }
    return response.json();
  }, fresh);
  return failed || json(value, 200, { ...cors, 'cache-control': 'private, no-store' });
}

async function ranking(env, cors, url) {
  const mode = url.searchParams.get('mode') || 'score';
  if (!['score', 'clear'].includes(mode)) return json({ error: 'bad_mode' }, 400, cors);
  const rules = url.searchParams.get('rules') || 'unity-v1';
  if (!RULES.includes(rules)) return json({ error: 'bad_rules' }, 400, cors);
  const difficulty = url.searchParams.get('difficulty') || 'legacy';
  if (!validDifficulty(rules, difficulty)) return json({ error: 'bad_difficulty' }, 400, cors);
  const map = url.searchParams.get("map") || "old-town";
  if (!["old-town", "rock-canyon", "temple"].includes(map)) return json({ error: "bad_map" }, 400, cors);
  const me = (url.searchParams.get("me") || "").slice(0, 40);
  const rows = await rankRows(env, mode, map, difficulty, rules);
  const view = row => ({ runId: row[R.id], pos: row[R.pos], cleared: row[R.cleared], score: row[R.score], difficulty: row[R.difficulty], stars: row[R.stars], t: row[R.t], playedAt: row[R.playedAt], receivedAt: row[R.receivedAt] });
  const own = me ? rows.find(row => row[R.player] === me) : null;
  return json({ map, mode, difficulty: mode === 'clear' ? 'all' : difficulty, rules, total: rows.length,
    me: own ? publicTime(view(own)) : null,
    top: rows.slice(0, RANKING_TOP).map(row => publicTime({ ...view(row), tag: row[R.player].slice(0, 4), name: playerName.normalize(row[R.name]) || null,
      me: me && row[R.player] === me ? 1 : 0, replayId: row[R.replay] ? row[R.id] : null, countryCode: publicCountry(row[R.country]) })) },
    200, { ...cors, "cache-control": "no-store" });
}

// 公開の「最近のプレイ」：順位に入らない・自己ベストでないプレイも含め、受信が新しい順に並べる。
// owner_runs（本番ビルド・端末IDあり・マップの記録だけ）から読むので、記録本文（JSON）は開かない。
// 端末ID・都道府県・記録ID・再生データは返さない（リプレイは順位入りだけ /ghosts で公開のまま）。
// playNumber＝その端末の、記録が届いたプレイ（owner_runs・全マップ）の通算何回目か。averageFps＝そのプレイの平均FPS（計測の無いプレイは null）。
// 名前は /ranking と同じく、その端末の最新のニックネーム。?limit=1〜50（既定30）、?map=old-town|rock-canyon|temple。
async function recent(env, cors, url) {
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '30', 10) || 30));
  const map = url.searchParams.get('map');
  if (map && !['old-town', 'rock-canyon', 'temple'].includes(map)) return json({ error: 'bad_map' }, 400, cors);
  const rows = (await env.DB.prepare(`SELECT o.map, o.difficulty, o.reason, ROUND(o.t) AS t, o.score, o.replay, o.country AS countryCode, o.received_at AS receivedAt,
      COALESCE((SELECT n.name FROM owner_runs n WHERE n.player = o.player AND n.name IS NOT NULL ORDER BY n.received_at DESC, n.id DESC LIMIT 1), o.name) AS name,
      (SELECT COUNT(*) FROM owner_runs c WHERE c.player = o.player AND (c.received_at < o.received_at OR (c.received_at = o.received_at AND c.id <= o.id))) AS playNumber,
      json_extract(o.performance, '$.averageFps') AS averageFps
    FROM owner_runs o ${map ? 'WHERE o.map = ?' : ''} ORDER BY o.received_at DESC, o.id DESC LIMIT ?`).bind(...(map ? [map] : []), limit).all()).results;
  return json({ limit, records: rows.map(r => ({ map: r.map, difficulty: r.difficulty, reason: r.reason, t: r.t, score: r.score, replay: !!r.replay,
    name: playerName.normalize(r.name) || null, countryCode: publicCountry(r.countryCode), playedAt: new Date(r.receivedAt).toISOString(),
    playNumber: Number.isInteger(r.playNumber) && r.playNumber > 0 ? r.playNumber : null,
    averageFps: typeof r.averageFps === 'number' && r.averageFps > 0 && r.averageFps <= 1000 ? Math.round(r.averageFps * 10) / 10 : null })) },
    200, { ...cors, "cache-control": "no-store" });
}

// 公開の「遊んだ人とプレイ回数」（ホーム画面ウィジェット「空中回廊 記録」が読む）。旧市街と寺の、順位に関係なく
// 届いた全プレイ（owner_runs＝本番ビルドだけ。途中でやめた回も 1 回）。人＝端末の数。両マップで遊んだ人は、
// 全体では 1 人・マップごとではそれぞれ 1 人。days は日本時間の直近 14 日の回数（古い順、最後が今日）。
// owner_runs を全行読むので、rank_cache に 30 分ためる。端末ID・名前は返さない。
const PLAY_STATS_TTL = 30 * 60 * 1000, DAY_MS = 86400000, JST_MS = 9 * 3600000;
async function playStats(env, cors) {
  const body = await timedResult(env, 'stats|plays-v2|'+(Math.floor((Date.now()+JST_MS)/DAY_MS)%2), 'stats', PLAY_STATS_TTL, () => countPlays(env.DB));
  return json(body, 200, { ...cors, 'cache-control': 'no-store' });
}
async function countPlays(DB, now = Date.now()) {
  const rows = (await DB.prepare(`SELECT player, map, CAST((received_at + ${JST_MS}) / ${DAY_MS} AS INTEGER) AS day, COUNT(*) AS n
    FROM owner_runs WHERE map IN ('old-town','temple') GROUP BY player, map, day`).all()).results;
  const today = Math.floor((now + JST_MS) / DAY_MS), everyone = new Set(), daily = Array(14).fill(0);
  const maps = { 'old-town': { people: new Set(), plays: 0 }, temple: { people: new Set(), plays: 0 } };
  let plays = 0;
  for (const r of rows) {
    const n = Number(r.n) || 0, i = 13 - (today - r.day);
    everyone.add(r.player); maps[r.map].people.add(r.player); maps[r.map].plays += n; plays += n;
    if (i >= 0 && i < 14) daily[i] += n;
  }
  function period(days) {
    const people=new Set(), totals={'old-town':0,temple:0};
    for (const r of rows) if (r.day>today-days && r.day<=today) {
      people.add(r.player); totals[r.map]+=Number(r.n);
    }
    return {players:people.size,plays:totals['old-town']+totals.temple,maps:totals};
  }
  return { countedAt: new Date(now).toISOString(), players: everyone.size, plays,
    periods:{today:period(1),last7Days:period(7),last30Days:period(30)},
    maps: Object.fromEntries(Object.entries(maps).map(([k, m]) => [k, { players: m.people.size, plays: m.plays }])),
    days: daily.map((n, i) => ({ day: new Date((today - 13 + i) * DAY_MS).toISOString().slice(0, 10), plays: n })) };
}

// 難易度を選ぶときのクリア率（12/20、本人「クリア率〜%とかで、難易度モード選んだ時に示す」）。
// 1 人ごと＝順位対象の記録がその難易度にある端末のうち、1 回でも逃げ切った端末の割合（1 回ごとだと、同じ上手い人の
// 繰り返しで上の難易度の率が上がる。12/20 の旧市街で超ベリーハード 18%＞ハード 13%）。挑戦した端末が
// CLEAR_STATS_MIN 未満の難易度は、画面に率を出さない（ページ側が minPlayers を見る）。版ごとに数え直しになる。
// 順位対象の記録を全件読むので、D1 の rank_cache に 1 時間ためる（ホームを開くたびに数えない）。
const CLEAR_STATS_MIN = 10, CLEAR_STATS_TTL = 3600;
async function clearStats(env, cors, url) {
  const map = url.searchParams.get('map') || 'old-town';
  if (!['old-town', 'temple'].includes(map)) return json({ error: 'bad_map' }, 400, cors);
  const rules = url.searchParams.get('rules') || '';
  if (![rankedRules.version, rankedRules.templeVersion].includes(rules)) return json({ error: 'bad_rules' }, 400, cors);
  const body = await timedResult(env, `stats|${map}|${rules}`, 'stats', CLEAR_STATS_TTL * 1000, () => countClears(env.DB, map, rules));
  return json(body, 200, { 'cache-control': `public, max-age=${CLEAR_STATS_TTL}`, ...cors });
}
async function countClears(DB, map, rules) {
  const ids = ['easy', 'normal', 'hard', ...Object.keys(rankedRules.separate)];
  const rows = (await DB.prepare(`SELECT json_extract(json, '$.challenge.id') AS d, COUNT(DISTINCT player) AS players,
      COUNT(DISTINCT CASE WHEN reason = 'time' THEN player END) AS cleared
    FROM runs
    WHERE reason IN ('time','caught','fell') AND score IS NOT NULL AND (build IS NULL OR build NOT LIKE '%-dev')
      AND COALESCE(json_extract(json, '$.channel'), 'production') != 'dev' AND json_extract(json, '$.rankingEligible') = 1
      AND COALESCE(json_extract(json, '$.mapKey'), CASE WHEN json_extract(json, '$.map.id') = 'rock_canyon_v1' OR json_extract(json, '$.mapVersion') = 'rock-canyon-v1'
              THEN 'rock-canyon' ELSE 'old-town' END) = ?
      AND json_extract(json, '$.challenge.version') = ? AND json_extract(json, '$.challenge.id') IN (${ids.map(id => `'${id}'`).join(',')})
    GROUP BY d`).bind(map, rules).all()).results;
  const difficulties = Object.fromEntries(ids.map(id => [id, { players: 0, cleared: 0 }]));
  for (const r of rows) if (difficulties[r.d]) difficulties[r.d] = { players: Number(r.players) || 0, cleared: Number(r.cleared) || 0 };
  return { map, rules, minPlayers: CLEAR_STATS_MIN, countedAt: new Date().toISOString(), difficulties };
}

async function publicGhost(env, cors, url, id) {
  const mode = url.searchParams.get('mode') || 'score';
  if (!['score', 'clear'].includes(mode)) return json({ error: 'bad_mode' }, 400, cors);
  const rules = url.searchParams.get('rules') || 'unity-v1';
  if (!RULES.includes(rules)) return json({ error: 'bad_rules' }, 400, cors);
  const difficulty = url.searchParams.get('difficulty') || 'legacy';
  if (!validDifficulty(rules, difficulty)) return json({ error: 'bad_difficulty' }, 400, cors);
  const map = url.searchParams.get("map") || "old-town";
  if (!["old-town", "rock-canyon", "temple"].includes(map)) return json({ error: "bad_map" }, 400, cors);
  // Publish only the ranking's selected run and its movement. Full diagnostic
  // records, device IDs and settings remain administrator-only. Recorded-at time is public.
  const ranked = (await rankRows(env, mode, map, difficulty, rules)).some(row => row[R.id] === id && row[R.replay]);
  if (!ranked) return json({ error: "not_found" }, 404, cors);
  const row = await env.DB.prepare("SELECT player, score, json, played_at AS playedAt, received_at AS receivedAt FROM runs WHERE id = ?").bind(id).first();
  if (!row) return json({ error: "not_found" }, 404, cors);
  const ghost = replayFromRecord(JSON.parse(row.json));
  if (!ghost || ghost.map !== map) return json({ error: "unavailable" }, 404, cors);
  return json({ tag: row.player.slice(0, 4), name: playerName.normalize(JSON.parse(row.json).name) || null, score: row.score, playedAt: publicTime(row).playedAt, ghost }, 200, { ...cors, "cache-control": "public, max-age=60" });
}
