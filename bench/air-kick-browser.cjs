// 空中キック（12/08、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 25 章）を実ページで確かめる。
//   1 空中で押す（ゲージが満ちている・前 1.6 m の追手が構えて、合図が赤になってから＝噛みつきの 0.12 s 前。12/10 の 2 段の合図）→ 追手を蹴ってどかし、近くの乗れる物（床より 0.45 m 以上高い）へ着地。
//     着地点には追手の経路の点がある（追手も来られる＝安全地帯にしない）。大きいスロー（?dodgeSlow=1）。噛まれない。
//   2 ゲージは空になり、スキル欄の左の「かわし」のゲージが減って見える。
//   3 乗れる物の候補：足場の点の組（2.2〜3.3 m 離れて 0.6〜2.2 m 高い）を決め打ちの順で試し、乗れた点を書き出す（止まって撃つの測定用）。
//   node bench/air-kick-browser.cjs [--page=index.html] [--port=8874] [--tries=40] [--out=file.json]
const assert = require('node:assert/strict'), fs = require('node:fs');
const { open } = require('../tools/temple/harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const file = arg('page', 'index.html'), port = +arg('port', 8874), tries = +arg('tries', 40), out = arg('out', '');

(async () => {
  const { page, errors, close } = await open({ page: file, port, query: '&parry=1&campRush=0&returnRush=0&loopRush=0&dodgeSlow=1' + (file.startsWith('index') ? '&roofs=0' : ''), difficulty: 'normal' });
  try {
    await page.waitForFunction(() => window.skyAutoDodge && window.skyParry && window.skyDodgeShow && __skyInternals.Jt.some(z => !z.dead));
    const r = await page.evaluate(({ tries }) => {
      const g = __game, s = __skyInternals, c = g.P, A = skyAutoDodge, P = skyParry, S = skyDodgeShow, dt = 1 / 60, n = g.NAV.nodes;
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
      const Z = s.Jt.find(z => !z.dead); for (const z of s.Jt) if (z !== Z) z.dead = true;
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      // 組：a（跳ぶ所）→ b（乗れる物の上）。追手は a の、b と反対側 1.2 m（同じ床）。
      const pairs = [];
      for (let i = 0; i < n.length; i += 3) {
        const a = n[i];
        for (let j = 0; j < n.length; j += 2) {
          const b = n[j], dy = b.y - a.y; if (dy < .6 || dy > 2.2) continue;
          const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 2.2 || d > 3.3) continue;
          const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, zx = a.x - ux * 1.6, zz = a.z - uz * 1.6;
          if (!(g.nodeAt(zx, a.y + .1, zz) >= 0) || !s.oe(a.x, a.y + .05, a.z, .35, 2.8)) continue;
          pairs.push({ a, b, ux, uz, zx, zz }); break;
        }
      }
      // 決め打ちの順で間引く（同じ所ばかりにならないように）。
      const pick = []; for (let k = 0; k < tries && pairs.length; k++) pick.push(pairs[Math.floor((k * 0.618034 % 1) * pairs.length)]);
      // 判定に絵は要らないので、くり返しの間は描かない（描くと GitHub で 18〜21 分かかり、混んだ日に 30 分の制限で打ち切られた。12/28）
      const rr = g.debug.renderer, draw = rr.render, wipe = rr.clear; rr.render = rr.clear = () => {};
      const res = [];
      for (const q of pick) {
        for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup');
        A.reset(); P.reset(); P.cool = 3; S.reset?.(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel?.();
        const up0 = A.counts.airUp || 0, beats0 = S.stats.beats || 0;
        // 人は上へ跳んでいる途中（床 +0.8 m・上へ 3 m/s）。追手は前 1.6 m で構える（合図が出る）→ 0.15 s 後に押す。
        c.pos.set(q.a.x, q.a.y + .8, q.a.z); c.vel.set(0, 3, 0); c.state = 'normal'; c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.invuln = 0; c.life = 3; c.airT = .3;
        c.yaw = Math.atan2(q.ux, q.uz);   // 体の前（-sin yaw, -cos yaw）＝追手の方
        Z.pos.set(q.a.x - q.ux * 1.6, q.a.y, q.a.z - q.uz * 1.6); Z.vel.set(0, 0, 0);
        Object.assign(Z, { stun: 0, atkT: .3, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true });
        // 12/10（2 段の合図、設計書 27 章）：乗れる物へ着地するのは赤で押したとき＝噛みつきの 0.15 s 前から。0.12 s 前に押す
        // （構えの残り 0.3 s から始めて、跳んでから押すまでは前と同じ約 0.18 s。待つほど体が下がって着地の余地が減る）。
        for (let i = 0; i < 40 && !(Z.atkT <= .12); i++) g.frameOnce(dt);
        key('Space', 'keydown'); g.frameOnce(dt); key('Space', 'keyup');
        const kicked = !!A.flight?.airKick, big = S.big === 'act' || S.beat?.name === 'big', gaugeAfter = +P.gauge.toFixed(2);
        let landed = -1; for (let i = 0; i < 150; i++) { g.frameOnce(dt); if (!A.flying && c.onGround) { landed = i; break; } }
        const y = c.pos.y, node = g.nodeAt(c.pos.x, y + .1, c.pos.z);
        res.push({ from: [+q.a.x.toFixed(2), +q.a.y.toFixed(2), +q.a.z.toFixed(2)], kicked, big, gaugeAfter, landed, up: (A.counts.airUp || 0) - up0,
          dy: +(y - q.a.y).toFixed(2), at: [+c.pos.x.toFixed(2), +y.toFixed(2), +c.pos.z.toFixed(2)], node: node >= 0, life: c.life, stun: +Z.stun.toFixed(2), beats: (S.stats.beats || 0) - beats0, last: P.last });
      }
      rr.render = draw; rr.clear = wipe;
      // ゲージの表示（描画の 1 コマで塗る）。
      return { pairs: pairs.length, res };
    }, { tries });
    await page.waitForTimeout(300);
    const gauge = await page.evaluate(() => { const e = document.getElementById('autoDodgeGauge'); return e && { label: e.querySelector('.adg-label').textContent, fill: +getComputedStyle(e).getPropertyValue('--adg') || +e.style.getPropertyValue('--adg'), ready: e.classList.contains('adg-ready'), gauge: +skyParry.gauge.toFixed(2) }; });
    const kicked = r.res.filter(x => x.kicked), ups = kicked.filter(x => x.up > 0);
    console.log(`air-kick-browser ${file}: 組 ${r.pairs}、試した ${r.res.length}、蹴った ${kicked.length}、乗れる物へ ${ups.length}（高さ ${ups.map(x => x.dy).join(' ')} m）`);
    for (const x of r.res) console.log('  ' + JSON.stringify(x));
    assert.ok(kicked.length >= r.res.length * .35, '空中で押すと、半分ほどは蹴れる（150 か所で 47〜53%。40 か所の抜き取りなので下限は 35%）');
    for (const x of kicked) {
      assert.ok(x.landed >= 0 && x.life === 3, `噛まれずに着地 ${JSON.stringify(x)}`);
      assert.ok(x.node, `着地点に追手の経路の点がある（安全地帯にしない） ${JSON.stringify(x)}`);
      assert.ok(x.stun > 1, `相手はよろける ${JSON.stringify(x)}`);
      assert.ok(x.gaugeAfter > .95 && x.last === 'air', `赤で決めたらゲージは減らない（12/11、赤の待ちは 0。オレンジは空になる） ${JSON.stringify(x)}`);
      assert.ok(x.big || x.beats > 0, `スローが掛かる ${JSON.stringify(x)}`);
    }
    assert.ok(ups.length >= 3, `乗れる物へ着地する（${ups.length}）`);
    // 12/28：東の階段のそば（38, 2.53, 3）では、飛ぶ途中で段の角に触れて、狙った台ではなく階段の途中（36.2, 1.96, 4.2）に降りることがある（24 回中 6〜10 回。前の版も同じ）。噛まれず、経路の点もある床なので、1 回までは許す
    const short = ups.filter(x => x.dy <= .4); assert.ok(short.length <= 1, `乗れる物まで届かなかった ${JSON.stringify(short)}`);
    for (const x of ups) if (!short.includes(x)) assert.ok(x.dy < 4.1, `乗れる物の高さ ${JSON.stringify(x)}`);
    if (r.res.at(-1)?.kicked) assert.ok(gauge && gauge.label === 'かわし', `スキル欄の左のゲージ「かわし」がある ${JSON.stringify(gauge)}`);
    assert.deepEqual(errors.filter(e => !/favicon|Failed to load resource/.test(e)), [], 'ページのエラーなし');
    if (out) fs.writeFileSync(out, JSON.stringify(ups.map(x => x.at), null, 1));
    console.log('air-kick-browser: ok');
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
