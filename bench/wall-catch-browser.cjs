// 壁走りで落ちない・窓へ飛び込める（12/29、wall-catch.js・window-dive.js の aim、docs/TRAP_SPOTS_2026-12-29.md 6 章）。実プレイで落ちた形を、本物の入力（W・Space）で走らせる。
//   node bench/wall-catch-browser.cjs ['&wallCatch=0&windowAim=0']   引数を付けると前の動き（止まる・落ちるのが正しい）
// 地形の直し（trap-spots.js）は切って回す：始める場所は、直す前の町で実際に落ちた所（東の隙間の板の高さが違う）
const { open } = require('../tools/temple/harness.cjs');
const query = process.argv[2] || ''; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
(async () => { const g = await open({ page: 'index.html', port: +(process.env.PORT || 8957), difficulty: 'hard', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&pack=0&help=0&trap=0' + query });
  try { const r = await g.page.evaluate(() => { const g = __game, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false, autoFire: false });
      for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
      const r2 = v => Math.round(v * 100) / 100, east = z => Math.atan2(-Math.cos(z), -Math.sin(z));
      // 宙（vy あり）か床から始め、W を押したまま。kick＝壁に付いてから蹴るまでの秒
      const run = ({ at, vel, yaw, kick = null, jump = 0, held = 6, sec = 4 }) => { g.zombies.length = 0; g.GAME.spawnT = 1e9; g.GAME.t = 70; c.life = 3; c.state = 'normal'; g.placeAt({ x: at[0], y: at[1] + .01, z: at[2], yaw }); window.skyWindowDive.restore();
        for (let i = 0; i < 4; i++) g.advance(1 / 60); c.pos.set(...at); c.yaw = yaw; c.vel.set(...vel); if (vel[1]) { c.onGround = false; c.edgeJump = true; c.jumpT = 0; } g.keys.KeyW = true; let frozen = 0, wall = 0, land = null, low = 9, t0 = null, kicked = false;
        const space = down => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space', key: ' ', bubbles: true }));
        for (let i = 0; i < sec * 60; i++) { if (jump && i === jump) space(true); if (jump && i === jump + held) space(false); c.yaw = yaw; if (t0 !== null && kick !== null && !kicked && i / 60 >= t0 + kick) { kicked = true; space(false); space(true); }
          g.advance(1 / 60); low = Math.min(low, c.pos.y); if (c.state === 'wallrun') { wall++; if (t0 === null) t0 = i / 60; if (Math.hypot(c.vel.x, c.vel.z) < 2) frozen++; } if (c.pos.y < -9) { land = 'void'; break; } if (i > 24 && c.onGround) { land = [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)]; break; } }
        space(false); g.keys.KeyW = false; for (let i = 0; i < 4; i++) g.advance(1 / 60); return { land, frozen: r2(frozen / 60), wall: r2(wall / 60), kicked }; };
      const E = -Math.PI / 2, W = Math.PI / 2, out = {};
      out.freeze = { '東の隙間・西の角': run({ at: [21.62, -.87, -.15], vel: [-4.68, 6.53, -3.76], yaw: .72 }), '東の隙間・東の角': run({ at: [30.2, -.77, -1.1], vel: [5.99, 6.2, -.38], yaw: -1.41 }),
        '窓枠（北へ）': run({ at: [-14.8, 5.3, -10.3], vel: [4, .5, -4.6], yaw: Math.atan2(-4, 4.6) }), '窓枠（南へ）': run({ at: [-14.8, 5.3, -13.7], vel: [4, .5, 4.6], yaw: Math.atan2(-4, -4.6) }) };
      out.kick = []; for (const yaw of [E, E - .18]) for (const kick of [.05, .15, .25, .35, .5, .7]) out.kick.push({ kick, ...run({ at: [24.12, .12, -24.5], vel: [6, 6.87, 0], yaw, kick }) });
      out.lean = [-23.7, -23.4, -23.1].map(z => ({ z, ...run({ at: [25.2, .12, z], vel: [6, 6.87, 0], yaw: E }) }));
      out.dive = []; for (const z of [-12.7, -12, -11.3]) for (const deg of [-45, -30, -15, 0, 15, 30, 45]) { const a = deg * Math.PI / 180; out.dive.push({ z, deg, ...run({ at: [-17.7, 4.2, z], vel: [Math.cos(a) * 6, 0, Math.sin(a) * 6], yaw: E, jump: 1 }) }); }
      out.away = [-70, 70].map(deg => { const a = deg * Math.PI / 180; return { deg, ...run({ at: [-17.7, 4.2, -12], vel: [Math.cos(a) * 6, 0, Math.sin(a) * 6], yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), jump: 1 }) }; });
      // 路地の地面（0 m）から壁を走って上がる：通路の床（4 m）は、最後に立った床から 3.25 m より上なので、窓へ引き込む手助けをしない（窓を向いて押し直せば、前からどおり登れる）
      out.ground = []; for (const z of [-4, -5, -6, -7, -8]) for (const deg of [8, 16, 24]) for (const jump of [1, 12]) { const a = deg * Math.PI / 180; out.ground.push({ z, deg, jump, ...run({ at: [-15.8, 0, z], vel: [Math.sin(a) * 6, 0, -Math.cos(a) * 6], yaw: -a, jump, held: 120 }) }); }
      out.stats = { ...window.skyWallCatch?.stats, aims: window.skyWindowDive.aims?.(), turns: window.skyWindowDive.turns?.() }; return out; });
    const s = v => JSON.stringify(v), inside = q => Array.isArray(q.land) && q.land[0] > -14.2 && q.land[1] > 3.5 && q.land[1] < 4.6 && q.land[2] > -13.2 && q.land[2] < -10.8;
    for (const [k, v] of Object.entries(r.freeze)) check(v.frozen < .2 && v.land !== 'void', '角で止まらない：' + k + ' ' + s(v));
    check(r.kick.filter(q => q.kicked && q.land === 'void').length === 0 && r.kick.filter(q => q.kicked).length >= 8, '北の梁：どこで蹴っても落ちない ' + r.kick.map(q => q.kick + 's→' + (q.land === 'void' ? '奈落' : s(q.land))).join(' '));
    check(r.lean.filter(q => q.land === 'void').length === 0, '北の梁：真ん中から跳んでも壁へ寄る ' + r.lean.map(q => 'z ' + q.z + '→' + (q.land === 'void' ? '奈落' : s(q.land))).join(' '));
    const n = r.dive.filter(inside).length, bad = r.dive.filter(q => q.land === 'void'); check(n >= 17 && !bad.length, '窓の前の台から、窓へ倒して跳ぶ：窓に入る ' + n + '／' + r.dive.length + '・奈落 ' + bad.length + ' 入らない ' + r.dive.filter(q => !inside(q)).map(q => q.z + ',' + q.deg + '°').join(' '));
    check(r.away.every(q => !inside(q)), '窓から離れる向きへ倒した人は、窓へ入れない ' + s(r.away));
    check(r.ground.some(q => q.wall > .2) && !r.ground.some(inside), '路地の地面からの壁走りで、同じ向きへ倒したままでは窓に入らない：' + r.ground.length + ' 回のうち 壁を走った ' + r.ground.filter(q => q.wall > .2).length + '・窓に入った ' + r.ground.filter(inside).map(q => q.z + ',' + q.deg + '°,' + q.jump).join(' ')); console.log('    ' + s(r.stats));
    const errs = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!errs.length, 'エラーなし ' + errs.slice(0, 2).join(' / ')); } finally { await g.close(); }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
