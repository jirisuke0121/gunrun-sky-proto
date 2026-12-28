// 大物の攻撃：殴り飛ばしと、ゾンビ投げ（2026-12-25、docs/BIG_ZOMBIE_2026-12-25.md）。
// 本人「デカゾンビは、そこら辺のゾンビとは違う攻撃モーションがいいのでは？殴り飛ばしとか」「ゾンビ投げも」。
//
// 殴り飛ばし（大物は噛まない）
//   ・人まで start m で走るのをやめ、詰めながら構える（windup 秒）。合図はほかの追手と同じ（parry.js）：オレンジ＝腕を引く、残り 0.15 秒の赤＝踏み込んで横なぎ。
//   ・当たるのは、振る瞬間に reach m 以内・正面 ±arc の人だけ。まっすぐ逃げる人には届かない。スライディング中の人の上は通り過ぎる。壁越しには当たらない。
//   ・当たるとライフ −1（噛みつきと同じ）。殴った向きへ約 6 m・0.7 秒で飛ばされる。着く床は飛ぶ前に決める：経路の点のある床だけ（町の外・追手の来ない所へは飛ばさない）。
//     屋上の縁なら下の段へ落ちる。飛んでいる間は操作を受けない。着いてから guard 秒は無敵。出る勢いは残さない（突然の加速にしない。AGENTS.md 3 章の例外）。
//   ・腕の通り道のふつうの追手も飛ばされて倒れる（点は付かない・減らない）。
//   ・合わせてかわされた・下をくぐられた大物は dodged 秒よろける。軽い弾では構えは止まらない（重い攻撃＝蹴り・踏み・SG・SR では止まる）。
// ゾンビ投げ
//   ・人が高い所・遠回りしないと来られない所にいるとき、そばのふつうの追手を 1 体つかみ、持ち上げてから人のそばの床へ投げ込む。体の数は増えない。
//   ・**人から上半身が見える所でだけ持ち上げる**（12/25 その 2。前は投げの 7 割が、屋根の下など手先しか見えない所からだった）。見えなければ、つかんだまま見える所まで
//     下がってから（back m まで）。見える所が無ければ投げない。
//   ・着くのは人から 1.6 m 以上離れた、経路の点のある床。着いた追手は人の方を向いて手をつき、起きてから追う。持ち上げている間に、その追手か大物を（重く）撃てば落とす。
// ?bigPunch=0・?bigThrow=0 で前（RULE）。見た目は character-look.js の dressBig（?bigLook=0、LOOK）。
// エンジンの差し込み口（index.html・canyon.html。tools/big-zombie/patch.py。temple.html は make-page.cjs で作る）：
//   reach・begin・pace・strike（追手の 1 コマ）／onHit（噛まれた所 Dd）／player（人の 1 コマの先頭）／step（ゲームの 1 コマの終わり）。
(function (root) {
  const RAD = Math.PI / 180;
  const PUNCH = Object.freeze({
    start: 1.9,        // m 構えに入る距離（ふつうの追手は 1.1）
    windup: .55,       // s 構え（ふつうの追手は 0.3）。合図の赤は最後の 0.15 s
    red: .15,          // s ここから向きを変えない・踏み込む
    walk: 3.2,         // m/s 腕を引きながら詰める速さ（人の走りは 6。すぐ前にいれば止まる）
    lunge: 5,          // m/s 踏み込みの速さ
    brake: 7,          // 1/s 目の前で足を止める強さ
    hold: 1.5, close: 1.15, // m 構えの間・踏み込みで、これより近づかない（体が重ならない）
    reach: 2.2,        // m 振る瞬間に届く距離（合図の出る距離 parry.js の reach と同じ＝合図が消えたら届かない）
    arc: 60 * RAD,     // 正面からの角度（片側）
    dist: Object.freeze([6, 5.2, 4.4, 3.6, 2.8, 2]), // m 飛ぶ距離（床と壁で縮む）
    turns: Object.freeze([0, 15, -15, 30, -30, 45, -45, 60, -60, 80, -80]), // 度 飛ぶ向きの試し方
    side: 18 * RAD,    // 振った側へ流れる角度
    up: 4.9, gravity: 14, // 飛ぶ弧（同じ高さで 0.7 s・頂点 0.86 m）
    maxDrop: 7,        // m ここまで下の床へは落ちてよい
    guard: 1,          // s 着いた後の無敵
    crowd: 2.4,        // m 着く所のそばに追手がいる向きは避ける
    sweep: 2.5, sweepArc: 80 * RAD, sweepPush: 8, sweepLift: 3, sweepStun: 1.2, // 巻き添え
    cooldown: 1.1,     // s 次の構えまで
    follow: .35,       // s 振り切った後に足が止まる（当たった・届かなかった）
    dodged: 1.2,       // s かわされた・くぐられたとき（auto-dodge.js の AUTO_DODGE.big.punch と同じ値）
  });
  const THROW = Object.freeze({
    near: 5, far: 14,  // m 人までの水平の距離
    above: 1.6,        // m 人がこれより上にいる
    detour: 14,        // m まっすぐより、これ以上遠回りしないと着けない
    pick: 4,           // m つかめる追手までの距離
    keep: 3,           // m 人のこの距離の内にいる追手はつかまない（もう追いついている）
    pull: .25, hold: .8, // s つかんで頭上へ・持ち上げている長さ（合わせて）
    land: Object.freeze([1.6, 4.5]), want: 2.6, dy: .8, // m 着く所（人からの距離・目安・高さの差）
    speed: 15, minT: .55, arc: 1.3, // 飛ぶ速さ m/s・一番短い時間 s・弧の高さ m
    stun: .6,          // s 着いた追手が動き出すまで（手をついて → 起きる）
    back: 5, walk: 2.6, // m 見える所まで下がる長さの上限・m/s 下がる速さ
    eye: Object.freeze([3.3, 1.68, .62]), see: Object.freeze([1.4, 2.7]), // m 見る側のカメラ（人の後ろ・足からの高さ・横。プレイ中のカメラを測った値）／大物のここが見えること（腹より上・持ち上げた追手）
    giveUp: 3,         // m 引きずる間に人がここまで来たら放す
    cooldown: 9, gap: 5, first: 3, // s 同じ大物の次・ほかの大物の次・出てきてから
    carry: 1.9,        // m 持ち上げた追手の足の高さ（当たりの体）
    aim: 3,            // m 自動の照準は、持ち上げられた追手をこの近さと見て選ぶ（これより近い追手がいれば、そちらが先）
  });
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const facing = yaw => ({ x: -Math.sin(yaw || 0), z: -Math.cos(yaw || 0) });

  // 正面 ±arc・reach m の内か。
  function inArc(from, yaw, at, reach, arc) {
    const dx = at.x - from.x, dz = at.z - from.z, d = Math.hypot(dx, dz);
    if (d > reach) return false; if (d < .35) return true;
    const f = facing(yaw); return Math.acos(clamp((dx * f.x + dz * f.z) / d, -1, 1)) <= arc;
  }
  // 同じ勢い（up）で跳んで、drop m 下（負なら上）の床に着くまでの秒数。
  function airTime(drop, P = PUNCH) { const q = P.up * P.up + 2 * P.gravity * drop; return q <= 0 ? null : (P.up + Math.sqrt(q)) / P.gravity; }
  const heightAt = (t, P = PUNCH) => P.up * t - .5 * P.gravity * t * t;
  // 飛ぶ先を決める。env：floor(x, z, top, down) → 床の高さか null／free(x, y, z) → 立った体が空いているか／node(x, y, z) → 経路の点があるか／crowd(x, y, z) → いちばん近い追手（m）。
  function planFlight(p, dir, env, P = PUNCH) {
    const base = Math.atan2(dir.z, dir.x); let best = null;
    for (const turn of P.turns) for (const d of P.dist) {
      const a = base + turn * RAD, ux = Math.cos(a), uz = Math.sin(a), x = p.x + ux * d, z = p.z + uz * d;
      const cost = Math.abs(turn) / 15 * .5 + (P.dist[0] - d) * .8; if (best && cost >= best.cost) continue;
      const y = env.floor(x, z, p.y + .5, P.maxDrop + .5); if (y == null || p.y - y > P.maxDrop) continue;
      if (!env.free(x, y + .03, z) || !env.node(x, y, z)) continue;
      const round = [[.4, 0], [-.4, 0], [0, .4], [0, -.4]].filter(([i, k]) => { const f = env.floor(x + i, z + k, y + .4, .8); return f != null && Math.abs(f - y) < .4; }).length; if (round < 3) continue;
      const T = airTime(p.y - y, P); if (!(T > .2)) continue;
      let ok = true; for (let t = 1 / 30; t < T - .04 && ok; t += 1 / 30) { const k = t / T, hy = p.y + heightAt(t, P); ok = env.free(p.x + ux * d * k, Math.max(hy, t > T - .12 ? y : -1e9) + .05, p.z + uz * d * k); }
      if (!ok) continue;
      const near = env.crowd ? env.crowd(x, y, z) : 99, total = cost + Math.max(0, P.crowd - near) * 1.2;
      if (!best || total < best.cost) best = { x, y, z, ux, uz, d, T, turn, cost: total, drop: p.y - y };
    }
    return best;
  }
  // 投げ込む床。nodes：経路の点。from：大物、at：人。clear(from, node) → 弧が空いているか。
  function pickSpot(nodes, from, at, clear, T = THROW) {
    const list = [];
    for (const n of nodes) {
      const d = Math.hypot(n.x - at.x, n.z - at.z); if (d < T.land[0] || d > T.land[1] || Math.abs(n.y - at.y) > T.dy) continue;
      const far = Math.hypot(n.x - from.x, n.z - from.z); if (far < 3 || far > T.far + 2) continue;
      list.push({ n, cost: Math.abs(d - T.want) + far * .04 });
    }
    list.sort((a, b) => a.cost - b.cost);
    for (const s of list.slice(0, 14)) if (clear(from, s.n)) return s.n;
    return null;
  }
  const throwTime = (from, to, T = THROW) => Math.max(T.minT, Math.hypot(to.x - from.x, to.z - from.z) / T.speed);
  const throwArc = (from, to, T = THROW) => T.arc + Math.max(0, to.y - from.y) * .5;

  // ---- 姿勢（stumble-pose.js の P と同じ項目＋ twist 腰から上のひねり（正＝左へ）・hLs/hRs 手の外への位置。長さは腰の高さの倍） ----
  const P0 = { phi: 0, b: 1, a: 0, roll: 0, head: 0, fLx: .12, fLy: .09, fRx: -.12, fRy: .09, kL: .5, kR: .5, step: 0, hLx: .12, hLy: -.5, hRx: .12, hRy: -.5, plant: 0, px: .5, pl: .2, eb: 0, twist: 0, hLs: .12, hRs: .12, rate: 21 };
  const Q = o => Object.freeze({ ...P0, ...o });
  // 右腕で打つ形（左は鏡）。
  const POSE = Object.freeze({
    draw: Q({ phi: .16, b: .84, a: -.14, twist: -1.05, fLx: .34, fRx: -.36, kL: .9, kR: .7, hRx: -.46, hRy: .1, hRs: .46, hLx: .18, hLy: -.18, hLs: -.14, head: .1, eb: .8 }),   // 左の拳は胸の前（12/25 その 2：前へ伸ばすと、当たる前に人の顔へ届いて見えた）
    hit: Q({ phi: .42, b: .84, a: .2, twist: .55, fLx: .46, fRx: -.4, kL: .9, kR: .5, hRx: .86, hRy: -.16, hRs: .02, hLx: -.3, hLy: -.24, hLs: .42, head: .2, eb: .8 }),
    past: Q({ phi: .62, b: .78, a: .24, twist: 1.3, fLx: .46, fRx: -.4, kL: 1, kR: .5, hRx: .4, hRy: -.3, hRs: -.8, hLx: -.42, hLy: -.12, hLs: .5, head: .3, eb: .8 }),
    swept: Q({ phi: .3, b: .88, a: .1, twist: 1.2, fLx: .4, fRx: -.36, kL: .9, kR: .5, hRx: .42, hRy: -.26, hRs: -.8, hLx: -.42, hLy: -.1, hLs: .5, head: .1, eb: .8 }),   // 振り切って、触れられるまで
    over: Q({ phi: 1.12, b: .62, a: .26, twist: 1.0, roll: -.16, fLx: .5, fRx: -.46, kL: 1.1, kR: .2, hRx: .52, hRy: -.66, hRs: -.45, hLx: -.36, hLy: .16, hLs: .5, head: .6, eb: .6 }),
    stoop: Q({ phi: .6, b: .74, a: .05, twist: .3, fLx: .3, fRx: -.24, kL: 1, kR: .7, hRx: .3, hRy: -.62, hLx: .34, hLy: -.5, head: .3 }),
    grab: Q({ phi: .7, b: .72, a: .1, fLx: .26, fRx: -.24, kL: 1, kR: .8, hRx: .66, hRy: -.4, hLx: .66, hLy: -.4, head: .4 }),
    drag: Q({ phi: .34, b: .88, a: -.06, fLx: .1, fRx: -.1, kL: .8, kR: .8, hRx: .6, hRy: -.34, hRs: .02, hLx: .6, hLy: -.34, hLs: .02, head: .2, step: -.8, rate: 9 }),   // 肩をつかんで後ろへ下がる
// 投げられた追手の着地：片膝と両手 → 片足を立てる（stumble-pose.js の knee・crouch と同じ形）
    land: Q({ phi: 1.12, b: .55, a: .2, roll: .1, fLx: -.3, fLy: .1, fRx: .42, fRy: .09, kL: -.9, kR: .95, plant: 1, px: .84, pl: .2, head: .7, eb: .25, hLs: 0, hRs: 0 }),
    getUp: Q({ phi: .72, b: .6, a: .06, fLx: -.26, fLy: .12, fRx: .3, fRy: .09, kL: -.4, kR: 1, hLx: .2, hLy: -.46, hRx: .3, hRy: -.36, hLs: 0, hRs: 0, head: .5 }),
    lift: Q({ phi: -.14, b: .95, a: -.04, fLx: .2, fRx: -.2, kL: .7, kR: .6, hRx: .1, hRy: .74, hRs: .16, hLx: .1, hLy: .74, hLs: .16, head: -.25, eb: .9 }),
    toss: Q({ phi: .62, b: .82, a: .22, fLx: .46, fRx: -.4, kL: .9, kR: .4, hRx: .84, hRy: .06, hRs: .04, hLx: .84, hLy: .06, hLs: .04, head: .2 }),
  });
  const mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
  // mode と時刻（s）から { pose, w, name, glow }。left：構えの残り、t：その段の経過、dur：足が止まる長さ。
  function poseAt(mode, o) {
    if (mode === 'wind') {
      const w = smooth(0, .16, PUNCH.windup - o.left), k = smooth(PUNCH.red, 0, o.left);
      return { pose: mix(POSE.draw, POSE.hit, k * k), w, name: k > .5 ? 'hit' : 'draw', glow: .8 + 2.4 * smooth(0, PUNCH.windup, PUNCH.windup - o.left) };
    }
    if (mode === 'follow') {
      const k = smooth(0, .14, o.t), out = smooth(.2, o.dur, o.t);
      return { pose: mix(POSE.hit, POSE.past, k), w: 1 - out, name: 'past', glow: 2.6 - 1.8 * smooth(0, o.dur, o.t) };
    }
    if (mode === 'dodged') {
      // lead：かわしの技がこの体に触れる（蹴る・踏む）までの秒数。それまでは振り切った形で立ち、触れられてから崩れる。
      const lead = Math.max(.1, o.lead || 0), a = smooth(0, .14, o.t), b = smooth(lead, lead + .26, o.t), c = smooth(o.dur - .55, o.dur - .2, o.t);
      return { pose: mix(mix(mix(o.from || POSE.hit, POSE.swept, a), POSE.over, b), POSE.stoop, c), w: 1 - smooth(o.dur - .2, o.dur, o.t), name: b > .5 ? c > .5 ? 'stoop' : 'over' : 'swept', glow: .5 };
    }
    if (mode === 'drag') return { pose: POSE.drag, w: smooth(0, .18, o.t), name: 'drag', glow: 1.2 };
    // 投げられた追手：手をついて着く → 起きる（起きながら、ふつうの立ち姿へ戻す）。
    if (mode === 'land') { const k = o.t / o.dur; return { pose: mix(POSE.land, POSE.getUp, smooth(.36, .66, k)), w: smooth(-.1, .1, k) * (1 - smooth(.6, 1, k)), name: 'land', glow: 0 }; }
    if (mode === 'lift') {
      const k = smooth(THROW.pull * .5, THROW.pull + .2, o.t);
      return { pose: mix(POSE.grab, POSE.lift, k), w: smooth(0, .14, o.t), name: k > .5 ? 'lift' : 'grab', glow: .8 + 1.4 * k };
    }
    if (mode === 'toss') return { pose: mix(POSE.lift, POSE.toss, smooth(0, .13, o.t)), w: 1 - smooth(.22, o.dur, o.t), name: 'toss', glow: 1.6 };
    return null;
  }

  const api = { PUNCH, THROW, POSE, inArc, airTime, heightAt, planFlight, pickSpot, throwTime, throwArc, poseAt };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root.document) return;

  // ---------------------------------------------------------------- ゲームの中 ----------------------------------------------------------------
  const query = new URLSearchParams(location.search), punchOn = query.get('bigPunch') !== '0', throwOn = query.get('bigThrow') !== '0';
  const fresh = () => ({ swings: 0, hits: 0, missed: 0, dodged: 0, slid: 0, broken: 0, walls: 0, swept: 0, throws: 0, landed: 0, dropped: 0, foiled: 0, ended: false, noSpot: 0, dragged: 0, hidden: 0, last: null });
  let stats = fresh(), I = null, lastT = 0, seed = 0x51f15e, fly = null, tossed = [], downed = [], nextThrow = 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };   // 自前の乱数（本編の乱数の順を変えない）
  const sky = () => I ||= root.__skyInternals, G = () => root.__game, now = () => sky()?.z?.t ?? 0;
  const mine = z => punchOn && !!z?.boss && !!z.skyBig && !z.dead;
  const enabled = () => !root.skyPracticeMode && !root.skyGuidedMode && !sky()?.z?.mission;
  const sfx = (kind, o) => { try { return !!root.skyBite?.play?.(kind, o); } catch { return false; } };
  const pan = z => { try { return sky().wn(z.pos.x, z.pos.z); } catch { return 0; } };

  function floor(x, z, top, down) {
    let best = null;
    for (const r of sky().near(x - .1, z - .1, x + .1, z + .1)) {
      if (!r.solid || r.off || r.type === 'mono' || r.type === 'rail') continue;
      if (x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ || r.maxY > top || r.maxY < top - down) continue;
      if (best === null || r.maxY > best) best = r.maxY;
    }
    return best;
  }
  const bodyFree = (x, y, z) => sky().oe(x, y, z, sky().c.r || .3, 1.7);
  // 胸の高さで、間に壁が無いか。
  function open(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / .25)), oe = sky().oe;
    for (let i = 1; i < n; i++) { const k = i / n; if (!oe(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 1, a.z + (b.z - a.z) * k, .08, .3)) return false; }
    return true;
  }

  // 大物を組んだとき（boss-zombie.js の dress）。
  function adopt(z) {
    if (!punchOn && !throwOn) return z;
    z.skyBig = { mode: null, t: 0, side: 1, born: now(), next: now() + THROW.first, held: null, r: null };
    if (punchOn) { z.skyWindup = PUNCH.windup; z.skyPunchD = PUNCH.start; }
    return z;
  }
  // 構えに入る距離。大物でなければ null（ほかの追手の決まりのまま）。parry.js の予告も z.skyPunchD を読む。
  function reach(z) {
    if (!mine(z)) return null;
    const c = sky()?.c, d = c ? Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z) : 9;
    return z.skyPunchD = z.skyBig.mode || (d < PUNCH.start && d > 1.1 && !open(z.pos, c.pos)) ? 1.1 : PUNCH.start;
  }
  // 構えに入った。返り値は構えの長さ（秒）。大物でなければ null。
  function begin(z) {
    if (!mine(z)) return null;
    const b = z.skyBig; if (b.held) return 0;
    b.mode = 'wind'; b.t = now(); b.side = rnd() < .5 ? -1 : 1; b.lock = null; b.struck = false; stats.swings++;
    if (!sfx('snarl', { gain: .55, pan: pan(z), rate: .62 })) sky().Tt?.roar?.(pan(z), .35);
    return PUNCH.windup;
  }
  // 構えの間の足の速さ（追う速さ s への倍率）。
  function pace(z, dt, s) {
    if (!mine(z) || z.skyBig.mode !== 'wind') return null;
    const c = sky().c, d = Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z), stop = () => { const k = Math.exp(-PUNCH.brake * dt); z.vel.x *= k; z.vel.z *= k; return 0; };
    if (z.atkT > PUNCH.red) return d > PUNCH.hold ? Math.min(1, PUNCH.walk / Math.max(1, s)) : stop();
    if (!z.skyBig.swung) { z.skyBig.swung = true; if (!sfx('whoosh', { gain: .8, pan: pan(z), rate: .72 })) sky().Tt?.swish?.(); }
    return d > PUNCH.close ? Math.min(1, PUNCH.lunge / Math.max(1, s)) : stop();
  }
  // 重い攻撃でなければ、構えの残りを返す（boss-zombie.js の hurt が、弾の当たりで消えた構えを戻す）。
  const keepWindup = (z, heavy) => mine(z) && z.skyBig.mode === 'wind' && !heavy && z.atkT > 0 ? z.atkT : null;

  // 振る瞬間。true なら、噛みつき（エンジンの 1.3 m）は使わない。
  function strike(z) {
    if (!mine(z)) return false;
    if (z.skyBig.mode !== 'wind') return true;                                      // 組み付いた後の構えの残り（bite-shove.js）：もう一度は殴らない
    const b = z.skyBig, s = sky(), c = s.c; b.struck = true; b.swung = false;
    const yaw = b.lock ?? z.yaw, near = inArc(z.pos, yaw, c.pos, PUNCH.reach, PUNCH.arc) && Math.abs(c.pos.y - z.pos.y) < 1.25;
    sweep(z, yaw);
    let how = 'missed';
    if (near && c.state === 'slide' && !z.touching(PUNCH.reach)) how = 'slid';
    else if (near && z.touching(PUNCH.reach)) {
      if (!open(z.pos, c.pos)) { how = 'missed'; stats.walls++; }
      else { b.hitting = true; const life = c.life; s.hurtPlayerFromZombie(z); b.hitting = false; if (c.life < life || s.z.over) how = 'hits'; }
    }
    stats[how]++; stats.last = { t: +now().toFixed(2), how, d: +Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z).toFixed(2) };
    if (how === 'slid') stats.dodged++;
    enter(z, how === 'slid' ? 'dodged' : 'follow', how === 'slid' ? PUNCH.dodged : PUNCH.follow);
    z.atkCD = PUNCH.cooldown;
    return true;
  }
  function enter(z, mode, dur, from = null) {
    const b = z.skyBig; b.mode = mode; b.t = now(); b.dur = dur; b.from = from; b.lead = 0; z.stun = Math.max(z.stun || 0, dur); z.vel.x = z.vel.z = 0;
  }
  // 腕の通り道のふつうの追手：飛ばされて倒れる。lastHitT は触らない（縁から落ちても点にならない）。
  function sweep(z, yaw) {
    const s = sky(), f = facing(yaw), side = z.skyBig.side; let n = 0;
    for (const o of s.Jt) {
      if (o === z || o.dead || o.remove || o.boss || o.stalker || o.act || o.fall || o.rise || Math.abs(o.pos.y - z.pos.y) > 1.2) continue;
      if (!inArc(z.pos, yaw, o.pos, PUNCH.sweep, PUNCH.sweepArc) || !open(z.pos, o.pos)) continue;
      // 右腕（side 1）は右から左へ振る：外へ＋振った側へ
      let ux = o.pos.x - z.pos.x, uz = o.pos.z - z.pos.z; const d = Math.hypot(ux, uz) || 1; ux = ux / d + f.z * side * .6; uz = uz / d - f.x * side * .6; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      o.atkT = 0; o.stun = Math.max(o.stun || 0, PUNCH.sweepStun); o.vel.x = ux * PUNCH.sweepPush; o.vel.z = uz * PUNCH.sweepPush; o.vel.y = Math.max(o.vel.y || 0, PUNCH.sweepLift);
      root.skyDodgeShow?.react?.(o, 'kickUp', PUNCH.sweepStun, { x: ux, z: uz }); n++;
    }
    if (n) { stats.swept += n; s.Tt?.kick?.(); }
    return n;
  }

  // ---- 飛ばされる人 ----
  // エンジンの Dd（ライフが減った所）から。true なら、噛まれて組み付かれる処理（bite-shove.js）は使わない。
  function onHit(z) {
    if (!mine(z) || !z.skyBig.hitting) return false;
    const s = sky(), c = s.c; if (c.life <= 0) { stats.ended = true; return true; }   // 最後の 1 回：組み付かず、その場で終わり（ended：結果画面は hits を数える前に開くので、別に残す。tip-usage.js）
    if (c.state !== 'normal' && c.state !== 'ledge') return false;                 // 鉄棒・綱などの間は、今までの噛まれ方
    const f = facing(z.skyBig.lock ?? z.yaw), side = z.skyBig.side; let dx = c.pos.x - z.pos.x, dz = c.pos.z - z.pos.z; const d = Math.hypot(dx, dz);
    if (d < .3) { dx = f.x; dz = f.z; } else { dx /= d; dz /= d; }
    const a = -side * PUNCH.side, dir = { x: dx * Math.cos(a) - dz * Math.sin(a), z: dx * Math.sin(a) + dz * Math.cos(a) }, p = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
    const g = G(), node = (x, y, q) => g.nodeAt(x, y + .1, q) >= 0;
    const crowd = (x, y, q) => { let m = 99; for (const o of s.Jt) if (!o.dead && !o.remove && o !== z && Math.abs(o.pos.y - y) < 2) m = Math.min(m, Math.hypot(o.pos.x - x, o.pos.z - q)); return m; };
    const plan = planFlight(p, dir, { floor, free: bodyFree, node, crowd });
    if (!plan) return false;                                                       // 飛ばせる床が無い（柱の上など）：今までの噛まれ方
    fly = { t: 0, from: p, ...plan }; c.invuln = Math.max(c.invuln, s.ceRef() + plan.T + PUNCH.guard);
    c.state = 'normal'; c.ledge = null; c.ladder = null; c.hook = null; c.h = 1.75; c.wallKey = null; c.slideBuf = 0; c.onGround = false;
    c.shake = Math.max(c.shake || 0, .42); s.Tt?.kick?.(); sfx('thump', { gain: 1, rate: .8 }); sfx('grunt', { gain: .55, delay: .05, rate: .9 });
    // 体は殴った相手を向いたまま、後ろへ飛ぶ。
    root.skyZombieVault?.playMove?.('blown', plan.T, wrap(Math.atan2(plan.ux, plan.uz) - c.yaw), 0);
    stats.flight = { d: +plan.d.toFixed(1), drop: +plan.drop.toFixed(1), T: +plan.T.toFixed(2), turn: plan.turn };
    return true;
  }
  // 本編の人の 1 コマの先頭（命綱の次）。true の間は本編の動きをしない。
  function player(dt) {
    if (!fly) return false;
    const s = sky(), c = s.c; if (s.z.over || s.modeRef() !== 'play') { fly = null; return false; }
    fly.t += dt; c.jumpBuf = 0; c.hookPressed = false; c.hookPick = null; c.crouchPressed = false; c.airT = 0; c.state = 'normal';
    const k = clamp(fly.t / fly.T), x = fly.from.x + (fly.x - fly.from.x) * k, z = fly.from.z + (fly.z - fly.from.z) * k, y = k >= 1 ? fly.y + .01 : Math.max(fly.from.y + heightAt(fly.t), k > .85 ? fly.y + .01 : -1e9);
    const d = Math.max(dt, 1e-3); c.vel.set((x - c.pos.x) / d, (y - c.pos.y) / d, (z - c.pos.z) / d); c.pos.set(x, y, z); c.onGround = false;
    if (k >= 1) {
      c.vel.set(fly.ux * .8, -1, fly.uz * .8); c.lastGround?.set?.(x, y, z); c.edgeJump = false; c.edgeOff = null;
      s.Tt?.thud?.(1, 0); s.ur?.(x, y + .05, z, 16, 'dust', 2.2, .6); c.shake = Math.max(c.shake || 0, .16); fly = null;
    }
    return true;
  }

  // ---- ゾンビ投げ ----
  const thrower = z => throwOn && !!z?.boss && !!z.skyBig && !z.dead && !z.remove;
  function wantsThrow(z) {
    const g = G(), c = sky().c, d = Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z); if (d < THROW.near || d > THROW.far) return false;
    if (c.pos.y - z.pos.y >= THROW.above) return true;
    const node = g.nodeAt(z.pos.x, z.pos.y + .1, z.pos.z), cost = node >= 0 ? g.FIELD?.[node] : null; return cost > d + THROW.detour;   // 着けない（∞）も含む
  }
  function handy(z) {
    const s = sky(), c = s.c; let best = null, bd = THROW.pick;
    for (const o of s.Jt) {
      if (o === z || o.dead || o.remove || o.boss || o.stalker || o.dog || o.act || o.fall || o.rise || o.stun > 0 || o.spawnT > 0 || o.atkT > 0 || o.biteHold || !o.onGround || o.h < 1.5 || Math.abs(o.pos.y - z.pos.y) > 1) continue;
      const d = Math.hypot(o.pos.x - z.pos.x, o.pos.z - z.pos.z); if (d >= bd || Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < THROW.keep) continue;
      if (!open(z.pos, o.pos)) continue; bd = d; best = o;
    }
    return best;
  }
  function arcClear(from, n) {
    const a = { x: from.x, y: from.y + THROW.carry, z: from.z }, h = throwArc(a, n), oe = sky().oe; if (!oe(n.x, n.y + .05, n.z, .3, 1.7)) return false;
    for (let i = 1; i < 14; i++) { const k = i / 14; if (!oe(a.x + (n.x - a.x) * k, a.y + (n.y - a.y) * k + h * Math.sin(Math.PI * k) + .05, a.z + (n.z - a.z) * k, .28, 1.5)) return false; }
    return true;
  }
  const spotFor = z => pickSpot(G().NAV.nodes, z.pos, sky().c.pos, arcClear);
  // q に立つ大物の上半身と、持ち上げた追手が、人のカメラのあたりから見えるか（人が大物の方を向いたとして）。
  //   人の後ろに壁があるとき、カメラは壁の手前まで寄るか、壁の向こうに居たまま壁を描かない（camera-room.js、12/29）。どちらの居場所からも見えること
  //   （寄った所からだけ調べると、下を見下ろす向きでは、足元の床の縁が大物を隠していた）。
  function seen(q) {
    const s = sky(), p = s.c.pos, d = Math.hypot(p.x - q.x, p.z - q.z) || 1, ux = (p.x - q.x) / d, uz = (p.z - q.z) / d, [back, up, side] = THROW.eye;
    const ex = ux * back + uz * side, ez = uz * back - ux * side, reach = Math.hypot(ex, ez), wall = s.raycast(p.x, p.y + up, p.z, ex / reach, 0, ez / reach, reach);
    // k＝カメラまでの長さの割合・skip＝線のはじめのうち、描いていない割合
    const from = (k, skip) => { const e = { x: p.x + ex * k, y: p.y + up, z: p.z + ez * k };
      return THROW.see.every(h => { const dx = q.x - e.x, dy = q.y + h - e.y, dz = q.z - e.z, l = Math.hypot(dx, dy, dz) || 1; return !s.raycast(e.x + dx * skip, e.y + dy * skip, e.z + dz * skip, dx / l, dy / l, dz / l, l * (1 - skip)); }); };
    const near = wall ? Math.max(0, wall.t - .3) / reach : 1;
    return from(near, 0) && (!wall || !root.skyCamRoom || from(1, back * (1 - near) / (back + d)));
  }
  const headroom = q => sky().oe(q.x, q.y + 2.25, q.z, .3, 1.3);
  // 見える所まで、同じ床をまっすぐ下がれるか。
  function backing(z) {
    const s = sky(), c = s.c, p = z.pos, list = [], here = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
    for (const n of G().NAV.nodes) {
      if (Math.abs(n.y - p.y) > .3) continue; const d = Math.hypot(n.x - p.x, n.z - p.z), far = Math.hypot(n.x - c.pos.x, n.z - c.pos.z);
      if (d >= .6 && d <= THROW.back && far >= THROW.near && far <= THROW.far) list.push({ n, d, cost: d - (far - here) * .8 });   // 縁の下から出るには離れるのが早い：人から離れる向きを先に
    }
    list.sort((a, b) => a.cost - b.cost); let tries = 0;
    for (const { n, d } of list) {
      if (tries >= 12) break; const q = { x: n.x, y: p.y, z: n.z }; if (!headroom(q)) continue; tries++; if (!seen(q)) continue;
      const ux = (n.x - p.x) / d, uz = (n.z - p.z) / d; let ok = true;
      for (let k = .25; k <= d + .3 && ok; k += .25) for (const w of [-.35, 0, .35]) {
        const x = p.x + ux * k - uz * w, m = p.z + uz * k + ux * w, y = floor(x, m, p.y + .3, .6); if (y == null || (w === 0 && !s.oe(x, y + .06, m, .4, 2.4))) { ok = false; break; }
      }
      if (ok) return { x: p.x, z: p.z, ux, uz, d, trail: floor(p.x - ux * .95, p.z - uz * .95, p.y + .3, .6) != null && s.oe(p.x - ux * .95, p.y + .06, p.z - uz * .95, .32, 1.8) ? -.95 : 0 };
    }
    return null;
  }
  function tryThrow(z, t) {
    const b = z.skyBig, s = sky(); if (t < b.next || t < nextThrow || b.mode || z.stun > 0 || z.atkT > 0 || z.act || z.fall || z.rise || z.spawnT > 0 || !z.onGround || fly) return;
    b.next = t + .3;                                                               // 条件を見るのは 0.3 秒ごと
    if (root.skyDecoy?.targetFor?.(z) || !wantsThrow(z)) return;
    const o = handy(z); if (!o) return;
    const n = spotFor(z); if (!n) { stats.noSpot++; b.next = t + 1; return; }
    const here = headroom(z.pos) && seen(z.pos), path = here ? null : backing(z); if (!here && !path) { stats.hidden++; b.next = t + 1; return; }
    b.mode = here ? 'lift' : 'drag'; b.t = t; b.dur = THROW.hold; b.held = o; b.spot = n; b.path = path; b.grab = { x: o.pos.x, y: o.pos.y, z: o.pos.z }; if (path) stats.dragged++;
    o.act = b.act = { kind: 'leap', big: true, wait: 9, sx: o.pos.x, sy: o.pos.y, sz: o.pos.z, tx: n.x, ty: n.y + .002, tz: n.z, t: 0, dur: 1, arc: 1, fall: false };
    o.vel.set(0, 0, 0); o.atkT = 0; o.edge = -1; o.onGround = false; o.skyHeld = { by: z, t, fly: false, drag: !here };
    z.stun = Math.max(z.stun || 0, THROW.hold + .02); z.vel.x = z.vel.z = 0; b.next = t + THROW.cooldown; nextThrow = t + THROW.gap;
    try { s.Tt?.roar?.(pan(z), .8); } catch {}
  }
  // 体を傾けて描いた後の始末：エンジンは rotation.y しか書かないので、x・z の残り（向きによっては ±180°）を消す。残すと、描かれる向きだけが逆になる。
  const upright = o => { const r = o.m?.root; if (r && (r.rotation.x || r.rotation.z)) r.rotation.set(0, Number.isFinite(o.yaw) ? o.yaw : 0, 0); };
  function letGo(z, why) {
    const b = z.skyBig, o = b.held; b.held = null; b.mode = null; stats.dropped++; if (why === 'shot' || why === 'hit' || why === 'dead') stats.foiled++; stats.last = { t: +now().toFixed(2), how: 'dropped', why };
    if (o) { o.skyHeld = null; upright(o); if (o.act === b.act) { o.act = null; o.vel.set(0, 0, 0); o.stun = Math.max(o.stun || 0, .6); o.navT = 0; } }
    if (!z.dead) z.stun = Math.max(z.stun || 0, .4);
  }
  function stepThrow(z, t) {
    const b = z.skyBig, o = b.held, s = sky(), age = t - b.t;
    if (!o || o.dead || o.remove || o.act !== b.act) return letGo(z, 'shot');
    if (z.dead || z.remove || z.fall || b.heavy) return letGo(z, 'hit');
    if (b.mode === 'drag') return stepDrag(z, o, t);
    const k = smooth(0, THROW.pull, age), hx = z.pos.x, hy = z.pos.y + THROW.carry, hz = z.pos.z;
    o.pos.set(b.grab.x + (hx - b.grab.x) * k, b.grab.y + (hy - b.grab.y) * k, b.grab.z + (hz - b.grab.z) * k); o.act.wait = 9;
    const c = s.c, want = Math.atan2(-(c.pos.x - z.pos.x), -(c.pos.z - z.pos.z)); z.yaw += wrap(want - z.yaw) * .18; o.yaw = z.yaw;   // 持ち上げながら人の方を向く
    if (age < THROW.hold) return;
    const n = spotFor(z) || b.spot, a = o.act;                                     // 放す瞬間に、人の今の所へ狙い直す
    Object.assign(a, { wait: 0, sx: o.pos.x, sy: o.pos.y, sz: o.pos.z, tx: n.x, ty: n.y + .002, tz: n.z, t: 0, dur: throwTime(o.pos, n), arc: throwArc(o.pos, n) });
    o.skyHeld = { by: z, t, fly: true, dur: a.dur }; tossed.push({ o, act: a }); b.held = null; stats.throws++; stats.last = { t: +t.toFixed(2), how: 'throw', to: [n.x, n.y, n.z].map(v => +v.toFixed(1)) };
    b.mode = 'toss'; b.t = t; b.dur = .55; z.stun = Math.max(z.stun || 0, .55); z.atkCD = Math.max(z.atkCD || 0, .6);
    if (!sfx('whoosh', { gain: .7, pan: pan(z), rate: .8 })) s.Tt?.swish?.();
  }
  // 見える所まで下がる。動かすのは速さだけ（壁・床の当たりはエンジン）。追手は、大物が今通った所を引きずられて付いて来る。
  function stepDrag(z, o, t) {
    const b = z.skyBig, P = b.path, c = sky().c, age = t - b.t, s = (z.pos.x - P.x) * P.ux + (z.pos.z - P.z) * P.uz;
    if (Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z) < THROW.giveUp || age > .6 + P.d / THROW.walk * 1.6 || !z.onGround) return letGo(z, 'near');
    const k = smooth(0, THROW.pull, age), at = Math.max(P.trail, s - .95), hx = P.x + P.ux * at, hz = P.z + P.uz * at;
    o.pos.set(b.grab.x + (hx - b.grab.x) * k, z.pos.y + .01, b.grab.z + (hz - b.grab.z) * k); o.act.wait = 9;
    z.yaw += wrap(Math.atan2(P.ux, P.uz) - z.yaw) * .18; o.yaw = z.yaw; z.stun = Math.max(z.stun || 0, .15);   // 追手の方を向いたまま、後ろへ
    const there = s >= P.d - .08, ok = (there || (s > .5 && !(b.look > t))) && headroom(z.pos) && seen(z.pos);
    if (there && !ok) return letGo(z, 'hidden');                                    // 着いたが見えない（下がる間に人が動いた）：投げずに放す
    if (ok) {
      z.vel.x = z.vel.z = 0; z.stun = Math.max(z.stun, THROW.hold + .02); b.mode = 'lift'; b.t = t; b.grab = { x: o.pos.x, y: o.pos.y, z: o.pos.z }; o.skyHeld = { by: z, t, fly: false }; return;
    }
    if (!(b.look > t)) b.look = t + .1;
    const v = THROW.walk * smooth(.1, .35, age); z.vel.x = P.ux * v; z.vel.z = P.uz * v;
  }
  function stepTossed() {
    for (let i = tossed.length - 1; i >= 0; i--) {
      const { o, act } = tossed[i], s = sky(), c = s.c;
      o.yaw += wrap(Math.atan2(-(c.pos.x - o.pos.x), -(c.pos.z - o.pos.z)) - o.yaw) * .4;   // エンジンは飛ぶ方へ向ける（人を越えて着くと背中になる）。人の方へ
      if (o.act === act) continue;                                                 // まだ宙
      tossed.splice(i, 1); o.skyHeld = null; upright(o);
      if (o.dead || o.remove || act.t < 1) continue;                               // 宙で撃たれた
      stats.landed++; o.stun = Math.max(o.stun || 0, THROW.stun); o.edge = -1; o.navT = 0; o.vel.set(0, 0, 0);
      downed.push({ o, t: now(), r: { fixed: null, dx: 0, dz: 0, t0: now(), dur: 9 } });
      s.ur?.(o.pos.x, o.pos.y + .05, o.pos.z, 14, 'dust', 2.2, .6); s.Tt?.thud?.(.9, pan(o));
    }
  }
  // 着地の姿勢の終わり：起きた・ほかの処理（撃たれてよろけた・攻撃に入った）が体を持った。
  function stepDowned(t) {
    for (let i = downed.length - 1; i >= 0; i--) {
      const { o, t: t0, r } = downed[i], age = t - t0, c = sky().c;
      if (age >= 0 && age < THROW.stun && !o.dead && !o.remove && !o.act && !o.fall && !(o.atkT > 0) && (o.stun || 0) <= THROW.stun - age + .1) { o.yaw += wrap(Math.atan2(-(c.pos.x - o.pos.x), -(c.pos.z - o.pos.z)) - o.yaw) * .2; continue; }
      downed.splice(i, 1); root.skyDodgeShow?.stumble?.release(o, r); upright(o);
    }
  }

  // ゲームの 1 コマの終わりに。
  function step() {
    const s = sky(); if (!s || s.modeRef?.() !== 'play') return; const t = now();
    if (t < lastT - .5) reset(); lastT = t;
    if (tossed.length) stepTossed();
    if (downed.length) stepDowned(t);
    const bosses = root.skyBossZombie?.bosses || [];
    for (const z of bosses) {
      const b = z.skyBig; if (!b) continue;
      if (z.dead || z.remove) { if (b.held) letGo(z, 'dead'); b.mode = null; continue; }
      if (!enabled()) continue;
      if (b.mode === 'wind') {
        if (z.atkT > 0) { if (z.atkT <= PUNCH.red) { b.lock ??= z.yaw; z.yaw = b.lock; } b.left = z.atkT; }
        else if (!b.struck) {                                                      // 振る前に止められた：合わせてかわされた／重い攻撃
          b.swung = false; const from = poseAt('wind', { left: b.left ?? .3 }).pose;
          const slid = !!z.slipped;                                                // スライディングで体の下を抜けた（エンジンの aM が構えを消す）
          if (slid || root.skyAutoDodge?.flying) {
            stats.dodged++; if (slid) { stats.slid++; z.stun = Math.max(z.stun || 0, PUNCH.dodged); } stats.last = { t: +t.toFixed(2), how: slid ? 'slid' : 'dodged' };
            b.mode = 'dodged'; b.t = t; b.dur = Math.max(.6, z.stun || PUNCH.dodged); b.lead = slid ? 0 : b.dur - PUNCH.dodged; b.from = from; z.atkCD = PUNCH.cooldown;
          }
          else { stats.broken++; b.mode = null; }
        }
      } else if (b.held) stepThrow(z, t);
      else if (b.mode && t - b.t >= b.dur) { b.mode = null; }
      b.heavy = false;
      if (!b.mode && thrower(z)) tryThrow(z, t);
    }
  }
  function reset() {
    for (const z of root.skyBossZombie?.bosses || []) if (z.skyBig?.held) letGo(z, 'reset');
    for (const q of downed) { root.skyDodgeShow?.stumble?.release(q.o, q.r); upright(q.o); }
    fly = null; tossed = []; downed = []; nextThrow = 0; stats = fresh(); lastT = now();
  }
  // 重い攻撃が当たった（boss-zombie.js の hurt）：持ち上げていれば落とす。
  const heavyHit = z => { if (z?.skyBig?.held) z.skyBig.heavy = true; };

  // ---- 描く（位置・当たりは変えない） ----
  let hooked = false; const V = {};
  function hook() {
    const scene = sky()?.ue; if (hooked || !scene || !root.skyDodgeShow) return; hooked = true;
    const Vec = s => new (sky().Geom.Vector3)(), Quat = scene.quaternion.constructor; V.c = Vec(); V.off = Vec(); V.axis = Vec(); V.q = new Quat(); V.y = new Quat(); V.up = Vec(); V.up.set(0, 1, 0);
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (renderer, sc, camera, target) { before?.call(this, renderer, sc, camera, target); if (camera === sky().Se) paint(); };
  }
  function paint() {
    const bosses = root.skyBossZombie?.bosses; if (!bosses?.length && !tossed.length && !downed.length) return; const t = now(), stumble = root.skyDodgeShow?.stumble;
    for (const z of bosses) {
      const b = z.skyBig; if (!b || !z.m?.root) continue; const fist = z.m.skyFist;
      let p = null;
      if (b.mode && !z.dead) p = poseAt(b.mode, { left: Math.max(0, b.mode === 'wind' ? z.atkT : 0), t: t - b.t, dur: b.dur, from: b.from, lead: b.lead });
      const idle = root.skyCharacterLook?.big?.idle ?? .8, want = z.dead ? 0 : p ? p.glow : idle; if (fist) fist[3] += (want - fist[3]) * .35;
      if (!p || !stumble || z.act) { if (b.r) { stumble?.release(z, b.r); b.r = null; upright(z); } continue; }
      b.r ||= { fixed: null, dx: 0, dz: 0, t0: t, dur: 9 };
      stumble.plan(z, b.r).mirror = b.side < 0;
      b.r.fixed = { pose: { ...p.pose, name: p.name }, w: p.w }; stumble.apply(z, b.r, t - b.t, 1); b.pose = p.name;
    }
    for (const o of sky().Jt) if (o.skyHeld && !o.dead && o.m?.root) paintHeld(o, t);
    for (const q of downed) if (stumble && !q.o.dead && q.o.m?.root) { const p = poseAt('land', { t: Math.max(0, t - q.t), dur: THROW.stun }); stumble.plan(q.o, q.r); q.r.fixed = { pose: { ...p.pose, name: 'land' }, w: p.w }; stumble.apply(q.o, q.r, t - q.t, 1); }
  }
  const LEAN = .4;   // 引きずられる追手の、後ろへの傾き
  // 持ち上げられた追手は頭の上で横に寝かせ、投げられたら 1 回転して足から着く。体のまん中（足から 0.9 m）を軸に回す。
  function paintHeld(o, t) {
    const h = o.skyHeld, r = o.m.root, yaw = Number.isFinite(o.yaw) ? o.yaw : 0; let tilt, lift = 0; V.y.setFromAxisAngle(V.up, yaw);
    if (h.drag) { tilt = LEAN * smooth(0, THROW.pull, t - h.t); V.axis.set(Math.cos(yaw), 0, -Math.sin(yaw)); }   // 肩を後ろからつかまれて、かかとを引きずる
    else if (!h.fly) { const k = smooth(0, THROW.pull, t - h.t); tilt = Math.PI / 2 * k; V.axis.set(-Math.sin(yaw), 0, -Math.cos(yaw)); lift = -.12 * k; }
    else { const k = clamp(o.act?.t ?? 1); tilt = Math.PI / 2 * (1 - smooth(0, .3, k)) + Math.PI * 2 * smooth(.1, .92, k); V.axis.set(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(-1); }
    V.q.setFromAxisAngle(V.axis, tilt); V.off.set(0, .9, 0).applyQuaternion(V.q); r.quaternion.copy(V.q).multiply(V.y);
    r.position.set(o.pos.x - V.off.x, o.pos.y + .9 - V.off.y + lift, o.pos.z - V.off.z); r.updateMatrixWorld(true);
  }
  const wait = setInterval(() => { if (sky()?.ue && root.skyDodgeShow) { hook(); clearInterval(wait); } }, 250);

  root.skyBigAttack = { ...api, adopt, reach, begin, pace, strike, keepWindup, heavyHit, onHit, player, step, reset, paint,
    // 今、この体の姿勢をここで描いているか（dodge-show.js の軽い反応は、その間は出さない）。
    // 自動の照準が比べる距離（ページの lkT）。前は大物の方が近いと大物に当たり、撃っても投げを止められるのは半分だった（12/25、設計書 8 章）。
    aimNear: (o, d) => o?.skyHeld && !o.skyHeld.fly ? Math.min(d, THROW.aim) : d,
    owns: z => !!z?.skyBig?.mode && !z.dead, spot: z => spotFor(z), handy, wantsThrow, seen, backing,
    get on() { return punchOn; }, get throwOn() { return throwOn; }, get flying() { return !!fly; }, get flight() { return fly; }, get stats() { return stats; }, get tossed() { return tossed.length; }, get downed() { return downed.length; },
    force(z) { const b = z.skyBig; b.next = 0; nextThrow = 0; tryThrow(z, now()); return b.mode; } };
})(globalThis);
