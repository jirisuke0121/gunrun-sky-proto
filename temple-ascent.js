// 塔へ登る道（寺、2026-12-28、docs/TEMPLE_ASCENT_2026-12-28.md）。同日から既定（本人「そうして」）。?ascent=0 で前。
// 本人「パルクールできるルートをもっと増やせそう？」「技のバリエーション増やしたい。パルクールのパターンというか」。
//   今の通し（五重塔 → 山門の楼）は、滑る・棒で振る・宙返りばかり。登りは、回らない技だけで組む：
//   山門の楼 →【くぐり抜け】幡竿の棒の下を足から → 中門 →【片手越え】棟に片手 → 綱 → 東の島 →【飛びつき・蹴上がり】塔の二層の縁 →【壁蹴り】→【手すり越え】→ 三層（今の通しの入口）。
//   足場は 1 つも足さない。線を先に決めた技（line-moves.js と同じ考え方）：輪が出たらジャンプ。前の技の間に押しておけば、着いた瞬間に次が出る。押さなければ、ふつうの操作のまま。
//   決まり（本人 12/27）：回るのは蹴る・手をつく・棒の勢いのどれかから。横のひねり・大の字・止まった決めポーズは入れない。
(root => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // 設計の座標（東・北・高さ）→ エンジン（x・y・z）
  const W = (e, n, h) => [e - 36, h, 32 - n], HIP = .92, REACH = 1.13;   // REACH：ぶら下がる手から腰まで
  const N = Math.PI, E = Math.PI / 2;   // 体の向き（北・東）
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  // zone：始まりの床 [東0, 東1, 北0, 北1, 高さ0, 高さ1]。dir：行く手（x, z）
  const MOVES = Object.freeze({
    under: { zone: [34.2, 38, 5.0, 8.6, 7.9, 9.9], dir: [0, -1] },
    speed: { zone: [37.6, 40.9, 14, 15.9, 4.5, 5.5], dir: [0, -1] },
    catch: { zone: [52.1, 56.7, 27.2, 34.8, 4.1, 5], dir: [1, 0] },
    tic: { zone: [59.7, 61.4, 29.2, 32.9, 7.5, 7.8], dir: [0, -1] },
  });
  const ORDER = ['under', 'speed', 'rope', 'catch', 'tic'];
  const BAR = { n: 10.7, h: 8.8 }, EDGE = { e: 59.62, h: 7.6 }, RAIL = { n: 35.05, h: 11.7 };
  // 区切り（[名前, 長さ]）を順に：seg(t) → [番号, その中の進み]
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  // 手（hand）にぶら下がる体：a＝足が前へ振れた角度、r＝手から腰まで、f＝前の向き（x, z）
  const hang = (hand, a, r, f) => [hand[0] + f[0] * Math.sin(a) * r, hand[1] - Math.cos(a) * r - HIP, hand[2] + f[1] * Math.sin(a) * r];
  function plan(id, from, gravity = 20) {
    const p = [from.x, from.y, from.z], e = p[0] + 36, n = 32 - p[2];
    if (id === 'under') {   // 軒から低く跳び、棒の下を足から抜けて、中門の東の瓦へ
      const lip = W(clamp(mix(e, 36.9, .6), 35, 37.3), 8.08, 8), run = Math.hypot(lip[0] - p[0], lip[2] - p[2]) / 7.2, hand = W(clamp(lip[0] + 36 + .15, 35, 37.2), BAR.n, BAR.h), a0 = -.86, a1 = .95, A = hang(hand, a0, REACH, [0, -1]), B = hang(hand, a1, REACH, [0, -1]), C = W(37.78, 14.5, 4.6);
      const S = segs([Math.max(.03, run), .30, .27, .60]), f1 = arc(lip, A, .30, gravity), f2 = arc(B, C, .60, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? [mix(p[0], lip[0], u), Math.max(mix(p[1], lip[1], u), lip[1]), mix(p[2], lip[2], u)] : k === 1 ? f1(u * .30) : k === 2 ? hang(hand, mix(a0, a1, u), REACH, [0, -1]) : f2(u * .60); },
        yaw: t => { const [k, u] = S.seg(t); return N - .12 * (k < 3 ? 0 : smooth(0, .5, u)); }, look: () => N, land: true, speed: 6, out: [.1, -1] }; }
    if (id === 'speed') {   // 瓦を 1 歩けって、棟に片手をついて、脚を横へ流して越え、そのまま綱へ飛びつく
      const s = W(clamp(e + .15, 37.8, 39.6), 15.15, 4.62), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7), x = s[0] + 36, g1 = 39.72 - x, A = W(x + .15 * g1, 16.35, 6.2), M = W(x + .55 * g1, 17.6, 6.3), R = W(39.72, 18.32, 5.35);
      const S = segs([run, .34, .27, .24]), f1 = arc(s, A, .34, gravity), f2 = arc(M, R, .24, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); if (k === 0) return mix3(p, s, u); if (k === 1) return f1(u * .34); if (k === 2) { const q = mix3(A, M, u); q[1] += .30 * 4 * u * (1 - u); return q; } return f2(u * .24); },
        yaw: t => { const [k, u] = S.seg(t); return N - (k < 2 ? .25 * u * k : k === 2 ? .25 + .3 * u : .55 + .38 * u); }, look: t => { const [k, u] = S.seg(t); return N - .93 * (k < 2 ? 0 : k === 2 ? .6 * u : .6 + .4 * u); }, out: [.804 * 6.5, -1, -.595 * 6.5] }; }
    if (id === 'catch') {   // 島の縁から跳び、塔の二層の縁をつかむ。足が床の下へ振れ、戻る勢いで脚を振り上げて、腕で押し上がる
      const c = clamp(n, 31, 32.4), s = W(56.45, clamp(mix(n, c, .5), 29.4, 34), 4.6), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7), hand = W(EDGE.e, c, EDGE.h), f = [1, 0], a0 = -.42, A = hang(hand, a0, REACH, f), top = W(60.45, c + .1, 7.6);
      const swing = u => mix(a0, 1.02, Math.sin(Math.PI / 2 * u)) /* 飛んで来た勢いのまま振れ始め、だんだん止まる */, back = u => mix(1.02, -.34, smooth(0, 1, u)), H = hang(hand, -.34, REACH, f), body = (k, u) => k === 2 ? hang(hand, swing(u), REACH, f) : hang(hand, back(u), REACH - .12 * Math.sin(Math.PI * u), f), UP = [hand[0] - .30, hand[1] - .16, hand[2]];
      const S = segs([run, .40, .34, .34, .30, .28]), f1 = arc(s, A, .40, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); if (k === 0) return mix3(p, s, u); if (k === 1) return f1(u * .40); if (k === 2 || k === 3) { const q = body(k, u); q[0] = Math.min(q[0], hand[0] - .42); return q; } if (k === 4) { const q = mix3(H, UP, .62 * smooth(0, 1, u) + .38 * u); q[0] -= .10 * Math.sin(Math.PI * u); return q; } const q = mix3(UP, top, u); q[1] = mix(UP[1], top[1], u) + .22 * Math.sin(Math.PI * u) * (1 - .3 * u); return q; },
        shift: t => { const [k, u] = S.seg(t); return k === 2 || k === 3 ? Math.max(0, body(k, u)[0] - hand[0] + .42) : 0; }, ang: t => { const [k, u] = S.seg(t); return k < 2 ? 0 : k === 2 ? swing(u) : k === 3 ? back(u) : 0; }, yaw: t => { const [k, u] = S.seg(t); return k < 5 ? E : E + .9 * smooth(.4, 1, u); }, look: t => { const [k] = S.seg(t); return k < 4 ? E : N - .2; }, land: true, speed: 4.5, out: [.25, -1] }; }
    if (id === 'tic') {   // 塔の壁を右足で蹴って、はね返りで三層の手すりへ。足を縁について受け、片手を残して脚から越える
      const w = W(61.12, clamp(Math.max(n + 1.5, 33.1), 33.1, 33.9), 8.42), d = Math.hypot(w[0] - p[0], w[2] - p[2]), T1 = Math.max(.30, d / 6.4), g = W(60.5, 34.62, 9.62), O = W(60.42, 35.1, 11.32), top = W(60.6, 36.35, 10.6);
      const S = segs([T1, .09, .36, .13, .26, .32]), f1 = arc(p, w, T1, gravity), f2 = arc([w[0] - .05, w[1] + .08, w[2]], g, .36, gravity), dip = [g[0], g[1] - .16, g[2]];
      return { id, ...S, ground: () => false, at: t => { const [k, u] = S.seg(t); return k === 0 ? f1(u * T1) : k === 1 ? [w[0] - .05 * u, w[1] + .08 * u, w[2] - .04 * u] : k === 2 ? f2(u * .36) : k === 3 ? mix3(g, dip, Math.sin(Math.PI * Math.min(1, u * .9))) : k === 4 ? mix3(mix3(g, dip, Math.sin(Math.PI * .9)), O, .5 * smooth(0, 1, u) + .5 * u) : (() => { const q = mix3(O, top, u); q[1] = O[1] + .10 * u - .82 * u * u; return q; })(); },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? mix(Math.atan2(w[0] - p[0], w[2] - p[2]), N - .2, smooth(.3, 1, u)) : k === 1 ? N : k === 2 ? N + .28 * Math.sin(Math.PI * u) : k < 5 ? N : N - .8 * smooth(.3, 1, u); }, look: t => { const [k] = S.seg(t); return k < 4 ? N : N - .9; }, land: true, speed: 6, out: [.9, -.35] }; }
    return null;
  }
  const api = { MOVES, ORDER, BAR, EDGE, RAIL, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const on = !!root.SKY_TEMPLE_MAP && new URLSearchParams(root.location?.search || '').get('ascent') !== '0' && !/no(gim|isles|south)/.test(root.location?.search || '');
  root.SKY_ASCENT = Object.freeze({ on }); if (!on) return;

  // 境内を横切る道（temple-cross.js）と、堂の中を抜ける道（temple-hall.js、?hall=0 で前）も、この仕組みで動かす。way：どの道の技か（登り切った・渡り切った・抜け切った後の 90 秒は、道ごとに数える）
  const X = root.SKY_CROSS?.on ? root.SKY_CROSS : null, Y = root.SKY_HALL?.on ? root.SKY_HALL : null, T = root.SKY_TAKI?.on ? root.SKY_TAKI : null /* 滝をさかのぼる道（temple-taki.js、?taki=0 で前） */, OF = { cross: X, hall: Y, taki: T }, ALL = { ...MOVES, ...X?.MOVES, ...Y?.MOVES, ...T?.MOVES }, way = id => T && T.ORDER.includes(id) ? 'taki' : X && X.ORDER.includes(id) ? 'cross' : Y && Y.ORDER.includes(id) ? 'hall' : 'up';
  const S = root.skyAscent = { ...api, on, active: null, queued: null, ready: false, guarding: false, stats: { under: 0, speed: 0, rope: 0, catch: 0, tic: 0, ...(X ? { rail: 0, grind: 0, kong: 0, kane: 0, shumoku: 0 } : {}), ...(Y ? { tourou: 0, hiza: 0, kake: 0, hari: 0 } : {}), ...(T ? { hashira: 0, haneki: 0, tobi: 0, touritsu: 0 } : {}) } };
  const I = () => root.__skyInternals, rope = () => root.skyRopeStations?.current?.(), KEY = 103, ROPES = X ? { 103: 'rope', 101: 'shumoku' } : { 103: 'rope' };
  let prevT = 0, chain = null, idle = 0, held = null;
  const inZone = (c, id) => { const e = c.pos.x + 36, n = 32 - c.pos.z; return (ALL[id].zones || [ALL[id].zone]).some(Z => e > Z[0] && e < Z[1] && n > Z[2] && n < Z[3] && c.pos.y > Z[4] && c.pos.y < Z[5]); };
  const heading = (c, id) => { let D = ALL[id].dir; if (!D) { const [e, n] = ALL[id].to, x = e - 36 - c.pos.x, z = 32 - n - c.pos.z, l = Math.hypot(x, z) || 1; D = [x / l, z / l]; } const v = Math.hypot(c.vel.x, c.vel.z); return v > 2.5 ? c.vel.x * D[0] + c.vel.z * D[1] > .6 * v : -Math.sin(c.yaw) * D[0] - Math.cos(c.yaw) * D[1] > .82; };   // 縁で止まっていても、行く手を向いていれば出せる
  const zipE = c => c.state === 'zip' && c.zip && Math.abs(c.zip.a[0] - 24.5) < .2 && Math.abs(c.zip.a[2]) < .2 ? c.pos.x + 36 : null;   // 五重塔の三層 → 金堂の棟の綱に掴まっている
  function cross(c) {
    const a = S.active; if (a) return a.id === 'rail' && a.t > a.p.T * .4 ? 'grind' : a.id === 'grind' && a.t > a.p.T * .5 ? 'kong' : a.id === 'kong' && a.t > a.p.T * .6 ? 'kane' : a.id === 'kane' && a.t > a.p.T * .55 ? 'shumoku' : null;
    const e = zipE(c); if (e !== null) return e > ALL.grind.zip[0] ? 'grind' : null;
    if (chain === 'rail' && !c.onGround) return 'grind'; if (chain === 'kane' && !c.onGround) return 'shumoku';
    if (c.onGround && c.state === 'normal') for (const id of ['rail', 'kong', 'kane']) if (inZone(c, id) && (heading(c, id) || chain && X.ORDER.indexOf(id) === X.ORDER.indexOf(chain) + 1)) return id;
    return null;
  }
  const beam = () => { const a = root.skySwing?.active; return a?.bar?.id === 'kodo-timber-grip' ? a : null; };   // 講堂の天井裏の梁
  function hall(c) {
    const a = S.active; if (a) return a.id === 'tourou' && a.t > a.p.T * .45 ? 'hiza' : a.id === 'hiza' && a.t > a.p.T * .5 ? 'kake' : a.id === 'kake' && a.t > a.p.T * .5 ? 'hari' : null;
    if (beam()) return 'hari'; if (chain === 'kake' && !c.onGround && c.state === 'normal') return 'hari';
    if (c.onGround && c.state === 'normal') for (const id of ['tourou', 'hiza', 'kake']) if (inZone(c, id) && (heading(c, id) || chain && Y.ORDER.indexOf(id) === Y.ORDER.indexOf(chain) + 1)) return id;
    return null;
  }
  function taki(c) {
    const a = S.active; if (a) { const i = T.ORDER.indexOf(a.id); return a.t > a.p.T * .45 ? T.ORDER[i + 1] || null : null; }
    if (c.onGround && c.state === 'normal') for (const id of T.ORDER) if (inZone(c, id) && (heading(c, id) && !ALL[id].chain || chain && T.ORDER.indexOf(id) === T.ORDER.indexOf(chain) + 1 && T.ORDER.includes(chain))) return id;
    return null;
  }
  function next(c) {
    if (T && (!S.active || way(S.active.id) === 'taki')) { const id = taki(c); if (id || S.active) return id; }
    if (Y && (!S.active || way(S.active.id) === 'hall')) { const id = hall(c); if (id || S.active) return id; }
    const a = S.active; if (X && (!a || way(a.id) === 'cross')) { const id = cross(c); if (id || a) return id; } if (a) return a.id === 'under' && a.t > .3 ? 'speed' : a.id === 'speed' && a.t > a.p.T * .5 ? 'rope' : a.id === 'catch' && a.t > a.p.T * .4 ? 'tic' : null;
    const r = rope(); if (r) return r.id === KEY ? (S.letGo ? 'catch' : 'rope') : X && r.id === 101 ? 'shumoku' : null;
    if (chain === 'speed' && !c.onGround) return 'rope'; if (chain === 'rope' && !c.onGround) return 'catch';
    if (c.onGround && c.state === 'normal') for (const id of ['under', 'speed', 'catch', 'tic']) if (inZone(c, id) && (heading(c, id) || chain && ORDER.indexOf(id) === ORDER.indexOf(chain) + 1)) return id;
    return null;
  }
  // 続けて回れないように：登り切ってから AGAIN 秒は、この道の輪を出さない（ふつうのジャンプ・よじ登り・綱は今までどおり）。旧市街の大飛び（60 秒に 1 回）と同じ考え方。
  //   境内を 1 周する輪（約 36 秒）になったので、制限なしだと、回るだけの走者がノーマル 8 回中 7 回、2 分持った。塔の 2 つだけ・70 秒では 2〜3/8 残った（設計書 5 章）。
  const AGAIN = 90; S.last = -1e9; S.lastCross = -1e9; S.lastHall = -1e9; S.lastTaki = -1e9;
  S.barred = (id = 'under') => !ALL[id]?.chain && (I()?.z.t ?? 0) - ({ cross: S.lastCross, hall: S.lastHall, taki: S.lastTaki }[way(id)] ?? S.last) < AGAIN;
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked) return null; if (!S.active && !S.queued && c.onGround && root.skyParry?.takes) return null; const id = next(c); return id && S.barred(id) ? null : id; };   // かわしの合図は、床にいて何も押していない時だけ先
  // 中門の綱は、指を離していても漕ぐ（続けて来た人・離しを押した人だけ。12/30 夜、docs/TEMPLE_ASCENT_2026-12-28.md 9 章、?lineFree=0 で前）：前は、離していると塔の側へ着く勢いに届かず、緑が 1 度も出ないので、覚えた押しが握力の切れるまで放されなかった
  const FREE = !/[?&]lineFree=0(&|$)/.test(root.location?.search || ''); S.free = FREE; S.pumps = id => FREE && id === KEY && !S.barred('rope') && (S.letGo || chain === 'speed');
  // 綱：早く押した離しは、緑（今離せば着く）になるまで覚えておく（rope-stations.js から聞かれる）
  S.holdRope = (s, L) => { const id = ROPES[s.id], ok = !!L?.ok && (s.id !== 101 || L.x + 36 < -7.4) /* 撞木の綱：早い緑は、手前の池の渡廊の屋根に降りる。覚えた押しは、池の門の屋根に着く所まで待つ */; if (!id || S.barred(id)) return false; if (!ok) { S.letGo = true; return true; } S.letGo = false; S.stats[id]++; chain = id; if (id === 'shumoku') S.lastCross = I().z.t; return false; };
  function begin(id, c) {
    const p = (OF[way(id)]?.plan || plan)(id, c.pos, I().U.gravity); S.active = { id, p, t: 0, k: -1 }; S.queued = null; S.stats[id]++; chain = id; idle = 0; root.skyLandingRoll?.cancel?.();
    c.jumpBuf = 0; c.coyote = 0; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; }
    I().Tt?.jump?.(); root.skyTelemetryProbe?.jumpAccepted?.(I().z.t, 'ascent_' + id);
  }
  const puff = (c, x, y, z, n, v) => I().ur?.(x, y, z, n, 'dust', v, .5);
  // 触れる瞬間の手応え（音・粉・小さな揺れ）
  const TOUCH = { ...X?.TOUCH, ...Y?.TOUCH, ...T?.TOUCH, under: { 2: 4, 3: 0 }, speed: { 1: 4, 2: 6 }, catch: { 2: 9, 4: 3 }, tic: { 1: 8, 3: 8, 4: 3 } };
  function touch(a, k, c) { const f = TOUCH[a.id][k]; if (!f) return; I().Tt?.land?.(f); if (f > 5) { c.shake = Math.max(c.shake || 0, .16); const q = a.p.at(a.t), y = q[1] + (a.id === 'tic' && k === 1 ? .1 : 1.7); puff(c, q[0], y, q[2], 10, 1.6); } OF[way(a.id)]?.touch?.(a, k); if (a.id === 'kane') { root.skyTempleBell?.strike?.(); } if (a.id === 'grind' && k === 3) I().Tt?.wall?.(); }
  function end(c, a) {
    const p = a.p; S.active = null; S.guarding = false;
    if (p.land) { const l = Math.hypot(...p.out); c.onGround = true; c.vel.set(p.out[0] / l * p.speed, 0, p.out[1] / l * p.speed); I().Tt?.land?.(6); }
    else { c.onGround = false; c.airT = 0; c.vel.set(...p.out); c.jumpBuf = 0; if (p.zip) { c.zipWish = .6; c.setCD = 0; c.zipChoice = I().$a.find(n => Math.abs(n.a[0] - 24.5) < .2 && Math.abs(n.a[2]) < .2) || null; } }
  }
  // 毎歩。真を返したら、その歩の人の動きはここで済んでいる
  S.step = dt => {
    const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !S.active) { S.active = null; S.queued = null; chain = null; S.ready = false; S.guarding = false; S.letGo = false; prevT = t; return false; } prevT = t;
    if (t < S.last) S.last = -1e9; if (t < S.lastCross) S.lastCross = -1e9; if (t < S.lastHall) S.lastHall = -1e9; if (t < S.lastTaki) S.lastTaki = -1e9;
    const r = rope(); if (!r) S.letGo = false;
    if (!S.active && chain && c.onGround && c.state === 'normal') { idle += dt; if (idle > .9) { chain = null; S.queued = null; } } else idle = 0;
    const id = S.next();
    if (c.jumpBuf > 0 && id && (!r || S.letGo)) { S.queued = id; c.jumpBuf = 0; }
    if (S.queued && id !== S.queued) S.queued = null;
    if (r && S.queued && S.queued === ROPES[r.id]) { S.queued = null; root.skyRopeStations.press?.(); }
    // 梁の鉄棒：早い押しは、前へ振れ切る所（きれいに離れて、抜け穴へ飛ぶ所）まで覚える（parkour-swing.js の late）。離したら、この道は抜け切り
    const b = Y && !S.barred('hari') ? beam() : null; if (b && b !== held) { held = b; b.bar = { ...b.bar, late: .78 }; if (S.queued === 'hari') b.want = true; } if (b && b.want) S.queued = null; if (held && !beam()) { if (held.want) { S.lastHall = t; S.stats.hari++; chain = 'hari'; } held = null; }
    S.ready = !!id && S.queued !== id && !(r && id === ROPES[r.id] && S.letGo) && !(b && b.want);
    if (S.queued && !S.active && ALL[id] && (id === 'grind' ? zipE(c) !== null : c.onGround && c.state === 'normal')) { begin(id, c); if (id === 'grind') c.setCD = 1; S.ready = false; }
    const a = S.active; if (!a) return false;
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, q = a.p.at(Math.min(a.t, a.p.T - 1e-6)), [k] = a.p.seg(Math.min(a.t, a.p.T - 1e-6)); if (k !== a.k) { a.k = k; touch(a, k, c); }
    if (a.p.ground(k)) { const y = root.__game?.st?.(q[0], q[2]).filter(v => v < c.pos.y + .7).sort((m, n) => n - m)[0]; if (y != null) q[1] = Math.max(y, c.pos.y - 7 * dt); }   // 走る間は、本当の床の上
    c.pos.set(...q); c.vel.set((q[0] - was[0]) / dt, (q[1] - was[1]) / dt, (q[2] - was[2]) / dt); c.onGround = a.p.ground(k); c.state = 'normal'; c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false; if (c.onGround) c.lastGround?.copy?.(c.pos);
    S.guarding = true; c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12);
    { const to = a.p.look(a.t) + Math.PI, d = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)); c.yaw += clamp(d, -5.5 * dt, 5.5 * dt); }
    if (over) { if (a.id === 'tic') S.last = t; if (a.id === 'haneki') S.lastTaki = t; end(c, a); }
    return true;
  };
  // ── 絵 ── 進みは human-dodge.js の asc* と合わせてある（区切り k・その中の進み u → 姿勢の並びの進み）
  const CLIP = { ...X?.CLIP, ...Y?.CLIP, ...T?.CLIP, under: ['ascUnder', [0, .12, .34, .62, 1]], speed: ['ascSpeed', [0, .1, .38, .76, 1]], catch: ['ascCatch', [0, .06, .28, .46, .66, .84, 1]], tic: ['ascTic', [0, .24, .34, .52, .64, .84, 1]] };
  S.pose = () => {
    const c = I()?.c, a = S.active; if (!c || !a) return null; const p = a.p, t = Math.min(a.t, p.T - 1e-6), [k, u] = p.seg(t); if (p.ground(k)) return null;   // 走る間は、ふつうの走りの絵
    const [name, C] = CLIP[a.id], q = mix(C[k], C[k + 1], u), base = { leap: true, kind: 'ascent', just: a.id, twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: 60 /* 細かいコマに焼いてあるので、なまさない（human-dodge.js の TK_KEYS） */, needs: true, phase: t / p.T, hip: c.pos.y + HIP, floor: c.pos.y - 9, low: c.pos.y, air: true, up: true, yaw: p.yaw(t), shift: !p.shift ? null : typeof p.shift(t) === 'number' ? { x: p.shift(t), y: 0, z: 0 } : p.shift(t), moveClip: 'dodgeMove_' + name, movePhase: q };
    if (a.id === 'under') { base.pitch = k === 1 ? mix(.12, -.62, smooth(.2, 1, u)) : k === 2 ? mix(-.62, -1.0, Math.sin(Math.PI * .5 * u)) : -1.0 * (1 - smooth(0, .6, u)); if (k === 3 && u > .7) base.floor = 4.6; }
    if (a.id === 'speed') { base.pitch = k === 1 ? .30 * smooth(.2, 1, u) : k === 2 ? mix(.30, -.1, u) : mix(-.1, .1, u); base.roll = k === 2 ? .55 * Math.sin(Math.PI * u) : 0; }
    if (a.id === 'catch') { base.pitch = k === 1 ? .28 * (1 - u) + .42 * smooth(.5, 1, u) : k < 4 ? -p.ang(t) : k === 4 ? mix(.34, .30, u) : mix(.30, .05, u); if (k === 5 && u > .6) base.floor = 7.6; }
    if (a.id === 'tic') { base.roll = k === 0 ? .42 * smooth(.4, 1, u) : k === 1 ? .42 : k === 2 ? .42 * (1 - smooth(0, .5, u)) : k === 4 ? .5 * Math.sin(Math.PI * .5 * u) : k === 5 ? .5 * (1 - smooth(0, .8, u)) : 0; base.pitch = k === 0 ? .15 : k === 2 ? .12 * (1 - u) : k === 4 ? .35 * u : k === 5 ? .35 * (1 - u) : 0; if (k === 5 && u > .5) base.floor = 10.6; }
    OF[way(a.id)]?.look(a, base, k, u, t);
    return base;
  };
  // カメラ：技が見えるように、少しだけ横へ回り込む（操作の向きは動かさない）
  const ORBIT = { ...X?.ORBIT, ...Y?.ORBIT, ...T?.ORBIT, under: -.12, speed: -.55, catch: .5, tic: -.55 }; let orbit = 0;
  Object.defineProperty(S, 'show', { get: () => !!S.active || !!ROPES[rope()?.id] || chain === 'rope' || chain === 'shumoku' });   // 群れのカメラ（chase-pack.js）：技と綱の間は引きを浅くして、人を大きく
  // 縁にぶら下がる間は、カメラを下げて、軒の下で振れる体を見上げる（上からだと軒に隠れた）
  //   横切る道：塔の軒（13.3 m）の下から綱へ飛びつく間と、鐘・撞木の横を抜ける間も下げる（上の屋根・撞木がカメラの前に入った）
  let low = 0; S.low = dt => { const a = S.active, c = I()?.c, k = a?.id === 'catch' ? a.p.seg(Math.min(a.t, a.p.T - 1e-6))[0] : -1, up = k >= 1 && k <= 3, e = X && c ? c.pos.x + 36 : 0, want = up ? -1.9 : !X && !Y && !T || !c ? 0 : a?.id === 'rail' ? -1.0 * clamp((c.pos.y - 10.7) / .9) - .15 : a?.id === 'kane' && a.k > 2 || rope()?.id === 101 && e > 6 ? -1.35 : a && (Y?.LOW?.[a.id] || T?.LOW?.[a.id]) || 0; low += (want - low) * (1 - Math.exp(-dt * (want ? up ? 7 : 11 : 5))); if (low > -.01) low = 0; return low; };
  const NEAR = { grind: -1.1, kong: -.8, kane: -.3, ...Y?.NEAR, ...T?.NEAR }; S.near = () => S.active ? NEAR[S.active.id] || 0 : 0;
  // 技の間（走る間は除く）：銃をしまう・追手を狙って体をねじらない（human-view.js。ぶら下がる手・つく手に銃が残り、上半身が追手の方へ回っていた）
  let busy = -9; Object.defineProperty(S, 'hands', { get: () => { const t = I()?.z.t ?? 0; if (S.active && !S.active.p.ground(Math.max(0, S.active.k))) busy = t; return t >= busy && t - busy < .2; } });   // 技の間の 1〜2 歩では出さない（銃が 1 コマだけ見えていた）
  Object.defineProperty(S, 'close', { get: () => !!S.active && way(S.active.id) === 'taki' });
  // 柱を回る間は、回る体ではなく柱を見続ける（カメラが体と一緒に左右へ振られ、回っているように見えなかった）。[x, z] のずれ
  let pin = 0; const pinned = [0, 0]; S.pin = dt => { const a = S.active, c = I()?.c, want = a?.p.pin ? a.p.pin(Math.min(a.t, a.p.T - 1e-6)) : 0; pin += (want - pin) * (1 - Math.exp(-dt * 16)); if (pin < .004) { pin = 0; return null; } pinned[0] = (T.POST.e - 36 - c.pos.x) * pin; pinned[1] = (32 - T.POST.n - c.pos.z) * pin; return pinned; };
  // 棒をくぐる間は、カメラを西へ寄せる（右肩越しのままだと、東の柱がカメラの前を通った）
  let west = 0; S.west = dt => { const a = S.active, k = a?.id === 'under' && a.t > .15 || a?.id === 'speed' && a.t < .25; west += ((k ? -1.35 : 0) - west) * (1 - Math.exp(-dt * (k ? 6 : 4))); if (west > -.01) west = 0; return west; };
  S.orbit = dt => { const a = S.active, want = a ? ORBIT[a.id] * Math.sin(Math.PI * clamp(a.t / a.p.T)) ** .7 : 0; orbit += (want - orbit) * (1 - Math.exp(-dt * 9)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  // 体の処理の先頭に入る（ledge-hang.js と同じ口。後から読むので、こちらが先に見る）
  addEventListener('load', () => { const tunnel = root.skyTowerTunnel ||= {}, inner = tunnel.step; tunnel.step = dt => S.step(dt) || (inner ? inner(dt) : false);
    const s = root.document.createElement('style'); s.textContent = '#tJump.line-ready{border-color:#7ef0ff!important;box-shadow:0 0 0 3px #7ef0ff88,0 0 22px #7ef0ffcc!important}'; root.document.head.appendChild(s); { const h = root.document.documentElement, m = root.document.createElement('style'); m.textContent = 'html.asc-move #hookMark{visibility:hidden}'; root.document.head.appendChild(m); let was = false; const see = () => { requestAnimationFrame(see); const now = !!S.active; if (now !== was) h.classList.toggle('asc-move', was = now); }; see(); }   // 技の間は、フックの印が人に重なるので隠す（技の間は押しても出ない）
    const b = root.document.getElementById('tJump'); if (b) setInterval(() => b.classList.toggle('line-ready', !!S.ready && root.__game?.mode === 'play'), 60); });
})(typeof window !== 'undefined' ? window : globalThis);
