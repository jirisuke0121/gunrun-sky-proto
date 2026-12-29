// 壁走りで落ちない・窓へ飛び込める（12/29、wall-catch.js・window-dive.js の aim、docs/TRAP_SPOTS_2026-12-29.md 6 章）。実プレイで落ちた形を、本物の入力（W・Space）で走らせる。
//   node bench/wall-catch-browser.cjs ['&wallCatch=0&windowAim=0']   引数を付けると前の動き（止まる・落ちるのが正しい）
//   壁を走り終えた後（wallLeave）だけは、いつもの町で、?wallLeave=0 と並べて数える（12/28 の実プレイ 14 本で町の外へ落ちた 19 回のうち 7 回が、中央の建物の西の壁を北へ走り抜けた後だった）
// 地形の直し（trap-spots.js）は切って回す：始める場所は、直す前の町で実際に落ちた所（東の隙間の板の高さが違う）
const { open } = require('../tools/temple/harness.cjs');
// 中央の建物の西の壁（x −14）を北へ走り、北の角（z −14）の先へ出る：先は下の床（−3.5 m、z −18.4〜−13）、その向こうに北の梁（0 m、z −25.2〜−22.8）
const west = () => { const g = __game, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false, autoFire: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
  const r2 = v => Math.round(v * 100) / 100, out = [], space = down => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space', key: ' ', bubbles: true }));
  const run = (y0, z0, deg, after) => { const a = deg * Math.PI / 180, vx = Math.sin(a) * 6, vz = -Math.cos(a) * 6, yaw = Math.atan2(-vx, -vz); g.zombies.length = 0; g.GAME.spawnT = 1e9; g.GAME.t = 70; c.life = 3; c.state = 'normal'; g.keys.KeyW = false; window.skyWindowDive.restore(); g.placeAt({ x: -17, y: .02, z: -8, yaw }); for (let i = 0; i < 8; i++) g.advance(1 / 60);
    c.pos.set(-15.4, y0, z0); c.vel.set(vx, 3, vz); c.onGround = false; c.edgeJump = true; c.airT = .3; c.jumpT = 0; g.keys.KeyW = true; let on = false, left = null, land = null, slow = 99, kick = null;
    for (let i = 0; i < 360; i++) { c.yaw = left && after === '左' ? yaw + Math.PI / 2 : yaw; if (left && after === '離す') g.keys.KeyW = false; if (kick !== null && i === kick) space(true); if (kick !== null && i === kick + 6) space(false);
      const was = c.state; g.advance(1 / 60); if (c.state === 'wallrun') { if (!on && after === '蹴る') kick = i + 9; on = true; left = null; } else if (was === 'wallrun') left = [r2(c.pos.y), r2(c.pos.z)]; if (on && !c.onGround && c.pos.z < z0 - .5 && c.pos.z > -13.6) slow = Math.min(slow, Math.hypot(c.vel.x, c.vel.z));
      if (c.pos.y < -9) { land = 'void'; break; } if (i > 12 && c.onGround) { land = [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)]; break; } } space(false); g.keys.KeyW = false; return { y0, z0, deg, after, on, left, land, slow: r2(slow) }; };
  for (const y0 of [1, 2, 3, 4, 5, 6]) for (const z0 of [-3, -9]) for (const deg of [12, 28]) for (const after of ['前', '離す', '左', '蹴る']) out.push(run(y0, z0, deg, after)); return { runs: out, kept: window.skyWallCatch?.stats.kept }; };
// 同じ壁の先には、北の角の鉄棒（7.2 m）もある：前は手が掛かっていた入り方で、守り（guard）が入力を切って通り過ぎさせていないか。飛びの後に守りが残っていないか（12/29 の見直しで見つけた形）
const bars = () => { const g = __game, c = g.P, r2 = v => Math.round(v * 100) / 100, J = window.skyJumpGun, list = [], space = down => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space', key: ' ', bubbles: true }));
  const fly = (at, vel, then) => { const yaw = Math.atan2(-vel[0], -vel[2]); g.zombies.length = 0; g.GAME.spawnT = 1e9; g.GAME.t = 70; c.life = 3; c.state = 'normal'; g.keys.KeyW = false; window.skyWindowDive.restore(); window.skySwing.reset(); g.placeAt({ x: -17, y: .02, z: -8, yaw }); for (let i = 0; i < 8; i++) g.advance(1 / 60);
    c.pos.set(...at); c.vel.set(...vel); c.onGround = false; c.edgeJump = true; c.airT = .3; c.jumpT = 0; g.keys.KeyW = true; let end = null, on = false, guarded = false, late = 0, press = 0;
    for (let i = 0; i < 300; i++) { c.yaw = yaw; g.advance(1 / 60); if (c.state === 'wallrun') on = true; if (J.keep?.fine) guarded = true;
      if (!end) { if (c.pos.y < -9) end = 'void'; else if (c.state === 'swing') end = 'bar'; else if (i > 12 && c.onGround) end = [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)]; if (!end) continue; if (!then || end === 'void') break; press = i + 1; }
      if (i === press) space(true); if (i === press + 5) space(false); if (i > press + 1 && J.keep?.fine && c.state !== 'wallrun') late++; if (c.pos.y < -9 || i > press + 90) break; }
    space(false); g.keys.KeyW = false; return { at: at.map(r2), on, end, guarded, late }; };
  for (const y of [3.4, 4.2, 5.15, 5.9]) for (const z of [-12.5, -9.57, -6.05]) for (const deg of [3, 18, 32]) { const a = deg * Math.PI / 180; list.push(fly([-14.5, y, z], [Math.sin(a) * 6, .5, -Math.cos(a) * 6])); }
  return { list, named: [fly([-14.36, 5.15, -6.05], [3.19, .25, -5.08]), fly([-14.70, 5.17, -9.57], [3.19, .80, -5.08])], after: [[-14.5, 2, -9], [-14.5, 3, -9], [-14.5, 5.15, -6.05], [-14.5, 4, -6]].map(at => fly(at, [1.2, 2, -5.9], true)) }; };
// ⑦ 中央屋上の東の細い坂の梁（z −8.7〜−7.3）から、橋（上面 12 m）の北の壁へ浅い角度で跳ぶ（12/29 朝の実プレイの落ち方）。W と Space だけ
const beam = () => { const g = __game, c = g.P, r2 = v => Math.round(v * 100) / 100, out = [], key = (k, t) => window.dispatchEvent(new KeyboardEvent(t, { code: k, bubbles: true })), b0 = window.skyWallCatch.stats.brinks || 0;
  for (const x of [18.5, 20.5, 22.5]) for (const z of [-8.2, -7.8]) for (const deg of [12, 16, 20, 24]) for (const at of [8, 14]) { const a = deg * Math.PI / 180, yaw = Math.atan2(-Math.cos(a), -Math.sin(a)), n = g.NAV.nodes.find(q => Math.abs(q.x - x) < .6 && Math.abs(q.z + 8) < .6 && q.y > 7 && q.y < 11.5); if (!n) continue;
    for (const k of ['KeyW', 'Space']) key(k, 'keyup'); g.keys.KeyW = false; g.zombies.length = 0; g.GAME.spawnT = 1e9; g.GAME.t += .5; c.life = 3; c.state = 'normal'; window.skySwing?.reset?.(); g.placeAt({ x, y: n.y + .3, z, yaw }); c.vel.set(0, 0, 0); for (let i = 0; i < 12; i++) { c.yaw = yaw; g.advance(1 / 60); } g.keys.KeyW = true; let land = null;
    for (let i = 0; i < 200; i++) { if (i === at) key('Space', 'keydown'); if (i === at + 4) key('Space', 'keyup'); c.yaw = yaw; g.zombies.length = 0; c.invuln = 1e9; g.advance(1 / 60); if (c.pos.y < -9) { land = 'void'; break; } if (i > at + 40 && c.onGround && c.state === 'normal') { land = [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)]; break; } }
    g.keys.KeyW = false; out.push({ x, z, deg, at, land }); }
  return { out, grabs: (window.skyWallCatch.stats.brinks || 0) - b0 }; };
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
  const town = async q => { const g = await open({ page: 'index.html', port: +(process.env.PORT || 8957), difficulty: 'hard', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&help=0' + q }); try { const o = await g.page.evaluate(west); o.bars = await g.page.evaluate(bars); o.beam = await g.page.evaluate(beam); return o; } finally { await g.close(); } };
  if (!query) { const now = await town(''), before = await town('&wallLeave=0&wallBrink=0'), fell = r => r.runs.filter(q => q.on && q.land === 'void'), beam = r => r.runs.filter(q => q.on && Array.isArray(q.land) && q.land[1] > -.2 && q.land[1] < .2 && q.land[2] < -22);
    check(now.runs.filter(q => q.on).length > 80 && !fell(now).length, `西の壁を北へ走り抜けても落ちない：${now.runs.filter(q => q.on).length} 本のうち奈落 ${fell(now).length}（?wallLeave=0 では ${fell(before).length}）・受け止めた ${now.kept} 回 ${JSON.stringify(fell(now).slice(0, 2))}`);
    check(fell(before).length >= 12 && !before.kept, '?wallLeave=0 では、前のとおり落ちる（検査が本当に見ているか）'); check(beam(now).length >= beam(before).length - 2 && beam(before).length > 0, `高い所から出れば、前と同じように北の梁に手が掛かる（${beam(before).length} → ${beam(now).length} 本）`);
    const less = now.runs.filter((q, i) => q.on && q.after === '前' && q.slow < before.runs[i].slow - .3); check(!less.length, `角までは、壁を走る速さを変えない（途中の窓でも。同じ 1 本どうしで遅くなった ${less.length} 本 ${JSON.stringify(less.slice(0, 2))}）`);
    const lost = now.bars.list.filter((q, i) => before.bars.list[i].end === 'bar' && q.end !== 'bar'), caught = before.bars.list.filter(q => q.end === 'bar').length;
    check(caught >= 12 && !lost.length && now.bars.named.every(q => q.end === 'bar'), `壁の先の鉄棒は、前に手が掛かっていた ${caught} 本とも今も掛かる ${JSON.stringify(lost.slice(0, 2))}・名指しの 2 本 ${now.bars.named.map(q => q.end).join(' ')}`);
    check(now.bars.after.some(q => q.guarded) && now.bars.after.every(q => !q.late), `守りは 1 回の飛びだけ：着いた・つかんだ後に跳んでも残っていない ${JSON.stringify(now.bars.after)}`);
    const lost7 = r => r.beam.out.filter(q => q.land === 'void').length, top7 = r => r.beam.out.filter(q => Array.isArray(q.land) && q.land[1] > 11.8).length;
    check(now.beam.out.length >= 30 && lost7(now) <= 2 && now.beam.grabs >= 5 && lost7(before) >= lost7(now) + 6 && !before.beam.grabs && top7(now) >= top7(before) + 4, `細い坂の梁から橋の壁へ浅い角度で跳ぶ ${now.beam.out.length} 本：奈落 ${lost7(before)} → ${lost7(now)}・橋の上 ${top7(before)} → ${top7(now)}（縁をつかんだ ${now.beam.grabs} 回）残り ${now.beam.out.filter(q => q.land === 'void').map(q => `${q.x},${q.z},${q.deg}°,${q.at}`).join(' ')}`);   // 残りは、壁へ寄る前に縁が手の届かない高さまで落ちた分（12° など、ほぼ壁と平行）
    if (process.env.LIST) now.runs.forEach((q, i) => { const b = before.runs[i]; if (JSON.stringify(q.land) !== JSON.stringify(b.land)) console.log('    ', q.y0, q.z0, q.deg, q.after, '出た所', JSON.stringify(b.left), JSON.stringify(b.land), '→', JSON.stringify(q.land)); }); }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
