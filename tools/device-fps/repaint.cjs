// 遊んでいる間、画面の部品（HUD・3D の上に重ねた層）が 1 コマに何枚・何 ms 塗り直されているかを、層の持ち主ごとに数える（docs/DEVICE_FPS_2026-12-24.md の 8 章）。
//   3D の計算とは別に、ブラウザが毎コマ払う費用。遅い端末ほど効く。HUD に毎コマ動く物・画面いっぱいの物を足したら、前と比べる。
//   node tools/device-fps/repaint.cjs           PC（1280×720）      MOBILE=1 スマホ（844×390・2 倍）   PAGE=temple.html 寺
//   SCENE=run（既定）| dash（DASH を取った直後から）| bite（噛まれた赤が出ている間）| fall（落ちて戻る暗転の間）
//   SEC=15 測る秒数   CSS='#x{will-change:transform}' 試しに足す様式   QUERY='&…'   ROOT=<前の版のフォルダ>   LAYERS=1 層の一覧
// climb=0：ハードを選んで始めると、町の景色を替えるためにページが読み込み直され（climb-route.js、12/25）、進める処理が消えて 1 コマも測れなくなる
// 3D は描かせない（draw* を空にする）。塗りはソフトウェアなので ms は目安。比べるのは「枚/コマ」と、どの層か。
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '../..')), page0 = process.env.PAGE || 'index.html', temple = page0.startsWith('temple'), mobile = process.env.MOBILE === '1', SEC = +process.env.SEC || 15, SCENE = process.env.SCENE || 'run';
const traj = JSON.parse(fs.readFileSync(path.join(__dirname, '../../bench/data', temple ? 'trajectory-temple-extreme-120s.json' : 'trajectory-old-town-hard-120s.json'))).samples;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const measure = async ({ css = process.env.CSS || '', query = process.env.QUERY || '' } = {}) => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-US' } : { viewport: { width: 1280, height: 720 }, locale: 'en-US' });
    await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); try { localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-name', 'a'); } catch {}
      let s = 7; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () {}; });
    await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'sky.example.test') return r.fulfill({ contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }); const f = path.join(root, decodeURIComponent(u.pathname)); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ contentType: TYPE[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
    const p = await ctx.newPage(); p.setDefaultTimeout(240000); await p.goto(`https://sky.example.test/${page0}?lang=en&entry=0&hookGuide=0&unlock=all&controlpick=0&probe=0&autoQuality=0&paraglider=0&climb=0&dev=1${query}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyGameExtensionsReady === 'true'); await p.waitForTimeout(4000); if (css) await p.addStyleTag({ content: css });
    // 実プレイの道筋を、決まった歩幅（1 コマ＝1/30 秒）で進める：混んだ機械でも同じ場面を同じコマ数だけ見る
    await p.evaluate(([T, scene]) => { const G = __game, S = __skyInternals, c = S.c, sel = document.getElementById('challengeDifficulty'); sel.value = 'hard'; sel.dispatchEvent(new Event('change', { bubbles: true })); window.__hold = true; document.getElementById('bStart').click();
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let i = 0, t = 0; window.__frames = 0; window.__run = true;
      const tick = () => { requestAnimationFrame(tick); if (!window.__run) return; if (G.mode === 'play') { window.__frames++; t += 1 / 30; while (i < T.length - 2 && T[i + 1][0] <= t) i++; const a = T[i], b = T[i + 1], k = b[7] ? 0 : Math.min(1, (t - a[0]) / Math.max(1e-6, b[0] - a[0])); c.pos.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k); c.yaw = a[4] + wrap(b[4] - a[4]) * k; const u = k ? 1 / Math.max(1e-3, b[0] - a[0]) : 0, cap = v => Math.max(-9, Math.min(9, v)); c.vel.set(cap((b[1] - a[1]) * u), cap((b[2] - a[2]) * u), cap((b[3] - a[3]) * u));
          if (window.__scene) { const n = ++window.__sceneAt; if (scene === 'dash' && n === 1) { const d = window.skyDash.pickups.find(q => q.cooldown <= 0); if (d) c.pos.set(d.position[0], d.position[1] - .9, d.position[2]); } if (scene === 'bite') S.z.bloodT = .15 + .6 * (1 - (n % 43) / 43); if (scene === 'fall') S.z.fadeT = .5 * (1 - (n % 15) / 15); }
          c.invuln = 1e9; c.life = 9; G.GAME.over = false; } G.frameOnce(1 / 30); }; requestAnimationFrame(tick); }, [traj, SCENE]);
    await p.waitForFunction(() => window.__frames >= 240, null, { timeout: 200000 });
    const cdp = await ctx.newCDPSession(p), layers = new Map(), chunks = []; await cdp.send('DOM.enable'); await cdp.send('DOM.getDocument', { depth: 0 }); cdp.on('LayerTree.layerTreeDidChange', e => { for (const l of e.layers || []) layers.set(+l.layerId, l); }); await cdp.send('LayerTree.enable');
    cdp.on('Tracing.dataCollected', e => chunks.push(...e.value)); const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)), f0 = await p.evaluate(() => { window.__scene = true; window.__sceneAt = 0; return window.__frames; });
    await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'blink'] }, transferMode: 'ReportEvents' }); await p.waitForFunction(n => window.__frames >= n, f0 + SEC * 30, { timeout: 280000 });
    const n = await p.evaluate(() => { window.__run = false; return window.__frames; }) - f0; await cdp.send('Tracing.end'); await done;
    const name = async l => { if (!l?.backendNodeId) return l ? '(root)' : '（もう無い層）'; try { const { node } = await cdp.send('DOM.describeNode', { backendNodeId: l.backendNodeId }), at = node.attributes || [], g = k => { const i = at.indexOf(k); return i >= 0 ? at[i + 1] : ''; }; return node.nodeName.toLowerCase() + (g('id') ? '#' + g('id') : g('class') ? '.' + g('class').split(' ')[0] : ''); } catch { return '（消えた部品）'; } };
    const by = {}, sum = { tiles: 0, ms: 0 }, spent = {}, times = {}; for (const e of chunks) { if (e.ph !== 'X') continue; spent[e.name] = (spent[e.name] || 0) + e.dur / 1000; times[e.name] = (times[e.name] || 0) + 1; if (e.name !== 'RasterTask') continue; const id = e.args?.tileData?.layerId, l = layers.get(id), who = await name(l), key = who + (l ? ` ${Math.round(l.width / 10) * 10}×${Math.round(l.height / 10) * 10}` : ''); const q = by[key] ??= { tiles: 0, ms: 0 }; q.tiles++; q.ms += (e.dur || 0) / 1000; sum.tiles++; sum.ms += (e.dur || 0) / 1000; }
    const list = []; for (const l of layers.values()) if (l.drawsContent) list.push(`${await name(l)} ${Math.round(l.width)}×${Math.round(l.height)}`);
    return { n, sum, by, spent, times, layers: list };
  } finally { await browser.close(); }
};
module.exports = { measure };
if (require.main === module) (async () => {
  const o = await measure(), ms = k => ((o.spent[k] || 0) / o.n).toFixed(2);
  console.log(`${page0} ${mobile ? 'スマホ 844×390（2 倍）' : 'PC 1280×720'} ${{ run: '走る', dash: 'DASH', bite: '噛まれた直後', fall: '落ちた直後' }[SCENE]} ${o.n} コマ：塗り直し ${(o.sum.tiles / o.n).toFixed(2)} 枚・${(o.sum.ms / o.n).toFixed(2)} ms／コマ｜様式 ${ms('UpdateLayoutTree')}・配置 ${ms('Layout')}・塗りの準備 ${ms('Paint')}・層分け ${ms('Layerize')} ms（組み直し ${((o.times['PaintArtifactCompositor::Update'] || 0) / o.n).toFixed(2)} 回）／コマ`);
  for (const [k, v] of Object.entries(o.by).sort((a, b) => b[1].ms - a[1].ms).slice(0, +process.env.TOP || 12)) console.log(`   ${(v.tiles / o.n).toFixed(2).padStart(6)} 枚 ${(v.ms / o.n).toFixed(2).padStart(6)} ms  ${k}`);
  if (process.env.LAYERS) console.log('描く層', o.layers.length, '\n   ' + o.layers.join('\n   '));
})().catch(e => { console.error(e); process.exit(1); });
