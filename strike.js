// 素手の一撃（2026-12-25、docs/STRIKE_2026-12-25.md）。12/25 から既定。`?strike=0` で前（ナイフだけ。rule-flags.js の RULE＝記録は channel:dev）。
// 本人「どちらの楽しさも残したい。倒した数も、技も」「武器を持っていない時の射撃ボタンが、素手の一撃にするとかは？
//   パルクールで溜まると使えるみたいな。初期は数回あってパルクールで増やせるみたいな」→「上記で進めて」
//   ・射撃ボタン（スマホ #tFire・PC 左クリック）が、素手か弾切れの間は一撃になる。残りが無ければ今までのナイフ。
//   ・始めに 2 回、3 回まで持てる。決め技・乗り越えの技・かわしの 2 回で 1 回分たまる。
//   ・3 m・2 体まで。強く蹴り飛ばす（ダメージはナイフと同じ）。縁なら落ちて、倒した数になる。
//   ・12/25 夜から：向きは問わない・飛んだ体が後ろの列も倒す・当てて 1 秒は噛まれない（docs 10 章。下の「前」の決まりは ?strikeWide=0 のとき）。
//   ・人の位置・速さは変えない（走りも、決め技の後の速さもそのまま）。当たらなければ減らない。
// 前＝倒している向き（無ければ走っている向き）か、カメラの正面。どちらかに入っていれば当たる（PC は狙った方・スマホは倒した方）。
//   ・すれ違いざまも当たる：直前（0.3 秒）まで前にいた相手なら、横や後ろへ回っていても、回し蹴りの脚が届く。走る人は、光を見て押すまでの間に相手を追い越す
//     （12/25 の走る模型で、空振りの半分がこれだった）。後ろから追って来ただけの相手には当たらない。
//   ・ボタンの光は「今押せば当たる」：正面から来る相手には、届く 0.22 秒前から点ける（向かい合うと 1 秒に 12 m 詰まるので、3 m で点けると押す間が無い）。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), ON = q.get('strike') !== '0';
  const STRIKE = Object.freeze({
    start: 2, max: 3, need: 2,                 // 始め・持てる数・技いくつで 1 つ（基準。遊ぶときは下の levels が難易度ごとに上書き）
    levels: Object.freeze({ easy: Object.freeze([2, 3, 3]), normal: Object.freeze([2, 3, 6]), hard: Object.freeze([1, 2, 8]), extreme: Object.freeze([1, 2, 10]) }),   // [始め, 持てる数, 技いくつで 1 つ]（測定は docs 5 章）
    reach: 3, up: 1.4, cone: Math.cos(60 * Math.PI / 180), hits: 2, spread: Math.cos(70 * Math.PI / 180),
    wind: .06, wait: .22, contact: .05,        // s：構え（最短）・届くのを待つ長さ・振り始めてから当たるまで
    swing: .42, rest: .10, hold: .40,          // s：振りの長さ・次を出せるまで・早めの押しを覚える長さ（決め技の宙で押した分は、着いてから数える＝宙のどこで押しても、着いてから出る）
    damage: 1.4, knock: 20, lift: 5.6, stun: 2.3, freeze: .05,   // 20 で約 5.5 m 飛ぶ（1 あたり 0.28 m。ナイフは 2.1 m）。freeze：当たった追手だけが止まって見える時間（世界は止めない）
    late: .30, again: 1, lead: .22, side: Math.cos(80 * Math.PI / 180), touch: .9, sweep: .07,          // s：前から外れた相手に当たる長さ・蹴った相手に次に当たるまで（飛んでいる間に 2 回押しても、回数を無駄にしない）・光を先に点ける長さ／side：前の側（80°）。体に触れるほど近い（touch m）相手はここまで前に数える／sweep：真後ろの相手に当たるまでに足す時間（脚が回る分）
    turns: Object.freeze([50, 30, 70]), back: Object.freeze([70, 50]), behind: Object.freeze([50, 70, 35]), fly: 4.8, drop: 2.2,      // back：すれ違った相手（真横寄りへ）。飛ばす向き（相手の方から、脚の流れる側へ何度）・落ちる縁を探す長さ・縁と数える段差（m）
    big: Object.freeze({ stun: .6 }),
    // 12/25 夜（本人「蹴りで飛ばせても、すぐ他ゾンビ来て食われちゃう。当てるのも難しい」、docs 10 章）
    around: true, hang: .60,                   // どの向きの相手にも当たる（逃げる人の追手は後ろから来る）・早く押したら、届くまで構えて待つ長さ（s）
    guard: 1.0,                                // 当ててから噛まれない長さ（s。決め技の間と同じ扱い）
    bowl: Object.freeze({ r: 1.25, up: 1.3, max: 4, time: .75, knock: 10, stun: 2.0 }),   // 飛ばした体に当たった追手も倒れる（m・m・体まで・飛んでいる s・押し・よろけ s。ダメージは無い）
  });
  // ?strikeWide=0：12/25 夜より前（前だけ・待たない・守りなし・なぎ倒しなし）。比べる用
  const NARROW = Object.freeze({ ...STRIKE, around: false, hang: STRIKE.wait, guard: 0, bowl: null });
  // 使い込みの段の境目（当てた蹴りの数）。模型で 1 分に約 2 回当たる・実プレイは 7 割の人が 1〜2 ランで終わる（docs 9 章）ので、② は 3〜5 ランめ、③ は 10〜20 ランめが目安
  const GROW = Object.freeze({ at: Object.freeze([5, 25]), save: 'sky_strike_landed_v1' });
  const stageOf = n => 1 + GROW.at.filter(k => n >= k).length;
  const BASE = q.get('strikeWide') === '0' ? NARROW : STRIKE;
  root.SKY_STRIKE = Object.freeze({ on: ON, STRIKE, GROW });

  // ---- 決まり（検査から直に読む） ----
  // 難易度ごとの回数（12/25 本人「一撃を絞るだけど難易度によって変えた方がいい」）。自由調整はノーマルと同じ。
  // set：測るための指定 'start-max-need'（?strikeSet=2-3-4）。持てる数はボタンの点に合わせて 3 まで
  function ruleFor(id, set, C = STRIKE) {
    const p = /^(\d+)-(\d+)-(\d+)$/.exec(set || ''), [start, max, need] = p ? p.slice(1).map(Number) : C.levels[id] || C.levels.normal, m = Math.max(1, Math.min(3, max));
    return Object.freeze({ ...C, start: Math.min(start, m), max: m, need: Math.max(1, need) });
  }
  // 技の数の増えた分から、残りを増やす。満タンの間は、次の 1 つの手前（need − 1）までしかためない。
  function earn(s, n, C = STRIKE) {
    let { charges, tricks } = s; let gained = 0;
    for (let i = 0; i < n; i++) { if (tricks + 1 >= C.need && charges >= C.max) { tricks = C.need - 1; continue; } if (++tricks >= C.need) { tricks = 0; charges++; gained++; } }
    return { charges, tricks, gained };
  }
  // 当てる相手を選ぶ。fronts：前の向き（1 つか 2 つ）。clear(z)：間に壁が無いか。いちばん近い 1 体と、その隣の 1 体。
  // seen(z)：見えている体の位置（犬は、エンジンの位置より後ろにいる。dog-pounce.js）。late(z)：前から外れていても当ててよい相手（すれ違いざま）。first：先に選ぶ相手（狙った 1 体）
  function choose(p, zombies, fronts, clear = () => true, seen = z => z.pos, C = STRIKE, late = () => false, first = null) {
    const list = [];
    for (const z of zombies) {
      if (!z || z.dead || z.remove || z.skyHeld || !z.pos) continue;
      if (Math.abs(z.pos.x - p.x) > C.reach + 5 || Math.abs(z.pos.z - p.z) > C.reach + 5) continue;
      const at = seen(z), dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz);
      if (d > C.reach || Math.abs(at.y - p.y) > C.up) continue;
      const u = d > .05 ? { x: dx / d, z: dz / d } : fronts[0], best = Math.max(...fronts.map(f => u.x * f.x + u.z * f.z));
      const front = C.around || d <= .4 || best >= (d <= C.touch ? C.side : C.cone); if (!front && z !== first && !late(z)) continue;
      list.push({ z, d, u, front, score: d - best * (C.around ? .4 : .8) + (z === first ? -99 : front ? 0 : 9) });   // 前の相手が先。すれ違った相手はその後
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
  const progress = (phase, t, C = STRIKE, contact = C.contact) => phase === 'wind' ? .16 * clamp(t / C.wind) : t < contact ? .16 + .16 * t / contact : .32 + .68 * clamp((t - contact) / (C.swing - contact));
  // 人から見て、s 秒後に相手がいる所（まっすぐ動き続けるとして）
  const ahead = (at, vz, vp, s) => ({ x: at.x + ((vz?.x || 0) - vp.x) * s, y: at.y, z: at.z + ((vz?.z || 0) - vp.z) * s });
  // 振りの向き。from：走る向き・turn：そこから狙う相手まで（rad）。横より後ろの相手には、反対回りに大きく回ってから当てる：
  // 脚の流れで追手が真横へ飛ぶ（近い回り方だと、カメラの方へ飛んで来て画面を覆った）。回る分だけ、当たるのが遅れる
  function sweepTo(dir, aim, k, C = STRIKE) {
    const from = Math.atan2(dir.x, dir.z), w = aim || dir, d = Math.atan2(w.x, w.z) - from; let turn = Math.atan2(Math.sin(d), Math.cos(d)), side = k;
    if (Math.abs(turn) > 1.75) { side = -Math.sign(turn); turn += side * 2 * Math.PI; }
    return { from, turn, side, contact: C.contact + C.sweep * Math.abs(turn) / Math.PI };
  }
  // 体の回り（走る向きから、脚の側へ何 rad）：構え −0.45 → 当たる瞬間に脚が相手を向く → 回り切って 2π。turn が 0（真正面）なら SHOW.spin そのもの
  function spinAt(p, turn = 0, k = 1) {
    const s = keyed(SHOW.spin, p), at = k * turn + Math.PI / 2; if (p <= .16) return s;
    return p <= .32 ? -.45 + (at + .45) * (s + .45) / (Math.PI / 2 + .45) : at + (Math.PI * 2 - at) * (s - Math.PI / 2) / (Math.PI * 1.5);
  }
  // 飛ばす向きを選ぶ。回し蹴りの脚は横へ流れるので、追手も斜め横へ飛ぶ（真正面へ飛ばすと、後ろからのカメラでは自分の体に隠れ、走っている自分がすぐ追いつく）。
  // u：人 → 相手。k：+1＝右脚で左へ・−1＝左脚で右へ。probe(z, dir)：{ room, lip }＝その向きに飛べる長さと、落ちる縁までの距離（無ければ null）
  const turned = (u, deg, k) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a) * k; return { x: u.x * c + u.z * s, z: u.z * c - u.x * s }; };
  function throwOf(z, u, k, probe, C = STRIKE, turns = C.turns) {
    let best = null; for (const deg of turns) { const dir = turned(u, deg, k), p = probe(z, dir), score = (p.lip !== null ? 20 - p.lip : Math.min(p.room, C.fly)) + (p.crowd || 0) * 6; if (!best || score > best.score + .01) best = { dir, deg, score, lip: p.lip }; } return best;
  }
  // 脚（左右）を選ぶ：落ちる縁のある側 → 相手がいる側 → 広い側 → 前と逆
  function pickSide(list, front, last, probe, C = STRIKE) {
    const sum = [1, -1].map(k => { let v = 0; for (const t of list) { const b = throwOf(t.z, t.u, k, probe, C); v += b.score; } const t = list[0], left = t.u.x * front.z - t.u.z * front.x; return { k, v: v + (left * k > .2 ? 1.5 : 0) + (k !== last ? .3 : 0) }; });
    return sum[0].v >= sum[1].v ? sum[0].k : sum[1].k;
  }
  const rules = { STRIKE, NARROW, SHOW, GROW, stageOf, ruleFor, earn, choose, progress, keyed, turned, throwOf, pickSide, ahead, sweepTo, spinAt };
  if (typeof module === 'object' && module.exports) { module.exports = rules; return; }
  if (!ON) return;

  // ---- 動き ----
  let I = null, move = null, held = -9, restUntil = -9, lastT = 0, seen = null, state = { charges: STRIKE.start, tricks: 0 }, R = ruleFor('normal', null, BASE), level = null, inRange = false, litT = -9, side = 1, wasFront = new WeakMap(), struck = new WeakMap();   // 追手 → 前の届く所に最後にいた時刻・蹴った時刻
  const bodies = [], afters = [];                // 飛んでいる体（ほかの追手をなぎ倒す）・当てた後の余裕を見ている蹴り
  let guardUntil = 0;
  const guard = s => { const until = I.ceRef() + s; if (s > 0 && until > I.c.invuln) { I.c.invuln = until; guardUntil = until; } };
  const flying = [];                             // 当たった追手：少し止めてから飛ばす
  const fresh = () => ({ pressed: 0, used: 0, whiff: 0, late: 0, hits: 0, two: 0, big: 0, lips: 0, kills: 0, drops: 0, gained: 0, tricks: 0, wasted: 0, knife: 0, grew: 0, bowled: 0, log: [] });
  let counts = fresh();
  const marks = [];                              // 飛ばした追手の、その後（落ちた・倒れた）を 6 秒見る
  const sky = () => I ||= root.__skyInternals;
  const levelId = () => root.skyChallenge?.id || 'normal';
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
  const untouched = z => { const at = struck.get(z); return at === undefined || I.z.t - at >= STRIKE.again || I.z.t < at; };
  const clear = (z, d, u) => untouched(z) && (d < .8 || !I.raycast(I.c.pos.x, I.c.pos.y + 1.0, I.c.pos.z, u.x, 0, u.z, d - .3));
  const ALL = { ...BASE, hits: 9, spread: -2 };
  const targets = () => choose(I.c.pos, I.Jt, fronts(), clear, seenAt, BASE);
  // 前＋すれ違ったばかりの相手（ref：いつから見て「直前」か）。first：狙った 1 体は、当たるまで外さない
  const reachable = (ref, first = null) => choose(I.c.pos, I.Jt, fronts(), clear, seenAt, BASE, z => { const at = wasFront.get(z); return at !== undefined && at <= I.z.t + .01 && ref - at <= STRIKE.late; }, first);
  // 届く少し前か：0.11・0.22 秒先の位置で、前の 3 m に入る相手がいて、今も前の側（80° 以内）にいて見通せる。
  // 前の側に限るのは、後ろから体に触れている追手が「次の瞬間には前へ抜けている」と読めてしまうため（12/25 の模型で、先に点いた光の 6 割が外れていた）
  const open = z => { if (!untouched(z)) return false; const p = I.c.pos, at = seenAt(z), dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz) || 1; return (BASE.around || fronts().some(f => (dx * f.x + dz * f.z) / d > STRIKE.side)) && (d < .8 || !I.raycast(p.x, p.y + 1.0, p.z, dx / d, 0, dz / d, d - .3)); };
  const soon = () => [.5, 1].some(k => choose(I.c.pos, I.Jt, fronts(), open, z => ahead(seenAt(z), z.vel, I.c.vel, STRIKE.lead * k), BASE).length > 0);

  // 射撃の押し（index.html の yr の先頭）。true＝一撃が受けた（撃たない・ナイフを出さない）／'knife'＝残りが無い（素手でも弾切れでも、今までのナイフ）
  function press() {
    if (!playing() || !bare()) return false;
    if (state.charges <= 0) { counts.knife++; return 'knife'; }
    counts.pressed++; held = I.z.t; if (ready()) begin();
    return true;
  }
  const ready = () => !move && I.z.t >= restUntil && free() && upright();
  function begin() {
    held = -9; const w = wish() || cam(), list = reachable(I.z.t); side = list.length ? pickSide(list, w, side, probe) : -side;
    move = { phase: 'wind', t: 0, dir: w, side, done: false, air: !I.c.onGround, at: I.z.t };
  }
  // 追手をその向きへ飛ばすと、どこまで飛べて、どこで落ちるか（0.4 m おき）
  function probe(z, d) {
    const C = STRIKE, p = z.pos; let room = 0, crowd = 0;
    // その向きの通り道（1.25 m 以内）にいる、ほかの追手の数。後ろに続く列へ向けて飛ばす
    if (BASE.bowl) for (const o of I.Jt) { if (o === z || o.dead || o.remove || o.spawnT > 0 || Math.abs(o.pos.y - p.y) > BASE.bowl.up) continue; const x = o.pos.x - p.x, zz = o.pos.z - p.z, along = x * d.x + zz * d.z; if (along > .2 && along < C.fly && Math.abs(x * d.z - zz * d.x) < BASE.bowl.r) crowd++; }
    crowd = Math.min(crowd, 3);
    for (let s = .4; s <= C.fly; s += .4) { const x = p.x + d.x * s, zz = p.z + d.z * s; if (!I.oe(x, p.y + .35, zz, .25, 1.2)) return { room, lip: null, crowd }; if (!I.raycast(x, p.y + .4, zz, 0, -1, 0, C.drop + .4)) return { room: s, lip: s, crowd }; room = s; }
    return { room, lip: null, crowd };
  }

  function strikeHit(t) {
    const z = t.z, C = STRIKE, big = z.boss || z.stalker, way = throwOf(z, t.u, move.side, probe, C, t.front && !(t.u.x * move.dir.x + t.u.z * move.dir.z < .17) ? C.turns : BASE.around ? C.behind : C.back), u = way.dir, at = I.z.t; t.way = way;
    counts.hits++; struck.set(z, at); const wasDead = z.dead;
    z.vel.x = z.vel.z = 0;
    z.hurt(C.damage, u.x, u.z, big ? C.big.stun : C.stun, big ? 0 : C.knock);   // 種類ごとの押されやすさ・縁の近くの足し（zombie-fall.js の EDGE）はエンジンの決まりのまま
    if (big) { counts.big++; root.skyDodgeShow?.react?.(z, 'reel', .8, u); return; }
    flying.push({ z, u, at: at + C.freeze, vx: z.vel.x, vz: z.vel.z }); if (BASE.bowl) bodies.push({ z, u, from: at, until: at + C.freeze + BASE.bowl.time }); z.vel.x = z.vel.z = 0; z.vel.y = 0;
    root.skyDodgeShow?.react?.(z, 'kickUp', C.stun, u, C.freeze);
    if (!wasDead) marks.push({ z, at, x: z.pos.x, y: z.pos.y, zz: z.pos.z, best: 0, dead: z.dead }); if (way.lip !== null) counts.lips++;
    if (z.dead) counts.kills++;
  }
  function land(list) {   // 当たった：残りを 1 つ使う
    state = { ...state, charges: state.charges - 1 }; counts.used++; if (list.length > 1) counts.two++;
    const c = I.c; for (const t of list) strikeHit(t);
    c.shake = Math.max(c.shake || 0, .26 + .08 * (list.length - 1));
    if (counts.log.length < 30) counts.log.push([+I.z.t.toFixed(1), list.length, +list[0].d.toFixed(1), state.charges, +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]);
    afters.push({ at: I.z.t, life: c.life, row: counts.log.length <= 30 ? counts.log.at(-1) : null, bowled: counts.bowled, close: null }); guard(BASE.guard);
    grow(); sfx('hit'); view?.impact?.(list);
  }
  // 人の 1 歩の先頭から毎歩（index.html の gd）
  function step(dt) {
    if (!sky()) return; const t = I.z.t;
    if (t < lastT - .5 || !seen || level !== levelId()) reset(); lastT = t;
    if (!playing()) { move = null; return; }
    count(); fly(); bowl(); follow(); rest();
    const can = state.charges > 0 && bare() && free();
    if (can) { for (const q of choose(I.c.pos, I.Jt, fronts(), clear, seenAt, ALL)) wasFront.set(q.z, t); if (reachable(t).length || soon()) litT = t; }
    inRange = can && t - litT <= .10;            // 速さの細かい揺れで、光がちらつかないように
    if (held > -9 && !move) { if (root.skyFlowVault?.active) held = Math.max(held, t); if (t - held > STRIKE.hold) held = -9; else if (state.charges > 0 && bare() && ready()) begin(); }
    if (!move) return;
    if (!free() || root.skyFlowVault?.active) { if (BASE.around && move.phase === 'wind') held = t; move = null; restUntil = t + .05; return; }   // 跳んだ・技に入った・つかまれた：そこで終わり（当たる前なら減らない）
    move.t += dt; const C = STRIKE;
    if (move.phase === 'wind') {
      const w = wish(); if (w) move.dir = w;
      if (move.t < C.wind) return;
      const list = reachable(move.at);
      if (list.length) { move.aim = list[0].u; move.target = list[0].z; if (!list[0].front) counts.late++; const k = pickSide(list, move.dir, -move.side, probe); if (k !== move.side && move.t < C.wind + .03) move.side = side = k; go(); }
      else if (move.t >= C.wind + BASE.hang) go();
    } else {
      if (!move.done && move.t >= move.contact) {
        move.done = true;
        // 当たる瞬間に、まだ届く所にいる相手だけ（構えの間に離れた追手は外す）。いなければ、いま前にいる相手
        const list = reachable(move.at, move.target); if (list.length) { move.landed = list.length; land(list); } else counts.whiff++;
      }
      if (move.t >= C.swing) { move = null; restUntil = t + C.rest; }
    }
  }
  function go() { move.phase = 'swing'; move.t = 0; Object.assign(move, sweepTo(move.dir, move.aim, move.side)); side = move.side; if (move.aim) guard(BASE.guard && move.contact + .1); sfx('swing'); }
  function fly() {   // 当たった追手を、少し止めてから飛ばす
    const t = I.z.t, C = STRIKE;
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], z = f.z; if (z.remove) { flying.splice(i, 1); continue; }
      if (t < f.at) { z.vel.x = z.vel.z = 0; z.vel.y = Math.max(0, z.vel.y); continue; }
      z.vel.x = f.vx; z.vel.z = f.vz; z.vel.y = Math.max(z.vel.y, C.lift); z.lastHitT = t; flying.splice(i, 1); view?.launched?.(z, f.u);
    }
  }
  function bowl() {   // 飛んでいる体に当たった追手も倒れる（ダメージは無い。縁なら落ちる）
    const t = I.z.t, W = BASE.bowl;
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i], p = b.z.pos; if (t > b.until || b.z.remove) { bodies.splice(i, 1); continue; } if (t < b.from + STRIKE.freeze) continue;
      for (const o of I.Jt) {
        if (o === b.z || o.dead || o.remove || o.spawnT > 0 || o.skyHeld || (b.n || 0) >= W.max || !untouched(o)) continue;
        const dx = o.pos.x - p.x, dz = o.pos.z - p.z, d = Math.hypot(dx, dz); if (d > W.r || Math.abs(o.pos.y - p.y) > W.up) continue;
        struck.set(o, t); b.n = (b.n || 0) + 1; counts.bowled++;
        const v = Math.hypot(b.z.vel.x, b.z.vel.z), f = v > 1 ? { x: b.z.vel.x / v, z: b.z.vel.z / v } : b.u, k = d > .05 ? .5 / d : 0, x = f.x + dx * k, z = f.z + dz * k, l = Math.hypot(x, z) || 1, u = { x: x / l, z: z / l };
        if (o.boss || o.stalker) { root.skyDodgeShow?.react?.(o, 'reel', .8, u); o.stun = Math.max(o.stun || 0, STRIKE.big.stun); b.n = W.max; continue; }
        marks.push({ z: o, at: t, x: o.pos.x, y: o.pos.y, zz: o.pos.z, best: 0, dead: false }); o.vel.x = o.vel.z = 0; o.hurt(0, u.x, u.z, W.stun, W.knock); root.skyDodgeShow?.react?.(o, 'down', W.stun, u); sfx('bowl'); view?.bowled?.(o, u);
      }
    }
  }
  function rest() {   // 当てた後の余裕：よろけていない追手が 1.1 m 以内に来るまで・噛まれるまで（3 秒まで見る。記録の log の 6・7・8 番目＝余裕・噛まれた・なぎ倒した数）
    const t = I.z.t, c = I.c;
    for (let i = afters.length - 1; i >= 0; i--) {
      const a = afters[i], age = t - a.at; if (a.close === null && I.Jt.some(z => !z.dead && !z.remove && !(z.spawnT > 0) && !(z.stun > 0) && Math.abs(z.pos.y - c.pos.y) < 1.25 && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 1.1)) a.close = age;
      const bitten = c.life < a.life; if (!bitten && age < 3) continue; if (a.row) a.row.push(+(a.close ?? 3).toFixed(2), +(bitten ? age : 3).toFixed(2), counts.bowled - a.bowled); afters.splice(i, 1);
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
    if (!add) return; const before = state.charges, r = earn(state, add, R); counts.tricks += add; counts.gained += r.gained; if (before >= R.max && !r.gained) counts.wasted += add;
    state = { charges: r.charges, tricks: r.tricks }; if (r.gained) { sfx('gain'); view?.gained?.(state.charges); }
  }
  function reset() { level = levelId(); R = ruleFor(level, q.get('strikeSet'), BASE); state = { charges: R.start, tricks: 0 }; move = null; held = restUntil = litT = -9; wasFront = new WeakMap(); struck = new WeakMap(); flying.length = marks.length = bodies.length = afters.length = 0; guardUntil = 0; seen = now(); counts = fresh(); view?.reset?.(); }

  // human-view.js が毎コマ読む（乗り越えの技 flow-vault.js の pose と同じ形）。床でも宙でも、走りの向き・速さはそのまま
  function pose() {
    if (!move || !I || I.c.state !== 'normal' || I.modeRef() !== 'play') return null;
    const C = STRIKE, swing = move.phase === 'swing', p = progress(move.phase, move.t, C, move.contact), base = swing ? move.from : Math.atan2(move.dir.x, move.dir.z), k = move.side;
    return { leap: true, running: true, just: 'strike', kind: 'strike', phase: p, pitch: keyed(SHOW.pitch, p), twist: 0, roll: k * keyed(SHOW.roll, p), clip: 0,
      hold: swing ? 1 - smooth(C.swing - .10, C.swing, move.t) : smooth(0, .05, move.t), moveClip: 'dodgeMove_strike', movePhase: p, style: null, mirror: k,
      yaw: base + k * spinAt(p, swing ? move.turn : 0, k), low: I.c.pos.y + keyed(SHOW.hop, p), air: false, up: true };
  }

  // 使い込みの段：当てた蹴りの数（端末に残す。ランをまたいで足す）で上がる。光（strike-view.js）と音だけが変わる。?strikeLook=1|2|3 で段を固定（下見）
  const clampLook = v => Math.max(1, Math.min(3, Math.round(+v) || 1)), fixed = q.has('strikeLook');
  const load = () => { try { return Math.max(0, Math.floor(+root.localStorage.getItem(GROW.save)) || 0); } catch { return 0; } };
  let landed = load(), look = fixed ? clampLook(q.get('strikeLook')) : stageOf(landed);
  function grow() {   // 当てた 1 回（2 体でも 1 回）。境目の 1 回は、もう次の段の見た目と音で当たる
    landed = Math.max(landed, load()) + 1; try { root.localStorage.setItem(GROW.save, String(landed)); } catch { /* 保存できない端末では、そのページの間だけ */ }
    const next = stageOf(landed); if (fixed || next <= look) return; look = next; counts.grew = next; view?.grown?.(next);
  }

  // ---- 音 ----（録音は今ある物だけ。読み込み前は合成音）。大きさ（A 特性・いちばん大きい 100 ms）：振り −25.5・当たり 約 −20.5・たまった −26 dB。曲 −31・拳銃 −27・衝撃玉 −18.5 の間
  function sfx(kind) {
    const T = I.Tt, bite = (n, o) => { try { return !!root.skyBite?.play?.(n, o); } catch { return false; } };
    const hit = (n, o) => root.skyImpact?.play?.(n, o);
    if (kind === 'swing') {
      if (!bite('whoosh', { gain: .9, rate: .8 })) T?.swish?.();
      if (look > 1) bite('whoosh', { gain: .7, rate: 1.3, delay: .06 });
      if (look > 2) { bite('whoosh', { gain: .9, rate: .55 }); hit('hook-fire', { gain: .8, rate: .62 }); }
    }
    if (kind === 'hit') {
      T?.kick?.(); bite('thump', { gain: .88, rate: .92 }); hit('shock', { gain: .58, rate: 1.45 });
      if (look > 1) { bite('thump', { gain: .9, rate: .6 }); hit('shock', { gain: .34, rate: 2.3, delay: .02 }); }
      if (look > 2) { hit('blast', { gain: .24, rate: 1.75 }); hit('shock', { gain: .5, rate: .72, delay: .03 }); root.skyRunMusic?.duck?.(.45, .18); }
    }
    if (kind === 'bowl') { bite('thump', { gain: .6, rate: 1.05 }); }
    if (kind === 'gain') { I.ni?.(.14, 990, .10); setTimeout(() => I.ni?.(.17, 1480, .16), 70); }
  }

  let view = null;                               // 見た目（strike-view.js）が入れる
  root.skyStrike = {
    get look() { return look; }, get landed() { return landed; }, get guarding() { return !!I && I.ceRef() < guardUntil; }, set look(v) { look = clampLook(v); }, sound: sfx,
    STRIKE, SHOW, rules, press, step, reset, targets, pose, frame: (dt, visible, limbs) => view?.frame?.(dt, visible, limbs),
    get charges() { return state.charges; }, set charges(v) { state = { ...state, charges: v }; }, get tricks() { return state.tricks; }, get rule() { return R; }, get level() { return level; },
    get move() { return move; }, get bare() { return bare(); }, get playing() { return playing(); }, get inRange() { return inRange; }, get counts() { return counts; },
    get view() { return view; }, set view(v) { view = v; }, now, front: () => fronts(),
  };
  // プレイ記録へ：diagnostics.perf.strike（使った数・当てた数・落とした数・たまった数。ほかの perf と同じ道）
  const wait = setInterval(() => {
    const perf = root.skyPerfTrace; if (!perf || typeof perf.snapshot !== 'function') return; clearInterval(wait); if (perf.strikeAttached) return;
    const original = perf.snapshot.bind(perf); perf.strikeAttached = true;
    perf.snapshot = () => { const v = original(); return v && typeof v === 'object' ? { ...v, strike: { ...counts, left: state.charges, look, landed, level, rule: [R.start, R.max, R.need] } } : v; };
  }, 500);
})(typeof window !== 'undefined' ? window : globalThis);
