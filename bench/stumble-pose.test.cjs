// 追手のよろけ・転びの姿勢（stumble-pose.js、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 19 章）の時間割と形。
//   どの反応・向き・形でも：時間割は前から後ろへ進み、よろけの長さに収まる・立ち上がって終わる・
//   モデルの動きへの上乗せは 0 で始まり 0 で終わる・1 コマ（1/60 s）で腰や上体が跳ねない・
//   肩を押す／頭を踏む接触の沈み（始めの 0.16 s）は形の乱数で変わらない・短いよろけでも崩れない・犬は横倒しになって戻る。
const assert = require('node:assert/strict');
(async () => {
  const { POSES, stumbleTrack, stumbleAt, dogTumble, windupAt, WINDUP_TIME, dogWindupAt, DOG_WINDUP } = await import('../stumble-pose.js');
  const cases = [];
  for (const type of ['down', 'crash', 'pressDown', 'sinkDown']) for (const back of [false, true]) for (const v0 of [.1, .6, .9]) for (const v1 of [0, .5, 1]) for (const dur of [.9, 1.6, 2.3, 2.9])
    cases.push({ type, back, variant: [v0, v1, .3], dur });
  const downPoses = new Set();
  for (const c of cases) {
    const tag = `${c.type}${c.back ? ':back' : ''} ${c.variant} ${c.dur}s`, track = stumbleTrack(c.type, c.back, c.dur, c.variant);
    for (let i = 0; i < track.length; i++) {
      assert.ok(POSES[track[i][1]], `${tag}: 姿勢 ${track[i][1]} がある`);
      assert.ok(track[i][0] >= 0 && track[i][0] <= c.dur + 1e-9, `${tag}: ${track[i][1]} の時刻 ${track[i][0]} がよろけの中`);
      if (i) assert.ok(track[i][0] > track[i - 1][0], `${tag}: 時間割は前から後ろへ`);
    }
    assert.equal(track[track.length - 1][1], 'rise', `${tag}: 立ち上がって終わる`);
    assert.ok(Math.abs(stumbleAt(track, 0, c.dur).w) < 1e-9 && Math.abs(stumbleAt(track, c.dur, c.dur).w) < 1e-9, `${tag}: 上乗せは 0 で始まり 0 で終わる`);
    assert.ok(stumbleAt(track, c.dur / 2, c.dur).w > .99, `${tag}: 途中は姿勢どおり`);
    // 1 コマで跳ねない（腰の高さは 1 コマ 0.07 H＝約 4 m/s まで、上体は 0.16 rad まで）。
    let prev = null, low = 1;
    for (let t = 0; t <= c.dur; t += 1 / 60) {
      const p = stumbleAt(track, t, c.dur);
      for (const f of Object.keys(POSES.grab)) assert.ok(Number.isFinite(p[f]), `${tag}: ${f} が数`);
      if (prev) {
        assert.ok(Math.abs(p.b - prev.b) < .07, `${tag}: 腰が跳ねない（${t.toFixed(2)} s）`);
        assert.ok(Math.abs(p.phi - prev.phi) < .16, `${tag}: 上体が跳ねない（${t.toFixed(2)} s）`);
      }
      low = Math.min(low, p.b); prev = p;
    }
    if (c.dur >= 1.5) assert.ok(low < .56, `${tag}: 腰が落ちる（膝・手・尻をつく。最も低い ${low.toFixed(2)}）`);
    else assert.ok(low > .45 && low < .8, `${tag}: 短いよろけは倒れきらない（最も低い ${low.toFixed(2)}）`);
    if (c.dur >= 2.3) { const mid = stumbleAt(track, c.dur - 1.2, c.dur); downPoses.add(mid.name); }
    // 接触の沈み：肩 0.28 H・頭 0.48 H。形の乱数で変わらない。
    if (c.type === 'pressDown' && c.dur >= 1.9) assert.ok(Math.abs(stumbleAt(track, .14, c.dur).b - .72) < .01, `${tag}: 肩を押された沈み`);
    if (c.type === 'sinkDown' && c.dur >= 1.9) assert.ok(Math.abs(stumbleAt(track, .14, c.dur).b - .52) < .01, `${tag}: 頭を踏まれた沈み`);
  }
  for (const name of ['fours', 'knee', 'sprawl', 'sit', 'kneel']) assert.ok(downPoses.has(name), `倒れた形に ${name} がある（${[...downPoses]}）`);
  // 前へ倒れるときは前へ、後ろへは後ろへ。
  assert.ok(stumbleAt(stumbleTrack('down', false, 2.5, [.1, .5, .3]), 1.2, 2.5).phi > 1, '前へ：上体が前へ');
  assert.ok(stumbleAt(stumbleTrack('down', true, 2.5, [.1, .5, .3]), 1.2, 2.5).phi < -.3, '後ろへ：上体が後ろへ');
  // 犬
  for (const dur of [.9, 1.6, 2.5]) {
    assert.ok(Math.abs(dogTumble(0, dur).roll) < 1e-9 && Math.abs(dogTumble(dur, dur).roll) < 1e-9, '犬：立って始まり立って終わる');
    let top = 0; for (let t = 0; t <= dur; t += 1 / 60) top = Math.max(top, dogTumble(t, dur).roll);
    if (dur >= 1.6) assert.ok(top > 1.2 && top < 1.5, `犬：横倒しになる（${top.toFixed(2)} rad）`);
  }
  // 噛みつきの溜め（設計書 24 章）：噛む瞬間までの秒数だけで決まる。溜め → 飛びかかり → 噛みつき、噛む瞬間に手がいちばん前。
  const at = left => windupAt(1 - left / .5, { left, dist: 1.15 });
  assert.equal(at(.4).pose.name, 'coil', '0.4 s 前：溜め'); assert.equal(at(.12).pose.name, 'lunge', '0.12 s 前：飛びかかり'); assert.equal(at(0).pose.name, 'strike', '噛む瞬間：手が届く');
  let prevReach = -1, prevA = -9;
  for (let left = WINDUP_TIME.lunge; left >= -1e-9; left -= 1 / 120) {
    const q = at(Math.max(0, left)).pose, reach = q.hLx + q.hRx;
    assert.ok(reach >= prevReach - 1e-9 && q.a >= prevA - 1e-9, `飛びかかりの間、手と腰は前へ進むだけ（${left.toFixed(3)} s 前）`); prevReach = reach; prevA = q.a;
  }
  // 遠い人へは腰を前へ出して届かせる（見た目だけ。噛む距離はエンジンの 1.3 m のまま）。
  assert.ok(windupAt(1, { left: 0, dist: 1.3 }).pose.a > windupAt(1, { left: 0, dist: .9 }).pose.a, '遠いほど腰が前へ');
  // 手を人へ寄せる割合：飛びかかりの終わりから寄せ始め、噛む瞬間と噛んだ後は寄せ切る（24.1）。
  assert.equal(at(.3).aimW, 0, '溜めの間は寄せない'); assert.ok(at(0).aimW > .99 && windupAt(1, { after: .2 }).aimW === 1, '噛む瞬間・噛んだ後は人へ');
  // 噛んだ後：手を届かせたまま、0.35 s で上乗せが 0 に戻る。1 コマで跳ねない。
  assert.ok(windupAt(1, { after: .05 }).w > .99, '噛んだ直後は手を届かせたまま');
  assert.ok(windupAt(1, { after: WINDUP_TIME.after }).w < 1e-6, '0.35 s で戻る');
  for (let t = 0; t < WINDUP_TIME.after; t += 1 / 60) assert.ok(Math.abs(windupAt(1, { after: t + 1 / 60 }).w - windupAt(1, { after: t }).w) < .2, '戻りが 1 コマで跳ねない');
  // 噛む瞬間から噛んだ後へ、姿勢がつながる。
  const s0 = at(0).pose, s1 = windupAt(1, { after: 0 }).pose;
  for (const k of ['phi', 'a', 'hLx', 'hRx']) assert.ok(Math.abs(s0[k] - s1[k]) < .1, `噛む瞬間と噛んだ後の ${k} がつながる`);
  // 犬の溜め（12/09）：人と同じ時間割。溜めは胸が低く後ろ脚を集める・飛びかかりは伸び上がって前脚が前・噛む瞬間に口がいちばん開き体がいちばん前。
  assert.equal(dogWindupAt(.4).name, 'coil'); assert.equal(dogWindupAt(.12).name, 'lunge'); assert.equal(dogWindupAt(0).name, 'strike'); assert.equal(dogWindupAt(0, .1).name, 'bite');
  { const c = dogWindupAt(.4).pose, l = dogWindupAt(.1).pose, k = dogWindupAt(0, undefined, 1.3).pose;
    assert.ok(c.bodyX < -.1 && c.drop > .08 && c.hlR > .6, `溜め：胸が低く後ろ脚を曲げる（${JSON.stringify(c)}）`);
    assert.ok(l.bodyX > .1 && l.fuR > .7 && l.huR < -.5, `飛びかかり：伸び上がって前脚が前（${JSON.stringify(l)}）`);
    assert.ok(k.jawX < -.6 && k.shift > .3, `噛む瞬間：口が開いて体が前（${JSON.stringify(k)}）`);
    assert.ok(k.shift <= .6, '前へ出すのは 0.6 m まで（見た目だけ）'); }
  assert.ok(dogWindupAt(0, undefined, 1.3).pose.shift > dogWindupAt(0, undefined, .9).pose.shift, '犬も遠いほど前へ');
  let prevShift = -9;
  for (let left = WINDUP_TIME.lunge; left >= -1e-9; left -= 1 / 120) { const q = dogWindupAt(Math.max(0, left)).pose; assert.ok(q.shift >= prevShift - 1e-9, `犬：飛びかかりの間は前へ進むだけ（${left.toFixed(3)} s 前）`); prevShift = q.shift; }
  { const e = dogWindupAt(0, WINDUP_TIME.after).pose; for (const k of Object.keys(DOG_WINDUP.stand)) assert.ok(Math.abs(e[k] - DOG_WINDUP.stand[k]) < 1e-6, `犬：噛んだ 0.35 s 後に立ち姿へ戻る（${k}）`);
    const a0 = dogWindupAt(0).pose, a1 = dogWindupAt(0, 0).pose; for (const k of Object.keys(a0)) assert.ok(Math.abs(a0[k] - a1[k]) < 1e-6, `犬：噛む瞬間と噛んだ後がつながる（${k}）`); }
  for (let left = .5; left > 0; left -= 1 / 60) { const a = dogWindupAt(left).pose, b = dogWindupAt(Math.max(0, left - 1 / 60)).pose;
    for (const k of ['bodyX', 'neckX', 'fuR', 'huR', 'shift']) assert.ok(Math.abs(a[k] - b[k]) < .45, `犬：1 コマで跳ねない（${k}、${left.toFixed(2)} s 前）`); }
  // 蹴り上げられる（12/11）：足が床を離れて浮き（腰が立ち姿より上・両足が 0.3 H より上）、後ろ向きならあお向けに落ち、立って終わる。1 コマで跳ねない。
  for (const back of [true, false]) for (const dur of [2.3, 3.4]) { const tr = stumbleTrack('kickUp', back, dur, [.5, .5, .5]); let air = 0, low = 9, prev = null;
    for (let t = 0; t <= dur; t += 1 / 60) { const p = stumbleAt(tr, t, dur); if (p.b > 1.15 && p.fLy > .3 && p.fRy > .3) air++; low = Math.min(low, p.b);
      if (prev) assert.ok(Math.abs(p.b - prev.b) < .12 && Math.abs(p.phi - prev.phi) < .3, `蹴り上げ：1 コマで跳ねない（${t.toFixed(2)}）`); prev = p; }
    assert.ok(air >= 6, '浮くコマがある'); assert.ok(low < .3, '床に落ちる'); assert.equal(tr[tr.length - 1][1], 'rise');
    if (back) assert.ok(stumbleAt(tr, .9, dur).phi < -1.2, 'あお向け'); else assert.ok(stumbleAt(tr, .9, dur).phi > 1, '前へ'); }
  console.log('stumble-pose ok', cases.length, 'cases', [...downPoses].join(' '));
})().catch(e => { console.error(e); process.exit(1); });
