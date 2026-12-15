// 噛みつきの 3 段（溜め → 飛びかかり → 噛みつき、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 24 章）を、人が動いているときに
// 横から撮る。実ページ・本物の追手の AI・本物の噛みつき（判定 ?parry=1。自動のかわしは 1 回使い切らせて、押さずに噛まれる）。
//   node tools/bite-shots.cjs [move...]   move = stand | jump | strafe | flee（既定は 4 つとも）
//     stand  止まったまま、後ろから噛まれる
//     jump   床から跳んだ頂点のあたりで噛まれる（跳んだのは合図の前＝ふつうのジャンプ。この判定では跳んでも外れない）
//     strafe 正面の追手に対して横へ走る（左）
//     flee   後ろの追手から前へ走って逃げる（届かなければ空を切る）
//   OUT=browser-evidence/bite-shots  MAP=index|temple  QUERY="biteAim=0"（手を人へ向けない前の形と比べる）
//   DOG=1：追手を犬にする（12/09 の犬の溜め。犬の体 dog-model.js が読み込まれるのを待つ）
//     12/15 の飛びつき（dog-pounce.js）は、離れた所から走って来させる 2 つで撮る：
//     rush   止まった人へ、後ろ 4 m から走って来る　　chase  前へ逃げる人を、後ろ 4 m から追う
//     各コマの lift（犬の包みの宙の高さ m）と、構えに入った距離 start を出す
// $OUT/<move>.jpg（構えに入ってからの時刻つきの連続写真）と、噛まれたか・構えから噛むまでのコマ数・手から人の体までの距離を出す。
const fs = require('node:fs');
const { spawn, spawnSync } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18947), base = `http://127.0.0.1:${port}/`;
const out = process.env.OUT || 'browser-evidence/bite-shots', page = (process.env.MAP || 'index') + '.html';
const moves = process.argv.slice(2).length ? process.argv.slice(2) : ['stand', 'jump', 'strafe', 'flee'];
const AT = [0, .1, .15, .2, .25, 'bite', 'bite+.1', 'bite+.2', 'bite+.35'];   // 構えに入ってからの秒数（bite＝噛みつきの瞬間）
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
    await ctx.addInitScript(() => window.__hold = true);
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(300000);
    await p.goto(base + page + '?parry=1&campRush=0&shakeMoment=0' + (process.env.QUERY ? '&' + process.env.QUERY : ''), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.skyAutoDodge && window.skyParry && window.skyDodgeShow && document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 180000 });
    if (process.env.DOG) await p.waitForFunction(() => window.skyDogModel?.ready?.(), null, { timeout: 120000 });
    await p.locator('#bStart').click();
    await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1, null, { timeout: 240000 });
    await p.evaluate(dog => {
      const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, A = window.skyAutoDodge, P = window.skyParry, S = window.skyDodgeShow;
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      const Z = s.Jt.filter(z => !z.dead)[0]; for (const z of s.Jt) if (z !== Z) z.dead = true;
      if (dog) { Z.kind = null; Z.dog = false; window.skyZombieTypes.dressDog(Z); if (!Z.dogBody) throw Error('犬の体が付かない'); } else Z.kind = 'walker';
      const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
      const openDirs = (x, y, z) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
        for (let d = .3; d <= 4.5 && ok; d += .25) ok = s.oe(x + ux * d, y + .1, z + uz * d, .35, 3.9) && floorAt(x + ux * d, z + uz * d, y); if (ok) n++; } return n; };
      const spot = g.NAV.nodes.find(n => Math.abs(n.x) < 75 && Math.abs(n.z) < 45 && openDirs(n.x, n.y, n.z) >= 16);
      c.pos.set(spot.x, spot.y + .001, spot.z); for (let i = 0; i < 60; i++) g.playerStep(dt);
      const home = c.pos.clone(), yaw = c.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const release = () => { for (const k of Object.keys(g.keys)) g.keys[k] = false; for (const k of ['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD']) key(k, 'keyup'); };
      // f：追手を人の前 f m（負なら後ろ）に置く。
      const place = (f, extra = {}) => {
        release();
        for (const z of s.Jt) if (z !== Z) z.dead = true;
        g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9;
        c.pos.copy(home); c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true; c.invuln = 0; c.jumpBuf = 0; c.coyote = 0; c.life = 3;
        P.reset(); window.skyZombieVault?.cancel(); window.skyBite?.reset?.(); S.reset?.();
        Z.pos.set(home.x + fx * f, home.y, home.z + fz * f); Z.vel.set(0, 0, 0);
        Object.assign(Z, { stun: 0, atkT: 0, atkCD: 0, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true }, extra);
        for (let i = 0; i < 2; i++) g.playerStep(0);
      };
      // 自動のかわしを 1 回使わせる（このあとクールダウンの間は、押さなければ噛まれる）。
      place(-.9); for (let i = 0; i < 120 && !A.flying; i++) g.advance(dt); for (let i = 0; i < 180 && (A.flying || !c.onGround); i++) g.advance(dt);
      const resetA = A.reset; A.reset = () => {};
      const side = new (g.debug.camera.constructor)(50, 16 / 9, .05, 400), G = g.debug.camera;
      const shot = view => {
        side.aspect = G.aspect; side.updateProjectionMatrix(); side.position.copy(view.from); side.lookAt(view.to); side.updateMatrixWorld(true);
        const keep = { p: G.position.clone(), q: G.quaternion.clone(), fov: G.fov };
        G.position.copy(side.position); G.quaternion.copy(side.quaternion); G.fov = side.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
        if (Z.m?.root) Z.m.root.visible = true;
        g.debug.renderer.render(g.debug.scene, G); const url = g.debug.renderer.domElement.toDataURL('image/jpeg', .88);
        G.position.copy(keep.p); G.quaternion.copy(keep.q); G.fov = keep.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
        return url;
      };
      // 手（両手の中ほど）から人の体までの距離（体＝足から 0.1〜1.6 m の縦の線のまわり半径 0.2 m。中なら 0）。
      const handGap = () => { const B = Z.m?.skyStumbleBones; if (!B) return null; const V = c.pos.constructor, a = new V(), b = new V(); B.lHand.getWorldPosition(a); B.rHand.getWorldPosition(b);
        a.add(b).multiplyScalar(.5); const y = Math.max(c.pos.y + .1, Math.min(c.pos.y + 1.6, a.y));
        return +Math.max(0, Math.hypot(a.x - c.pos.x, a.y - y, a.z - c.pos.z) - .2).toFixed(2); };
      window.__bite = (move, AT) => {
        const ups = { flee: ['KeyW'], strafe: ['KeyA'], chase: ['KeyW'] }[move] || [];
        place(move === 'strafe' ? .95 : move === 'flee' ? -1.0 : move === 'rush' || move === 'chase' ? -4 : -.9, move === 'jump' ? { atkCD: .05 } : {});
        if (move === 'jump') { P.on = false; key('Space', 'keydown'); g.advance(dt); key('Space', 'keyup'); P.on = true; }
        for (const k of ups) key(k, 'keydown');
        // 撮る向き：構えに入った時の追手 → 人の線の横から（横へ走るときは、追手の肩の後ろの上から）。
        let view = null, t0 = -1, bite = -1, life0 = c.life, shots = [], info = [], wantAt = null;
        for (let i = 0; i < 150; i++) {
          g.frameOnce(dt);
          if (t0 < 0 && Z.atkT > 0) {
            t0 = i; info.start = +Math.hypot(c.pos.x - Z.pos.x, c.pos.z - Z.pos.z).toFixed(2); info.pounce = !!Z.skyPounce; const dx = c.pos.x - Z.pos.x, dz = c.pos.z - Z.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, mx = (c.pos.x + Z.pos.x) / 2, mz = (c.pos.z + Z.pos.z) / 2, y = home.y;
            const V = c.pos.constructor;
            view = move === 'strafe' ? { from: new V(Z.pos.x - ux * 3.2, y + 2.4, Z.pos.z - uz * 3.2), to: new V(mx, y + 1, mz) } : { from: new V(mx + uz * 4.2, y + 1.3, mz - ux * 4.2), to: new V(mx, y + .9, mz) };
          }
          if (t0 >= 0 && bite < 0 && (c.life < life0 || Z.atkT <= 0)) {   // 噛まれたら組み付きで atkT が残るので、ライフで見る
            bite = i; info.push({ at: 'bite', bitten: c.life < life0, gap: handGap(), dy: +(c.pos.y - home.y).toFixed(2), dist: +Math.hypot(c.pos.x - Z.pos.x, c.pos.z - Z.pos.z).toFixed(2), wind: S.windLast }); }
          if (t0 < 0) continue;
          const tt = (i - t0) * dt;
          for (const a of AT) {
            const want = typeof a === 'number' ? a : bite >= 0 ? (bite - t0) * dt + Number(a.slice(5) || 0) : null;
            if (want == null || shots.some(x => x.label === String(a))) continue;
            if (tt + 1e-6 >= want) shots.push({ label: String(a), t: +tt.toFixed(2), url: shot(view), wind: S.windLast?.name || null, gap: handGap(), off: Z.m?.root ? (o => +Math.hypot(o.x - Z.pos.x, o.z - Z.pos.z).toFixed(2))((Z.dogBody?.wrapper || Z.m.root).getWorldPosition(c.pos.clone())) : null, zd: +Math.hypot(c.pos.x - Z.pos.x, c.pos.z - Z.pos.z).toFixed(2), lift: Z.dogBody ? +(Z.dogBody.air || 0).toFixed(2) : null });
          }
          if (shots.length >= AT.length) break;
        }
        release();
        return { move, frames: bite - t0, shots, info, bitten: c.life < life0 };
      };
      window.__restoreA = () => { A.reset = resetA; };
    }, !!process.env.DOG);
    fs.mkdirSync(out, { recursive: true });
    const summary = [];
    for (const move of moves) {
      const r = await p.evaluate(([m, at]) => window.__bite(m, at), [move, AT]);
      const dir = `${out}/${move}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const files = r.shots.map((s, i) => { const f = `${dir}/t-${String(i).padStart(2, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(s.url.split(',')[1], 'base64')); return f; });
      const labels = r.shots.map(s => `${s.label}  ${s.t.toFixed(2)} s  ${s.wind || '-'}  手と体 ${s.gap ?? '-'} m`);
      const py = `
import sys, json
from PIL import Image, ImageDraw
labels = json.loads(sys.argv[1]); files = sys.argv[2:]
ims = [Image.open(f).resize((640, 360)) for f in files]
cols = 4; rows = (len(ims) + cols - 1) // cols
W = Image.new('RGB', (640 * cols, 360 * rows))
for i, im in enumerate(ims):
    d = ImageDraw.Draw(im); d.rectangle([0, 0, 300, 22], fill=(0, 0, 0)); d.text((6, 5), labels[i], fill=(255, 255, 255))
    W.paste(im, ((i % cols) * 640, (i // cols) * 360))
W.save('${out}/${move}.jpg', quality=84)
`;
      const sp = spawnSync('python3', ['-c', py, JSON.stringify(labels.map(l => l.replace('手と体', 'hand-body'))), ...files], { encoding: 'utf8' }); if (sp.status) console.log(sp.stderr);
      const row = { move, bitten: r.bitten, frames: r.frames, start: r.info.start, pounce: r.info.pounce, bite: r.info[0] || null, shots: r.shots.map(s => ({ at: s.label, t: s.t, pose: s.wind, gap: s.gap, off: s.off, zd: s.zd, lift: s.lift })) };
      summary.push(row); console.log(JSON.stringify(row));
    }
    fs.writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 2));
    if (errors.length) console.log('errors:', errors.slice(0, 5));
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
