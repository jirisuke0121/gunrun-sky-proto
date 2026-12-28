// 回し蹴り（2026-12-25 素手の一撃 → 12/26 かわしで出る形、docs/STRIKE_2026-12-25.md 12 章）。`?strike=0` で外す（rule-flags.js の RULE＝記録は channel:dev）。
// 本人（12/26）「射撃連打してると弾切れた瞬間に、キックボタンを押してしまう」「一瞬すぎてかっこよさに気づけない。まだ当てるのも難しい」
//   →「ジャンプ交わし技の時に溜まってれば、このキックがもう少し広範囲に渡る形で発動するとかって案なら、衝突しないのでは？」→「それで進めてみて」
//   ・決め技（跳び移り）と乗り越えの技でたまる（かわしではためない＝かわすだけで蹴り続けられない）。たまると両手・両足が光る。
//   ・たまっている間に、かわしを合わせると回し蹴りになる：オレンジ＝走りながら周り 3.2 m／赤＝その場で周り 4.5 m → そのまま今までの行き先（屋根など）へ跳ぶ（auto-dodge.js の launch）。
//   ・射撃ボタンでは出ない（素手・弾切れの射撃は、今までのナイフ）。
//   ・当たりの間だけ、時間を遅くしてカメラが横へ回る。倒し方（飛ばす・巻き込む・縁なら落ちる）は 12/25 のまま。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), ON = q.get('strike') !== '0';
  const STRIKE = Object.freeze({
    start: 1, max: 1, need: 3,                 // 始め・持てる数・技いくつで 1 つ（基準。遊ぶときは下の levels が難易度ごとに上書き）
    orange: 3.2, red: 4.5, spread: 24,         // m：蹴りが届く半径（オレンジ・赤）・m/s：蹴りの輪が広がる速さ（遠い追手ほど少し後に飛ぶ）
    contact2: .12, swing2: .46, lead: .38,     // s（ゲームの時間）：押してから当たるまで・振りの長さ・赤で、跳び始めるまで
    levels: Object.freeze({ easy: Object.freeze([1, 1, 2]), normal: Object.freeze([1, 1, 3]), hard: Object.freeze([1, 1, 4]), extreme: Object.freeze([1, 1, 5]) }),   // [始め, 持てる数, 技いくつで 1 つ]（測定は docs 12 章）
    up: 1.8,                                   // m：上下はここまで
    damage: 1.4, knock: 20, lift: 5.6, stun: 2.3, freeze: .05,   // 20 で約 5.5 m 飛ぶ（1 あたり 0.28 m。ナイフは 2.1 m）。freeze：当たった追手だけが止まって見える時間（世界は止めない）
    order: .03,                                // s/rad：脚の回る順に、飛ぶのを少しずつ遅らせる（全員が同時に同じ形で飛ばない）
    kickTurns: Object.freeze([20, 0, 45, 70]),   // 踏み台（最後に蹴って跳ぶ相手）を飛ばす向き。蹴った向きに近い方から
    sweep: .07,                                // s：真後ろの相手に当たるまでに足す時間（脚が回る分）
    turns: Object.freeze([50, 30, 70]), fly: 4.8, drop: 2.2,      // back：すれ違った相手（真横寄りへ）。飛ばす向き（相手の方から、脚の流れる側へ何度）・落ちる縁を探す長さ・縁と数える段差（m）
    big: Object.freeze({ stun: .6 }),
    guard: 1.0,                                // 当ててから噛まれない長さ（s。決め技の間と同じ扱い）
    bowl: Object.freeze({ r: 1.25, up: 1.3, max: 4, time: .75, knock: 10, stun: 2.0 }),   // 飛ばした体に当たった追手も倒れる（m・m・体まで・飛んでいる s・押し・よろけ s。ダメージは無い）
    // 12/26：当たる蹴りの見せ方
    film: Object.freeze({ wind: .30, windMin: .16, stop: .10, stopK: .05, hold: .42, holdK: .24, out: .32, angle: 1.25, rise: .22, back: .50, distance: -.8, height: .10, focus: .5, focusMax: 1.4, step: 2.2, leg: 1.15 }),   // 当たる蹴りの見せ方（どれも実時間の秒）：溜め → 当たりで止まる → 飛んでいくのを見せる → 戻る。angle：カメラの回り込み（rad）。step：見た目の体だけが相手へ踏み込む長さ（m まで）・leg：足が届く距離（当たりの体の位置は動かさない）
  });
  // 使い込みの段の境目（当てた蹴りの数）。模型で 1 分に約 2 回当たる・実プレイは 7 割の人が 1〜2 ランで終わる（docs 9 章）ので、② は 3〜5 ランめ、③ は 10〜20 ランめが目安
  const GROW = Object.freeze({ at: Object.freeze([5, 25]), save: 'sky_strike_landed_v1' });
  const stageOf = n => 1 + GROW.at.filter(k => n >= k).length;
  root.SKY_STRIKE = Object.freeze({ on: ON, STRIKE, GROW });

  // ---- 決まり（検査から直に読む） ----
  // 難易度ごとの回数（12/25 本人「一撃を絞るだけど難易度によって変えた方がいい」）。自由調整はノーマルと同じ。
  // set：測るための指定 'start-max-need'（?strikeSet=2-3-4）。持てる数はボタンの点に合わせて 3 まで
  function ruleFor(id, set, C = STRIKE) {
    const p = /^(\d+)-(\d+)-(\d+)$/.exec(set || ''), [start, max, need] = p ? p.slice(1).map(Number) : C.levels[id] || C.levels.normal, m = Math.max(1, Math.min(3, max));
    return Object.freeze({ ...C, start: Math.min(start, m), max: m, need: Math.max(1, need) });
  }
  // 技の数の増えた分から、残りを増やす。たまっている間の技は数えない（使った後、また最初からためる）。
  function earn(s, n, C = STRIKE) {
    let { charges, tricks } = s; let gained = 0;
    for (let i = 0; i < n; i++) { if (charges >= C.max) { tricks = 0; continue; } if (++tricks >= C.need) { tricks = 0; charges++; gained++; } }
    return { charges, tricks, gained };
  }
  // 蹴りの届く追手（近い順）。clear(z)：間に壁が無いか・seen(z)：見えている体の位置（犬は、エンジンの位置より後ろにいる。dog-pounce.js）
  function ring(p, zombies, radius, clear = () => true, seen = z => z.pos, C = STRIKE) {
    const list = [];
    for (const z of zombies) {
      if (!z || z.dead || z.remove || z.skyHeld || z.spawnT > 0 || !z.pos) continue;
      const at = seen(z), dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz); if (d > radius || Math.abs(at.y - p.y) > C.up) continue;
      const u = d > .05 ? { x: dx / d, z: dz / d } : { x: 0, z: 1 }; if (clear(z, d, u)) list.push({ z, d, u });
    }
    return list.sort((a, b) => a.d - b.d);
  }
  // 体の時間割（見た目だけ）。進み p：0〜0.16 構え・0.32 当たる・1 走りへ戻る（human-dodge.js の DODGE_MOVES.strike と合わせてある）。
  // spin：体の回り（rad）。右脚を真横へ伸ばしたまま回るので、+90° で脚が正面（相手）を向く。そのまま 1 回転して走りの向きへ戻る。
  // roll：体を脚と反対へ倒す（脚が高く上がる）。hop：見た目の体だけ少し浮かせる（走りながらなので、軸足を床に着けると滑って見える）。
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const keyed = (keys, p) => { if (p <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (p <= keys[i][0]) { const [a, u] = keys[i - 1], [b, v] = keys[i], t = (p - a) / (b - a); return u + (v - u) * t; } return keys[keys.length - 1][1]; };
  const SHOW = Object.freeze({
    spin: [[0, 0], [.16, -.45], [.32, Math.PI / 2], [.58, Math.PI / 2 + .62], [.74, Math.PI * 1.35], [.88, Math.PI * 1.9], [1, Math.PI * 2]],   // 当たった後（遅い間）は脚を相手の側に残し、それから一気に回り切る（12/26 その 2。前は遅い間に脚が体の裏へ回っていた）
    roll: [[0, 0], [.16, .10], [.32, -.46], [.60, -.34], [.84, 0], [1, 0]],
    pitch: [[0, 0], [.16, .12], [.32, -.06], [1, 0]],
    hop: [[0, 0], [.16, 0], [.32, .16], [.52, .26], [.80, .06], [.90, 0], [1, 0]],
  });
  const progress = (t, contact = STRIKE.contact2, swing = STRIKE.swing2) => t < contact ? .32 * clamp(t / contact) : .32 + .68 * clamp((t - contact) / (swing - contact));
  // 振りの向き。from：走る向き・turn：そこから狙う相手まで（rad）。横より後ろの相手には、反対回りに大きく回ってから当てる：
  // 脚の流れで追手が真横へ飛ぶ（近い回り方だと、カメラの方へ飛んで来て画面を覆った）。回る分だけ、当たるのが遅れる
  function sweepTo(dir, aim, k, C = STRIKE) {
    const from = Math.atan2(dir.x, dir.z), w = aim || dir, d = Math.atan2(w.x, w.z) - from; let turn = Math.atan2(Math.sin(d), Math.cos(d)), side = k;
    if (Math.abs(turn) > 1.75) { side = -Math.sign(turn); turn += side * 2 * Math.PI; }
    return { from, turn, side, contact: C.contact2 + C.sweep * Math.abs(turn) / Math.PI };
  }
  // 当たる蹴りの間の、時間の速さ。before：当たるまで（contact＝ゲームの秒を、実時間 wind 秒に延ばす）・hit：当たってからの実時間（null＝まだ）
  function filmScale(F, contact, hit) {
    if (hit === null) return clamp(contact / F.wind, F.windMin, 1);
    if (hit < F.stop) return F.stopK;
    return hit < F.stop + F.hold ? F.holdK : F.holdK + (1 - F.holdK) * smooth(F.stop + F.hold, F.stop + F.hold + F.out, hit);
  }
  // カメラを人のまわりに何 rad 回すと、人と相手を横から見られるか（f：カメラの前・u：人 → 相手。どちらも水平）。小さい方の回り方から順に返す
  // k：脚の回る側。当たってから脚は k の側へ 0.6 rad ほど流れるので、その真ん中の向きを真横から見る側を先に（反対側だと、脚が自分の体の裏に隠れる）
  const legAt = .31;
  const legSeen = (f, u, k, phi) => Math.abs(Math.sin(Math.atan2(u.x, u.z) + k * legAt - Math.atan2(f.x, f.z) - phi));   // カメラを phi 回したとき、脚がどれだけ横から見えるか（1＝真横・0＝体の裏か手前）
  function filmAngles(f, u, most, k = 0) {
    const a = Math.atan2(u.x, u.z) + k * legAt - Math.atan2(f.x, f.z), wrap = x => Math.atan2(Math.sin(x), Math.cos(x)), lim = x => clamp(x, -most, most), seen = x => Math.abs(Math.sin(a - x)) - .08 * Math.abs(x);
    const [p, r] = [wrap(a - Math.PI / 2), wrap(a + Math.PI / 2)].map(lim).sort((x, y) => seen(y) - seen(x)); return [p, p * .75, r, r * .75, p * .5, r * .5, p * .25, r * .25];
  }
  // 脚が t の向きへ来るまでに回る角（0〜2π）。from：狙った相手の向き（rad）・k：回る側
  const sweepOf = (from, u, k) => { const d = k * (Math.atan2(u.x, u.z) - from), a = ((d % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return a > Math.PI * 1.85 ? 0 : a; };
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
  const rules = { STRIKE, filmScale, filmAngles, SHOW, GROW, stageOf, ruleFor, earn, ring, progress, keyed, turned, throwOf, pickSide, sweepTo, spinAt, sweepOf, legSeen };
  if (typeof module === 'object' && module.exports) { module.exports = rules; return; }
  if (!ON) return;

  // ---- 動き ----
  let I = null, move = null, lastT = 0, seen = null, state = { charges: STRIKE.start, tricks: 0 }, R = ruleFor('normal', null), level = null, side = 1, struck = new WeakMap();   // struck：追手 → 蹴った時刻
  const bodies = [], afters = [];                // 飛んでいる体（ほかの追手をなぎ倒す）・当てた後の余裕を見ている蹴り
  let guardUntil = 0;
  const guard = s => { const until = I.ceRef() + s; if (s > 0 && until > I.c.invuln) { I.c.invuln = until; guardUntil = until; } };
  const flying = [];                             // 当たった追手：少し止めてから飛ばす
  const auto = !!root.navigator?.webdriver && !q.has('strikeSet');   // 自動操作のブラウザは、ためなしで始める（かわしの検査は今までの技を見る。蹴りの検査は charges を自分で入れる）
  const fresh = () => ({ used: 0, red: 0, orange: 0, hits: 0, big: 0, lips: 0, kills: 0, drops: 0, gained: 0, tricks: 0, grew: 0, bowled: 0, springs: 0, log: [] });
  let counts = fresh(), film = null;             // film：見せている蹴り
  const held = [];                               // 踏み台：回し蹴りでは飛ばさず、人が蹴って（踏んで）跳ぶ瞬間に飛ばす追手
  const marks = [];                              // 飛ばした追手の、その後（落ちた・倒れた）を 6 秒見る
  const sky = () => I ||= root.__skyInternals;
  const levelId = () => root.skyChallenge?.id || 'normal';
  const real = () => !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && !q.has('replay') && !q.has('ownerReplay');
  const playing = () => { const g = sky(); return !!g && real() && g.modeRef() === 'play' && !g.z.over && !g.demoActive?.(); };
  function wish() {
    const w = root.skyFollowCamera?.wish || root.skyAutoDodge?.wishNow; if (w) return w;
    const c = I.c, v = Math.hypot(c.vel.x, c.vel.z); if (v > 1.5) return { x: c.vel.x / v, z: c.vel.z / v };
    return null;
  }
  const cam = () => ({ x: -Math.sin(I.c.yaw), z: -Math.cos(I.c.yaw) });
  const spot = { x: 0, y: 0, z: 0 };
  function seenAt(z) { const v = z.dog ? root.skyDogPounce?.vis?.(z) : null; if (!v || !(v.back > 0)) return z.pos; spot.x = z.pos.x + v.dx; spot.y = z.pos.y; spot.z = z.pos.z + v.dz; return spot; }
  const untouched = z => { const at = struck.get(z); return at === undefined || I.z.t - at >= 1 || I.z.t < at; };
  const clear = (z, d, u) => d < .8 || !I.raycast(I.c.pos.x, I.c.pos.y + 1.0, I.c.pos.z, u.x, 0, u.z, d - .3);
  const ready = () => playing() && state.charges > 0 && !move;

  // かわしが決まった（auto-dodge.js）。red：届く半径・jump：この後に跳ぶ先（赤。{ x, z }＝向き。無ければ走ったまま）。返り値：跳び始めるまでの秒（ゲームの時間）
  // hold：踏み台に残す追手（その場でのけぞり、spring() で飛ぶ）・hop：跳び始めてから踏み台を蹴るまでの秒
  function dodge({ red = false, attacker = null, jump = null, hold = null, hop = 0 } = {}) {
    if (!ready()) return 0;
    const w = wish() || cam(), list = ring(I.c.pos, I.Jt, red ? STRIKE.red : STRIKE.orange, clear, seenAt), first = list.find(t => t.z === attacker) || list[0]; if (!first) return 0;
    state = { ...state, charges: state.charges - 1 }; counts.used++; counts[red ? 'red' : 'orange']++;
    move = { phase: 'swing', t: 0, dir: w, red, jump, radius: red ? STRIKE.red : STRIKE.orange, done: false, aim: first.u, target: first.z, end: jump ? STRIKE.lead : STRIKE.swing2, hold: hold || [], hop };
    let kick = pickSide([first], w, side, probe); const eye = filming() ? eyeDir() : null;
    // 12/26 その 2：柱や壁でカメラが片側へしか回れない所では、その側から見える脚で蹴る（縁へ落とせる側があるときは、落とす方を優先）
    if (eye) { const a = filmSpot(eye, first.u, kick), b = filmSpot(eye, first.u, -kick); if (a.seen < .75 && b.seen > a.seen + .15 && throwOf(first.z, first.u, kick, probe).lip === null) kick = -kick; }
    Object.assign(move, sweepTo(w, first.u, kick)); side = move.side;     if (jump) { const d = Math.atan2(jump.x, jump.z) - move.from; move.last = Math.atan2(Math.sin(d), Math.cos(d)); move.end = move.swing = move.contact + .26; }   // 回り切った所で、そのまま踏み台を蹴る（棒立ちの間を作らない）
    for (const t of list) { t.z.atkT = 0; if (!(t.z.boss || t.z.stalker)) t.z.stun = Math.max(t.z.stun || 0, move.contact + .1); if (t.z === attacker) t.z.vel.x = t.z.vel.z = 0; }   // 当たるまで噛ませない
    guard(Math.max(STRIKE.guard, move.end + .1)); sfx('swing'); shoot(); return move.end;
  }
  // 追手をその向きへ飛ばすと、どこまで飛べて、どこで落ちるか（0.4 m おき）
  function probe(z, d) {
    const C = STRIKE, p = z.pos; let room = 0, crowd = 0;
    // その向きの通り道（1.25 m 以内）にいる、ほかの追手の数。後ろに続く列へ向けて飛ばす
    for (const o of I.Jt) { if (o === z || o.dead || o.remove || o.spawnT > 0 || Math.abs(o.pos.y - p.y) > STRIKE.bowl.up) continue; const x = o.pos.x - p.x, zz = o.pos.z - p.z, along = x * d.x + zz * d.z; if (along > .2 && along < C.fly && Math.abs(x * d.z - zz * d.x) < STRIKE.bowl.r) crowd++; }
    crowd = Math.min(crowd, 3);
    for (let s = .4; s <= C.fly; s += .4) { const x = p.x + d.x * s, zz = p.z + d.z * s; if (!I.oe(x, p.y + .35, zz, .25, 1.2)) return { room, lip: null, crowd }; if (!I.raycast(x, p.y + .4, zz, 0, -1, 0, C.drop + .4)) return { room: s, lip: s, crowd }; room = s; }
    return { room, lip: null, crowd };
  }

  // 踏み台の追手：回し蹴りではのけぞるだけ。ダメージと飛ばすのは spring()
  function keep(t) { const z = t.z; counts.hits++; struck.set(z, I.z.t); z.vel.x = z.vel.z = 0; z.stun = Math.max(z.stun || 0, 1.2); root.skyDodgeShow?.react?.(z, 'reel', .7, t.u); held.push({ z, due: I.z.t + Math.max(0, move.end - move.t) + move.hop + .4 }); t.late = 0; t.held = true; }
  // 踏み台を蹴った（kick）・肩を押した／頭を踏んだ（step）瞬間。auto-dodge.js の enterPhase が呼ぶ。true＝こちらで飛ばした
  function spring(z, how = 'kick') {
    const i = held.findIndex(h => h.z === z); if (i < 0 || !sky()) return false; held.splice(i, 1); if (z.remove || z.dead) return false;
    const C = STRIKE, c = I.c, at = I.z.t, dx = z.pos.x - c.pos.x, dz = z.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1, to = { x: dx / d, z: dz / d }, way = throwOf(z, to, side, probe, C, C.kickTurns), u = way.dir, kick = how === 'kick'; struck.set(z, at); z.atkT = 0; z.act = null;
    z.hurt(C.damage, u.x, u.z, C.stun + 1, kick ? C.knock : 0); if (z.dead) counts.kills++;
    marks.push({ z, at, x: z.pos.x, y: z.pos.y, zz: z.pos.z, best: 0, dead: z.dead }); counts.springs++;
    if (!kick) return true;
    if (way.lip !== null) counts.lips++; bodies.push({ z, u, from: at - C.freeze, until: at + C.bowl.time }); z.vel.y = Math.max(z.vel.y, C.lift); z.lastHitT = at;
    root.skyDodgeShow?.react?.(z, 'kickUp', C.stun + 1, u); view?.impact?.([{ z, d, u: to, way, late: 0 }]); view?.launched?.(z, u); sfx('bowl'); return true;
  }
  function strikeHit(t, n) {
    const z = t.z, C = STRIKE, big = z.boss || z.stalker, turn = sweepOf(Math.atan2(move.aim.x, move.aim.z), t.u, move.side), way = throwOf(z, t.u, move.side, probe, C, C.turns), u = way.dir, at = I.z.t, late = C.freeze + Math.max(0, t.d - 1.2) / C.spread + C.order * turn; t.way = way; t.late = late - C.freeze;
    counts.hits++; struck.set(z, at); const wasDead = z.dead; if (z.skyPounce) root.skyDogPounce?.kick?.(z, 4);
    z.vel.x = z.vel.z = 0;
    z.hurt(C.damage, u.x, u.z, big ? C.big.stun : C.stun + (move.jump ? 1 : 0), big ? 0 : C.knock);   // 種類ごとの押されやすさ・縁の近くの足し（zombie-fall.js の EDGE）はエンジンの決まりのまま
    if (big) { counts.big++; root.skyDodgeShow?.react?.(z, 'reel', .8, u); return; }
    flying.push({ z, u, at: at + late, vx: z.vel.x, vz: z.vel.z }); bodies.push({ z, u, from: at, until: at + late + C.bowl.time }); z.vel.x = z.vel.z = 0; z.vel.y = 0;
    root.skyDodgeShow?.react?.(z, 'kickUp', C.stun, u, late, { vary: n % 3 });   // 飛び方は 3 通り（stumble-pose.js）
    if (!wasDead) marks.push({ z, at, x: z.pos.x, y: z.pos.y, zz: z.pos.z, best: 0, dead: z.dead }); if (way.lip !== null) counts.lips++;
    if (z.dead) counts.kills++;
  }
  function land() {   // 当たった：届く追手の全部
    move.done = true; const c = I.c, list = ring(c.pos, I.Jt, move.radius, (z, d, u) => z === move.target || clear(z, d, u), seenAt); if (move.target && !move.target.dead && !move.target.remove && !list.some(t => t.z === move.target)) { const at = seenAt(move.target), dx = at.x - c.pos.x, dz = at.z - c.pos.z, d = Math.hypot(dx, dz) || 1; if (d < move.radius + 1.5) list.unshift({ z: move.target, d, u: { x: dx / d, z: dz / d } }); }
    move.landed = Math.max(1, list.length); let n = 0; for (const t of list) if (move.hold.includes(t.z) && !(t.z.boss || t.z.stalker)) keep(t); else strikeHit(t, n++);
    c.shake = Math.max(c.shake || 0, .26 + .06 * Math.min(3, Math.max(0, list.length - 1)));
    if (counts.log.length < 30) counts.log.push([+I.z.t.toFixed(1), list.length, move.red ? 1 : 0, move.jump ? 1 : 0, +(list.at(-1)?.d || 0).toFixed(1)]);
    afters.push({ at: I.z.t, life: c.life, row: counts.log.length <= 30 ? counts.log.at(-1) : null, bowled: counts.bowled, close: null }); guard(STRIKE.guard);
    grow(); sfx('hit'); view?.impact?.(list);
  }
  // 人の 1 歩の先頭から毎歩（index.html の gd）
  function step(dt) {
    if (!sky()) return; const t = I.z.t;
    if (t < lastT - .5 || !seen || level !== levelId()) reset(); lastT = t;
    if (!playing()) { move = null; film = null; return; }
    count(); for (let i = held.length - 1; i >= 0; i--) if (t > held[i].due) spring(held[i].z);   // 跳びが途中で止まった時は、そのまま飛ばす
    fly(); bowl(); follow(); rest();
    if (!move) return; move.t += dt;
    // 走りながらの蹴り：跳んだ・ほかの技に入った・つかまれたら、そこで当てて終わり（たまった分を無駄にしない）
    const cut = !move.jump && (I.c.state !== 'normal' && I.c.state !== 'slide' || root.skyFlowVault?.active || root.skyAutoDodge?.flying || root.skyBite?.locked);
    if (!move.done && (cut || move.t >= move.contact)) land();
    if (cut || move.t >= move.end) move = null;
  }
  // ---- 見せ方（12/26）：当たる蹴りだけ。時間（人・追手・時計の全部）を遅くし、描画のカメラだけを横へ回す。操作の向き・速さ・当たりは変えない ----
  const calm = () => !!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const filming = () => { const show = root.skyDodgeShow; return !(calm() || !show || show.slowMode === 'off'); };
  const eyeDir = () => { const e = I.Se?.matrixWorld?.elements, f = e ? { x: -e[8], z: -e[10] } : cam(), l = Math.hypot(f.x, f.z) || 1; return { x: f.x / l, z: f.z / l }; };
  // 回り込む角度を選ぶ：壁に当たらない中で、脚がいちばん横から見える所
  function filmSpot(f, u, k) {
    const c = I.c, y = c.pos.y + (c.eye || 1.5) + .3, open = phi => { for (const a of [.35, .7, 1]) { const cs = Math.cos(phi * a), sn = Math.sin(phi * a), bx = -(f.x * cs + f.z * sn), bz = -(-f.x * sn + f.z * cs); for (const s of [1.2, 2.2, 3.2, 4]) if (!I.oe(c.pos.x + bx * s, y - .16, c.pos.z + bz * s, .16, .32)) return false; } return true; };
    let best = { phi: 0, seen: legSeen(f, u, k, 0) }; for (const phi of filmAngles(f, u, STRIKE.film.angle, k)) if (open(phi)) { const seen = legSeen(f, u, k, phi); if (seen > best.seen + .02) best = { phi, seen }; } return best;
  }
  function shoot() {
    if (!filming()) return; const F = STRIKE.film, f = eyeDir();
    // 続けて蹴ったときは、今の回り込みから始める（跳ばない）
    film = { move, contact: move.contact, age: 0, hit: null, over: null, from: film?.orbit || 0, orbit: film?.orbit || 0, k: film?.k || 0, want: filmSpot(f, move.aim, move.side).phi, focus: { x: move.aim.x, z: move.aim.z }, target: move.target };
  }
  // dodge-show.js の timeScale が毎コマ呼ぶ。dt：実時間。かわしのスローと重なったら、そちらだけが効く
  function timeScale(dt) {
    if (!film) return 1; const F = STRIKE.film, f = film; dt = Math.min(.05, Math.max(0, dt)); f.age += dt;
    if (f.hit === null && f.over === null) { if (f.move.landed) f.hit = 0; else if (f.move.done || (move !== f.move) || f.age > 1.2) f.over = 0; } else if (f.hit !== null) f.hit += dt; else f.over += dt;
    const total = F.stop + F.hold, back = f.hit !== null ? smooth(total, total + F.back, f.hit) : f.over !== null ? smooth(0, .3, f.over) : 0;
    f.k = Math.max(smooth(0, F.rise, f.age), f.from ? 1 : 0) * (1 - back); f.orbit = (f.from + (f.want - f.from) * smooth(0, F.rise + .12, f.age)) * (1 - back);
    if ((f.hit !== null && f.hit > total + F.back) || (f.over !== null && f.over > .3)) { film = null; return 1; }
    return f.scale = f.over !== null ? 1 : filmScale(F, f.contact, f.hit);
  }
  // 踏み込み：見た目の体だけを相手へ寄せて、足を本当に当てる（当たる瞬間に最大、振り終わりまでに戻る）
  function stepIn(p) {
    const m = move, F = STRIKE.film; if (!m?.aim) return null; const z = m.target;
    if (!m.done && z) { const at = seenAt(z); m.lunge = clamp(Math.hypot(at.x - I.c.pos.x, at.z - I.c.pos.z) - F.leg, 0, F.step); }
    const s = (m.lunge || 0) * (p < .32 ? smooth(.16, .31, p) : 1 - smooth(.46, .98, p)); return s > .001 ? { x: m.aim.x * s, y: 0, z: m.aim.z * s } : null;
  }
  // human-view.js が毎コマ読む（dodge-show.js の camera と同じ形）
  function camera() {
    const f = film; if (!f || f.k < .01) return null; const F = STRIKE.film, p = I.c.pos, z = f.target;
    let x = f.focus.x * F.focusMax, zz = f.focus.z * F.focusMax; if (z && !z.remove) { x = (z.pos.x - p.x) * F.focus; zz = (z.pos.z - p.z) * F.focus; const l = Math.hypot(x, zz); if (l > F.focusMax) { x *= F.focusMax / l; zz *= F.focusMax / l; } }
    return { k: f.k, shift: { x: x * f.k, y: 0, z: zz * f.k }, distance: F.distance * f.k, height: F.height * f.k, closeMin: .9, orbit: f.orbit };
  }
  function fly() {   // 当たった追手を、少し止めてから飛ばす
    const t = I.z.t, C = STRIKE;
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], z = f.z; if (z.remove) { flying.splice(i, 1); continue; }
      if (t < f.at) { z.vel.x = z.vel.z = 0; z.vel.y = Math.max(0, z.vel.y); continue; }
      z.vel.x = f.vx; z.vel.z = f.vz; z.vel.y = Math.max(z.vel.y, C.lift); z.lastHitT = t; flying.splice(i, 1); view?.launched?.(z, f.u);
    }
  }
  function bowl() {   // 飛んでいる体に当たった追手も倒れる（ダメージは無い。縁なら落ちる）
    const t = I.z.t, W = STRIKE.bowl;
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
  // 技の数：跳び移りの決め技・乗り越えの技（かわしは数えない）
  const now = () => { const s = root.__game?.stats || {}; return { gap: s.gapTricks || 0, leap: s.leaps || 0 }; };
  function count() {
    const n = now(); let add = 0; for (const k of ['gap', 'leap']) { if (n[k] > seen[k]) add += n[k] - seen[k]; seen[k] = n[k]; }
    if (!add) return; const r = earn(state, add, R); counts.tricks += add; counts.gained += r.gained;
    state = { charges: r.charges, tricks: r.tricks }; if (r.gained) { sfx('gain'); view?.gained?.(state.charges); } else if (partial && state.tricks > 0) { sfx('part'); view?.gained?.(0); }
  }
  function reset() { level = levelId(); R = ruleFor(level, q.get('strikeSet')); state = { charges: auto ? 0 : R.start, tricks: 0 }; move = null; film = null; struck = new WeakMap(); held.length = flying.length = marks.length = bodies.length = afters.length = 0; guardUntil = 0; seen = now(); counts = fresh(); view?.reset?.(); }

  // human-view.js が毎コマ読む（乗り越えの技 flow-vault.js の pose と同じ形）。床でも宙でも、走りの向き・速さはそのまま
  function pose() {
    if (!move || !I || I.modeRef() !== 'play') return null;
    const m = move, C = STRIKE, p = progress(m.t, m.contact, m.swing || C.swing2), k = m.side, late = m.jump ? smooth(m.contact + .05, m.end, m.t) : 0;
    return { leap: true, running: true, just: 'strike', kind: 'strike', phase: p, pitch: keyed(SHOW.pitch, p), twist: 0, roll: k * keyed(SHOW.roll, p), clip: 0,
      hold: smooth(0, .04, m.t) * (m.jump ? 1 : 1 - smooth(m.end - .10, m.end, m.t)), moveClip: 'dodgeMove_strike', movePhase: p, style: null, mirror: k,
      yaw: m.from + k * spinAt(p, m.turn, k) + (m.last || 0) * late, low: I.c.pos.y + keyed(SHOW.hop, p), air: false, up: true, shift: stepIn(p) };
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
      if (!bite('whoosh', { gain: .9, rate: film ? .6 : .8 })) T?.swish?.();
      if (look > 1) bite('whoosh', { gain: .7, rate: 1.3, delay: .06 });
      if (look > 2) { bite('whoosh', { gain: .9, rate: .55 }); hit('hook-fire', { gain: .8, rate: .62 }); }
    }
    if (kind === 'hit') {
      T?.kick?.(); bite('thump', { gain: .88, rate: .92 }); hit('shock', { gain: .58, rate: 1.45 }); if (film) { bite('thump', { gain: .8, rate: .55, delay: .03 }); root.skyRunMusic?.duck?.(.45, .5); }
      if (look > 1) { bite('thump', { gain: .9, rate: .6 }); hit('shock', { gain: .34, rate: 2.3, delay: .02 }); }
      if (look > 2) { hit('blast', { gain: .24, rate: 1.75 }); hit('shock', { gain: .5, rate: .72, delay: .03 }); root.skyRunMusic?.duck?.(.45, .18); }
    }
    if (kind === 'bowl') { bite('thump', { gain: .6, rate: 1.05 }); }
    if (kind === 'part') I.ni?.(.12, 740, .09);
    if (kind === 'gain') { I.ni?.(.14, 990, .10); setTimeout(() => I.ni?.(.17, 1480, .16), 70); }
  }

  let partial = false;                           // 途中までのたまりも光で見せる（最初の 1 回だけの始まり方 first-lap.js。既定では、たまり切るまで光らない）
  let view = null;                               // 見た目（strike-view.js）が入れる
  root.skyStrike = {
    get look() { return look; }, get landed() { return landed; }, get guarding() { return !!I && I.ceRef() < guardUntil; }, set look(v) { look = clampLook(v); }, sound: sfx,
    STRIKE, SHOW, rules, dodge, timeScale, camera, step, reset, pose, frame: (dt, visible, limbs) => view?.frame?.(dt, visible, limbs),
    // 射撃の押し（index.html の yr の先頭）。素手・弾切れなら 'knife'（今までのナイフ）。蹴りはここでは出ない
    press: () => playing() && I.U.gunOn && (I.U.weapon | 0) !== 12 && (I.Et?.ammo | 0) <= 0 && (I.Et?.reloadT || 0) <= 0 && (I.U.reserveAmmo | 0) < 99 && (I.Et?.reserve | 0) <= 0 ? 'knife' : false,
    get film() { return film; }, get ready() { return ready(); }, get radius() { return { red: STRIKE.red, orange: STRIKE.orange }; },
    get charges() { return state.charges; }, set charges(v) { state = { ...state, charges: v }; }, get tricks() { return state.tricks; }, set tricks(v) { state = { ...state, tricks: v }; }, get partial() { return partial; }, set partial(v) { partial = !!v; }, get part() { return partial && !state.charges ? Math.min(1, state.tricks / Math.max(1, R.need - 1)) : 0; }, get rule() { return R; }, get level() { return level; },
    get move() { return move; }, get slow() { return film ? Math.max(.05, film.scale || 1) : 1; }, spring, get playing() { return playing(); }, get counts() { return counts; },
    get view() { return view; }, set view(v) { view = v; }, now,
  };
  // プレイ記録へ：diagnostics.perf.strike（使った数・当てた数・落とした数・たまった数。ほかの perf と同じ道）
  const wait = setInterval(() => {
    const perf = root.skyPerfTrace; if (!perf || typeof perf.snapshot !== 'function') return; clearInterval(wait); if (perf.strikeAttached) return;
    const original = perf.snapshot.bind(perf); perf.strikeAttached = true;
    perf.snapshot = () => { const v = original(); return v && typeof v === 'object' ? { ...v, strike: { ...counts, left: state.charges, look, landed, level, rule: [R.start, R.max, R.need] } } : v; };
  }, 500);
})(typeof window !== 'undefined' ? window : globalThis);
