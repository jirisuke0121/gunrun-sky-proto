// 追い詰められて詰みやすい所の直し（12/29、trap-spots.js、docs/TRAP_SPOTS_2026-12-29.md の 7 章）が効いているか。
//   node bench/trap-spots-browser.cjs [query]
//   (1) 表の箱・跳びが、今の地図で全部見つかる（ほかの直しで箱が動くと、黙って効かなくなる）
//   (2) 直した所を、実プレイで止まった・行き止まりに入った向きで走らせて、先へ抜ける。?trap=0 では抜けない（検査が本当にその直しを見ているか）
//       前は「地形の直しも、角の抜けの広げ方（corner-slip.js の 0.62 m）も無い町」。走る間は追手を毎コマ消す（道に湧いた追手に前をふさがれて止まる回が、廊下の道で 40 回に 1〜4 回あった。追手なしなら 640 回中 0）
//   (3) 追手も、その道を通れる（経路の点から点へ、直に近い道のりで行ける）
//   (4) 挟み撃ちの追手を、足した外周の板の道には置かない（表の quiet。すぐ北の通りには置く）
const { open } = require('../tools/temple/harness.cjs');
// at … 始まり（足元）／ to … 走って向かう点の並び（スティックは前、向きだけ変える）／ sec … 何秒で最後の点の 1 m 以内に着くか ／ both … ?trap=0 でも着く（直す前は遠回り・止まるだけ）
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), RUNS = require('./data/trap-spots.json').filter(q => !ONLY.length || ONLY.includes(q.id));
const off = process.argv[2] || ''; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
const run = async (port, query) => { const g = await open({ page: 'index.html', port, difficulty: 'normal', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0' + query });
  try { const r = await g.page.evaluate(RUNS => { const g = __game, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false, autoFire: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
      const out = RUNS.map(q => { g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.t = 20; c.life = 3; c.state = 'normal'; const P = q.to, face = p => Math.atan2(-(p[0] - c.pos.x), -(p[2] - c.pos.z));
        g.placeAt({ x: q.at[0], y: q.at[1] + .01, z: q.at[2], yaw: Math.atan2(-(P[0][0] - q.at[0]), -(P[0][2] - q.at[2])) }); c.vel.set(0, 0, 0); c.jumpBuf = 0; for (let i = 0; i < 6; i++) g.advance(1 / 60);
        const stood = c.onGround && Math.abs(c.pos.y - q.at[1]) < .3; g.keys.KeyW = true; let k = 0, t = 0, still = 0, low = 99, life = c.life;
        for (let i = 0; i < q.sec * 60 && k < P.length; i++) { const d = Math.hypot(P[k][0] - c.pos.x, P[k][2] - c.pos.z); if (d < 1 && Math.abs(c.pos.y - P[k][1]) < 1.2) { k++; if (k === P.length) break; } if (c.state === 'normal') c.yaw = face(P[Math.min(k, P.length - 1)]); g.zombies.length = 0; g.advance(1 / 60); t = (i + 1) / 60; if (Math.hypot(c.vel.x, c.vel.z) < 1.5) still++; low = Math.min(low, c.pos.y); }
        g.keys.KeyW = false; return { id: q.id, name: q.name, stood, ok: k === P.length && c.life === life, k, t: +t.toFixed(2), still: +(still / 60).toFixed(2), end: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)).join(','), low: +low.toFixed(1) }; });
      const N = g.NAV.nodes, F = new Float32Array(N.length), field = q => { const e = q.to[q.to.length - 1], a = g.nodeAt(q.at[0], q.at[1] + .1, q.at[2]), b = g.nodeAt(e[0], e[1] + .1, e[2]); if (!(a >= 0 && b >= 0)) return null; F.fill(Infinity); __skyInternals.decoyField(b, F); return F[a] < 1e8 ? +F[a].toFixed(1) : null; };
      const quiet = N.filter(n => n.x > -66 && n.x < -32 && n.z >= 18 && n.z <= 20 && Math.abs(n.y) < .6), street = N.filter(n => n.x > -56 && n.x < -20 && n.z > 9 && n.z < 17 && Math.abs(n.y) < .6), under = n => !!window.skyUnderArch?.(n);
      return { info: { on: SKY_TRAP_FIX.on, missing: SKY_TRAP_FIX.missing, quiet: [quiet.filter(under).length, quiet.length], street: [street.filter(under).length, street.length] }, out, zombie: RUNS.map(q => { try { return field(q); } catch (e) { return String(e).slice(0, 60); } }) }; }, RUNS); return { ...r, errors: g.errors.filter(e => !/404|Failed to load/.test(String(e))) }; } finally { await g.close(); } };
(async () => { const port = +(process.env.PORT || 8947), now = await run(port, off), before = off ? null : await run(port + 1, '&trap=0&cornerSlip=0.56');
  check(now.info.missing.length === 0, '表の箱・跳びが全部見つかる ' + JSON.stringify(now.info.missing)); check(!now.errors.length, 'エラーなし ' + now.errors.slice(0, 2).join(' / '));
  { const q = now.info.quiet, s = now.info.street, b = before?.info; if (now.info.on.includes('f-boards')) check(q[1] > 20 && q[0] === q[1] && s[1] - s[0] > 50 && (!b || b.quiet[0] === 0 && b.street[0] === s[0]), `挟み撃ちの追手を、外周の板の道 ${q[1]} 点には置かず、すぐ北の通りの ${s[1] - s[0]} / ${s[1]} 点には置く（?trap=0 では 板の道 ${b?.quiet.join(' / ') ?? '-'}・通り ${b?.street.join(' / ') ?? '-'} が置かない点）`); }
  const ids = [...new Set(RUNS.map(q => q.id))], bare = ONLY.length ? [] : now.info.on.filter(id => !ids.includes(id)); check(bare.length === 0, '表の直しは全部この検査に道がある ' + bare.join(' '));
  // 建物の角の直し（map-prune.js の CHANGE_CORNER）が同じ所を先に直している物（g-well）は、表に入っていないので飛ばす
  now.out.forEach((o, i) => { if (!now.info.on.includes(o.id)) { console.log(`--  ${o.id} ${o.name}：いまの町では使っていない（SKY_TRAP_FIX.on に無い）`); return; } const b = before?.out[i]; check((o.stood || RUNS[i].air) && o.ok, `${o.id} ${o.name}：${o.t} 秒で抜けた（止まった ${o.still} 秒・着いた所 ${o.end}・追手の道のり ${now.zombie[i]}）`); if (b && !RUNS[i].both) check(!b.ok || b.still > o.still + .25 || b.t > o.t * 1.3, `  前（?trap=0）は ${b.ok ? b.t + ' 秒・止まった ' + b.still + ' 秒' : '抜けない（' + b.end + '）'}`); });
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
