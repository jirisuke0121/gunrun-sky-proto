// ぶら下がりの横移動は自動（12/27、ledge-hang.js の AUTO、docs/HANG_AUTO_2026-12-27.md）。実ゲームで、ジャンプを押さずに横へ倒し続ける。
//   node bench/hang-auto-browser.cjs
// (5) 前（壁へ）に倒すだけで、ジャンプなしで上の床まで登り切る（?hangUp=0 は取っ手の上で止まる）
// (1) スマホ（画面の向きへ倒す）でもキーでも、逆走しない・落ちない・体の向き（カメラ）が回らない  (2) 端から次の取っ手へ自分で移る  (3) 先が無ければ、止まってぶら下がったまま
// (4) ?hangAuto=0 で前（端で止まる）
const { open } = require('../tools/temple/harness.cjs');
const setup = () => { const g = __game, I = __skyInternals, c = I.c, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 }); g.setMode('play'); };
const side = ({ hold, x, touch, sec = 4 }) => { const g = __game, I = __skyInternals, c = I.c, H = skyLedgeHang, inp = I.inputState, dt = 1 / 60, key = (code, t) => dispatchEvent(new KeyboardEvent(t, { code }));
  g.GAME.t = 0; g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0;
  const h = H.holds.find(q => q.id === hold), s = h.len / 2, p = H.place(h, s); g.placeAt({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(h.n.x, h.n.z) }); c.vel.set(0, 0, 0);
  if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = c.yaw; H.grabAt(hold, s);
  const path = [hold], y0 = c.yaw, last = c.pos.clone(), jumps = H.stats.nexts; let back = 0, dir = 0, turn = 0, fell = false, t = 0, top = null, end = 0;
  if (touch) Object.assign(inp, { on: true, x, y: 0 }); else key(x > 0 ? 'KeyD' : 'KeyA', 'keydown');
  for (let i = 0; i < sec * 60; i++) { c.invuln = 1e9; c.life = 99; g.frameOnce(dt); t += dt; if (!H.active()) { if (c.onGround || c.state === 'ledge') top = +c.pos.y.toFixed(1); else fell = true; break; }
    const now = H.current(); if (now && path.at(-1) !== now.hold.id) path.push(now.hold.id);
    if (now && now.hold.id === hold && path.length === 1) { const v = (c.pos.x - last.x) * h.t.x + (c.pos.z - last.z) * h.t.z; if (Math.abs(v) > 1e-4) { if (!dir) dir = Math.sign(v); else if (Math.sign(v) !== dir) back += Math.abs(v); end = t; } }
    if (path.length === 1) turn = Math.max(turn, Math.abs(c.yaw - y0)); last.copy(c.pos); }
  key('KeyD', 'keyup'); key('KeyA', 'keyup'); Object.assign(inp, { on: false, x: 0, y: 0 });
  return { hold, x, path, back: +back.toFixed(2), turn: +turn.toFixed(2), fell, top, end: +end.toFixed(2), jumps: H.stats.nexts - jumps, autos: H.stats.autos }; };
const up = ({ hold, top, touch, where, wobble }) => { const g = __game, I = __skyInternals, c = I.c, H = skyLedgeHang, inp = I.inputState, dt = 1 / 60, key = (code, t) => dispatchEvent(new KeyboardEvent(t, { code }));
  g.GAME.t = 0; g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0;
  const h = H.holds.find(q => q.id === hold), s = h.len * where, p = H.place(h, s); g.placeAt({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(h.n.x, h.n.z) }); c.vel.set(0, 0, 0);
  if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = c.yaw; H.grabAt(hold, s); const jumps = H.stats.nexts;
  if (touch) Object.assign(inp, { on: true, x: 0, y: -1 }); else key('KeyW', 'keydown');
  let t = 0, done = null, fell = false;
  for (let i = 0; i < 8 * 60; i++) { c.invuln = 1e9; c.life = 99; if (wobble) { const a = Math.sin(i * .13) * Math.PI / 5; Object.assign(inp, { x: Math.sin(a), y: -Math.cos(a) }); } g.frameOnce(dt); t += dt; if (c.onGround && c.pos.y > top - .15) { done = +t.toFixed(2); break; } if (!H.active() && c.state === 'normal' && c.pos.y < p.y - .5) { fell = true; break; } }
  key('KeyW', 'keyup'); Object.assign(inp, { on: false, x: 0, y: 0 });
  return { hold, where, done, fell, jumps: H.stats.nexts - jumps, y: +c.pos.y.toFixed(1) }; };
const UPS = { 'index.html': [['fw-sill', 8.6], ['tw-sill', 13], ['br-ledge', 12], ['ne-sill', 11.4]], 'temple.html': [['pg1-rim', 7.6], ['pg2-rim', 10.6], ['pg3-rim', 13.6], ['pg-top-eave', 17]] };
const TOWN = ['fw-sill', 'fw-eave', 'tw-loft', 'br-ledge', 'ne-sill', 'ne-loft', 'ne-sill3'], TEMPLE = ['pg1-rim', 'pg1-rail', 'pg2-rail', 'pg2-rail-n', 'pg3-rim', 'pg3-rail'];
// ジャンプなしで着くはずの続き：[取っ手, 倒す向き, 通る取っ手]
const CHAIN = { 'index.html': [['fw-sill', -1, 'fw-eave'], ['ne-sill', -1, 'ne-sill2'], ['ne-loft', -1, 'ne-sill3'], ['ne-sill3', 1, 'ne-loft']], 'temple.html': [['pg1-rim', 1, 'pg1-rail'], ['pg2-rail-n', 1, 'pg2-end'], ['pg3-rim', -1, 'pg3-end']] };
(async () => { let ok = true; const check = (v, text, more = '') => { console.log((v ? 'ok   ' : 'NG   ') + text + (v ? '' : '  ' + more)); ok &&= !!v; };
  const q = '&autoDodge=0&campRush=0&returnRush=0&loopRush=0'; let port = +process.env.PORT || 18971;
  for (const [page, list] of [['index.html', TOWN], ['temple.html', TEMPLE]]) for (const touch of [true, false]) {
    const o = await open({ page, port: port++, touch, viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, query: q }), name = `${page} ${touch ? 'スマホ' : 'キー'}`; await o.page.evaluate(setup);
    const rows = []; for (const hold of list) for (const x of [-1, 1]) rows.push(await o.page.evaluate(side, { hold, x, touch }));
    const bad = f => JSON.stringify(rows.filter(f).slice(0, 3));
    check(rows.every(r => !r.back && !r.fell), `${name}：横に倒し続けて、逆走しない・落ちない（${rows.length} 通り）`, bad(r => r.back || r.fell));
    check(rows.every(r => r.turn < .05), `${name}：伝う間、体の向きが回らない`, bad(r => r.turn >= .05));
    for (const [hold, x, to] of CHAIN[page]) { const r = rows.find(r => r.hold === hold && r.x === x); check(r.path.includes(to) && !r.jumps, `${name}：${hold} → ${to}（ジャンプなし）`, JSON.stringify(r)); }
    const ups = []; for (const [hold, top] of UPS[page]) for (const where of [.5, 0, 1]) ups.push(await o.page.evaluate(up, { hold, top, touch, where }));
    if (touch) for (const [hold, top] of UPS[page]) ups.push(await o.page.evaluate(up, { hold, top, touch, where: .5, wobble: true }));   // 親指が前 ±36° でぶれる
    check(ups.every(r => r.done != null && !r.fell && !r.jumps), `${name}：前に倒すだけで上の床へ（ジャンプなし）${ups.map(r => r.done).join('/')} 秒`, JSON.stringify(ups.filter(r => r.done == null || r.fell || r.jumps)));
    check(!o.errors.filter(e => !/accounts\.google/.test(e)).length, `${name}：エラーなし`, o.errors.slice(0, 2).join(' / ')); await o.close(); }
  { const o = await open({ page: 'index.html', port, query: q + '&hangUp=0' }); await o.page.evaluate(setup); const r = await o.page.evaluate(up, { hold: 'ne-sill', top: 11.4, touch: true, where: .5 }); check(r.done == null && !r.fell, '?hangUp=0 で前（倒すだけでは登れない）', JSON.stringify(r)); await o.close(); }
  const o = await open({ page: 'index.html', port, query: q + '&hangAuto=0' }); await o.page.evaluate(setup); const r = await o.page.evaluate(side, { hold: 'ne-sill', x: -1, touch: false }); check(r.path.length === 1, '?hangAuto=0 で前（端で止まる）', JSON.stringify(r)); await o.close();
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
