// 大物の攻撃を、実ページ・本物の追手の AI で撮る（docs/BIG_ZOMBIE_2026-12-25.md）。横からと、プレイ中のカメラの両方。
//   node tools/big-zombie/shots.cjs [場面…]   場面 = stand | flee | red | orange | slide | sweep | throw（見える所から）| drag（見える所まで引きずってから）| look（既定は全部）
//   OUT=/tmp/big-shots  QUERY="bigPunch=0"  MAP=index.html
const fs = require('node:fs'), { spawnSync } = require('node:child_process');
const out = process.env.OUT || 'browser-evidence/big-zombie', scenes = process.argv.slice(2).length ? process.argv.slice(2) : ['look', 'stand', 'flee', 'red', 'orange', 'slide', 'sweep', 'throw', 'drag'];
(async () => {
  const S = await require('./stage.cjs')({ query: process.env.QUERY || '', map: process.env.MAP || 'index.html' });
  fs.mkdirSync(out, { recursive: true });
  for (const name of scenes) {
    const r = await S.page.evaluate(name => {
      const B = BZ, { g, c, s, dt, at } = B, A = window.skyBigAttack; B.clear(); B.home(); for (const k in g.keys) g.keys[k] = false; window.skyParry.reset(); window.skyZombieVault?.cancel(); window.skyBite?.reset?.(); window.skyDodgeShow?.reset?.(); A?.reset?.();
      s.z.t = 20; const { yaw, f, r, p } = B, toss = name === 'throw' || name === 'drag'; let view = null; const shots = [], log = [];
      const side = (o = {}) => ({ from: p(.2 + (o.front ?? 0), o.d ?? 6.4, o.h ?? 1.9), to: p(.2 + (o.front ?? 0), 0, 1), fov: o.fov ?? 58 });
      const snap = (label, o) => shots.push({ label, side: B.film(view || side(o)), own: B.film({ own: true }) });
      const boss = B.add(...p(toss ? 7 : 5.5), true); window.__bosses = [boss];
      Object.defineProperty(window.skyBossZombie, 'bosses', { configurable: true, get: () => window.__bosses });
      boss.skyBig && (boss.skyBig.next = toss ? 0 : 1e9);
      const state = () => ({ t: +s.z.t.toFixed(2), mode: boss.skyBig?.mode, atkT: +boss.atkT.toFixed(2), d: +Math.hypot(boss.pos.x - c.pos.x, boss.pos.z - c.pos.z).toFixed(2), life: c.life, me: [(c.pos.x - at.x) * f.x + (c.pos.z - at.z) * f.z, (c.pos.x - at.x) * r.x + (c.pos.z - at.z) * r.z, c.pos.y - at.y].map(v => +v.toFixed(2)), stun: +boss.stun.toFixed(2), tier: window.skyParry.shown, clip: document.body.dataset.skyHumanDodgeClip });
      if (name === 'look') { B.add(...p(4.2, -1.5), false); for (const z of s.Jt) { z.spawnT = 99; z.yaw = yaw + Math.PI; } boss.pos.set(...p(4.2, .4)); c.pos.set(...p(-3)); B.step(14); view = { from: p(-.2, 1.4, 1.7), to: p(4.2, -.3, 1.25), fov: 44 }; snap('look'); return { shots, log: [state()] }; }
      if (name === 'sweep') { for (const [x, z] of [[-1.1, -2.2], [1.2, -2.4], [.2, -3.4]]) B.add(...p(-z, x), false).speedMul = .2; }
      if (toss) {   // 人が高い所にいる場面を探す：大物は 1.6 m 以上下・5.5〜11 m 先
        const N = g.NAV.nodes.filter(n => Math.abs(n.x) < 60 && Math.abs(n.z) < 40), pal = B.add(...p(8, 1), false); pal.speedMul = .01; let got = null;
        for (let i = 0; i < N.length && !got; i += 7) for (let k = 0; k < N.length; k += 5) { const u = N[i], q = N[k], d = Math.hypot(u.x - q.x, u.z - q.z); if (d < 6 || d > 10 || u.y - q.y < 2.2 || u.y - q.y > 5) continue;
          if (!s.oe(q.x, q.y + .1, q.z, .5, 4) || !B.floorAt(q.x + 1.2, q.z, q.y) || !B.floorAt(q.x - 1.2, q.z, q.y) || !s.oe(q.x + 1.2, q.y + .1, q.z, .35, 2)) continue;
          c.pos.set(u.x, u.y + .001, u.z); boss.pos.set(q.x, q.y + .001, q.z); if (A.spot(boss) && (name === 'throw' ? A.seen(boss.pos) : !A.seen(boss.pos) && A.backing(boss)?.d > 2)) { got = [u, q]; break; } }
        const [u, q] = got; pal.pos.set(q.x + 1.2, q.y + .001, q.z); const d = Math.hypot(q.x - u.x, q.z - u.z), nx = -(q.z - u.z) / d, nz = (q.x - u.x) / d, mx = (u.x + q.x) / 2, mz = (u.z + q.z) / 2, my = (u.y + q.y) / 2 + 1.5;
        const sees = k => s.oe(mx + nx * k, my + 2, mz + nz * k, .3, .5), sg = sees(9) && sees(5) ? 1 : -1; view = { from: [mx + nx * 10 * sg, my + 2.5, mz + nz * 10 * sg], to: [mx, my, mz], fov: 62 };
        c.yaw = Math.atan2(-(q.x - u.x), -(q.z - u.z)); log.push({ player: [u.x, u.y, u.z], boss: [q.x, q.y, q.z] }); boss.skyBig.next = 0; s.z.t = 20;
      }
      let t0 = null, pressed = false, life0 = c.life, last = -9, hit = null, n = 0;
      if (name === 'flee') { g.keys.KeyW = false; c.yaw = yaw + Math.PI; }
      for (let i = 0; i < 420 && shots.length < (name === 'drag' ? 24 : 16); i++) {
        if (name === 'flee' && boss.atkT > 0) g.keys.KeyW = true;
        const shown = window.skyParry.shown;
        if (!pressed && (name === 'red' && shown === 'red' || name === 'orange' && shown === 'orange' && boss.atkT > 0 && boss.atkT < .35)) { pressed = true; B.key('Space', 'keydown'); }
        if (name === 'slide' && !pressed && boss.atkT > 0 && boss.atkT < .3) { pressed = true; g.keys.KeyW = true; c.vel.set(f.x * 6, 0, f.z * 6); s.startSlide(); }
        if (toss && i === 3) log.push({ force: A.force(boss) });
        if (!toss) for (const z of s.Jt) if (z !== boss && z.pos && !z.stun) { z.atkCD = 9; }
        B.step(1); if (pressed) B.key('Space', 'keyup');
        if (t0 === null && (boss.atkT > 0 || boss.skyBig?.held)) t0 = s.z.t;
        if (t0 === null) continue; const age = s.z.t - t0;
        if (i % 6 === 0) log.push(state());
        const every = toss ? .16 : .11; if (age - last >= every - 1e-6) { last = age; snap(age.toFixed(2) + ' ' + (boss.skyBig?.mode || '-') + ' ' + (window.skyParry.shown || ''), toss ? { d: 9, front: 3, h: 2.6 } : {}); }
      }
      for (const k in g.keys) g.keys[k] = false;
      return { shots, log, stats: A?.stats, life: [life0, c.life] };
    }, name);
    const dir = `${out}/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const files = [], labels = [];
    for (const view of ['side', 'own']) r.shots.forEach((q, i) => { const f = `${dir}/${view}-${String(i).padStart(2, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(q[view].split(',')[1], 'base64')); if (view === 'side' || name === 'look' || i % 2 === 0) { files.push(f); labels.push(`${view} ${q.label}`); } });
    const py = `
import sys, json
from PIL import Image, ImageDraw
labels = json.loads(sys.argv[1]); files = sys.argv[2:]
cols = 5 if len(files) > 4 else 2; w, h = 480, 270
W = Image.new('RGB', (w * cols, h * ((len(files) + cols - 1) // cols)))
for i, f in enumerate(files):
    im = Image.open(f).resize((w, h)); d = ImageDraw.Draw(im); d.rectangle([0, 0, 190, 15], fill=(0, 0, 0)); d.text((4, 2), labels[i], fill=(255, 255, 255)); W.paste(im, ((i % cols) * w, (i // cols) * h))
W.save('${out}/${name}.jpg', quality=84)`;
    const p = spawnSync('python3', ['-c', py, JSON.stringify(labels), ...files], { encoding: 'utf8' }); if (p.status) console.log(p.stderr);
    console.log('==', name, JSON.stringify({ stats: r.stats, life: r.life })); for (const l of r.log) console.log('  ', JSON.stringify(l));
  }
  if (S.errors.length) console.log('errors', S.errors.slice(0, 6)); await S.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
