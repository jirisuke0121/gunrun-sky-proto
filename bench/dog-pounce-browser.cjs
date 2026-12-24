// node bench/dog-pounce-browser.cjs [index|temple] — 犬の飛びつき（dog-pounce.js、docs/DOG_POUNCE_2026-12-15.md）を実ページで確かめる。
//   1) 開けた床：後ろ 4 m から走って来た犬が、1.1 m より遠くで構えに入って宙へ跳ぶ（頂点 0.5〜0.6 m）・構えから噛むまで今と同じ 19 コマ前後
//   2) 合図：構えの前に合図が出る・赤に変わるのは宙の頂点のコマ ±1・合図を出した犬と判定の犬が同じ
//   3) 跳ばない所：間の床の切れ目・0.4 m を超える段・壁・高さの差 0.8 m 超（地図から 16 か所を拾う）では、跳ばない
//   4) ?dogPounce=0 は今までどおり（1.1 m で構え・宙へ上がらない）
const assert = require('assert');
const { open } = require('../tools/temple/harness.cjs');
const map = process.argv[2] || 'index', port = +(process.env.SKY_TEST_PORT || 8874);

const setup = () => {
  { const r = __game.debug.renderer; r.__render = r.render; r.__clear = r.clear; r.render = () => {}; r.clear = () => {}; }   // 描くのは写真のコマだけ（速い）
  const g = __game, s = __skyInternals, c = g.P, dt = 1 / 60, P = window.skyParry;
  g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
  g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  window.skyAutoDodge && (window.skyAutoDodge.tryDodge = () => false);   // 噛まれる側だけを見る
  const Z = s.Jt.filter(z => !z.dead)[0]; for (const z of s.Jt) if (z !== Z) z.dead = true;
  Z.kind = null; Z.dog = false; window.skyZombieTypes.dressDog(Z); if (!Z.dogBody) throw Error('犬の体が付かない');
  const floorAt = (x, z, y, up = .3, down = .3) => { let b = null; for (const r of s.near(x - .05, z - .05, x + .05, z + .05)) {
    if (!r.solid || r.off || r.type === 'mono' || x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ) continue;
    if (r.maxY > y + up + .05 || r.maxY < y - down - .05) continue; if (b === null || r.maxY > b) b = r.maxY; } return b; };
  const place = (px, py, pz, zx, zy, zz) => {
    for (const z of s.Jt) if (z !== Z) z.dead = true;
    g.GAME.over = false; c.pos.set(px, py + .001, pz); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.invuln = 0; c.life = 99;
    P?.reset?.(); window.skyDodgeShow?.reset?.();
    Z.pos.set(zx, zy + .001, zz); Z.vel.set(0, 0, 0); Z.skyPounce = null;
    Object.assign(Z, { stun: 0, atkT: 0, atkCD: 0, act: null, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true, lost: false });
    c.yaw = Math.atan2(-(px - zx), -(pz - zz));
  };
  // 開けた床：4 m の円の中が全部床で、壁の無い経路の点
  const open = n => { for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; for (let d = .3; d <= 4.5; d += .25) {
    const x = n.x + Math.sin(a) * d, z = n.z + Math.cos(a) * d; if (floorAt(x, z, n.y) == null || !s.oe(x, n.y + .1, z, .35, 3.9)) return false; } } return true; };
  window.__dp = {
    rush() {
      const n = g.NAV.nodes.find(n => Math.abs(n.x) < 75 && Math.abs(n.z) < 45 && open(n)); if (!n) return { skip: 'no open floor' };
      place(n.x, n.y, n.z, n.x, n.y, n.z - 3.8);
      const rows = []; let redDist = null, t0 = -1, cueAt = -1, redAt = -1, start = null, apex = 0, apexF = -1, bite = -1, cueZ = null, life0 = c.life;
      for (let i = 0; i < 150; i++) {
        g.frameOnce(dt);
        if (cueAt < 0 && P?.cue) { cueAt = i; cueZ = P.wind?.z === Z || P.cue === true; }
        if (t0 < 0 && Z.atkT > 0) { t0 = i; start = Math.hypot(c.pos.x - Z.pos.x, c.pos.z - Z.pos.z); }
        const h = Z.dogBody.air || 0; if (h > apex) { apex = h; apexF = i; }
        if (t0 >= 0 && redAt < 0 && P?.tier === 'red') { redAt = i; const v = window.skyDogPounce?.vis?.(Z); redDist = +Math.hypot(Z.pos.x + (v?.dx || 0) - c.pos.x, Z.pos.z + (v?.dz || 0) - c.pos.z).toFixed(2); }   // 12/15 夜 2：赤の瞬間の見た目の犬（体の中心）と人の距離
        if (t0 >= 0 && bite < 0 && (c.life < life0 || !(Z.atkT > 0))) { bite = i; break; }
        if (t0 >= 0) rows.push(+h.toFixed(2));
      }
      return { start: start && +start.toFixed(2), frames: bite - t0, apex: +apex.toFixed(2), apexF: apexF - t0, redF: redAt - t0, redDist, cueBefore: t0 - cueAt, cueZ, bitten: c.life < life0, lifts: rows, stats: window.skyDogPounce?.stats };
    },
    // 地図から、犬と人の間で跳ばない理由のある組を拾う（犬は人から 1.8 m）
    pairs(want = 16) {
      const DP = window.skyDogPounce, out = [], seen = { floor: 0, wall: 0, rise: 0 }, cap = Math.ceil(want / 3) + 2;
      const nodes = g.NAV.nodes; let k = 0;
      for (let i = 0; i < nodes.length && out.length < want; i += 7) {
        const n = nodes[i]; if (floorAt(n.x, n.z, n.y) == null) continue;
        for (let a = 0; a < 8 && out.length < want; a++) {
          const ux = Math.sin(a * Math.PI / 4 + k), uz = Math.cos(a * Math.PI / 4 + k), zx = n.x + ux * 1.8, zz = n.z + uz * 1.8;
          const zy = floorAt(zx, zz, n.y, 1.2, 1.2); if (zy == null || !s.oe(zx, zy + .3, zz, .3, 1)) continue;
          const why = {}; if (DP.pathClear({ x: zx, y: zy, z: zz }, { x: n.x, y: n.y, z: n.z }, (x, z, y, up, down) => floorAt(x, z, y, up, down), s.oe, DP.POUNCE, why)) continue;
          if (seen[why.reason] >= cap) continue; seen[why.reason]++;
          out.push({ p: [n.x, n.y, n.z], z: [zx, zy, zz], why: why.reason });
        }
        k += .37;
      }
      return out;
    },
    refuse(pair) {
      const [px, py, pz] = pair.p, [zx, zy, zz] = pair.z; place(px, py, pz, zx, zy, zz);
      // 犬を人へ向けて走らせたまま 0.8 s：構えに入っても宙へは上がらない
      // 回り込んでから、間の空いた所で跳ぶのは正しい。見るのは「踏み切った瞬間に、犬と人の間が空いていたか」。
      let pounced = false, maxH = 0, wind = false, through = false, at = null;
      const DP = window.skyDogPounce;
      for (let i = 0; i < 48; i++) {
        const was = !!Z.skyPounce; g.frameOnce(dt);
        if (Z.skyPounce && !was) { pounced = true; const L = DP.stats.last; at = L;
          if (!DP.pathClear({ x: L.from[0], y: L.from[1], z: L.from[2] }, { x: L.to[0], y: L.to[1], z: L.to[2] }, (x, z, y, up, down) => floorAt(x, z, y, up, down), s.oe, DP.POUNCE)) through = true; }
        if (Z.atkT > 0) wind = true; maxH = Math.max(maxH, Z.dogBody.air || 0); if (c.life < 99) break;
      }
      const moved = at ? +Math.hypot(at.from[0] - zx, at.from[2] - zz).toFixed(2) : null;
      return { why: pair.why, pounced, through, wind, maxH: +maxH.toFixed(2), moved };
    },
  };
};

(async () => {
  const runOne = async (query) => {
    const { page, errors, close } = await open({ page: map + '.html', query: '&parry=1&campRush=0&returnRush=0&loopRush=0&shakeMoment=0' + (map === 'index' ? '&roofs=0' : '') + query, port, difficulty: 'normal' });
    try {
      await page.waitForFunction(() => window.skyDogModel?.ready?.() && window.skyDogPounce, null, { timeout: 120000 });
      await page.evaluate(setup);
      const rush = await page.evaluate(() => window.__dp.rush());
      let refuse = [];
      if (!query) { const pairs = await page.evaluate(() => window.__dp.pairs(16)); for (const p of pairs) refuse.push(await page.evaluate(x => window.__dp.refuse(x), p)); }
      return { rush, refuse, errors };
    } finally { await close(); }
  };
  const on = await runOne('');
  console.log(map, '飛びつき', JSON.stringify({ ...on.rush, lifts: on.rush.lifts?.join(' '), stats: undefined }));
  assert.ok(!on.rush.skip, on.rush.skip);
  assert.ok(on.rush.start > 1.2 && on.rush.start < 2.25, `構えに入った距離 ${on.rush.start}`);
  assert.ok(on.rush.apex >= .58 && on.rush.apex <= .66, `頂点 ${on.rush.apex}`);
  assert.ok(on.rush.frames >= 17 && on.rush.frames <= 21, `構えから噛むまで ${on.rush.frames} コマ`);
  assert.ok(on.rush.bitten, '押さなければ噛まれる');
  assert.ok(on.rush.cueBefore >= 1, `合図が構えより前に出る（${on.rush.cueBefore} コマ前）`);
  // 12/16（設計書 6.9）：オレンジの間は床で溜め、赤になった瞬間に踏み切る＝頂点は赤の後
  assert.ok(on.rush.apexF > on.rush.redF && on.rush.lifts[Math.max(0, on.rush.redF - 2)] < .05, `赤で踏み切る（赤 ${on.rush.redF}・頂点 ${on.rush.apexF}）`);
  // 12/15 夜 2（設計書 6.8）：赤の瞬間、見た目の犬はまだ人の 0.85 m 以上手前の宙（口が届く前に迎え撃てる）。噛む瞬間の高さは 0.3 m 以上（胸へ飛びつく）
  assert.ok(on.rush.redDist >= .85, `赤の瞬間の犬と人の距離 ${on.rush.redDist}`);
  assert.ok(on.rush.lifts.at(-1) >= .3, `噛む瞬間の宙の高さ ${on.rush.lifts.at(-1)}`);
  const kinds = {}; for (const r of on.refuse) kinds[r.why] = (kinds[r.why] || 0) + 1;
  const bad = on.refuse.filter(r => r.through || (!r.pounced && r.maxH > .01)), around = on.refuse.filter(r => r.pounced && !r.through);
  console.log(map, '跳ばない所', on.refuse.length, 'か所', JSON.stringify(kinds), '間をまたいで跳んだ', bad.length, bad.length ? JSON.stringify(bad) : '',
    '／回り込んでから跳んだ', around.length, around.length ? JSON.stringify(around.map(r => ({ why: r.why, moved: r.moved }))) : '');
  assert.ok(on.refuse.length >= 12, `跳ばない組が ${on.refuse.length} か所しか拾えない`);
  assert.strictEqual(bad.length, 0);
  const off = await runOne('&dogPounce=0');
  console.log(map, '?dogPounce=0', JSON.stringify({ ...off.rush, lifts: undefined, stats: undefined }));
  assert.ok(off.rush.start <= 1.15, `前は 1.1 m で構え（${off.rush.start}）`);
  assert.ok(off.rush.apex === 0, '前は宙へ上がらない');
  const errs = [...on.errors, ...off.errors].filter(e => !/Failed to load resource|net::ERR/.test(e));
  assert.deepStrictEqual(errs, []);
  console.log('dog-pounce-browser ok', map);
})().catch(e => { console.error(e); process.exit(1); });
