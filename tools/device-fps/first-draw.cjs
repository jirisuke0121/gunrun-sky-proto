// 走っている途中で初めて描く物（12/29、docs/TRAP_SPOTS_2026-12-29.md の 10-10）：新しいシェーダーの組み立ては、iPhone で 1 つ 0.2〜0.5 秒止まる。
// ホームの下準備（home-warm.js）が済んだ後のハードを 1 回、道具・武器・技・出来事をひととおり使わせながら走らせ、初めて組んだシェーダーと、大きな画像・頂点の転送を、そのとき使った物の名前つきで出す。
//   node tools/device-fps/first-draw.cjs [index.html|temple.html]　PC=1＝影ありの PC（既定はスマホ）・DIFF=easy|normal|hard|extreme・ROOT=<別の版>・Q=<足す URL>・SEED=乱数・OUT=<JSON>
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process'); const { launch } = require('../entry/browser.cjs');
const ROOT = path.resolve(process.env.ROOT || path.resolve(__dirname, '../..')), MAP = process.argv[2] || 'index.html', PC = process.env.PC === '1', port = +(process.env.PORT || 23900), SEED = +(process.env.SEED || 1);
const watch = () => {
  const C = window.__glc = { link: 0, tex: 0, buf: 0, pipe: 0, fresh: [], on: false, obj: null }, P = WebGL2RenderingContext.prototype, wrap = (n, f) => { const o = P[n]; if (o) P[n] = function (...a) { f(a); return o.apply(this, a); }; };
  wrap('linkProgram', () => C.link++); wrap('bufferData', a => { C.buf += a[1]?.byteLength || (typeof a[1] === 'number' ? a[1] : 0); });
  for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) wrap(n, a => { const im = a.find(v => v && typeof v === 'object' && (v.byteLength || v.width)); C.tex += im?.byteLength || (im?.width ? im.width * im.height * 4 : 0); });
  // 描き方の組＝シェーダー × 混ぜ方 × 色の書き込み × 描く先 × 面・線・点 × 頂点の並び。Metal はこの組ごとに 1 回、組み立てが要る（ANGLE の RenderPipelineDesc と同じ分け方）
  const ids = new WeakMap(); let last = 0; const id = o => { if (!o) return 0; let v = ids.get(o); if (!v) ids.set(o, v = ++last); return v; };
  const st = { prog: 0, blend: 0, eq: '', fn: '', mask: '1111', fb: 0 }, plain = { at: {}, key: null }, vaos = new WeakMap(); let vao = plain; const BLEND = 3042, FB = 36160, DRAW_FB = 36009;
  wrap('useProgram', a => st.prog = id(a[0])); wrap('enable', a => { if (a[0] === BLEND) st.blend = 1; }); wrap('disable', a => { if (a[0] === BLEND) st.blend = 0; });
  for (const n of ['blendEquation', 'blendEquationSeparate']) wrap(n, a => st.eq = a.join()); for (const n of ['blendFunc', 'blendFuncSeparate']) wrap(n, a => st.fn = a.join()); wrap('colorMask', a => st.mask = a.map(Number).join(''));
  wrap('bindFramebuffer', a => { if (a[0] === FB || a[0] === DRAW_FB) st.fb = a[1] ? 1 : 0; }); wrap('bindVertexArray', a => { if (!a[0]) vao = plain; else { vao = vaos.get(a[0]); if (!vao) vaos.set(a[0], vao = { at: {}, key: null }); } });
  const at = i => { vao.key = null; return vao.at[i] ||= { on: 0, p: '', d: 0 }; };
  wrap('enableVertexAttribArray', a => at(a[0]).on = 1); wrap('disableVertexAttribArray', a => at(a[0]).on = 0); wrap('vertexAttribDivisor', a => at(a[0]).d = a[1]); wrap('vertexAttribPointer', a => at(a[0]).p = a.slice(1).join()); wrap('vertexAttribIPointer', a => at(a[0]).p = 'i' + a.slice(1).join());
  const seen = new Set(), draw = mode => { vao.key ??= Object.entries(vao.at).filter(([, v]) => v.on).map(([i, v]) => i + ':' + v.p + '/' + v.d).join(';'); const k = st.prog + '|' + (st.blend ? st.eq + '/' + st.fn : '-') + '|' + st.mask + '|' + st.fb + '|' + (mode > 3 ? 't' : mode ? 'l' : 'p') + '|' + vao.key; if (seen.has(k)) return; seen.add(k); C.pipe++; if (C.on) C.fresh.push(C.obj); };
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(n, n.startsWith('drawElements') ? a => a[1] && a[4] !== 0 && draw(a[0]) : a => a[2] && a[3] !== 0 && draw(a[0]));
};
const inPage = async ({ seed, temple }) => {
  const g = __game, I = __skyInternals, c = g.P, r = g.debug.renderer, C = __glc, log = [], used = []; let v = seed * 7919 + 13; const rnd = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
  const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })), docKey = code => { document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  let known = new Set(r.info.programs.map(p => p.id)), what = '始まり';
  const nameOf = o => { const n = []; for (let p = o; p && p.parent && n.length < 3; p = p.parent) if (p.name) n.unshift(p.name); return n.join(' > ') || o.type + (o.geometry ? '/' + o.geometry.type : ''); };
  const who = () => { const out = new Set(); for (const s of [g.debug.scene, I.fo]) s?.traverse(o => { for (const m of [].concat(o.material || [])) { const p = r.properties.get(m).currentProgram; if (p && !known.has(p.id)) out.add(nameOf(o) + '［' + m.type + (o.morphTargetInfluences ? '・モーフ' : '') + (o.isSkinnedMesh ? '・骨' : '') + (m.map ? '・絵' : '') + '］'); } }); known = new Set([...known, ...r.info.programs.map(p => p.id)]); return [...out].slice(0, 6); };
  // 新しいシェーダーが、今までの一番近い物とどこが違うか（three.js の cacheKey の並びの、番号：前 → 今）
  const built = new Map(r.info.programs.map(p => [p.id, p.cacheKey])), why = () => { const out = []; for (const p of r.info.programs) if (!built.has(p.id)) { const A = p.cacheKey.split(','); let best = null; for (const k of built.values()) { const B = k.split(','); if (B.length !== A.length) continue; const d = A.flatMap((v, j) => v === B[j] ? [] : [`${j}：${B[j].slice(0, 60)} → ${v.slice(0, 60)}`]); if (!best || d.length < best.length) best = d; } out.push((best || ['似た物なし']).slice(0, 5).join(' ')); } for (const p of r.info.programs) built.set(p.id, p.cacheKey); return out; };
  const pick = r.renderBufferDirect; r.renderBufferDirect = function (a, b, c2, d, o, e) { C.obj = o; return pick.call(this, a, b, c2, d, o, e); }; C.on = true;
  let mortal = false, n = 0, pipes = 0; const firsts = {};
  const frame = () => { n++; c.life = Math.max(c.life, 5); if (!mortal) c.invuln = 1e9; const a = { link: C.link, tex: C.tex, buf: C.buf }; g.frameOnce(1 / 60); const link = C.link - a.link, tex = (C.tex - a.tex) >> 10, buf = (C.buf - a.buf) >> 10, fresh = C.fresh.splice(0); pipes += fresh.length; for (const o of fresh) { const k = nameOf(o); (firsts[k] ||= { n: 0, t: +g.GAME.t.toFixed(1), what }).n++; } if (link || tex > 256 || buf > 256) log.push({ t: +g.GAME.t.toFixed(1), what, link, tex, buf, who: link ? who() : [], why: link ? why() : [] }); };
  const run = (k, each) => { for (let i = 0; i < k; i++) { each?.(i); frame(); } };
  const calm = () => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyC']) key(k, false); };
  const nodes = g.NAV.nodes.filter(q => q.y > -1 && q.y < 14 && Math.abs(q.x) < 60 && Math.abs(q.z) < 40);
  const put = q => { calm(); window.skySwing?.reset?.(); g.placeAt({ x: q.x, y: q.y + .05, z: q.z, yaw: rnd() * 6.28 }); };
  const step = (name, f, k = 40) => { what = name; used.push(name); try { f(); } catch (e) { used.push('  失敗 ' + name + ' ' + e.message.slice(0, 80)); } run(k); };
  const mouse = down => { g.mouse && (g.mouse.down = down); document.getElementById('tFire')?.dispatchEvent(new PointerEvent(down ? 'pointerdown' : 'pointerup', { bubbles: true, pointerId: 7, isPrimary: true })); };
  run(120); const flat = nodes.filter(q => g.NAV.out[q.id].length > 12), spot = () => put(flat[Math.floor(rnd() * flat.length)]);
  for (let i = 0; i < 6; i++) { spot(); step('武器箱', () => window.skyWeaponDrops?.spawnNow?.(), 90); const box = window.skyWeaponDrops?.crates?.().at(-1); if (box) step('拾う ' + box.weapon, () => put({ x: box.x, y: box.y - 1, z: box.z }), 30); step('撃つ・刺す', () => mouse(true), 25); mouse(false); step('弾込め', () => key('KeyR', true), 20); key('KeyR', false); }
  spot(); step('衝撃玉', () => docKey('Digit1'), 120);
  for (let k = 0; k < 12 && !window.skyDecoy?.active; k++) { spot(); run(10); step('分身', () => docKey('Digit2'), 2); } run(120); step('分身が消える', () => window.skyDecoy?.clear?.(), 10);
  spot(); run(10); step('ジャンプ弾', () => docKey('Digit4'), 90);
  spot(); run(10); step('緊急退避', () => docKey('Digit3'), 120);
  for (const b of (window.skyBlastBarrels?.barrels || []).slice(0, 2)) { put({ x: b.x + 6, y: b.y ?? 0, z: b.z }); step('爆風樽', () => window.skyBlastBarrels.detonate(b), 60); }
  for (let i = 0; i < 6; i++) { spot(); step('フック', () => key('KeyQ', true), 6); key('KeyQ', false); run(70); }
  mortal = true;
  // 残りは、でたらめに走り・跳び・滑り・道具を使う人で：2 分を過ぎて夜明けの場面が終わるまで
  let keys = 0, at = 0; what = '走り回る'; if (window.skyStrike) window.skyStrike.charges = 1;
  while (g.mode === 'play' && !g.GAME.over && n < 9000) {
    if (n - at > 150 || c.pos.y < -8) { at = n; if (rnd() < .6) put(nodes[Math.floor(rnd() * nodes.length)]); key('KeyW', true); }
    if (n % 9 === 0) { const q = rnd(); what = '走り回る'; if (q < .34) { key('Space', true); what = '走り回る・ジャンプ'; } else if (q < .42) { key('KeyC', true); what = '走り回る・スライド'; } else if (q < .47) { key('KeyQ', true); what = '走り回る・フック'; } else if (q < .5) docKey(what = ['Digit1', 'Digit2', 'Digit3', 'Digit4'][Math.floor(rnd() * 4)]); else if (q < .62) mouse(true); c.yaw += (rnd() - .5) * 1.4; }
    if (n % 9 === 5) { key('Space', false); key('KeyC', false); key('KeyQ', false); mouse(false); }
    if (n % 3) { n++; if (!mortal) c.invuln = 1e9; c.life = Math.max(c.life, 5); g.advance(1 / 60); } else frame();
  }
  what = '終わりの場面'; run(700); return { log, used, pipes, before: C.pipe - pipes, firsts, t: g.GAME.t, mode: g.mode, frames: n, stats: window.skyHomeWarm?.stats,
    did: { 分身: skyDecoy.stats.used, 衝撃玉: skyFlashbang.stats.thrown, 緊急退避の残り: window.skyRescue?.charges, 倒した: g.GAME.kills ?? null, 夜明けの場面: window.skyClearScene?.active ?? null } };
};
(async () => { const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }), url = `http://127.0.0.1:${port}/`; for (let i = 0; i < 100 && !await fetch(url + 'favicon.svg').then(r => r.ok, () => false); i++) await new Promise(r => setTimeout(r, 100)); const browser = await launch();
  try { const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 560, height: 260 }, hasTouch: !PC, isMobile: !PC }), errors = []; await ctx.addInitScript(watch); await ctx.addInitScript(() => { try { for (const [k, v] of Object.entries({ 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-name': 'BOT', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}' })) localStorage.setItem(k, v); } catch {} });
    await ctx.route('https://**/*', q => q.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' })); const page = await ctx.newPage(); page.setDefaultTimeout(240000); page.on('pageerror', e => errors.push(e.message));
    await page.goto(url + `${MAP}?challengeDebug=1&unlock=all&sniper=1&manualFire=1${process.env.Q || ''}`); await page.waitForFunction(() => { const s = window.skyHomeWarm?.stats, k = (window.__skyInternals?.zombieModels?.() || []).length; return k >= 6 && s?.rest && s.models >= k && window.skyStartReadiness?.ready; }); await page.waitForTimeout(3000);
    await page.evaluate(d => { const s = document.getElementById('challengeDifficulty'); s.value = d; s.dispatchEvent(new Event('change', { bubbles: true })); }, process.env.DIFF || 'hard'); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__hold = true; __game.startGame(); }); const o = await page.evaluate(inPage, { seed: SEED, temple: MAP === 'temple.html' }); if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(o));
    console.log(MAP, PC ? 'PC（影あり）' : 'スマホ', '描いたコマ', o.frames, '終わり', o.mode, o.t.toFixed(1)); for (const u of o.used.filter(u => u.startsWith('  '))) console.log(u); let k = 0; for (const e of o.log) { k += e.link; console.log(`  ${e.t}s ${e.what}：シェーダー ${e.link}・画像 ${e.tex} KB・頂点 ${e.buf} KB ${e.who.join(' ／ ')}${e.why.length ? '　違い ' + e.why.join('｜') : ''}`); }
    console.log('使った回数', JSON.stringify(o.did)); console.log('始まる前に出ていた描き方の組', o.before, '・走っている間に初めて出た組', o.pipes); for (const [name, v] of Object.entries(o.firsts).sort((a, b) => a[1].t - b[1].t)) console.log(`    ${v.t}s ${v.what}：${name} × ${v.n}`);
    console.log('途中で組んだシェーダー', k, 'エラー', errors.slice(0, 3)); } finally { await browser.close(); server.kill(); } })().catch(e => { console.error(String(e.stack || e).slice(0, 1500)); process.exit(1); });
