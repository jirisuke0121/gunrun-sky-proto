// かわしの判定「合わせて押す」（parry.js、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 21 章）の決まり。
//   合わせた＝追手の噛みつきの構えの間に、床の上で、押した直後に受け付けたジャンプ。連打・空中で押した入力・構えの外は数えない。
const assert = require('node:assert/strict');
(async () => {
  const { PARRY, judge, windupNear, cueLevel, comingNear, parryWait, tierOf } = await import('../parry.js');
  const z = (x, zz, atkT, extra = {}) => ({ pos: { x, y: 0, z: zz }, atkT, dead: false, stalker: false, act: null, ...extra });
  const player = { x: 0, y: 0, z: 0 };
  const at = (over = {}) => judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [z(1, 0, .2)], player, ...over });

  // 1. 構えの間に床で押した → 合わせた
  assert.equal(at().ok, true, '構えの間に床で押した');
  assert.equal(at({ state: 'slide' }).ok, true, 'スライディング中も');
  assert.equal(at({ now: 10, press: 10 - .05 }).ok, true, '20 fps の 1 コマ（0.05 s）前の押しも受け付ける');

  // 2. 構えの外 → ふつうのジャンプ
  assert.deepEqual(at({ zombies: [z(1, 0, 0)] }), { ok: false, why: 'timing' }, '構えていない');
  assert.equal(at({ zombies: [z(PARRY.reach + .1, 0, .2)] }).why, 'timing', '届かない距離の構え');
  assert.equal(at({ zombies: [{ ...z(1, 0, .2), pos: { x: 1, y: PARRY.height + .1, z: 0 } }] }).why, 'timing', '高さの違う構え');
  assert.equal(at({ safe: true }).why, 'safe', '無敵の間');
  // 無敵の終わり（safeUntil）を渡したとき（12/10、設計書 27.4）：噛みつきが無敵の後に届く追手には合わせられる・無敵の間に届く追手は相手にしない。
  assert.equal(at({ safeUntil: 10.1 }).ok, true, '残り 0.2 s の噛みつきは無敵（あと 0.1 s）の後に届く → 合わせられる');
  assert.equal(at({ safeUntil: 10.3 }).why, 'safe', '残り 0.2 s の噛みつきは無敵の間に来る → ふつうのジャンプ');
  assert.equal(at({ safeUntil: 9 }).ok, true, '無敵が終わっている');
  assert.equal(at({ zombies: [z(1, 0, .9)] }).why, 'timing', '噛んだ後の組み付き（atkT 0.9 s）は構えではない');
  for (const extra of [{ dead: true }, { act: {} }, { biteHold: true }]) assert.equal(at({ zombies: [z(1, 0, .2, extra)] }).why, 'timing', `数えない追手 ${JSON.stringify(extra)}`);
  // 大物（追跡者。12/11 夜、設計書 27.10）：合わせられるのは赤だけ。赤になるまで（灰色の合図の間）の押しは big（空振りの timing ではない）。
  { const big = (atkT, over = {}) => judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [z(1, 0, atkT, { stalker: true })], player, red: PARRY.red, ...over });
    assert.deepEqual(big(.2), { ok: false, why: 'big' }, '大物：オレンジの間は合わない');
    { const v = big(.1); assert.equal(v.ok, true, '大物：赤で合わせられる'); assert.equal(v.tier, 'red'); assert.equal(v.attacker.stalker, true); }
    assert.equal(big(.1, { red: 0 }).why, 'big', '1 段の合図（?parryRed=0）では大物に合わせられない');
    // 予告（構えの前）は赤より前なので合わない。大物と人の追手が両方構えていれば、早く噛む方を判定する。
    assert.equal(judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [z(1.5, 0, 0, { stalker: true, vel: { x: -6, z: 0 } })], player, pre: .2, red: PARRY.red }).why, 'big');
    { const v = judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [z(1, 0, .25, { stalker: true }), z(-1, 0, .2)], player, red: PARRY.red }); assert.equal(v.ok, true); assert.equal(v.tier, 'orange'); assert.ok(!v.attacker.stalker); }
    assert.equal(windupNear([z(1, 0, .2, { stalker: true })], player).stalker, true, '大物の構えにも合図を出す'); }

  // 3. 床の上で、押した直後だけ
  assert.equal(at({ onGround: false }).why, 'state', '空中');
  assert.equal(at({ state: 'ledge' }).why, 'state', '縁をつかんでいる');
  assert.equal(at({ press: 10 - .12 }).why, 'buffered', '空中で押して着地を待った入力（0.12 s 前）');
  assert.equal(at({ press: -9 }).why, 'buffered', '押していない（プログラムが入れたジャンプ）');

  // 4. 連打：前の押しから lock 秒以内は数えない
  assert.equal(at({ prev: 10 - 1 / 60 - .2 }).why, 'mash', '0.2 s 前にも押している');
  assert.equal(at({ prev: 10 - 1 / 60 - PARRY.lock - .01 }).ok, true, 'lock より前の押しは関係ない');
  assert.ok(PARRY.lock > .72 && PARRY.lock <= 1, `連打よけは、ジャンプ 1 回の滞空（0.72 s）より長く 1 s 以下（${PARRY.lock}）`);
  assert.ok(PARRY.fresh >= .05 && PARRY.fresh < .1, '押した直後＝1 コマ（20 fps で 0.05 s）は入る・ジャンプの先行入力 0.15 s は入らない');
  // 1 秒に 5 回の連打は、構えにどう重なっても合わせたにならない（最初の 1 回を除く）。1 秒に 3 回・着地のたびに押す（0.72 s）も同じ。
  for (const period of [.2, 1 / 3, .72]) {
    let prev = -9, ok = 0;
    for (let t = 0; t < 20; t += period) { if (t > 0 && judge({ now: t + 1 / 60, press: t, prev, onGround: true, state: 'normal', zombies: [z(1, 0, .2)], player }).ok) ok++; prev = t; }
    assert.equal(ok, 0, `周期 ${period.toFixed(2)} s の連打は数えない`);
  }

  // 5. 構えている追手が複数：先に噛む方
  const a = z(1, 0, .25), b = z(0, 1.2, .08), c = z(3, 0, .01);
  assert.equal(windupNear([a, b, c], player), b, 'いちばん早く噛む 1 体（届かない c は見ない）');
  assert.equal(windupNear([], player), null);

  // 6. 合図の輪：構えの始まりで 1、噛みつきの瞬間に 0。構えを長くしても同じ形。
  assert.equal(cueLevel(.3, .3), 1); assert.equal(cueLevel(0, .3), 0); assert.ok(Math.abs(cueLevel(.225, .45) - .5) < 1e-9);
  assert.ok(PARRY.reach > 1.3 && PARRY.reach <= 2.6, '届く距離は噛みつき（1.3 m）より広く、構えの間に追手が進む分まで');
  assert.ok(PARRY.hop >= 1.3 && PARRY.hop <= 1.8, '床から跳んだ高さ（頂点 1.3 m）は入り、段の上（1.8 m 以上）は入らない');
  assert.ok(PARRY.autoCut > 0 && PARRY.autoCut <= 1, '押さずに出た自動のかわしは弱い（よろけが短い）。0 にはしない');
  // 7. 予告（構えの pre 秒前から）：このままだと構えに入る追手。近づく速さ＝速度の差を、追手から自分への向きに落とした分。
  const mv = (x, vx, extra = {}) => ({ ...z(x, 0, 0, extra), vel: { x: vx, y: 0, z: 0 }, atkCD: 0 });
  assert.equal(+comingNear([mv(1.8, -4)], player, { x: 0, z: 0 }, .2)?.tau.toFixed(3), .175, '0.7 m 先から 4 m/s で近づく → 0.175 s 後に構え');
  assert.equal(comingNear([mv(1.9, -3)], player, { x: 0, z: 0 }, .2), null, '3 m/s なら 0.27 s 後＝予告の外');
  assert.equal(comingNear([mv(1.9, -4)], player, { x: -2, z: 0 }, .2), null, '自分も逃げている（近づく速さ 2 m/s）→ 0.4 s 後＝予告の外');
  assert.equal(comingNear([mv(1.9, 4)], player, { x: 0, z: 0 }, .2), null, '離れていく追手は数えない');
  assert.equal(comingNear([mv(1, 0)], player, { x: 0, z: 0 }, .2)?.tau, 0, '1.1 m 以内で構えの待ちが無い → すぐ構える');
  assert.equal(comingNear([{ ...mv(1, 0), atkCD: .5 }], player, { x: 0, z: 0 }, .2), null, '噛んだ後の待ち（atkCD）が予告より長い');
  for (const extra of [{ stun: 1 }, { biteHold: true }, { atkT: .2 }, { fall: {} }]) assert.equal(comingNear([mv(1.5, -4, extra)], player, { x: 0, z: 0 }, .2), null, `数えない追手 ${JSON.stringify(Object.keys(extra))}`);
  assert.equal(comingNear([mv(1.5, -4)], player, { x: 0, z: 0 }, 0), null, '予告 0 秒＝今までの判定');
  const early = judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [mv(1.8, -4)], player, pvel: { x: 0, z: 0 }, pre: .2 });
  assert.ok(early.ok && early.early, '予告の間に押した → 合わせた（early）');
  assert.equal(judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [mv(1.8, -4)], player }).why, 'timing', 'pre を渡さなければ今までどおり');
  assert.ok(PARRY.pre >= 0 && PARRY.pre <= PARRY.preMax && PARRY.preMax <= .5, '予告は 0〜0.5 s');
  // 8. 空振り：whiffUntil より前の押しは、構えの間でも数えない。
  assert.equal(at({ whiffUntil: 10.5 }).why, 'whiff', '空振りの後');
  assert.equal(at({ whiffUntil: 9.9 }).ok, true, '空振りの待ちが明けた');
  assert.ok(PARRY.whiff > .85 + .3 && PARRY.whiff <= 1.5, '着地のたびに押す当てずっぽう（0.85 s おき）は、次の押しも数えない＝空振りの待ちは 0.85 s ＋構えより長く、1.5 s 以下');
  // 9. 合わせたかわしの待ち（12/08 仮値）：coolUntil より前の押しは cool。明けたら合わせられる。空振りの方が先に見る。
  assert.equal(at({ coolUntil: 10.5 }).why, 'cool', '合わせた後の待ち');
  assert.equal(at({ coolUntil: 9.9 }).ok, true, '待ちが明けた');
  assert.equal(at({ coolUntil: 10.5, whiffUntil: 10.5 }).why, 'whiff');
  // 10. 同じ所で続けると待ちが延びる（3 → 6 → 9 → 12 で止まる）。離れる・間が空くと 3 に戻る。
  let st = null; const waits = [];
  for (const [t, x] of [[0, 0], [3.2, 2], [6.5, 4], [10, 1], [13, 3]]) { const w = parryWait(PARRY.cool, st, { x, z: 0 }, t); st = w.streak; waits.push(w.wait); }
  assert.deepEqual(waits, [3, 6, 9, 12, 12]);
  assert.equal(parryWait(PARRY.cool, st, { x: PARRY.campRadius + .5, z: 0 }, 14).wait, 3, '始めの所から離れた');
  assert.equal(parryWait(PARRY.cool, st, { x: 0, z: 0 }, 13 + PARRY.campReset + .1).wait, 3, '間が空いた');
  assert.equal(parryWait(0, null, { x: 0, z: 0 }, 0).wait, 0, '?parryCool=0 は待ちなし');
  // 合図を見てから押した（12/08、設計書 25.1）：合図が出て 0.12 s より前の押しは合わせたにならない（構えの外と同じ）。分からなければ見ていたことにする。
  { const Z = z(1, 0, .2), w = c => judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [Z], player, cueAt: () => c });
    assert.deepEqual([w(10 - 1 / 60).ok, w(10 - 1 / 60).why, w(10 - 1 / 60).blind], [false, 'timing', true], '合図と同じ瞬間の押し');
    assert.equal(w(10 - .2).ok, true, '合図から 0.18 s 後の押し');
    assert.equal(w(null).ok, true, '合図の時刻が分からない'); }
  // 11. 2 段の合図（12/10、設計書 27 章）：噛みつきの red 秒前から赤。赤の受け付けはオレンジより短い。red 0 は 1 段（null）。
  assert.equal(tierOf(.2, .15), 'orange'); assert.equal(tierOf(.15, .15), 'red'); assert.equal(tierOf(.05, .15), 'red'); assert.equal(tierOf(.05, 0), null);
  assert.ok(PARRY.red < PARRY.pre + PARRY.windup - PARRY.red - PARRY.see + 1e-9, '赤（0.15 s）はオレンジ（予告＋構え−赤−見てから）より短い');
  { const w = (atkT, red) => judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [z(1, 0, atkT)], player, red });
    assert.deepEqual([w(.25, .15).tier, w(.1, .15).tier, w(.1, 0).tier], ['orange', 'red', null]);
    assert.equal(w(.1, .15).left, .1, '噛みつきまでの残り');
    // 予告（まだ構えていない）は、構えまで＋構えの長さ＝オレンジ。
    const e = judge({ now: 10, press: 10 - 1 / 60, prev: 5, onGround: true, state: 'normal', zombies: [z(1.5, 0, 0, { vel: { x: -6, z: 0 } })], player, pre: .2, red: .15 });
    assert.deepEqual([e.ok, e.early, e.tier], [true, true, 'orange']); }
  console.log('parry.test: ok');
})().catch(e => { console.error(e); process.exit(1); });
