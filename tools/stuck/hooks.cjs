// フックの的のまわりの床の点から（立ち止まり・的へ走りながら）掛けて、どこへ着くか・落ちないかを、切り替えや前の版と並べて比べる（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md の 7 章）。
//   node tools/stuck/hooks.cjs [出力.json]     QUERIES='前=&hookLow=0;今='（1 つ目が比べる元）・ANCHORS='36.2,5.6,-16.2;…'（無ければ全部）・PART=0/4（的を分ける）・STEP=3（床の点の間隔 m）・PAGE=temple.html・PORT=8876
//   BEFORE=<前の版のフォルダ> を付けると、1 つ目は前の版で走らせる。的の近くの床・天井・壁を動かしたら回す（壁を外すと、前は見えなかった所から掛かるようになる）。
const fs = require('node:fs'), path = require('node:path'), HERE = path.resolve(process.env.ROOT || path.join(__dirname, '../..')), E = process.env, [pi, pn] = (E.PART || '0/1').split('/').map(Number), STEP = +(E.STEP || 3);
const QS = (E.QUERIES || '前=&hookLow=0;今=').split(';').map(s => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]), WANT = E.ANCHORS ? E.ANCHORS.split(';').map(s => s.split(',').map(Number)) : null;
const one = async ({ i, STEP }) => { window.__hold = true; const { g, c, K, yawTo, reset, quiet } = F, s = __skyInternals, cam = g.debug.camera;   // ページの側の進行は止める（合間に 1 コマ進むと、結果が変わる）
  for (const k in s.Tt) if (typeof s.Tt[k] === 'function') s.Tt[k] = () => {};   // 音は作らない（続けて何千コマも進める間に、鳴らし終わらない音でメモリが 3 GB を超えた）
  const HA = s.hookAssist(), h = g.HOOKS[i], p = h.position || h.pos || h.p || h, A = { x: p.x ?? p[0], y: p.y ?? p[1], z: p.z ?? p[2] }, res = {}, r1 = v => +v.toFixed(1); let tried = 0;
  const look = () => { c.yaw = yawTo(A.x - c.pos.x, A.z - c.pos.z); cam.position.set(c.pos.x, c.pos.y + c.eye, c.pos.z); cam.lookAt(A.x, A.y, A.z); cam.updateMatrixWorld(); };   // 人が的を見ている形。カメラの追い付き方に頼らない（画面に入っていない的には掛からない）
  for (const n of g.NAV.nodes) { const d = Math.hypot(n.x - A.x, n.z - A.z); if (d < 3 || d > 24 || Math.round(n.x) % STEP || Math.round(n.z) % STEP || Math.abs(n.y - A.y) > 16) continue; await new Promise(r => setTimeout(r));
    for (const run of [0, 1]) { const yaw = yawTo(A.x - n.x, A.z - n.z); reset(n.x, n.y + .02, n.z, yaw); const f0 = g.stats.falls || 0;
      for (let k = 0; k < (run ? 24 : 6); k++) { quiet(); c.yaw = yaw; K.KeyW = !!run; g.advance(1 / 60); }
      if (!c.onGround && run) { K.KeyW = false; continue; }
      look(); tried++; if (!HA.valid(h)) { K.KeyW = false; continue; }
      c.hookCD = 0; c.hookPick = h; c.hookPressed = true; let was = false, land = null, ph = 0;
      for (let k = 0; k < 60 * 7; k++) { quiet(); g.advance(1 / 60); if (c.state === 'hook') was = true; if ((g.stats.falls || 0) > f0) { land = '落ちた'; break; }
        if (was && c.state !== 'hook' && c.onGround) { if (++ph > 12) { land = [c.pos.x, c.pos.y, c.pos.z].map(r1); break; } } else ph = 0; }
      for (const k of Object.keys(K)) K[k] = false; if (was) res[[n.x, n.y, n.z].map(r1).join(',') + (run ? ' 走' : ' 立')] = land || '着かない'; } }
  return { at: [A.x, A.y, A.z], tried, res }; };
(async () => { const all = [];
  for (const [k, [name, query]] of QS.entries()) { const root = !k && E.BEFORE ? path.resolve(E.BEFORE) : HERE, { open } = require(path.join(root, 'tools/temple/harness.cjs'));
    const { page, close } = await open({ page: E.PAGE || 'index.html', port: +(E.PORT || 8876), difficulty: 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&fallSave=0' + query, viewport: { width: 640, height: 360 } });
    await page.addScriptTag({ path: path.join(HERE, 'tools/flow/lib.js') });
    const H = await page.evaluate(() => __game.HOOKS.map(h => { const p = h.position || h.pos || h.p || h; return [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]]; })), ids = H.map((p, i) => i).filter(i => WANT ? WANT.some(w => Math.hypot(w[0] - H[i][0], w[1] - H[i][1], w[2] - H[i][2]) < .3) : i % pn === pi), out = {};
    for (const i of ids) { const t0 = Date.now(), r = await page.evaluate(one, { i, STEP }), V = Object.values(r.res); out[H[i].join(',')] = r; console.log(`${name} (${H[i]}) 試した ${r.tried}・掛かった ${V.length}・落ちた ${V.filter(v => v === '落ちた').length}・着かない ${V.filter(v => v === '着かない').length}（${Math.round((Date.now() - t0) / 1000)} 秒）`); }
    all.push([name, out]); await close(); }
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(all)); if (all.length < 2) return;
  const same = (p, q) => Array.isArray(p) && Array.isArray(q) ? Math.hypot(p[0] - q[0], p[2] - q[2]) < 1.5 && Math.abs(p[1] - q[1]) < .3 : p === q; let bad = 0;
  for (const a of Object.keys(all[0][1])) { const P = all[0][1][a].res, Q = all[1][1][a]?.res || {}, L = [...new Set([...Object.keys(P), ...Object.keys(Q)])].filter(k => !same(P[k], Q[k])); if (!L.length) { console.log(`的 (${a})：全部同じ`); continue; }
    const worse = L.filter(k => Q[k] === '落ちた' && P[k] !== '落ちた'); bad += worse.length; console.log(`的 (${a})：違う ${L.length}・新しく落ちる ${worse.length}・落ちなくなった ${L.filter(k => P[k] === '落ちた' && Q[k] !== '落ちた').length}`); for (const k of L.slice(0, 40)) console.log('   ', k, JSON.stringify(P[k]) ?? '掛からない', '→', JSON.stringify(Q[k]) ?? '掛からない'); }
  console.log('新しく落ちる 合計', bad); })().catch(e => { console.error(e); process.exit(1); });
