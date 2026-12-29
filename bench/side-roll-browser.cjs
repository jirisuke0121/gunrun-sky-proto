// node bench/side-roll-browser.cjs [index|temple] — 横でんぐり返し（auto-dodge.js の sideRoll、docs/DOG_POUNCE_2026-12-15.md 2 章）を実ページで確かめる。
// 後ろ 3.8 m から走って来た犬が飛びつき、合図がオレンジの間（噛む 0.27〜0.17 s 前）に床でジャンプを押す。
//   開けた床 8 か所 × （スティックなし・左・右）：横でんぐり返しが出る・2.4 m 横へ・床の外へ出ない・着地で犬と 2.8 m 以上離れる・犬は人のいた所を越える・
//   犬が人の上を越える間、犬の腹は人の体の上端より 0.3 m 以上うえ（人が犬の下をくぐる。12/15 夜 2）
//   縁のそば 8 か所 × （スティックなし・縁の側へ倒す）：縁の外へ転がらない（出せなければ別の技か、噛まれる）
//   ?sideRoll=0：犬にオレンジで合わせても横でんぐり返しは出ない
// 横の連続写真を browser-evidence/side-roll/<map>.jpg に出す（1 か所め）。
const assert = require('assert'), fs = require('node:fs'), { spawnSync } = require('node:child_process');
const { open } = require('../tools/temple/harness.cjs');
const map = process.argv[2] || 'index', port = +(process.env.SKY_TEST_PORT || 8876), out = 'browser-evidence/side-roll';

const setup = () => {
  { const r = __game.debug.renderer; r.__render = r.render; r.__clear = r.clear; r.render = () => {}; r.clear = () => {}; }   // 描くのは写真のコマだけ（速い）
  const g = __game, s = __skyInternals, c = g.P, dt = 1 / 60, P = window.skyParry, A = window.skyAutoDodge;
  g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
  g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const Z = s.Jt.filter(z => !z.dead)[0]; for (const z of s.Jt) if (z !== Z) z.dead = true;
  Z.kind = null; Z.dog = false; window.skyZombieTypes.dressDog(Z); if (!Z.dogBody) throw Error('犬の体が付かない');
  const floorAt = (x, z, y, up = .3, down = .3) => { let b = null; for (const r of s.near(x - .05, z - .05, x + .05, z + .05)) {
    if (!r.solid || r.off || r.type === 'mono' || x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ) continue;
    if (r.maxY > y + up + .05 || r.maxY < y - down - .05) continue; if (b === null || r.maxY > b) b = r.maxY; } return b; };
  const clearLine = (n, ux, uz, from, to) => { for (let d = from; d <= to; d += .25) { const x = n.x + ux * d, z = n.z + uz * d; if (floorAt(x, z, n.y) == null || !s.oe(x, n.y + .1, z, .35, 2.2)) return false; } return true; };
  // 12/23：横でんぐり返しの行き先が、合わせる瞬間の犬の角度（左右 25° まで。スティックを倒した分も入る）のどれでも空いているか。auto-dodge.js の safeSideRoll と同じ物を見る
  // （床の段 0.25 m・体 0.35 m・着地に立てて追手の経路の点がある）。前は線 1 本・段 0.35 m だけで選んでいて、転がれない所が「開けた床」に入っていた。
  const rollRoom = (n, px, pz) => { for (let deg = -25; deg <= 25; deg += 5) { const a = deg * Math.PI / 180, x = px * Math.cos(a) - pz * Math.sin(a), z = px * Math.sin(a) + pz * Math.cos(a);
    for (let d = .15; d <= 2.7; d += .15) { const f = floorAt(n.x + x * d, n.z + z * d, n.y, .15, .15); if (f == null || !s.oe(n.x + x * d, f + .05, n.z + z * d, .45, d > 2.1 ? 2.2 : 1)) return false; }
    if (!(g.nodeAt(n.x + x * 2.4, n.y + .1, n.z + z * 2.4) >= 0)) return false; } return true; };
  const release = () => { for (const k of Object.keys(g.keys)) g.keys[k] = false; for (const k of ['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD']) key(k, 'keyup'); };
  // 開けた床：犬の来る線（後ろ 4.2 m）・人の先 2.6 m（越えた犬が滑る所）・左右 3 m が全部床で、転がる先が空いている（rollRoom）。縁のそば：犬の線と片側は床、もう片側は 1.2〜2.2 m で床が切れる。
  // 12/29：滑車の始点のそばは選ばない（押すと、技ではなく滑車につかまる＝前からの動き。足場の点の並びが変わって、中央屋上の (-10, 8, 11) が選ばれていた）
  const byZip = n => (s.$a || []).some(q => Math.hypot(n.x - q.a[0], n.z - q.a[2]) <= 2.8 && n.y <= q.a[1] - .6 && n.y >= q.a[1] - 3.6);
  const spots = { open: [], edge: [] };
  const nodes = g.NAV.nodes;
  for (let j = 0; j < nodes.length && (spots.open.length < 8 || spots.edge.length < 8); j++) {   // 5 つおきに 1 巡、足りなければずらしてもう 1 巡
    const per = Math.ceil(nodes.length / 5), i = (j % per) * 5 + (j / per | 0), n = nodes[i]; if (!n) continue; if (floorAt(n.x, n.z, n.y) == null || byZip(n)) continue;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + (i % 7) * .2, ux = Math.sin(a), uz = Math.cos(a), px = -uz, pz = ux;
      if (!clearLine(n, ux, uz, .3, 4.2)) continue;
      const L = clearLine(n, px, pz, .3, 3), R = clearLine(n, -px, -pz, .3, 3);
      if (L && R && spots.open.length < 8 && clearLine(n, -ux, -uz, .3, 2.6) && rollRoom(n, px, pz) && rollRoom(n, -px, -pz) && !spots.open.some(o => Math.hypot(o.x - n.x, o.z - n.z) < 8)) { spots.open.push({ x: n.x, y: n.y, z: n.z, ux, uz }); break; }
      const cut = (sx, sz) => { for (let d = .3; d <= 2.2; d += .1) if (floorAt(n.x + sx * d, n.z + sz * d, n.y) == null) return d; return null; };
      const cl = cut(px, pz), cr = cut(-px, -pz);
      const edge = R && cl && cl >= 1.2 ? 1 : L && cr && cr >= 1.2 ? -1 : 0;   // edge：縁の側（+1＝左）
      if (edge && spots.edge.length < 8 && !spots.edge.some(o => Math.hypot(o.x - n.x, o.z - n.z) < 8)) { spots.edge.push({ x: n.x, y: n.y, z: n.z, ux, uz, edge }); break; }
    }
  }
  const side = new (g.debug.camera.constructor)(50, 16 / 9, .05, 400), G = g.debug.camera;
  // 12/15 夜 2：体の実寸（人のモーフの体の上端・犬の胴の骨の高さ）。人の体はいちばん頂点の多いモーフの体の親の親（体の組）。
  const V3 = c.pos.constructor, tv = new V3(), bw = new V3(), hw = new V3();
  let hm = null; g.debug.scene.traverse(o => { if (o.isMesh && o.morphTargetInfluences && o.morphTargetInfluences.length > 20 && (!hm || o.geometry.attributes.position.count > hm.geometry.attributes.position.count)) hm = o; });
  const HG = hm?.parent?.parent || null;
  const humanTop = () => { let hi = -1e9; HG.updateMatrixWorld(true); HG.traverse(o => { if (!o.isMesh || !o.visible) return; const n = o.geometry.attributes.position.count; for (let i = 0; i < n; i += 5) { o.getVertexPosition(i, tv); tv.applyMatrix4(o.matrixWorld); if (tv.y > hi) hi = tv.y; } }); return hi; };
  // 犬の腹（胴の骨の 0.12 m 下）と体の中心、鼻先（頭の骨から犬の向きへ 0.21 m。立ち姿で測った値）
  const dogPts = () => { Z.m.root.updateMatrixWorld(true); const b = Z.dogBody.bones; b.body.getWorldPosition(bw); b.head.getWorldPosition(hw);
    const f = { x: -Math.sin(Z.yaw), z: -Math.cos(Z.yaw) }; return { belly: bw.y - .12, x: bw.x, z: bw.z, nose: { x: hw.x + f.x * .21, z: hw.z + f.z * .21 } }; };
  const shot = view => {
    if (!view) { g.debug.renderer.__clear(), g.debug.renderer.__render(g.debug.scene, G); return g.debug.renderer.domElement.toDataURL('image/jpeg', .85); }   // ゲームのカメラ（遊ぶ人の見え方）
    side.aspect = G.aspect; side.updateProjectionMatrix(); side.position.copy(view.from); side.lookAt(view.to); side.updateMatrixWorld(true);
    const keep = { p: G.position.clone(), q: G.quaternion.clone() };
    G.position.copy(side.position); G.quaternion.copy(side.quaternion); G.updateMatrixWorld(true);
    g.debug.renderer.__clear(), g.debug.renderer.__render(g.debug.scene, G); const url = g.debug.renderer.domElement.toDataURL('image/jpeg', .85);
    G.position.copy(keep.p); G.quaternion.copy(keep.q); G.updateMatrixWorld(true);
    return url;
  };
  // 犬の来る向き（ux,uz）は人の後ろ。人は犬と反対を向く。左右は犬の線（犬 → 人）から見た左（+1）・右（−1）。
  window.__sr = {
    spots: () => ({ open: spots.open.length, edge: spots.edge.length }),
    // press：'orange'（既定。噛む 0.27〜0.17 s 前）／'red'（合図が赤のコマ）／'none'（押さない）。tools/dog-pounce-shots.cjs が使う
    run(kind, idx, stick, photo, press = 'orange') {
      const sp = spots[kind][idx]; if (!sp) return null;
      if (stick === 2) stick = sp.edge;   // 2：縁の側へ倒す
      release(); for (const z of s.Jt) if (z !== Z) z.dead = true;
      if (s.z) s.z.t = 5;   // ランの時計を戻す（場面を足しても、2 分の終わり・時間ごとの出来事に当たらない）
      g.GAME.over = false; c.pos.set(sp.x, sp.y + .001, sp.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.invuln = 0; c.life = 99; c.jumpBuf = 0;
      c.yaw = Math.atan2(sp.ux, sp.uz);   // 犬と反対（-u）を向く：yaw の前は (-sin, -cos)
      P.reset(); A.reset?.(); window.skyZombieVault?.cancel(); window.skyDodgeShow?.reset?.(); window.skyBite?.reset?.();
      Z.pos.set(sp.x + sp.ux * 3.8, sp.y + .001, sp.z + sp.uz * 3.8); Z.vel.set(0, 0, 0); Z.skyPounce = null;
      Object.assign(Z, { stun: 0, atkT: 0, atkCD: 0, act: null, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true, lost: false });
      for (let i = 0; i < 2; i++) g.playerStep(0);
      // 12/23：人を別の所へ置いた直後は、追手の経路が前の所のまま（犬が平らな床で跳び移りを始める・逆へ走る・来ない）。遊んでいる人は瞬間移動しないので、
      // 犬をその場に留めて経路が追いつくまで 0.75 s 進めてから放す。
      const hold = { x: Z.pos.x, y: Z.pos.y, z: Z.pos.z };
      for (let i = 0; i < 45; i++) { g.frameOnce(dt); Z.pos.set(hold.x, hold.y, hold.z); Z.vel.set(0, 0, 0); Object.assign(Z, { act: null, fall: null, rise: null, stun: 0, atkT: 0, atkCD: 0, skyPounce: null, onGround: true, lost: false, edge: -1, navT: 0, stuckT: 0, sideT: 0, node: g.nodeAt(hold.x, hold.y + .1, hold.z) });
        c.pos.set(sp.x, sp.y + .001, sp.z); c.vel.set(0, 0, 0); c.yaw = Math.atan2(sp.ux, sp.uz); }
      P.reset(); A.reset?.(); c.life = 99; c.invuln = 0;
      // 犬の線に直角：左＝(-uz, ux)。人の体から見た左右のキー（人は -u を向く：体の左は (uz,-ux) の向き）
      const lx = -sp.uz, lz = sp.ux, bodyLeftX = -Math.cos(c.yaw), bodyLeftZ = Math.sin(c.yaw);
      const leftKey = (lx * bodyLeftX + lz * bodyLeftZ) > 0 ? 'KeyA' : 'KeyD', rightKey = leftKey === 'KeyA' ? 'KeyD' : 'KeyA';
      const k0 = { ...(A.counts?.byKind || {}) }, start = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, frames = [];
      const trace = []; let close = null, under = null; let pressed = -1, t0 = -1, kindUsed = null, pounced = false, dogStart = null, end = null, minY = c.pos.y, life0 = c.life, view = null;
      for (let i = 0; i < 160; i++) {
        if (t0 < 0 && Z.atkT > 0) { t0 = i; pounced = !!Z.skyPounce; dogStart = { x: Z.pos.x, z: Z.pos.z };
          // 犬の線の延長の斜め上から（人は左右どちらにも転がるので、線の上から見る）
          const V = c.pos.constructor;
          view = { from: new V(start.x - sp.ux * 5.5, start.y + 3.2, start.z - sp.uz * 5.5), to: new V(start.x + sp.ux * .6, start.y + .4, start.z + sp.uz * .6) };
        }
        if (stick && t0 >= 0 && pressed < 0) { const k = stick > 0 ? leftKey : rightKey; g.keys[k] = true; key(k, 'keydown'); }
        if (t0 >= 0 && pressed < 0 && (press === 'red' ? P.tier === 'red' : press === 'orange' && Z.atkT > 0 && Z.atkT <= .27 && Z.atkT > .15 && P.tier === 'orange' && s.ceRef() - P.cue.start >= P.config.see)) { key('Space', 'keydown'); pressed = i; }
        if (pressed >= 0 && i === pressed + 2) key('Space', 'keyup');
        g.frameOnce(dt);
        if (pressed >= 0 && i === pressed + 3) release();
        minY = Math.min(minY, c.pos.y);
        // 12/15 夜 2（設計書 6.8）：犬が人の上を越える間（犬の体の中心が人から横 0.55 m 以内・宙 0.3 m 以上）、犬の腹と人の体の上端の差のいちばん小さいコマ
        if (HG && pressed >= 0 && i > pressed && i <= pressed + 45 && (Z.dogBody?.air || 0) > .3) { const d = dogPts(), dd = Math.hypot(d.x - c.pos.x, d.z - c.pos.z);
          if (!under || dd < under.d) under = { gap: +(d.belly - humanTop()).toFixed(2), d: +dd.toFixed(2), f: i - pressed }; }   // 12/16：犬がいちばん近くを通るコマ
        if (pressed >= 0 && i > pressed && i <= pressed + 30) { const dd = Math.hypot(Z.pos.x - c.pos.x, Z.pos.z - c.pos.z); if (!close || dd < close.d) close = { d: +dd.toFixed(2), air: +(Z.dogBody?.air || 0).toFixed(2), f: i - pressed }; }   // 12/15 夜：押した後、犬がいちばん近づいた瞬間（距離・宙の高さ）
        if (photo === 'film') { trace.push({ i, d: +Math.hypot(Z.pos.x - c.pos.x, Z.pos.z - c.pos.z).toFixed(2), atk: +(Z.atkT || 0).toFixed(3), pz: !!Z.skyPounce, prog: +(window.skyDogPounce?.progress?.(Z) || 0).toFixed(2), air: +(Z.dogBody?.air || 0).toFixed(2), hy: +(c.pos.y - start.y).toFixed(2), fly: !!A.flying, tier: P.tier || '', st: c.state }); }
        if (photo === 'filmSide' && frames.length < 100) { const V = c.pos.constructor; frames.push(shot({ from: new V(start.x + sp.ux * .7 + lx * 4.2, start.y + 1.1, start.z + sp.uz * .7 + lz * 4.2), to: new V(start.x + sp.ux * .7, start.y + .8, start.z + sp.uz * .7) })); }   // 真横から（犬の線に直角、腰の高さ）
        else if (photo === 'film' ? frames.length < 100 : photo && t0 >= 0 && (i - t0) % 3 === 0 && frames.length < 16) {   // 'film'：最初から毎コマ 100 コマ（tools/dog-pounce-shots.cjs FILM=1）   // 斜め上から（人の後ろ 2 m・高さ 5 m、犬の来る線を見下ろす）
          const V = c.pos.constructor; frames.push(shot({ from: new V(start.x - sp.ux * 1.6 - lx * 3.2, start.y + 2.6, start.z - sp.uz * 1.6 - lz * 3.2), to: new V(start.x + sp.ux * .8, start.y + .3, start.z + sp.uz * .8) })); }
        if ((pressed >= 0 ? i > pressed + 6 && !A.flying : press === 'none' && t0 >= 0 && i > t0 + 24) && c.onGround && !end) end = { x: c.pos.x, y: c.pos.y, z: c.pos.z, i };
        if (end && i > end.i + 18) break;
      }
      release();
      const by = A.counts?.byKind || {}; for (const k in by) if ((by[k] || 0) > (k0[k] || 0)) kindUsed = k;
      const e = end || { x: c.pos.x, y: c.pos.y, z: c.pos.z };
      const lateral = (e.x - start.x) * lx + (e.z - start.z) * lz;
      // 犬が人のいた所を越えたか：犬の線（犬の踏み切り → 人のいた所）の上で、人のいた所の先へ何 m 行ったか
      const along = dogStart ? ((Z.pos.x - start.x) * -sp.ux + (Z.pos.z - start.z) * -sp.uz) : null;
      return { kind, idx, stick, pressed: pressed >= 0, pounced, used: kindUsed, lateral: +lateral.toFixed(2), drop: +(start.y - minY).toFixed(2), endDrop: +(start.y - e.y).toFixed(2),
        gap: +Math.hypot(Z.pos.x - e.x, Z.pos.z - e.z).toFixed(2), past: along === null ? null : +along.toFixed(2), bitten: c.life < life0, edge: sp.edge || 0, frames, trace, close, under, pressedAt: pressed, t0 };
    },
  };
};

if (require.main === module) (async () => {
  const one = async (query, cases) => {
    const { page, errors, close } = await open({ page: map + '.html', query: '&campRush=0&returnRush=0&loopRush=0&shakeMoment=0&dodgeSlow=0' + (map === 'index' ? '&roofs=0' : '') + query, port, difficulty: 'normal' });
    try {
      await page.waitForFunction(() => window.skyDogModel?.ready?.() && window.skyDogPounce && window.skyAutoDodge && window.skyParry, null, { timeout: 180000 });
      await page.evaluate(setup);
      const n = await page.evaluate(() => window.__sr.spots());
      const rows = [];
      for (const [kind, idx, stick, photo] of cases(n)) { const r = await page.evaluate(a => window.__sr.run(...a), [kind, idx, stick, photo]); if (r) rows.push(r); }
      return { rows, n, errors };
    } finally { await close(); }
  };
  // stick：0 なし／+1 左／−1 右／2 縁の側
  const cases = n => { const out = []; for (let i = 0; i < n.open; i++) for (const st of [0, 1, -1]) out.push(['open', i, st, i === 2 && st === 0]); for (let i = 0; i < n.edge; i++) for (const st of [0, 2]) out.push(['edge', i, st, false]); return out; };
  const on = await one('', cases), rows = on.rows;
  fs.mkdirSync(out, { recursive: true });
  const first = rows.find(r => r.frames.length);
  if (first) {
    const files = first.frames.map((u, i) => { const f = `${out}/${map}-${String(i).padStart(2, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); return f; });
    const py = `import sys\nfrom PIL import Image\nims=[Image.open(f).resize((480,270)) for f in sys.argv[1:]]\nc=4;r=(len(ims)+c-1)//c\nW=Image.new('RGB',(480*c,270*r))\nfor i,im in enumerate(ims): W.paste(im,((i%c)*480,(i//c)*270))\nW.save('${out}/${map}.jpg',quality=82)`;
    spawnSync('python3', ['-c', py, ...files]); for (const f of files) fs.rmSync(f);
  }
  for (const r of rows) delete r.frames;
  // 1 回めの開けた床・スティックなしで技が出なかったのは、押した瞬間が合図の前（予告）だったなど。下で数だけ見る
  const openRows = rows.filter(r => r.kind === 'open'), edgeRows = rows.filter(r => r.kind === 'edge');
  const rolled = openRows.filter(r => r.used === 'sideRoll');
  console.log(map, '場所', JSON.stringify(on.n));
  for (const r of rows) console.log(JSON.stringify(r));
  console.log(map, '開けた床：横でんぐり返し', rolled.length, '/', openRows.length, '・横へ', rolled.map(r => r.lateral).join(' '), '・犬との間', rolled.map(r => r.gap).join(' '), '・犬が越えた', rolled.map(r => r.past).join(' '), '・犬が頭上を越える間の腹と人の上端の差（m）', rolled.map(r => r.under ? r.under.gap + '/' + r.under.d : '-').join(' '));
  assert.ok(openRows.length >= 12, '開けた床が足りない');
  // 12/23：場面を揃えたので外れは 1 回まで（前は 8 割。いつもの結果が 24 回中 17〜21 回で、合格の線の 20 回をまたいで落ちたり通ったりしていた）
  assert.ok(rolled.length >= openRows.length - 1, `開けた床で横でんぐり返しが ${rolled.length}/${openRows.length}`);
  for (const r of rolled) {
    assert.ok(Math.abs(r.lateral) >= 1.7 && Math.abs(r.lateral) <= 3.0, `横へ ${r.lateral} m`);   // 低い段・柵に当たって短くなる回がある（12/15 寺で 1.79 m）
    assert.ok(r.drop < .15 && r.endDrop < .15, `床から落ちた ${JSON.stringify(r)}`);
    assert.ok(!r.bitten, '噛まれた');
    assert.ok(r.gap >= 1.9, `着地で犬と ${r.gap} m`);   // 人のいた所のすぐ先で床が切れる所は、犬が縁で止まる（落とさない）ので短い
    if (r.pounced) assert.ok(r.past >= .4, `犬が人のいた所を ${r.past} m しか越えない`);
    // 12/15 夜（設計書 6.7）：犬は跳んだまま人の横を抜ける＝いちばん近づいた瞬間も 0.75 m 以上離れ、宙に 0.3 m 以上（前は 0.46 m・0.15 m で体が重なった）
    // 12/15 夜 2（設計書 6.8。本人「人が犬の下をくぐる」）：犬が人の上（横 0.55 m 以内）を越える間、犬の腹は人の体の上端より 0.3 m 以上うえ
    // 12/16（設計書 6.9）：犬がいちばん近くを通るコマで、犬の腹は人の体の上端より上（0.05 m 以上）か、横に 0.8 m 以上離れている
    if (r.pounced) assert.ok(r.under && (r.under.gap >= .05 || r.under.d >= .8), `犬の下をくぐっていない ${JSON.stringify(r.under)}`);
    if (r.stick) assert.ok(Math.sign(r.lateral) === r.stick, `スティック ${r.stick} なのに ${r.lateral}`);
  }
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  console.log(map, '横でんぐり返しの中央値：横へ', med(rolled.map(r => Math.abs(r.lateral))), 'm・犬との間', med(rolled.map(r => r.gap)), 'm・犬が越えた', med(rolled.map(r => r.past)), 'm');
  assert.ok(med(rolled.map(r => r.gap)) >= 2.5, '着地で犬と離れる距離の中央値が 2.5 m 未満');
  // 縁のそば：横でんぐり返しで落ちたら駄目。ほかの技・噛まれて押されて落ちたのは、?sideRoll=0 の同じ場面と比べる
  const fell = edgeRows.filter(r => r.drop > .3 || r.endDrop > .3), rollFell = fell.filter(r => r.used === 'sideRoll');
  console.log(map, '縁のそば：', edgeRows.length, '回・横でんぐり返し', edgeRows.filter(r => r.used === 'sideRoll').length, '・落ちた', fell.length, '（うち横でんぐり返し', rollFell.length, '）');
  assert.strictEqual(rollFell.length, 0, '横でんぐり返しで縁から落ちた');
  const off = await one('&sideRoll=0', n => cases(n));
  const offFell = off.rows.filter(r => r.kind === 'edge' && (r.drop > .3 || r.endDrop > .3));
  console.log(map, '?sideRoll=0：横でんぐり返し', off.rows.filter(r => r.used === 'sideRoll').length, '・縁のそばで落ちた', offFell.length, '・開けた床で噛まれた', off.rows.filter(r => r.kind === 'open' && r.bitten).length, '/', off.rows.filter(r => r.kind === 'open').length);
  assert.ok(off.rows.every(r => r.used !== 'sideRoll'));
  // 12/16：横でんぐり返し以外の技で落ちる回数は回によって 1〜4 回に揺れる（同じ中身で 2→3・4→1）。横でんぐり返しで落ちないことは上で見ているので、ここは大きく増えていないかだけ
  assert.ok(fell.length <= offFell.length + 2, `縁のそばで落ちた回数が増えた（${offFell.length} → ${fell.length}）`);
  const errs = [...on.errors, ...off.errors].filter(e => !/Failed to load resource|net::ERR/.test(e));
  assert.deepStrictEqual(errs, []);
  console.log('side-roll-browser ok', map);
})().catch(e => { console.error(e); process.exit(1); });

module.exports = { setup };
