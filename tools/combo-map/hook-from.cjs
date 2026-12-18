// いろいろな立ち位置から、決めたフックの的へ掛けて、どこに着くかを測る（地図・決まりは変えない）。docs/COMBO_PLAN_2026-12-17.md 12 章
//   POINTS='[[x,y,z],…]' ANCHOR='[44,15.6,-5]' node tools/combo-map/hook-from.cjs [port]     MOVE=1 で的へ向かって走りながら押す。OUT=…
// 的を指定して押す（hookPick）。出力：掛かったか（理由）・押した距離・着いた所・抜ける速さ・落下。
const { open } = require('../temple/harness.cjs'); const fs = require('fs');
const PTS = JSON.parse(process.env.POINTS || '[]'), AN = JSON.parse(process.env.ANCHOR || '[44,15.6,-5]'), MOVE = process.env.MOVE === '1', REL = process.env.REL === '1';   // REL=1：引かれた先で鉄棒をつかんだら、前へ振れた所で離す（走者と同じ合図）
(async () => {
  const { page, close } = await open({ page: 'index.html', port: +process.argv[2] || 9340, difficulty: 'normal', query: process.env.QUERY || '', viewport: { width: 640, height: 360 } });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' });
  const out = await page.evaluate(({ PTS, AN, MOVE, REL }) => {
    const key = t => { for (const w of [window, document]) w.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); }; let tapK = null;
    const { g, c, K, yawTo, reset, quiet } = F; const HA = __skyInternals.hookAssist();
    const A = g.HOOKS.slice().sort((p, q) => Math.hypot(p[0] - AN[0], p[1] - AN[1], p[2] - AN[2]) - Math.hypot(q[0] - AN[0], q[1] - AN[1], q[2] - AN[2]))[0];
    return PTS.map(P => { const yaw = yawTo(A[0] - P[0], A[2] - P[2]); reset(P[0], P[1] + .02, P[2], yaw); const f0 = g.stats.falls || 0; const r = { from: P, d: +Math.hypot(A[0] - P[0], A[2] - P[2]).toFixed(1) };
      let pressed = false, was = false, exitV = 0, top = -9, land = null, phase = 0, tr = [];
      for (let i = 0; i < 60 * 8; i++) { quiet(); const d = Math.hypot(A[0] - c.pos.x, A[2] - c.pos.z);
        if (!pressed) { c.yaw = yawTo(A[0] - c.pos.x, A[2] - c.pos.z); c.pitch = Math.atan2(A[1] - c.pos.y - 1.6, d); K.KeyW = MOVE; if (i >= (MOVE ? 20 : 6)) { g.frameOnce(0); r.why = HA.inspect?.(A)?.reason || null; if (HA.valid(A)) { c.hookPick = A; c.hookPressed = true; pressed = true; r.pressAt = [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)); r.pressD = +d.toFixed(1); } else if (i > 40) break; } }
        else { K.KeyW = false; if (c.state === 'hook') was = true; else if (was && !exitV) exitV = +Math.hypot(c.vel.x, c.vel.z).toFixed(1); }
        const SW = window.skySwing.active; if (SW) { const id = SW.bar?.id || '?'; if (!(r.bars = r.bars || []).includes(id)) r.bars.push(id); if (REL && SW.angle >= .7 && SW.omega > 1.1 && tapK == null) { key('keydown'); tapK = 3; } }
        if (tapK != null && --tapK <= 0) { key('keyup'); tapK = null; }
        if (c.hookPressed) g.frameOnce(1 / 60); else g.advance(1 / 60); top = Math.max(top, c.pos.y); if (pressed && i % 6 === 0) tr.push([c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)).join(','));
        if ((g.stats.falls || 0) > f0) { land = 'fall'; break; }
        if (pressed && was && c.state !== 'hook' && c.onGround) { if (++phase > 10) { land = [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)); break; } } else phase = 0; }
      for (const k of Object.keys(K)) K[k] = false; return { ...r, hooked: was, exitV, top: +top.toFixed(1), land, tr: tr.join(' ') }; });
  }, { PTS, AN, MOVE, REL });
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out));
  for (const r of out) console.log(JSON.stringify({ ...r, tr: process.env.TR ? r.tr : undefined }));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
