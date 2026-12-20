// Review sheet for the night -> morning look, from WHERE THE PLAYER LOOKS (the game camera behind the runner, HUD on),
// not from the sky. 11/29: three rounds of dawn effects were judged on sky / far-scenery pictures and were invisible in
// play ("you only notice it if you keep looking at the sky"). Any change to dawn-clock.js / dawn.js / the sunlit shader
// should be looked at with this before and after.
//   node bench/dawn-views.cjs [outPrefix] [query] [phone|high]      e.g.  node bench/dawn-views.cjs /tmp/after "" phone
// Rows: the night (p 0), just before the sunrise (p .45), just after it (p .6), near dawn (p .85), dawn (p 1).
// Columns: facing the sun, facing away from it, a street between walls. Hard, chasers on.
// Writes <outPrefix>_<row>_<col>.png and <outPrefix>_sheet.png (python3 + Pillow), and prints the light at each row.
// Software GL here: look only, not speed.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..'), out = process.argv[2] || 'dawn', query = process.argv[3] || '', quality = process.argv[4] || 'phone';
const STAGES = [0, .45, .6, .85, 1];
const SPOTS = [[-4, 0, -6, 0], [-4, 0, -6, 180], [-37, 4.63, 0, 90]]; // [x, y, z, yaw deg]: toward the sun (the castle), away, a street
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'}[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, {'content-type': type}); res.end(await fs.promises.readFile(name)); } catch { res.writeHead(404); res.end(); } });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const lights = [];
    for (let r = 0; r < STAGES.length; r++) { // one page per stage: ?clockAt= freezes the clock, the game itself runs
      const ctx = await browser.newContext({viewport: {width: 844, height: 390}, isMobile: true, hasTouch: true, locale: 'ja-JP', deviceScaleFactor: 1});
      await ctx.addInitScript(q => { try { localStorage.setItem('gunrun-render-quality-v1', q); } catch {} }, quality);
      await ctx.route('https://**/*', x => x.fulfill({status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}'}));
      const p = await ctx.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => console.log('PAGEERR', e.message));
      await p.goto(base + `index.html?unlock=all&lang=ja&controlpick=0&hookGuide=0&paraglider=0&clockAt=${STAGES[r]}${query}`);
      await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      await p.waitForTimeout(1200);
      await p.locator('[data-difficulty=hard]').first().tap(); await p.locator('#bStart').tap(); await p.waitForTimeout(3000);
      for (let c = 0; c < SPOTS.length; c++) {
        await p.evaluate(([x, y, z, yaw]) => { const G = window.__game, c = G.P; try { G.placeAt({x, y: y + .05, z, yaw}); } catch {} c.invuln = 99; c.yaw = yaw; c.pitch = -.12; }, [SPOTS[c][0], SPOTS[c][1], SPOTS[c][2], SPOTS[c][3] * Math.PI / 180]);
        await p.waitForTimeout(1500);
        await p.screenshot({path: `${out}_${r}_${c}.png`});
      }
      lights.push(await p.evaluate(() => { const S = window.__skyInternals.ue, R = window.__game.debug.renderer; let sun = null; S.traverse(o => { if (o.isDirectionalLight && o.castShadow && !sun) sun = o; });
        return { p: window.skyDawnClock?.progress(), sun: +sun.intensity.toFixed(2), sky: +(window.skyAmbient || 0).toFixed(2), exposure: +R.toneMappingExposure.toFixed(2), sunline: +(window.skySunlit?.height.value ?? 0).toFixed(1) }; }));
      await ctx.close();
    }
    console.log('LIGHT', JSON.stringify(lights));
    try { execFileSync('python3', ['-c', `from PIL import Image\nR,C=${STAGES.length},${SPOTS.length}\nims=[[Image.open('${out}_%d_%d.png'%(r,c)).convert('RGB') for c in range(C)] for r in range(R)]\nw,h=ims[0][0].size\ns=Image.new('RGB',(w*C,h*R))\n[s.paste(ims[r][c],(c*w,r*h)) for r in range(R) for c in range(C)]\ns.save('${out}_sheet.png')`]); } catch { console.log('(no contact sheet: Pillow missing)'); }
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
