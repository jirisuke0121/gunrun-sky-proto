// 起動を速くした「箱の一覧・体が入るか・床の高さ・まっすぐの当たり」（12/25、tools/entry-smooth-patch.py、docs/ENTRY_SMOOTH_2026-12-25.md の 5 章）が、前の書き方と同じ答えを返すか：
//   (1) その 4 つを前の書き方に戻したページと、道の網（点・縦の並び・全部の辺）が 1 つも違わない（旧市街・寺・入門）
//   (2) でたらめな問い合わせ 4 万回（消した箱を含む・1 マスの中・またぐ・遠い・真上／真下・長さ 0）の答えが同じ
//   node bench/engine-query-browser.cjs [index.html temple.html canyon.html?learn=1]
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'); const { root, serve, launch, quiet } = require('../tools/entry/browser.cjs');
const pages = process.argv.slice(2).length ? process.argv.slice(2) : ['index.html', 'temple.html', 'canyon.html?learn=1'];
// 前の書き方（この 4 つだけ。ほかの部品は今のページのまま）
const BEFORE = {
  zn: 'function zn(n,t,e,i){Hc++;let s=[];for(let r=Math.floor(n/ki);r<=Math.floor(e/ki);r++)for(let a=Math.floor(t/ki);a<=Math.floor(i/ki);a++){let o=Pa.get(ud(r,a));if(o)for(let l of o)l.q!==Hc&&(l.q=Hc,l.off||s.push(l))}return s}',
  oe: 'function oe(n,t,e,i,s){for(let r of zn(n-i,e-i,n+i,e+i))if(n-i<r.maxX&&n+i>r.minX&&t<r.maxY&&t+s>r.minY&&e-i<r.maxZ&&e+i>r.minZ)return!1;return!0}',
  xs: 'function xs(n,t,e,i,s,r,a,o=0){let l=a,h=null;for(let f of jn){if(f.off)continue;let u=Oa(n,t,e,i,s,r,f.minX-o,f.minY-o,f.minZ-o,f.maxX+o,f.maxY+o,f.maxZ+o,l);u>=0&&u<l&&(l=u,h=f)}return h?{t:l,b:h}:null}',
};
const body = (html, name) => { const at = html.indexOf(`function ${name}(`); assert.ok(at > 0, name); let i = html.indexOf('{', at), depth = 0; for (; i < html.length; i++) { if (html[i] === '{') depth++; else if (html[i] === '}' && !--depth) break; } return html.slice(at, i + 1); };
const back = html => { for (const k of Object.keys(BEFORE)) html = html.replace(body(html, k), () => BEFORE[k]); assert.ok(html.includes('let kept=Gc.get(s);if(kept)return kept;')); return html.replace('let kept=Gc.get(s);if(kept)return kept;', 'if(Gc.has(s))return Gc.get(s);'); };
const read = async () => {
  const hash = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join('');
  const N = __game.NAV, I = __skyInternals, plain = v => JSON.stringify(v, (k, x) => typeof x === 'function' ? undefined : x instanceof Object && x.minX != null && x.maxY != null ? `箱${I.jn.indexOf(x)}` : x);
  // でたらめな問い合わせ（同じ番号なら同じ並び）。何個かの箱を消した状態でも比べる
  let v = 20261225; const R = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296), at = (a, b) => a + (b - a) * R(), id = b => I.jn.indexOf(b), out = [];
  const box = I.jn, x0 = Math.min(...box.map(b => b.minX)) - 6, x1 = Math.max(...box.map(b => b.maxX)) + 6, z0 = Math.min(...box.map(b => b.minZ)) - 6, z1 = Math.max(...box.map(b => b.maxZ)) + 6;
  const off = box.map(b => b.off);
  for (let k = 0; k < 10000; k++) {
    if (k === 5000) for (let i = 0; i < box.length; i += 7) box[i].off = true;
    const b = box[Math.floor(R() * box.length)], near = R() < .6, x = near ? at(b.minX - 1, b.maxX + 1) : at(x0, x1), y = near ? at(b.minY - 1, b.maxY + 2) : at(-6, 26), z = near ? at(b.minZ - 1, b.maxZ + 1) : at(z0, z1);
    const w = R() < .5 ? at(0, .6) : at(0, 9), d = R() < .5 ? w : at(0, 9);
    out.push(I.near(x - w, z - d, x + w, z + d).map(id).join()); out.push(I.oe(x, y, z, at(.1, .5), at(.4, 2)) ? 1 : 0);
    let dx = at(-1, 1), dy = at(-1, 1), dz = at(-1, 1); if (R() < .15) dx = dz = 0; if (R() < .1) dy = 0; const l = Math.hypot(dx, dy, dz) || 1, far = R() < .05 ? 0 : R() < .1 ? Infinity : at(.2, 90), pad = R() < .7 ? 0 : at(0, .5);
    const hit = I.raycast(x, y, z, dx / l, dy / l, dz / l, far, pad); out.push(hit ? `${hit.t}:${id(hit.b)}` : '-');
  }
  box.forEach((b, i) => { b.off = off[i]; });
  return { nodes: N.nodes.length, edges: N.out.reduce((s, a) => s + (a?.length || 0), 0), places: await hash(plain(N.nodes)), cols: await hash(plain(N.cols)), out: await hash(plain(N.out)), into: await hash(plain(N.inn)), asked: await hash(out.join('\n')), hits: out.filter(s => /^[\d.e-]+:\d+$/.test(s)).length };
};
(async () => {
  const server = await serve(+process.env.PORT || 23192), browser = await launch();
  try {
    for (const target of pages) {
      const got = {}, file = target.split('?')[0];
      for (const old of [false, true]) {
        const context = await browser.newContext({ viewport: { width: 640, height: 360 }, locale: 'ja-JP' }); await quiet(context);
        await context.addInitScript(() => { try { localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-render-quality-v1', 'minimum'); } catch {} });
        if (old) await context.route(u => u.pathname.endsWith('/' + file), r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: back(fs.readFileSync(path.join(root, file), 'utf8')) }));
        const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(180000);
        await page.goto(server.url + target + (target.includes('?') ? '&' : '?') + 'challengeDebug=1&unlock=all'); await page.waitForFunction(() => window.__game?.NAV?.nodes?.length && window.__skyInternals?.raycast && document.readyState === 'complete');
        got[old ? 'before' : 'now'] = await page.evaluate(read); assert.deepEqual(errors, []); await context.close();
      }
      console.log(`${target}：点 ${got.now.nodes}・辺 ${got.now.edges}・でたらめな問い合わせで当たった線 ${got.now.hits}`); console.log('  今', JSON.stringify(got.now)); if (JSON.stringify(got.now) !== JSON.stringify(got.before)) console.log('  前', JSON.stringify(got.before));
      assert.deepEqual(got.now, got.before, target); assert.ok(got.now.nodes > 500 && got.now.edges > 1000 && got.now.hits > 1000);
    }
    console.log('engine-query: ok');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
