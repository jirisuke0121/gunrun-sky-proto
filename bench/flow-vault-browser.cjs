// 乗り越えの技（flow-vault.js・vault-switch.js、docs/FLOW_VAULT_2026-12-24.md）。
//   node bench/flow-vault-browser.cjs            旧市街と寺
// 切（既定の間）：技は出ない・姿勢の層は 271 のまま・コツは 10 項目。入：3 つの技が出る・出る速さは 7.5 m/s で頭打ち・すぐ走りの速さへ戻る・壁に入らない・落ちない・
// 早い押し／押さない／歩きは今までどおり・かわしの合図と目の前の追手が先・コツとミッションに出る・URL に付けたランは順位から外れる。
const assert = require('node:assert/strict'), path = require('node:path');
const { open } = require('../tools/temple/harness.cjs');
const spots = require('../tools/vault/spots.json'), runner = path.join(__dirname, '../tools/vault/runner.js');
const noise = e => !/ERR_|Failed to load|403/.test(e);
const go = (page, spot, opt = {}) => page.evaluate(([s, o]) => {
  const g = __game, I = __skyInternals, c = g.P, F = window.skyFlowVault; I.Ut.ctx = null; VAULT.start(s, { press: o.press ?? .2, fast: !o.draw });
  const before = F ? { ...F.counts } : {}, falls = g.stats.falls || 0; let states = '', bad = 0, exit = null, after = 0, exitAt = -1, clips = new Set(), took = 0;
  for (let i = 0; i < (s.sec || 1.8) * 60 - 2; i++) {
    const was = c.state; if (o.walk) I.keys.ShiftLeft = true; VAULT.one(false); if (o.each) (0, eval)(o.each);
    if (c.state === 'ledge') { took++; states = 'ledge'; } if (was === 'ledge' && c.state === 'normal' && exit === null) { exit = Math.hypot(c.vel.x, c.vel.z); exitAt = i; } if (exitAt >= 0 && i === exitAt + 42) after = Math.hypot(c.vel.x, c.vel.z);
    if (c.state === 'normal' && !I.oe(c.pos.x, c.pos.y + .05, c.pos.z, .26, 1.5)) bad++;
    if (o.draw) clips.add(document.body.dataset.skyHumanAction);
  }
  I.keys.ShiftLeft = false; const n = k => F ? F.counts[k] - before[k] : 0;
  return { over: n('over'), dive: n('dive'), flip: n('flip'), exit, after, took, bad, falls: (g.stats.falls || 0) - falls, end: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(2)), why: F?.lastWhy ?? null, last: F?.last || null, clips: [...clips] };
}, [spot, opt]);
(async () => {
  { // 切
    const { page, errors, close } = await open({ page: 'index.html', port: 8896, difficulty: 'normal', query: '&paraglider=0&vault=0&gapAuto=0' }); await page.addScriptTag({ path: runner });
    const off = await page.evaluate(() => ({ on: SKY_VAULT.on, mod: !!window.skyFlowVault, tips: skyTips.ORDER.filter(id => ['leap', 'gap'].includes(id)), usage: skyTipUsage.unused().includes('leap'), ruled: skyRuleFlags.inSearch('?vault=1'), task: skySkillCore.TASKS.some(t => t.id === 'leap2') }));
    assert.equal(off.on, false); assert.equal(off.mod, false, '切では読み込んでも動かない'); assert.deepEqual([off.tips, off.usage], [[], false], '切では技のコツを出さない'); assert.deepEqual(off.ruled, ['vault'], '?vault= は遊びの決まり（順位から外れる）');
    const r = await go(page, spots.dive, { draw: true }); assert.ok(!r.clips.some(k => /leap/i.test(k)), '切では技の姿勢が出ない ' + r.clips); assert.ok(r.end[1] > 9.9, '今までどおり登れる ' + r.end);
    assert.deepEqual(errors.filter(noise), []); await close();
  }
  { // 入：旧市街
    // gapAuto=0：台に上がった後、その先の縁で走るだけの跳び（gap-auto.js）が出ると、「登った高さ」「余韻の長さ」を測れない（12/25）
    const { page, errors, close } = await open({ page: 'index.html', port: 8897, difficulty: 'normal', query: '&paraglider=0&vault=1&gapAuto=0' }); await page.addScriptTag({ path: runner });
    for (const [name, kind] of [['parapet', 'over'], ['over', 'over'], ['dive', 'dive'], ['trench', 'dive'], ['flip', 'flip']]) {
      const r = await go(page, spots[name], { draw: true }); assert.equal(r[kind], 1, `${name}：${kind} が出る ${JSON.stringify(r)}`);
      assert.ok(Math.abs(r.exit - 7.5) < .15, `${name}：出る速さ ${r.exit}`); if (name !== 'over') /* この先に DASH の輪がある */ assert.ok(r.after < 6.1, `${name}：0.7 秒後には走りの速さへ戻る ${r.after}`); assert.equal(r.bad, 0, name + '：壁に入らない'); assert.equal(r.falls, 0);
      assert.ok(r.clips.includes('dodgeMove_leap' + kind[0].toUpperCase() + kind.slice(1)), name + ' の姿勢 ' + r.clips); assert.ok(r.took / 60 < .95, name + ' の秒数 ' + r.took / 60);
      console.log(name, kind, 'T', r.last.T, '出る速さ', r.exit.toFixed(2), '着いた所', r.end.join(','));
    }
    // 飛ぶ距離（12/24 その 4）：遠くから踏み切り、越えた先へ伸びる・跳び箱は壁の上で手がつく高さまで近づいてから、もう一度上がる・飛ぶ線は 1 コマで飛ばない
    for (const [name, front, past] of [['parapet', 2, 2.2], ['dive', 2, 2], ['flip', 1.6, 1.8]]) {
      const r = await page.evaluate(([s, press]) => { VAULT.start(s, { press, fast: true }); const ys = []; let plan = null, from = null; for (let i = 0; i < 150; i++) { VAULT.one(false); const p = skyFlowVault.pose(); if (p?.air) ys.push(p.low); if (!plan && skyFlowVault.active) plan = skyFlowVault.last; } const l = plan, d = Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z); return { front: l.edge, past: d - l.edge - (l.kind === 'over' ? l.depth : 0), T: l.T, ys, top: l.from.y + l.rise }; }, [spots[name], name === 'flip' ? .27 : .34]);
      assert.ok(r.front >= front, `${name}：踏み切り ${r.front} m 手前`); assert.ok(r.past >= past, `${name}：越えて ${r.past} m 先`); const peak = Math.max(...r.ys); assert.ok(peak > r.top + .3, `${name}：頂点 ${peak - r.top}`);
      assert.ok(Math.max(...r.ys.slice(1).map((y, i) => Math.abs(y - r.ys[i]))) < .75, name + '：高さが飛ばない');
      if (name === 'parapet') { const n = r.ys.length, at = Math.round((r.front + .2) / (r.front + r.past + .4) * n); assert.ok(r.ys[at] < r.top + .2 && peak > r.ys[at] + .2, `手をついてから伸びる ${r.ys[at]} → ${peak}`); }
      console.log(name, '手前', r.front.toFixed(2), 'm 先', r.past.toFixed(2), 'm 宙', r.T, '秒 頂点 段の上', (peak - r.top).toFixed(2), 'm');
    }
    // 余韻（12/24 その 3）：見た目は当たりの体より長く続く・回りが 1 コマで飛ばない・途中で跳べばすぐ次へ
    for (const [name, least] of [['parapet', .6], ['dive', .9], ['flip', .75]]) {
      const r = await page.evaluate(s => { VAULT.start(s, { press: .2, fast: true }); const a = []; for (let i = 0; i < 150; i++) { VAULT.one(false); const p = skyFlowVault.pose(); if (p) a.push(p.pitch); } const w = a.slice(1).map((x, i) => x - a[i]); return { sec: a.length / 60, jerk: Math.max(...w.slice(1).map((x, i) => Math.abs(x - w[i]))) * 60 }; }, spots[name]);
      assert.ok(r.sec >= least, `${name}：見えている秒 ${r.sec}`); assert.ok(r.jerk < 6, `${name}：回りの速さの飛び ${r.jerk}`);
      const cut = await page.evaluate(s => { const c = __game.P; VAULT.start(s, { press: .2, fast: true }); let land = -1, up = -1; for (let i = 0; i < 120; i++) { VAULT.one(false); const p = skyFlowVault.pose(); if (land < 0 && p && !p.air) land = i; if (land >= 0 && i === land + 10) c.jumpBuf = .15; if (land >= 0 && up < 0 && i > land + 10 && !c.onGround) up = i - land - 10; } return up; }, spots[name]);
      assert.ok(cut > 0 && cut <= 2, `${name}：余韻の途中のジャンプはすぐ効く ${cut}`);
    }
    const early = await go(page, spots.dive, { press: .55 }); assert.equal(early.dive + early.flip, 0, '早すぎる押しでは出ない ' + JSON.stringify(early)); assert.ok(early.end[1] > 9.9, '早い押しは今までどおり登れる');
    const none = await go(page, spots.parapet, { press: -1 }); assert.equal(none.over, 0, '押さなければ出ない'); assert.ok(none.end[2] < -2.8, '押さなくても今までどおり越える ' + none.end);
    // 追手：目の前にいる・かわしの合図が出ている
    const front = await page.evaluate(s => { VAULT.start(s, { press: -1, fast: true }); for (let i = 0; i < 38; i++) VAULT.one(false); const c = __game.P, F = skyFlowVault, free = F.look(), I = __skyInternals;
      const z = { pos: { x: c.pos.x + 1.2, y: c.pos.y, z: c.pos.z }, dead: false }; I.Jt.push(z); const blocked = F.look(); z.pos.x = c.pos.x - 1.2; const behind = F.look(); I.Jt.splice(I.Jt.indexOf(z), 1);
      const P = skyParry, d = Object.getOwnPropertyDescriptors(P); Object.defineProperty(P, 'cue', { configurable: true, get: () => ({ atkT: 1 }) }); Object.defineProperty(P, 'shown', { configurable: true, get: () => 'red' }); let real = true; Object.defineProperty(P, 'takes', { configurable: true, get: () => real }); const cue = F.look(); real = false; const lost = F.look();   // takes：今押せば、かわしになる（12/30。本物の追手で確かめるのは cue-yield-browser.cjs）
      for (const k of ['cue', 'shown', 'takes']) Object.defineProperty(P, k, d[k]); return { free: free.kind || free.why, blocked: blocked.why, behind: behind.kind || behind.why, cue: cue.why, lost: lost.kind || lost.why }; }, spots.dive);
    assert.deepEqual(front, { free: 'dive', blocked: 'front', behind: 'dive', cue: 'cue', lost: 'dive' }, 'かわしが先（かわしにならない押しは、乗り越えになる）・後ろの追手では止めない');
    // 噛まれないのは宙の間だけ：着いた後の前転は、ふつうの走り（state normal）
    const roll = await page.evaluate(s => { VAULT.start(s, { press: .2, fast: true }); let air = 0, ground = 0; for (let i = 0; i < 90; i++) { VAULT.one(false); const p = skyFlowVault.pose(); if (p) p.air ? air++ : (ground++, __game.P.state === 'normal' || (ground = -999)); } return { air, ground }; }, spots.dive);
    assert.ok(roll.air > 10 && roll.ground > 15, '宙と前転 ' + JSON.stringify(roll));
    const ui = await page.evaluate(() => ({ tips: skyTips.ORDER.slice(0, 4), names: skyTips.names.leap, usage: skyTipUsage.unused().includes('leap'), leaps: __game.stats.leaps, perf: skyPerfTrace.snapshot?.()?.leap || null }));
    assert.deepEqual(ui.tips, ['dodge', 'leap', 'gap', 'strike']); assert.ok(ui.names && ui.usage); assert.ok(ui.leaps > 0);
    const cost = await page.evaluate(s => { VAULT.start(s, { press: .2 }); let a = 0, n = 0, b = 0, m = 0; for (let i = 0; i < 90; i++) { const t = performance.now(); VAULT.one(false); const d = performance.now() - t; if (skyFlowVault.pose()) { a += d; n++; } else if (i > 10) { b += d; m++; } } return { leap: a / n, run: b / m }; }, spots.dive);
    console.log('1 コマの計算 技の間', cost.leap.toFixed(2), 'ms / 走り', cost.run.toFixed(2), 'ms');
    assert.deepEqual(errors.filter(noise), []); await close();
  }
  { // 入：寺（人だけつかめない縁では出ない）
    const { page, errors, close } = await open({ page: 'temple.html', port: 8898, difficulty: 'normal', query: '&paraglider=0&vault=1&gapAuto=0' });
    const r = await page.evaluate(() => { const F = skyFlowVault, N = __game.NAV.nodes; let plans = 0, over = 0, max = 0; for (let id = 0; id < N.length; id += 3) for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2, n = N[id], p = F.plan(F.world, { x: n.x, y: n.y, z: n.z }, { x: Math.sin(a), z: Math.cos(a) }, 6); if (p.why) continue; plans++; max = Math.max(max, p.y - n.y); } return { plans, max, grab: typeof window.skyNoGrab }; });
    assert.ok(r.plans > 40, '寺でも出る所がある ' + JSON.stringify(r)); assert.ok(r.max <= 3.25, '3.25 m より上へは上がらない ' + r.max); assert.equal(r.grab, 'function');
    assert.deepEqual(errors.filter(noise), []); await close();
  }
  console.log('PASS flow vault');
})().catch(e => { console.error(e); process.exit(1); });
