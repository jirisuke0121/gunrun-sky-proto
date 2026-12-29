// 抜け穴 3 か所（寺の講堂の鉄棒→西壁の風抜き／五重塔二層のロープ→東僧房の風抜き／旧市街の窓破り）を、
// 実ゲームの入力で通し、ゲームのカメラと横のカメラの連続写真を撮る（AGENTS.md：見た目を直すときは、先に近くから連続写真を撮って原因を見る）。
//   node tools/vent-shots.cjs [hall|tower|window ...]   OUT=browser-evidence/vents  QUERY="..."  STEP=0.1  DUR=3.6
// $OUT/<名前>/game-NN.jpg・side-NN.jpg と、並べた $OUT/<名前>-game.jpg・-side.jpg を書き、1 コマごとの状態を JSON で出す。
const fs = require('node:fs'), { spawnSync } = require('node:child_process');
const { open } = require('./temple/harness.cjs');
const out = process.env.OUT || 'browser-evidence/vents', step = +(process.env.STEP || .1), dur = +(process.env.DUR || 3.6);
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['hall', 'tower', 'window'];

const ROUTES = {
  hall: { page: 'temple.html', start: [[41.75, 54.05, 3.6], [24, 54.05]], grab: { bar: 'kodo-timber-grip', angle: +(process.env.ANGLE || .75) } },
  tower: { page: 'temple.html', start: [[70.75, 31.05, 7.6], [74.6, 31.05]], grab: { rope: 102, angle: .17 } },
  window: { page: 'index.html', place: { x: -20.3, y: 4.2, z: -12, yaw: -Math.PI / 2 }, jumpAtX: +(process.env.JUMP_X || -17.85) }
};

async function shoot(name) {
  const R = ROUTES[name];
  const { page, close, errors } = await open({ page: R.page, query: '&paraglider=0&channel=dev&qa=1&clearScene=0' + (process.env.QUERY ? '&' + process.env.QUERY : ''),
    port: 8830 + names.indexOf(name), viewport: { width: 960, height: 540 } });
  try {
    await page.evaluate(() => {
      const g = __game; g.S && (g.S.sendLog = false);
      if (g.SCR) g.SCR.off = g.PACE.off = g.MARK.off = true;
      if (g.GAME) g.GAME.spawnT = g.GAME.surgeT = 1e9;
      for (const z of g.zombies) { __skyInternals.ue.remove(z.m.root); }
      g.zombies.length = 0;
      window.__frame = dt => { g.frameOnce(dt); g.P.invuln = 99; };
    });
    if (R.start) await page.evaluate(a => __game.placeAt(SKY_TEMPLE.startPose(...a)), R.start);
    else await page.evaluate(p => { const c = __game.P; c.pos.set(p.x, p.y + .01, p.z); c.vel.set(0, 0, 0); c.yaw = p.yaw; c.pitch = 0; c.state = 'normal'; c.onGround = true;
      __skyInternals.c.lastGround?.copy(c.pos); }, R.place);
    await page.evaluate(() => { for (let i = 0; i < 12; i++) __frame(1 / 120); });
    await page.keyboard.down('w');
    let t0;
    if (R.grab) {
      await page.evaluate(() => { for (let i = 0; i < 34; i++) __frame(1 / 120); });
      await page.keyboard.press('Space');
      const caught = await page.evaluate(({ bar, rope, angle }) => {
        for (let i = 0; i < 240; i++) {
          __frame(1 / 120);
          if (rope) { const r = skyRopeStations.current(); if (r?.id === rope && r.th >= angle) return i; }
          else if (skySwing.active?.bar.id === bar && skySwing.active.angle >= angle) return i;
        }
        return -1;
      }, R.grab);
      if (caught < 0) throw new Error(name + ': did not reach the release angle');
      await page.keyboard.press('Space');
    } else {
      const ok = await page.evaluate(x => { for (let i = 0; i < 240; i++) { __frame(1 / 120); if (__game.P.pos.x > x) return true; } return false; }, R.jumpAtX);
      if (!ok) throw new Error('window: never reached the edge');
      await page.keyboard.press('Space');
    }
    // 連続写真。横のカメラは人の右 4.2 m（進む向きに直角）・腰の高さから。
    await page.evaluate(() => {
      const g = __game, G = g.debug.camera;
      const side = new (G.constructor)(55, G.aspect, 3.2, 400);   // 近い面（3.2 m）より手前の壁は切って描かない＝壁の向こうの人が見える
      window.__shoot = (dt, n) => {
        for (let i = 0; i < n; i++) __frame(dt);
        const c = g.P, r = g.debug.renderer, sc = g.debug.scene;
        r.render(sc, G); const game = r.domElement.toDataURL('image/jpeg', .85);
        const sp = Math.hypot(c.vel.x, c.vel.z), fx = sp > .5 ? c.vel.x / sp : -Math.sin(c.yaw), fz = sp > .5 ? c.vel.z / sp : -Math.cos(c.yaw);
        side.aspect = G.aspect; side.updateProjectionMatrix();
        side.position.set(c.pos.x - fz * 4.2 + fx * .6, c.pos.y + 1.1, c.pos.z + fx * 4.2 + fz * .6); side.lookAt(c.pos.x, c.pos.y + .8, c.pos.z);
        const hv = document.body.dataset.skyHumanView; r.render(sc, side); const sideUrl = r.domElement.toDataURL('image/jpeg', .85);
        return { game, side: sideUrl, s: { p: c.pos.toArray().map(v => +v.toFixed(2)), v: c.vel.toArray().map(v => +v.toFixed(1)), state: c.state, h: +c.h.toFixed(2), eye: +(c.eye ?? 0).toFixed(2),
          yaw: +c.yaw.toFixed(2), pitch: +c.pitch.toFixed(2), ground: c.onGround, flip: !!c.swingFlight, dive: !!window.skyWindowDive?.diving?.(), clip: document.body.dataset.skyHumanAction + "/" + document.body.dataset.skyHumanClip + (document.body.dataset.skyHumanFlipPhase ? "@" + document.body.dataset.skyHumanFlipPhase : "") } };
      };
    });
    const dir = `${out}/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const frames = [], times = [];
    const sub = Math.max(1, Math.round(step * 120));
    for (let i = 0, t = 0; t <= dur + 1e-6; i++, t += sub / 120) {
      const r = await page.evaluate(n => __shoot(1 / 120, n), i === 0 ? 0 : sub);
      const k = String(i).padStart(2, '0');
      fs.writeFileSync(`${dir}/game-${k}.jpg`, Buffer.from(r.game.split(',')[1], 'base64'));
      fs.writeFileSync(`${dir}/side-${k}.jpg`, Buffer.from(r.side.split(',')[1], 'base64'));
      frames.push(r.s); times.push(+t.toFixed(2));
    }
    await page.keyboard.up('w');
    fs.writeFileSync(`${dir}/states.json`, JSON.stringify(frames.map((s, i) => ({ t: times[i], ...s })), null, 0));
    for (const kind of ['game', 'side']) {
      const py = `
import sys, glob
from PIL import Image, ImageDraw
d, kind, times = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
files = sorted(glob.glob(d + '/' + kind + '-*.jpg'))
ims = [Image.open(f).resize((480, 270)) for f in files]
cols = 6; rows = (len(ims) + cols - 1) // cols
W = Image.new('RGB', (480 * cols, 270 * rows))
for i, im in enumerate(ims):
    dr = ImageDraw.Draw(im); dr.rectangle([0, 0, 64, 18], fill=(0, 0, 0)); dr.text((5, 4), times[i] + ' s', fill=(255, 255, 255))
    W.paste(im, ((i % cols) * 480, (i // cols) * 270))
W.save(d + '-' + kind + '.jpg', quality=82)
`;
      const r = spawnSync('python3', ['-c', py, dir, kind, times.join(',')], { encoding: 'utf8' }); if (r.status) console.log(r.stderr);
    }
    console.log(name, frames.map((s, i) => `${times[i]} ${s.state} h${s.h} g${+s.ground} p${s.p.join(',')} v${s.v.join(',')} yaw${s.yaw} pitch${s.pitch} ${s.flip ? 'flip ' : ''}${s.dive ? 'dive ' : ''}${s.clip || ''}`).join('\n'));
    if (errors.length) console.log('errors', errors.slice(0, 5));
  } finally { await close(); }
}
(async () => { for (const n of names) await shoot(n); })().catch(e => { console.error(e); process.exitCode = 1; });
