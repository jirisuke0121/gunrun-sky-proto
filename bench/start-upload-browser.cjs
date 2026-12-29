// 12/19：最初のランの最初のフレームで GPU へ送る物（docs/PERF_CONTROLS_2026-12-19.md）。
//   (1) モーフの頂点バッファ（WebGL2 では使われない）を送っていない：最初のランの頂点の転送は 6 MB 未満（前は 24〜27 MB・約 3,500 個）
//   (2) ホームの下準備（home-warm.js の 4）が走者を先に描いてある：ランの間にモーフの 3D テクスチャを作らない
//   (3) その下準備がシェーダーを増やさない・走者を見える状態に残さない・画面の切り抜きを元に戻す
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = process.env.START_UPLOAD_PORT || '8897', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    const glInit = () => {
        const C = window.__glc = { buf: 0, bytes: 0, tex3d: 0, link: 0 }, P = WebGL2RenderingContext.prototype;
        const wrap = (name, fn) => { const o = P[name]; P[name] = function (...a) { fn(a); return o.apply(this, a); }; };
        wrap('bufferData', a => { C.buf++; C.bytes += a[1]?.byteLength || (typeof a[1] === 'number' ? a[1] : 0); });
        wrap('texStorage3D', () => C.tex3d++); wrap('linkProgram', () => C.link++); C.texBytes = 0;
        for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) wrap(n, a => { const im = a.find(v => v && typeof v === 'object' && (v.byteLength || v.width)); C.texBytes += im?.byteLength || (im?.width ? im.width * im.height * 4 : 0); });
    };
    for (const url of (process.env.MAPS || 'index.html,temple.html').split(',')) {
      const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
      await ctx.addInitScript(glInit);
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(url + ': ' + e.message));
      await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
      await page.goto(base + url, { timeout: 120000 });
      await page.waitForFunction(() => window.__game && window.skyHomeWarm && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
      // 下準備が走者を描く直前と直後を拾う
      await page.waitForFunction(() => window.skyHomeWarm.stats.compiles >= 1, null, { timeout: 120000 });
      const pre = await page.evaluate(() => ({ programs: __game.debug.renderer.info.programs.filter(p => !/zombie|Baked|dog_/.test(p.name)).length, primed: window.skyHomeWarm.stats.primed }));
      await page.waitForFunction(() => window.skyHomeWarm.stats.primed, null, { timeout: 60000 });
      const home = await page.evaluate(() => { const g = __game, r = g.debug.renderer, s = g.debug.scene, box = { copy(v) { this.v = [v.x, v.y, v.z, v.w]; return this; } };
        return { programs: r.info.programs.filter(p => !/zombie|Baked|dog_/.test(p.name)).length, tex3d: __glc.tex3d, stats: window.skyHomeWarm.stats, scissorTest: r.getScissorTest(), viewport: r.getViewport(box).v,
          shown: ['Unity challenge human', 'Occluded player silhouette'].filter(n => s.children.find(o => o.name === n)?.visible), size: [r.domElement.clientWidth, r.domElement.clientHeight] }; });
      const run = await page.evaluate(async () => { const C = __glc, b = { ...C }; __game.startGame();
        // 走者が描かれるまで（開幕の機内では隠れている回がある）。最長 600 フレーム
        const human = () => !!__game.debug.scene.children.find(o => o.name === 'Unity challenge human')?.visible; let seen = -1, n = 0; const trace = [];
        await new Promise(done => { const tick = () => { n++; if (n % 20 === 1) trace.push([n, +__game.GAME.t.toFixed(2), window.skyParaglider?.phase || '', human() ? 1 : 0]); if (human() && seen < 0) seen = n; (seen > 0 && n >= seen + 12) || n >= 600 ? done() : requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
        return { buf: C.buf - b.buf, mb: +((C.bytes - b.bytes) / 1048576).toFixed(2), tex3d: C.tex3d - b.tex3d, link: C.link - b.link, human: seen > 0, seen, trace: trace.slice(0, 8) }; });
      console.log(url, JSON.stringify({ pre, home, run }));
      assert.ok(home.tex3d > 0, url + ': ホームでモーフのテクスチャが作られていない（走者を先に描けていない）');
      assert.equal(home.stats.errors, 0, url + ': 下準備でエラー');
      if (!pre.primed) assert.equal(home.programs, pre.programs, url + ': 走者を先に描く段でシェーダーが増えた');
      assert.deepEqual(home.shown, [], url + ': 走者が見える状態で残った');
      assert.equal(home.scissorTest, false, url + ': 切り抜きが戻っていない');
      assert.ok(home.viewport[2] > 100 && home.viewport[3] > 100, url + ': 描画範囲が戻っていない ' + home.viewport);
      assert.ok(run.human, url + ': ランで走者が出ていない');
      assert.equal(run.tex3d, 0, url + ': ランの最初にモーフのテクスチャを作った');
      assert.ok(run.mb < 6, url + `: 最初のランの頂点の転送が ${run.mb} MB（6 MB 未満のはず）`);
      await ctx.close();
      // (4) 12/19 その 2：ホームの下準備（home-warm.js の 5）が終わってから始め、40 秒進める間に新しいシェーダーと 512 KB 以上の画像を作らない
      const ctx4 = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); await ctx4.addInitScript(glInit);
      const page4 = await ctx4.newPage(); page4.on('pageerror', e => errors.push(url + ' (4): ' + e.message));
      await page4.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
      let arrive; const late = url === 'temple.html', gate = new Promise(done => { arrive = done; }); if (late) await page4.route(/-lo\.glb/, async route => { await gate; await route.continue(); });   // 寺では、追手の遠い体が支度の後に届く遅い回線を試す（12/29：走り出しの 1 コマ目で組んでいた）
      await page4.goto(base + url + '?sniper=1', { timeout: 120000 });   // sniper=1：スナイパーの箱も出す（自動操作では出ない）
      await page4.waitForFunction(() => { const s = window.skyHomeWarm.stats, n = (window.__skyInternals.zombieModels() || []).length; return n >= 6 && s.rest && s.models >= n; }, null, { timeout: 120000 });
      if (late) { assert.equal(await page4.evaluate(() => __skyInternals.zombieModels().filter(e => e.lo).length), 0); arrive(); await page4.waitForFunction(() => { const s = window.skyHomeWarm.stats; return s.lateShapes > 1 && s.rest && __skyInternals.zombieModels().every(e => e.lo); }, null, { timeout: 60000 }); await page4.waitForTimeout(2500); }
      const mid = await page4.evaluate(() => { const g = __game, C = __glc, out = []; window.__hold = true; g.startGame(); g.P.invuln = 1e9; g.debug.renderer.setPixelRatio(.3);   // 数えるのは組んだ数と送った量だけなので、小さく描く（12/30：800 コマ分の絵が溜まり、次の段がその描き終わりを待っていた）
        const sel = document.getElementById('challengeDifficulty'); if (sel) { sel.value = 'hard'; sel.dispatchEvent(new Event('change')); }
        let last = { ...C };
        for (let i = 0; i < 60 * 40; i++) { g.P.invuln = 1e9; if (i % 3 === 0) g.frameOnce(1 / 60); else g.advance(1 / 60);
          if (g.GAME.t > 1 && (C.link > last.link || C.texBytes - last.texBytes > 512 * 1024)) out.push([+g.GAME.t.toFixed(2), C.link - last.link, Math.round((C.texBytes - last.texBytes) / 1024)]);
          last = { ...C }; }
        return { out, models: (window.__skyInternals.zombieModels() || []).length, stats: window.skyHomeWarm.stats }; });
      console.log(url, 'mid-run', JSON.stringify(mid));
      assert.deepEqual(mid.out, [], url + ': ランの途中で新しいシェーダーか大きな画像を作った [秒, シェーダー, 画像 KB]');
      assert.ok(mid.stats.models >= mid.models && mid.stats.restSteps >= mid.models * 2, url + ': 追手のモデルを全部先に描いていない');
      // (5) 12/29：使った瞬間に初めて作る物（分身・衝撃玉・スナイパーの箱の光の柱・缶の火花）も、ホームで先に組んである（docs/TRAP_SPOTS_2026-12-29.md の 10-10）。
      //     前は、分身は使うたび・衝撃玉は 1 回めに、走っている途中でシェーダーを組んでいた（iPhone で 0.2〜0.5 秒止まる）。物を足したら home-warm.js の MADE_LATE に。
      //     描くのは 3 コマに 1 回（組むのは初めて描いた時なので、数は同じ。12/30：(4)(5) の絵が重く、GitHub の機械で 12 分の上限を超えて、いつも時間切れで落ちていた）。
      const tools = await page4.evaluate(() => { const g = __game, C = __glc, c = g.P, out = [], used = []; let v = 7; const rnd = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        const press = code => { for (const t of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); };
        const go = (name, n, draw = 3) => { for (let i = 0; i < n; i++) { c.invuln = 1e9; c.life = Math.max(c.life, 5); const a = { link: C.link, tex: C.texBytes }; if (i % draw === draw - 1 || i === n - 1) g.frameOnce(1 / 60); else g.advance(1 / 60); if (C.link > a.link || C.texBytes - a.tex > 512 * 1024) out.push([name, i, C.link - a.link, Math.round((C.texBytes - a.tex) / 1024)]); } };
        const flat = g.NAV.nodes.filter(q => q.y > -1 && q.y < 14 && Math.abs(q.x) < 60 && Math.abs(q.z) < 40 && g.NAV.out[q.id].length > 12), spot = () => { const q = flat[Math.floor(rnd() * flat.length)]; g.placeAt({ x: q.x, y: q.y + .05, z: q.z, yaw: rnd() * 6.28 }); go('置く', 12, 12); };
        for (let k = 0; k < 2; k++) { const was = skyDecoy.stats.used; for (let i = 0; i < 12 && skyDecoy.stats.used === was; i++) { spot(); press('Digit2'); go('分身', 3); } if (skyDecoy.stats.used > was) used.push('分身'); go('分身', 40); skyDecoy.reset(); go('分身が消える', 10); }
        for (let i = 0; i < 12 && !skyFlashbang.stats.thrown; i++) { spot(); press('Digit1'); go('衝撃玉', 3); } if (skyFlashbang.stats.thrown) used.push('衝撃玉'); go('衝撃玉', 110);
        for (let i = 0; i < 8 && !used.includes('SR'); i++) { spot(); skyWeaponDrops.spawnNow(); go('武器箱', 40); if (skyWeaponDrops.crates().some(b => /SR/.test(b.weapon))) used.push('SR'); }
        spot(); press('Digit4'); go('ジャンプ弾', 60); const b = window.skyBlastBarrels?.barrels?.[0]; if (b) { g.placeAt({ x: b.x + 6, y: b.y ?? 0, z: b.z, yaw: 0 }); go('置く', 5); skyBlastBarrels.detonate(b); used.push('缶'); go('缶', 60); }
        return { out, used, over: g.GAME.over }; });
      console.log(url, 'tools', JSON.stringify(tools));
      assert.deepEqual(tools.used.slice(0, 4), ['分身', '分身', '衝撃玉', 'SR'], url + ': 道具を使えていない（検査が見ていない）'); assert.equal(tools.over, false);
      assert.deepEqual(tools.out, [], url + ': 道具を使った瞬間に、新しいシェーダーか大きな画像を作った [道具, コマ, シェーダー, 画像 KB]');
      await ctx4.close();
    }
    assert.deepEqual(errors, []);
    console.log('start-upload browser checks passed');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
