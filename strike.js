// 素手の一撃（2026-12-25、docs/STRIKE_2026-12-25.md）。試作：`?strike=1` のときだけ（rule-flags.js の RULE＝記録は channel:dev）。
// 本人「どちらの楽しさも残したい。倒した数も、技も」「武器を持っていない時の射撃ボタンが、素手の一撃にするとかは？
//   パルクールで溜まると使えるみたいな。初期は数回あってパルクールで増やせるみたいな」→「上記で進めて」
//   ・射撃ボタン（スマホ #tFire・PC 左クリック）が、素手か弾切れの間は一撃になる。残りが無ければ今までのナイフ。
//   ・始めに 2 回、3 回まで持てる。決め技・乗り越えの技・かわしの 2 回で 1 回分たまる。
//   ・前 3 m・2 体まで。強く蹴り飛ばす（ダメージはナイフと同じ）。縁なら落ちて、倒した数になる。
//   ・人の位置・速さは変えない（走りも、決め技の後の速さもそのまま）。当たらなければ減らない。
// 前＝倒している向き（無ければ走っている向き）か、カメラの正面。どちらかに入っていれば当たる（PC は狙った方・スマホは倒した方）。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), ON = q.get('strike') === '1';
  const STRIKE = Object.freeze({
    start: 2, max: 3, need: 2,                 // 始め・持てる数・技いくつで 1 つ
    reach: 3, up: 1.4, cone: Math.cos(60 * Math.PI / 180), hits: 2, spread: Math.cos(70 * Math.PI / 180),
    wind: .06, wait: .22, contact: .05,        // s：構え（最短）・届くのを待つ長さ・振り始めてから当たるまで
    swing: .42, rest: .10, hold: .40,          // s：振りの長さ・次を出せるまで・早めの押しを覚える長さ（決め技の宙で押した分は、着いてから数える＝宙のどこで押しても、着いてから出る）
    damage: 1.4, knock: 20, lift: 5.6, stun: 2.3, freeze: .05,   // 20 で約 5.5 m 飛ぶ（1 あたり 0.28 m。ナイフは 2.1 m）。freeze：当たった追手だけが止まって見える時間（世界は止めない）
    turns: Object.freeze([50, 30, 70]), fly: 4.8, drop: 2.2,      // 飛ばす向き（相手の方から、脚の流れる側へ何度）・落ちる縁を探す長さ・縁と数える段差（m）
    big: Object.freeze({ stun: .6 }),
  });
  root.SKY_STRIKE = Object.freeze({ on: ON, STRIKE });

  // ---- 決まり（検査から直に読む） ----
  // 技の数の増えた分から、残りを増やす。満タンの間は、次の 1 つの手前（need − 1）までしかためない。
  function earn(s, n, C = STRIKE) {
    let { charges, tricks } = s; let gained = 0;
    for (let i = 0; i < n; i++) { if (tricks + 1 >= C.need && charges >= C.max) { tricks = C.need - 1; continue; } if (++tricks >= C.need) { tricks = 0; charges++; gained++; } }
    return { charges, tricks, gained };
  }
  // 当てる相手を選ぶ。fronts：前の向き（1 つか 2 つ）。clear(z)：間に壁が無いか。いちばん近い 1 体と、その隣の 1 体。
  // seen(z)：見えている体の位置（犬は、エンジンの位置より後ろにいる。dog-pounce.js）
  function choose(p, zombies, fronts, clear = () => true, seen = z => z.pos, C = STRIKE) {
    const list = [];
    for (const z of zombies) {
      if (!z || z.dead || z.remove || z.skyHeld || !z.pos) continue;
      if (Math.abs(z.pos.x - p.x) > C.reach + 1.5 || Math.abs(z.pos.z - p.z) > C.reach + 1.5) continue;
      const at = seen(z), dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz);
      if (d > C.reach || Math.abs(at.y - p.y) > C.up) continue;
      const u = d > .05 ? { x: dx / d, z: dz / d } : fronts[0], best = Math.max(...fronts.map(f => u.x * f.x + u.z * f.z));
      if (d > .4 && best < C.cone) continue;
      list.push({ z, d, u, score: d - best * .8 });
    }
    list.sort((a, b) => a.score - b.score);
    const out = [];
    for (const t of list) {
      if (out.length >= C.hits) break;
      if (out.length && out[0].u.x * t.u.x + out[0].u.z * t.u.z < C.spread) continue;
      if (clear(t.z, t.d, t.u)) out.push(t);
    }
    return out;
  }
  // 体の時間割（見た目だけ）。進み p：0〜0.16 構え・0.32 当たる・1 走りへ戻る（human-dodge.js の DODGE_MOVES.strike と合わせてある）。
  // spin：体の回り（rad）。右脚を真横へ伸ばしたまま回るので、+90° で脚が正面（相手）を向く。そのまま 1 回転して走りの向きへ戻る。
  // roll：体を脚と反対へ倒す（脚が高く上がる）。hop：見た目の体だけ少し浮かせる（走りながらなので、軸足を床に着けると滑って見える）。
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const keyed = (keys, p) => { if (p <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (p <= keys[i][0]) { const [a, u] = keys[i - 1], [b, v] = keys[i], t = (p - a) / (b - a); return u + (v - u) * t; } return keys[keys.length - 1][1]; };
  const SHOW = Object.freeze({
    spin: [[0, 0], [.16, -.45], [.32, Math.PI / 2], [.62, Math.PI * 1.35], [.84, Math.PI * 1.92], [1, Math.PI * 2]],
    roll: [[0, 0], [.16, .10], [.32, -.46], [.60, -.34], [.84, 0], [1, 0]],
    pitch: [[0, 0], [.16, .12], [.32, -.06], [1, 0]],
    hop: [[0, 0], [.16, 0], [.32, .16], [.52, .26], [.80, .06], [.90, 0], [1, 0]],
  });
  const progress = (phase, t, C = STRIKE) => phase === 'wind' ? .16 * clamp(t / C.wind) : t < C.contact ? .16 + .16 * t / C.contact : .32 + .68 * clamp((t - C.contact) / (C.swing - C.contact));
  // 飛ばす向きを選ぶ。回し蹴りの脚は横へ流れるので、追手も斜め横へ飛ぶ（真正面へ飛ばすと、後ろからのカメラでは自分の体に隠れ、走っている自分がすぐ追いつく）。
  // u：人 → 相手。k：+1＝右脚で左へ・−1＝左脚で右へ。probe(z, dir)：{ room, lip }＝その向きに飛べる長さと、落ちる縁までの距離（無ければ null）
  const turned = (u, deg, k) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a) * k; return { x: u.x * c + u.z * s, z: u.z * c - u.x * s }; };
  function throwOf(z, u, k, probe, C = STRIKE) {
    let best = null; for (const deg of C.turns) { const dir = turned(u, deg, k), p = probe(z, dir), score = p.lip !== null ? 20 - p.lip : Math.min(p.room, C.fly); if (!best || score > best.score + .01) best = { dir, deg, score, lip: p.lip }; } return best;
  }
  // 脚（左右）を選ぶ：落ちる縁のある側 → 相手がいる側 → 広い側 → 前と逆
  function pickSide(list, front, last, probe, C = STRIKE) {
    const sum = [1, -1].map(k => { let v = 0; for (const t of list) { const b = throwOf(t.z, t.u, k, probe, C); v += b.score; } const t = list[0], left = t.u.x * front.z - t.u.z * front.x; return { k, v: v + (left * k > .2 ? 1.5 : 0) + (k !== last ? .3 : 0) }; });
    return sum[0].v >= sum[1].v ? sum[0].k : sum[1].k;
  }
  const rules = { STRIKE, SHOW, earn, choose, progress, keyed, turned, throwOf, pickSide };
  if (typeof module === 'object' && module.exports) { module.exports = rules; return; }
  if (!ON) return;

  // ---- 動き ----
  let I = null, move = null, held = -9, restUntil = -9, lastT = 0, seen = null, state = { charges: STRIKE.start, tricks: 0 }, inRange = false, side = 1;
  const flying = [];                             // 当たった追手：少し止めてから飛ばす
  const fresh = () => ({ pressed: 0, used: 0, whiff: 0, hits: 0, two: 0, big: 0, lips: 0, kills: 0, drops: 0, gained: 0, tricks: 0, wasted: 0, knife: 0, log: [] });
  let counts = fresh();
  const marks = [];                              // 飛ばした追手の、その後（落ちた・倒れた）を 6 秒見る
  const sky = () => I ||= root.__skyInternals;
  const real = () => !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && !q.has('replay') && !q.has('ownerReplay');
  const playing = () => { const g = sky(); return !!g && real() && g.modeRef() === 'play' && !g.z.over && !g.demoActive?.(); };
  const jumpGun = () => (I.U.weapon | 0) === 12;
  const dry = () => I.U.gunOn && !jumpGun() && (I.Et?.ammo | 0) <= 0 && (I.Et?.reloadT || 0) <= 0 && (I.U.reserveAmmo | 0) < 99 && (I.Et?.reserve | 0) <= 0;
  const bare = () => !!sky() && (!I.U.gunOn || dry());
  // 手や足がふさがっている間は出さない。技の途中・つかまれている間の押しは覚えて、終わったら出す
  const free = () => { const s = I.c.state; return (s === 'normal' || s === 'slide' || s === 'wallrun') && !root.skyAutoDodge?.flight && !root.skyBite?.locked && !root.skyLedgeHang?.active?.() && !root.skyBigAttack?.flying && !I.c.doorAction; };
  // 決め技・乗り越えの技の着いた後の余韻（flow-vault.js の tail）：回り切っていれば、そこで切って一撃へ移れる。転がっている間・ピタッと止まっている間は待つ
  function upright() { const p = root.skyFlowVault?.pose?.(); if (!p) return true; const a = Math.abs(p.pitch) % (Math.PI * 2); return Math.min(a, Math.PI * 2 - a) < .4 && !!root.skyFlowVault.cut?.(true); }
  function wish() {
    const w = root.skyFollowCamera?.wish || root.skyAutoDodge?.wishNow; if (w) return w;
    const c = I.c, v = Math.hypot(c.vel.x, c.vel.z); if (v > 1.5) return { x: c.vel.x / v, z: c.vel.z / v };
    return null;
  }
  const cam = () => ({ x: -Math.sin(I.c.yaw), z: -Math.cos(I.c.yaw) });
  const fronts = () => { const w = wish(), c = cam(); return w ? [w, c] : [c]; };
  const spot = { x: 0, y: 0, z: 0 };
  function seenAt(z) { const v = z.dog ? root.skyDogPounce?.vis?.(z) : null; if (!v || !(v.back > 0)) return z.pos; spot.x = z.pos.x + v.dx; spot.y = z.pos.y; spot.z = z.pos.z + v.dz; return spot; }
  const clear = (z, d, u) => d < .8 || !I.raycast(I.c.pos.x, I.c.pos.y + 1.0, I.c.pos.z, u.x, 0, u.z, d - .3);
  const targets = () => choose(I.c.pos, I.Jt, fronts(), clear, seenAt);

  // 射撃の押し（index.html の yr の先頭）。true＝一撃が受けた（撃たない・ナイフを出さない）／'knife'＝残りが無い（素手でも弾切れでも、今までのナイフ）
  function press() {
    if (!playing() || !bare()) return false;
    if (state.charges <= 0) { counts.knife++; return 'knife'; }
    counts.pressed++; held = I.z.t; if (ready()) begin();
    return true;
  }
  const ready = () => !move && I.z.t >= restUntil && free() && upright();
  function begin() {
    held = -9; const w = wish() || cam(), list = targets(); side = list.length ? pickSide(list, w, side, probe) : -side;
    move = { phase: 'wind', t: 0, dir: w, side, done: false, air: !I.c.onGround };
  }
  // 追手をその向きへ飛ばすと、どこまで飛べて、どこで落ちるか（0.4 m おき）
  function probe(z, d) {
    const C = STRIKE, p = z.pos; let room = 0;
    for (let s = .4; s <= C.fly; s += .4) { const x = p.x + d.x * s, zz = p.z + d.z * s; if (!I.oe(x, p.y + .35, zz, .25, 1.2)) return { room, lip: null }; if (!I.raycast(x, p.y + .4, zz, 0, -1, 0, C.drop + .4)) return { room: s, lip: s }; room = s; }
    return { room, lip: null };
  }

  function strikeHit(t) {
    const z = t.z, C = STRIKE, big = z.boss || z.stalker, way = throwOf(z, t.u, move.side, probe), u = way.dir, at = I.z.t; t.way = way;
    counts.hits++; const wasDead = z.dead;
    z.vel.x = z.vel.z = 0;
    z.hurt(C.damage, u.x, u.z, big ? C.big.stun : C.stun, big ? 0 : C.knock);   // 種類ごとの押されやすさ・縁の近くの足し（zombie-fall.js の EDGE）はエンジンの決まりのまま
    if (big) { counts.big++; root.skyDodgeShow?.react?.(z, 'reel', .8, u); return; }
    flying.push({ z, u, at: at + C.freeze, vx: z.vel.x, vz: z.vel.z }); z.vel.x = z.vel.z = 0; z.vel.y = 0;
    root.skyDodgeShow?.react?.(z, 'kickUp', C.stun, u, C.freeze);
    if (!wasDead) marks.push({ z, at, x: z.pos.x, y: z.pos.y, zz: z.pos.z, best: 0, dead: z.dead }); if (way.lip !== null) counts.lips++;
    if (z.dead) counts.kills++;
  }
  function land(list) {   // 当たった：残りを 1 つ使う
    state = { ...state, charges: state.charges - 1 }; counts.used++; if (list.length > 1) counts.two++;
    const c = I.c; for (const t of list) strikeHit(t);
    c.shake = Math.max(c.shake || 0, .26 + .08 * (list.length - 1));
    if (counts.log.length < 30) counts.log.push([+I.z.t.toFixed(1), list.length, +list[0].d.toFixed(1), state.charges, +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]);
    sfx('hit'); view?.impact?.(list);
  }
  // 人の 1 歩の先頭から毎歩（index.html の gd）
  function step(dt) {
    if (!sky()) return; const t = I.z.t;
    if (t < lastT - .5 || !seen) reset(); lastT = t;
    if (!playing()) { move = null; return; }
    count(); fly(); follow();
    inRange = state.charges > 0 && bare() && free() && targets().length > 0;
    if (held > -9 && !move) { if (root.skyFlowVault?.active) held = Math.max(held, t); if (t - held > STRIKE.hold) held = -9; else if (state.charges > 0 && bare() && ready()) begin(); }
    if (!move) return;
    if (!free() || root.skyFlowVault?.active) { move = null; restUntil = t + .05; return; }   // 跳んだ・技に入った・つかまれた：そこで終わり（当たる前なら減らない）
    move.t += dt; const C = STRIKE;
    if (move.phase === 'wind') {
      const w = wish(); if (w) move.dir = w;
      if (move.t < C.wind) return;
      const list = targets();
      if (list.length) { move.aim = list[0].u; const k = pickSide(list, move.dir, -move.side, probe); if (k !== move.side && move.t < C.wind + .03) move.side = side = k; go(); }
      else if (move.t >= C.wind + C.wait) go();
    } else {
      if (!move.done && move.t >= C.contact) {
        move.done = true;
        // 当たる瞬間に、まだ届く所にいる相手だけ（構えの間に離れた追手は外す）。いなければ、いま前にいる相手
        const list = targets(); if (list.length) { move.landed = list.length; land(list); } else counts.whiff++;
      }
      if (move.t >= C.swing) { move = null; restUntil = t + C.rest; }
    }
  }
  function go() { move.phase = 'swing'; move.t = 0; const w = move.aim || move.dir; move.yaw = Math.atan2(w.x, w.z); sfx('swing'); }
  function fly() {   // 当たった追手を、少し止めてから飛ばす
    const t = I.z.t, C = STRIKE;
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], z = f.z; if (z.remove) { flying.splice(i, 1); continue; }
      if (t < f.at) { z.vel.x = z.vel.z = 0; z.vel.y = Math.max(0, z.vel.y); continue; }
      z.vel.x = f.vx; z.vel.z = f.vz; z.vel.y = Math.max(z.vel.y, C.lift); z.lastHitT = t; flying.splice(i, 1); view?.launched?.(z, f.u);
    }
  }
  function follow() {   // 飛ばした追手のその後：どこまで飛んだか・落ちたか・倒れたか
    const t = I.z.t;
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], z = m.z; m.best = Math.max(m.best, Math.hypot(z.pos.x - m.x, z.pos.z - m.zz));
      if (z.dead && !m.dead) { m.dead = true; counts.kills++; if (m.y - z.pos.y > 1.5) counts.drops++; }
      if (t - m.at > 6 || m.dead || z.remove) { marks.splice(i, 1); }
    }
  }
  // 技の数：跳び移りの決め技・乗り越えの技・かわし（床と空中）
  const now = () => { const s = root.__game?.stats || {}, p = root.skyParry?.stats || {}; return { gap: s.gapTricks || 0, leap: s.leaps || 0, parry: (p.parries || 0) + (p.airKicks || 0) }; };
  function count() {
    const n = now(); let add = 0; for (const k of ['gap', 'leap', 'parry']) { if (n[k] > seen[k]) add += n[k] - seen[k]; seen[k] = n[k]; }
    if (!add) return; const before = state.charges, r = earn(state, add); counts.tricks += add; counts.gained += r.gained; if (before >= STRIKE.max && !r.gained) counts.wasted += add;
    state = { charges: r.charges, tricks: r.tricks }; if (r.gained) { sfx('gain'); view?.gained?.(state.charges); }
  }
  function reset() { state = { charges: STRIKE.start, tricks: 0 }; move = null; held = restUntil = -9; flying.length = marks.length = 0; seen = now(); counts = fresh(); view?.reset?.(); }

  // human-view.js が毎コマ読む（乗り越えの技 flow-vault.js の pose と同じ形）。床でも宙でも、走りの向き・速さはそのまま
  function pose() {
    if (!move || !I || I.c.state !== 'normal' || I.modeRef() !== 'play') return null;
    const C = STRIKE, swing = move.phase === 'swing', p = progress(move.phase, move.t), base = move.yaw ?? Math.atan2(move.dir.x, move.dir.z), k = move.side;
    return { leap: true, running: true, just: 'strike', kind: 'strike', phase: p, pitch: keyed(SHOW.pitch, p), twist: 0, roll: k * keyed(SHOW.roll, p), clip: 0,
      hold: swing ? 1 - smooth(C.swing - .10, C.swing, move.t) : smooth(0, .05, move.t), moveClip: 'dodgeMove_strike', movePhase: p, style: null, mirror: k,
      yaw: base + k * keyed(SHOW.spin, p), low: I.c.pos.y + keyed(SHOW.hop, p), air: false, up: true };
  }

  // ---- 音 ----（録音は今ある物だけ。読み込み前は合成音）。大きさ（A 特性・いちばん大きい 100 ms）：振り −25.5・当たり 約 −20.5・たまった −26 dB。曲 −31・拳銃 −27・衝撃玉 −18.5 の間
  function sfx(kind) {
    const T = I.Tt, bite = (n, o) => { try { return !!root.skyBite?.play?.(n, o); } catch { return false; } };
    if (kind === 'swing') { if (!bite('whoosh', { gain: .9, rate: .8 })) T?.swish?.(); }
    if (kind === 'hit') { T?.kick?.(); bite('thump', { gain: .88, rate: .92 }); root.skyImpact?.play?.('shock', { gain: .58, rate: 1.45 }); }
    if (kind === 'gain') { I.ni?.(.14, 990, .10); setTimeout(() => I.ni?.(.17, 1480, .16), 70); }
  }

  let view = null;                               // 見た目（strike-view.js）が入れる
  root.skyStrike = {
    STRIKE, SHOW, rules, press, step, reset, targets, pose, frame: (dt, visible, limbs) => view?.frame?.(dt, visible, limbs),
    get charges() { return state.charges; }, set charges(v) { state = { ...state, charges: v }; }, get tricks() { return state.tricks; },
    get move() { return move; }, get bare() { return bare(); }, get playing() { return playing(); }, get inRange() { return inRange; }, get counts() { return counts; },
    get view() { return view; }, set view(v) { view = v; }, now, front: () => fronts(),
  };
  // プレイ記録へ：diagnostics.perf.strike（使った数・当てた数・落とした数・たまった数。ほかの perf と同じ道）
  const wait = setInterval(() => {
    const perf = root.skyPerfTrace; if (!perf || typeof perf.snapshot !== 'function') return; clearInterval(wait); if (perf.strikeAttached) return;
    const original = perf.snapshot.bind(perf); perf.strikeAttached = true;
    perf.snapshot = () => { const v = original(); return v && typeof v === 'object' ? { ...v, strike: { ...counts, left: state.charges } } : v; };
  }, 500);
})(typeof window !== 'undefined' ? window : globalThis);
