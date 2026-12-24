// node bench/dog-step-browser.cjs [index|temple] — 赤で宙の犬の背中を踏んで前宙（docs/DOG_POUNCE_2026-12-15.md 1.4、auto-dodge.js の redStepPlan の mode）。
// 地図から「犬の側の近い物（near）」「犬の向こうの遠い物（far）」「物が無く犬の向こうに床（floor）」の場面を 6 つずつ拾い、
// 犬を 1.9 m 先から走らせて飛びつかせ、合図が赤になったコマで床でジャンプを押す。
//   ・背中を踏む技（dogStep）が出る（near・far は物の上へ、floor は同じ高さの床へ）・縁から落ちない・噛まれない
//   ・押して 6 コマ以内に宙の犬に足が当たる・そのとき犬の鼻先は人の体（0.25 m）に届いていない（12/15 夜 2）・そのあと犬が床へ落ちる（0.5 s 以内）
//   ・?dogStep=0 では出ない
const assert = require('assert');
const { open } = require('../tools/temple/harness.cjs');
const map = process.argv[2] || 'index', port = +(process.env.SKY_TEST_PORT || 8878), per = +(process.env.PER || 6);

const setup = async per => {
  { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; }
  const g = __game, s = __skyInternals, c = g.P, dt = 1 / 60, P = window.skyParry, A = window.skyAutoDodge;
  const src = [...document.querySelectorAll('script[type=module]')].map(x => x.src).find(u => /auto-dodge\.js/.test(u));
  const M = await import(src), DP = window.skyDogPounce;
  g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
  g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const Z = s.Jt.filter(z => !z.dead)[0]; for (const z of s.Jt) if (z !== Z) z.dead = true;
  Z.kind = null; Z.dog = false; window.skyZombieTypes.dressDog(Z); if (!Z.dogBody) throw Error('犬の体が付かない');
  const floorAt = (x, z, y, up = M.AUTO_DODGE.stepUp, down = M.AUTO_DODGE.stepDown) => { let b = null; for (const r of s.near(x - .1, z - .1, x + .1, z + .1)) {
    if (!r.solid || r.off || r.type === 'mono' || x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ) continue;
    if (r.maxY > y + up + .05 || r.maxY < y - down - .05) continue; if (b === null || r.maxY > b) b = r.maxY; } return b; };
  const nodeOk = (x, y, z) => g.nodeAt(x, y + .1, z) >= 0;
  // 場面を拾う：人の点 × 8 方向、犬は 1.9 m 先（間の床が続き、飛びつける所）
  const scenes = { near: [], far: [], floor: [] }, n = g.NAV.nodes;
  for (let i = 0; i < n.length && (scenes.near.length < per || scenes.far.length < per || scenes.floor.length < per); i += 3) {
    const a = n[i]; if (!s.oe(a.x, a.y + .05, a.z, .35, 2.4)) continue;
    for (let k = 0; k < 8; k++) {
      const ang = k * Math.PI / 4 + (i % 5) * .13, ux = Math.sin(ang), uz = Math.cos(ang), zx = a.x + ux * 1.9, zz = a.z + uz * 1.9;
      const zy = floorAt(zx, zz, a.y, .1, .1); if (zy == null || !DP.pathClear({ x: zx, y: zy, z: zz }, a, (x, z, y, up, dn) => floorAt(x, z, y, up, dn), s.oe, DP.POUNCE)) continue;
      const fake = { pos: { x: a.x + ux * 1.1, y: a.y, z: a.z + uz * 1.1 }, r: .3, h: .9, dog: true, skyPounce: { h: .4 }, dogBody: { air: .4 } }, P0 = { x: a.x, y: a.y, z: a.z };
      const kick = M.groundKickPlan(P0, fake, [fake], s.oe, floorAt, nodeOk, undefined, null).filter(o => o.cand.terrain);
      const nr = M.redStepPlan(P0, fake, [fake], s.oe, floorAt, nodeOk, undefined, null, 'near');
      const far = M.redStepPlan(P0, fake, [fake], s.oe, floorAt, nodeOk, undefined, null, 'far');
      const fl = M.redStepPlan(P0, fake, [fake], s.oe, floorAt, nodeOk, undefined, null, 'floor');
      const far1 = !kick.length && !nr.length && M.groundKickPlan(P0, fake, [fake], s.oe, floorAt, nodeOk, undefined, null, true).length === 0;
      const sc = { x: a.x, y: a.y, z: a.z, ux, uz };
      const apart = list => !list.some(o => Math.hypot(o.x - a.x, o.z - a.z) < 6);
      if (nr.length && !kick.length && scenes.near.length < per && apart(scenes.near)) { scenes.near.push(sc); break; }
      if (!kick.length && !nr.length && far.length && far1 && scenes.far.length < per && apart(scenes.far)) { scenes.far.push(sc); break; }
      if (!kick.length && !nr.length && !far.length && fl.length && scenes.floor.length < per && apart(scenes.floor)) { scenes.floor.push(sc); break; }
    }
  }
  window.__ds = {
    scenes: () => Object.fromEntries(Object.entries(scenes).map(([k, v]) => [k, v.length])),
    run(kind, idx) {
      const sc = scenes[kind][idx]; if (!sc) return null;
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup');
      for (const z of s.Jt) if (z !== Z) z.dead = true;
      g.GAME.over = false; c.pos.set(sc.x, sc.y + .001, sc.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.invuln = 0; c.life = 99; c.jumpBuf = 0;
      c.yaw = Math.atan2(-sc.ux, -sc.uz);   // 犬の方を向く
      P.reset(); A.reset?.(); window.skyZombieVault?.cancel(); window.skyDodgeShow?.reset?.(); window.skyBite?.reset?.();
      Z.pos.set(sc.x + sc.ux * 1.9, sc.y + .001, sc.z + sc.uz * 1.9); Z.vel.set(-sc.ux * 7, 0, -sc.uz * 7); Z.skyPounce = null;
      Object.assign(Z, { stun: 0, atkT: 0, atkCD: 0, act: null, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true, lost: false });
      for (let i = 0; i < 2; i++) g.playerStep(0);
      const k0 = JSON.stringify(A.counts?.dogStep || {}), base = sc.y, life0 = c.life;
      let pressed = -1, pounced = false, touch = null, slam = -1, touchF = -1, end = null, minY = c.pos.y, maxY = c.pos.y, airAtPress = null, dogAtPress = null, kick = null;
      for (let i = 0; i < 150; i++) {
        if (Z.skyPounce) pounced = true;
        if (pressed < 0 && P.tier === 'red') { key('Space', 'keydown'); pressed = i; airAtPress = +(Z.dogBody.air || 0).toFixed(2); dogAtPress = { x: Z.pos.x, z: Z.pos.z, h: Z.dogBody.air || 0 }; }
        if (pressed >= 0 && i === pressed + 2) key('Space', 'keyup');
        const carrying = !!Z.skyPounce?.carry;
        g.frameOnce(dt);
        // 12/15 夜 2（設計書 6.8）：足が当たったコマ（犬が近づき続けるのをやめて叩き落とされる）の、犬の鼻先と人の距離・犬の宙の高さ
        if (carrying && !Z.skyPounce?.carry && !kick) { Z.m.root.updateMatrixWorld(true); const hw = new (c.pos.constructor)(); Z.dogBody.bones.head.getWorldPosition(hw);
          const fx = -Math.sin(Z.yaw), fz = -Math.cos(Z.yaw), nx = hw.x + fx * .21, nz = hw.z + fz * .21;
          kick = { f: i - pressed, nose: +Math.hypot(nx - c.pos.x, nz - c.pos.z).toFixed(2), air: +(Z.dogBody.air || 0).toFixed(2), ahead: +Math.hypot(Z.pos.x - c.pos.x, Z.pos.z - c.pos.z).toFixed(2) }; touchF = i; }
        minY = Math.min(minY, c.pos.y); maxY = Math.max(maxY, c.pos.y);
        if (touchF >= 0 && slam < 0 && (Z.dogBody.air || 0) < .02) slam = i - touchF;
        if (pressed >= 0 && i > pressed + 8 && !A.flying && c.onGround && !end) end = { x: c.pos.x, y: c.pos.y, z: c.pos.z, i };
        if (end && i > end.i + 10) break;
      }
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup');
      const d1 = A.counts?.dogStep || {}, d0 = JSON.parse(k0); let mode = null; for (const k in d1) if ((d1[k] || 0) > (d0[k] || 0)) mode = k;
      const e = end || c.pos;
      return { kind, idx, pounced, pressed: pressed >= 0, airAtPress, mode, kindUsed: JSON.parse(document.body.dataset.skyAutoDodge || '{}').kind, up: +(e.y - base).toFixed(2), fell: base - minY > .3,
        touch: kick, slam, bitten: c.life < life0, choice: (ch => ch && { tier: ch.tier, up: ch.upRespite, flat: ch.flatRespite })(A.lastChoice) };
    },
  };
};

(async () => {
  const one = async query => {
    const { page, errors, close } = await open({ page: map + '.html', query: '&campRush=0&returnRush=0&loopRush=0&shakeMoment=0&dodgeSlow=0' + (map === 'index' ? '&roofs=0' : '') + query, port, difficulty: 'normal' });
    try {
      await page.waitForFunction(() => window.skyDogModel?.ready?.() && window.skyDogPounce && window.skyAutoDodge && window.skyParry, null, { timeout: 180000 });
      await page.evaluate(setup, per);
      const n = await page.evaluate(() => window.__ds.scenes()), rows = [];
      for (const kind of ['near', 'far', 'floor']) for (let i = 0; i < n[kind]; i++) rows.push(await page.evaluate(a => window.__ds.run(...a), [kind, i]));
      return { n, rows: rows.filter(Boolean), errors };
    } finally { await close(); }
  };
  const on = await one('');
  console.log(map, '場面', JSON.stringify(on.n));
  for (const r of on.rows) console.log(JSON.stringify(r));
  const by = k => on.rows.filter(r => r.kind === k), ok = (r, k) => r.mode === k;
  for (const k of ['near', 'far', 'floor']) console.log(map, k, '背中を踏んだ', by(k).filter(r => ok(r, k)).length, '/', by(k).length);
  const stepped = on.rows.filter(r => r.mode);
  assert.ok(on.rows.length >= 9, '場面が足りない');
  // 背中を踏むかは赤の順（① 追手と反対へ蹴る が先）と余裕で決まるので、出る割合は場面で揺れる（手元 9〜11/18・CI 8〜10/18）。出た回の中身を下で見る
  assert.ok(stepped.length >= on.rows.length / 3, `背中を踏む技が ${stepped.length}/${on.rows.length}`);
  for (const r of stepped) {
    assert.ok(!r.fell && !r.bitten, `落ちた・噛まれた ${JSON.stringify(r)}`);
    if (r.mode !== 'floor') assert.ok(r.up >= .4, `物の上へ着いていない ${JSON.stringify(r)}`); else assert.ok(Math.abs(r.up) < .35, `床の高さが違う ${JSON.stringify(r)}`);
    // 12/15 夜 2（設計書 6.8。本人「噛みつかれてから前宙キックしててタイミング合ってない」）：押して 6 コマ（0.1 s）以内に、宙の犬に足が当たる。
    // そのとき犬の鼻先はまだ人の体（0.25 m）に届いていない・犬は宙にいる。
    assert.ok(r.touch, `足が当たらない ${JSON.stringify(r)}`);
    assert.ok(r.touch.f <= 6, `押してから足が当たるまで ${r.touch.f} コマ`);
    assert.ok(r.touch.nose >= .25 && r.touch.air > .15, `足が当たったとき、口が人に届いている・犬が床にいる ${JSON.stringify(r.touch)}`);
    assert.ok(r.slam >= 0 && r.slam <= 30, `踏まれた犬が床へ落ちない（${r.slam} コマ）`);
  }
  const off = await one('&dogStep=0');
  console.log(map, '?dogStep=0 背中を踏んだ', off.rows.filter(r => r.mode).length, '/', off.rows.length);
  assert.strictEqual(off.rows.filter(r => r.mode).length, 0);
  const errs = [...on.errors, ...off.errors].filter(e => !/Failed to load resource|net::ERR/.test(e));
  assert.deepStrictEqual(errs, []);
  console.log('dog-step-browser ok', map);
})().catch(e => { console.error(e); process.exit(1); });
