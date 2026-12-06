// 屋根の上の足もと（12/06、temple-dress.js の roofFeet）：人を瓦の段の上（sink-scan で足が埋まる点）に立たせ、
// 見た目の体の足の高さと、足の下の瓦の面の高さの差を測る。前＝当たりの高さのまま、後＝見た目の体を瓦へ寄せた高さ。
//   node tools/temple/roof-feet-check.cjs <sink-scan の json>   （--json= で作った物。0.12 m 超の点から 60 点）
const fs = require('node:fs'); const { open } = require('./harness.cjs');
const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).filter(p => /temple-dress-(roof|ridge)/.test(p.tag) && p.d > 0.12);
const pick = []; for (let i = 0; i < src.length && pick.length < 60; i += Math.max(1, Math.floor(src.length / 60))) pick.push(src[i]);
(async () => {
  const { page, close, errors } = await open({ difficulty: 'normal', query: '&paraglider=0' });
  const r = await page.evaluate(pts => { const g = __game, s = __skyInternals, T = SKY_TEMPLE, F = window.skyTempleDress.roofFeet, dt = 1 / 60; if (!F) return null;
    for (const z of g.zombies) z.remove = true; g.GAME.spawnT = g.GAME.surgeT = 1e9; const rows = [];
    for (const p of pts) { const [x, y, z] = T.at(p.e, p.n, p.top); g.placeAt({ x, y: y + 0.05, z, yaw: 0 }); for (let i = 0; i < 40; i++) { g.P.invuln = 1e9; g.frameOnce(dt); }
      const c = g.P; if (!c.onGround) { rows.push(null); continue; } const vis = F.heightAt(c.pos.x, c.pos.z, c.pos.y); if (vis == null) { rows.push(null); continue; }
      rows.push([+(vis - c.pos.y).toFixed(3), +(vis - (c.pos.y + F.offOf(c))).toFixed(3)]); }
    return rows; }, pick);
  if (!r) { console.log('roofFeet が無い（?tv=polish11 など）'); await close(); return; }
  const ok = r.filter(Boolean), A = ok.map(v => Math.abs(v[0])), B = ok.map(v => Math.abs(v[1])), avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(3);
  console.log(`点 ${ok.length}/${r.length}  足と瓦の差：前 平均 ${avg(A)} m・最大 ${Math.max(...A).toFixed(3)} m → 後 平均 ${avg(B)} m・最大 ${Math.max(...B).toFixed(3)} m（0.12 m 超：前 ${A.filter(v => v > 0.12).length} 点 → 後 ${B.filter(v => v > 0.12).length} 点）`);
  if (errors.length) console.log('errors', errors.slice(0, 3)); await close();
})().catch(e => { console.error(e); process.exit(1); });
