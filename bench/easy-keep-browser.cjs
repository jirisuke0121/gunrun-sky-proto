// イージーの補助 keep：ふつうのジャンプで町の外へ落ちない（jump-gun.js の watchJump・easy-help.js、docs/EASY_HELP_2026-12-23.md）。
//   node bench/easy-keep-browser.cjs [1 通りの回数]
//   町のいろいろな床から、いろいろな向きへ走り、縁の手前（0〜0.5 m）で跳ぶ。同じ所・同じ向きを、補助なし・ありで比べる（命綱は切）。
//   (1) 補助ありの落下は、なしの 4% 以下（12/23：162 → 16 回、12/24：→ 1 回）  (2) 鉄棒・綱・ジップ・縁つかまり・壁走りに届いた回数は減らない  (3) もともと落ちない跳びは、着く所がほぼ変わらない（空中で横へ入れる回は、外へ出る分の入力が効かないので数えない）
//   (4) ノーマルでは働かない
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const N = +process.argv[2] || 220, PORT = +process.env.PORT || 8931, PAGE = process.env.PAGE || 'index.html', SEED = +process.env.SEED || 20261224;
const RUN = ({ N, hold, level, SEED }) => { const g = __game, I = __skyInternals, c = I.c, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true;
  if (skyChallenge.id !== level) throw Error('level is ' + skyChallenge.id);
  let seed = SEED; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), quiet = () => { for (const z of I.Jt) { z.dead = true; z.remove = true; } };
  const keys = k => { for (const q of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) g.keys[q] = q === k; };
  const floor = (x, z, y) => { for (const s of I.near(x - .05, z - .05, x + .05, z + .05)) if (!s.off && s.solid !== false && x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ && s.maxY <= y + .5 && s.maxY >= y - .6) return true; return false; };
  const nodes = g.NAV.nodes.filter(n => n.y > 1 && I.oe(n.x, n.y + .05, n.z, .3, 3)), out = { n: 0, fell: 0, grabbed: 0, rows: [] };
  for (let tries = 0; out.n < N && tries < N * 40; tries++) { const n = nodes[Math.floor(rnd() * nodes.length)], yaw = rnd() * Math.PI * 2, early = rnd() * .5, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let lip = 0; for (let s = .3; s < 7; s += .1) if (!floor(n.x + fx * s, n.z + fz * s, n.y)) { lip = s; break; } if (lip < 2) continue;   // 助走 2 m 以上で縁に出る所だけ
    let wall = false; for (let s = .3; s < lip; s += .3) if (!I.oe(n.x + fx * s, n.y + .3, n.z + fz * s, .3, 1.5)) wall = true; if (wall) continue;
    const face = () => { c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; };
    keys(); skySwing.reset?.(); window.skyLedgeHang?.reset?.(); skyRopeSwing.cancel?.(); skyFallSave?.reset?.(); c.life = 8; g.GAME.over = false; g.GAME.t = 20; quiet();
    c.state = 'normal'; c.pos.set(n.x, n.y + .01, n.z); c.vel.set(0, 0, 0); c.onGround = true; c.jumpBuf = 0; c.hook = null; c.ledge = null; c.ladder = null; c.h = 1.75; c.lastGround.copy(c.pos); face(); g.advance(1 / 60);
    keys('KeyW'); let jumped = false, bad = false; const falls = g.stats.falls, jumps = g.stats.jumps;
    for (let k = 0; k < 150 && !jumped; k++) { face(); quiet(); const run = (c.pos.x - n.x) * fx + (c.pos.z - n.z) * fz; if (run > lip - .15 - early) { c.jumpBuf = I.U.jumpBuffer; jumped = true; } g.advance(1 / 60); if (g.stats.falls > falls || c.state !== 'normal') { bad = true; break; } }
    if (!jumped || bad || g.stats.jumps === jumps) continue; out.n++; if (hold !== 'KeyW') keys(hold);
    let fell = false, at = null, how = '';
    for (let k = 0; k < 60 * 5; k++) { quiet(); g.advance(1 / 60); if (g.stats.falls > falls || c.pos.y < -8) { fell = true; break; } if (k > 3 && (c.onGround || c.state !== 'normal' || skySwing.active || skyRopeSwing.active?.() || document.body.dataset.skyHang === 'true')) { at = [c.pos.x, c.pos.y, c.pos.z]; how = c.onGround ? 'floor' : c.state; break; } }
    if (fell) out.fell++; else if (how !== 'floor') out.grabbed++; out.rows.push({ key: [n.x, n.y, n.z, +yaw.toFixed(2)].join(' '), fell, how, at }); }
  keys(); out.help = { ...skyEasyHelp.stats }; return out; };
module.exports = { RUN };
if (require.main === module) (async () => {
  // gapTrick=0：見るのは「ふつうのジャンプ」。決め技（12/24 夜から既定）が出た回は数えられず、残りの場所が入れ替わって割合がずれる（変わった跳びは、どれも決め技の出ない跳びだった）
  const run = async (query, port, level, holds) => { const g = await open({ page: PAGE, port, query: '&fallSave=0&gapTrick=0' + query, difficulty: level }); try { const res = {}; for (const hold of holds) res[hold || 'none'] = await g.page.evaluate(RUN, { N, hold, level, SEED }); return res; } finally { await g.close(); } };
  const holds = ['KeyW', '', 'KeyA'], a = await run('&help=0', PORT, 'easy', holds), b = await run('', PORT + 1, 'easy', holds); let moved = 0, same = 0, fa = 0, fb = 0, ga = 0, gb = 0;
  for (const k of Object.keys(a)) { const A = a[k], B = b[k], rows = new Map(B.rows.map(r => [r.key, r])); fa += A.fell; fb += B.fell; ga += A.grabbed; gb += B.grabbed;
    for (const r of A.rows) { const q = rows.get(r.key); if (!r.at || !q?.at || k === 'KeyA') continue; if (Math.hypot(r.at[0] - q.at[0], r.at[2] - q.at[2]) > .3) { moved++; if (process.env.SHOW) console.log('   動いた', k, r.key, r.how, r.at.map(v => +v.toFixed(1)).join(' '), '→', q.how, q.at.map(v => +v.toFixed(1)).join(' ')); } else same++; }
    console.log(k.padEnd(5), A.n + ' 回', '落下', A.fell, '→', B.fell, 'つかまる・よじ登る', A.grabbed, '→', B.grabbed, JSON.stringify(B.help)); for (const r of B.rows) if (r.fell) console.log('   落下', r.key); }
  console.log('合計 落下', fa, '→', fb, '・つかまる', ga, '→', gb, '・着く所が同じ', same, '変わった', moved);
  assert.ok(fa > N * .15, '前の落下が再現していない（検査の前提）'); assert.ok(fb <= fa * .04, '補助ありでも落ちている'); assert.ok(gb >= ga * .97, '鉄棒・綱・縁に届く回数が減った'); assert.ok(moved <= (same + moved) * .06, 'もともと落ちない跳びまで変えている');
  const n = await run('&help=all', PORT + 2, 'normal', ['KeyW']); assert.equal(n.KeyW.help.turned + n.KeyW.help.shortened, 0, 'ノーマルでも働いている');
  // (5) 12/24 keep60：ノーマルでも、60 秒を越えるまでは落ちない（?help=glow,keep,keep60 か ?gapAuto=1。既定は切）
  const p = await run('&help=0', PORT + 3, 'normal', ['KeyW']), q = await run('&help=glow,keep,keep60', PORT + 4, 'normal', ['KeyW']); console.log('ノーマル keep60：落下', p.KeyW.fell, '→', q.KeyW.fell, 'つかまる', p.KeyW.grabbed, '→', q.KeyW.grabbed);
  assert.ok(p.KeyW.fell > N * .1 && q.KeyW.fell <= p.KeyW.fell * .13, 'ノーマルの keep60 が効いていない'); assert.ok(q.KeyW.grabbed >= p.KeyW.grabbed * .97, '鉄棒・綱・縁に届く回数が減った');
  console.log('PASS easy-keep');
})().catch(e => { console.error(e); process.exit(1); });
