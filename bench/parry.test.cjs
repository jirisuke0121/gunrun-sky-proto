// かわしの判定「合わせて押す」（parry.js、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 21 章）の決まり。
//   合わせた＝追手の噛みつきの構えの間に、床の上で、押した直後に受け付けたジャンプ。連打・空中で押した入力・構えの外は数えない。
const assert = require('node:assert/strict');
(async () => {
  const { PARRY, judge, windupNear, cueLevel } = await import('../parry.js');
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
  assert.equal(at({ zombies: [z(1, 0, .9)] }).why, 'timing', '噛んだ後の組み付き（atkT 0.9 s）は構えではない');
  for (const extra of [{ dead: true }, { stalker: true }, { act: {} }, { biteHold: true }]) assert.equal(at({ zombies: [z(1, 0, .2, extra)] }).why, 'timing', `数えない追手 ${JSON.stringify(extra)}`);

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
  assert.ok(PARRY.cueRange >= PARRY.reach, '合わせられる構えには必ず合図が出る');
  assert.ok(PARRY.hop >= 1.3 && PARRY.hop <= 1.8, '床から跳んだ高さ（頂点 1.3 m）は入り、段の上（1.8 m 以上）は入らない');
  assert.ok(PARRY.autoCut > 0 && PARRY.autoCut <= 1, '押さずに出た自動のかわしは弱い（よろけが短い）。0 にはしない');
  console.log('parry.test: ok');
})().catch(e => { console.error(e); process.exit(1); });
