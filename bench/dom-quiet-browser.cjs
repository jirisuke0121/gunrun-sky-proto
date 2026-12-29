// 画面の部品へ同じ値を書いたら何もしない直し（dom-quiet.js、12/24、docs/DEVICE_FPS_2026-12-24.md）：
//   (1) あり（既定）と なし（?domQuiet=0）で、プレイ中に出ている文字・出る/隠れるが、どのコマでも同じ（日本語と英語。英語は訳が後から入る）
//   (2) 文字の入れ直しと hidden の書き直しが減っている
//   (3) 訳が出ている部品へ、違う文字を書けば替わる・同じ文字を書いても訳のまま・空にもできる・言葉を替えても正しい
//   (4) 直に見張られている部品（MutationObserver）には、同じ値の書き直しも今までどおり届く。ランの始まりで #ovStart・#ovPause・#hud・#ovOver の見張りが鳴る回数が、あり・なしで同じ
//       （12/24 の 1 回めの作りはこれを止めてしまい、結果画面でもらったスキル「銃を持って始まる」が次のランで効かなかった。通しの検査は bench/first-three-browser.cjs）
//   node bench/dom-quiet-browser.cjs [秒=16]
const assert = require('node:assert/strict'); const { serve, launch } = require('../tools/entry/browser.cjs'), { open } = require('../tools/device-fps/same-run.cjs');
const SECONDS = +process.argv[2] || 16;
const run = async ({ seconds }) => {
  const g = __game, dt = 1 / 30, player = window.__sameRun(2), shots = []; let text = 0, hidden = 0;
  const watch = new MutationObserver(list => { for (const m of list) if (m.type === 'attributes') hidden++; else text++; }); watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  const look = () => { const out = []; for (const e of document.querySelectorAll('#app *, #hud *')) { if (e.closest('svg') || e.closest('[hidden]') && !e.hidden) continue; const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join('|'); if (own || e.hidden) out.push(`${e.id || e.className || e.tagName}:${e.hidden ? '隠' : own}`); } return out; };
  const N = Math.round(seconds / dt); for (let i = 0; i < N && !g.GAME.over; i++) { player.press(i * dt); g.frameOnce(dt); window.__vclock.step(1000 * dt); if (i % 3 === 2) window.skyPlayerClarity?.render?.(); for (let k = 0; k < 6; k++) await 0; if (i % 10 === 9) shots.push(look()); }   // await：訳（MutationObserver）を入れさせる
  player.stop(); watch.disconnect(); return { shots, text, hidden, frames: N, pos: [g.P.pos.x, g.P.pos.y, g.P.pos.z], stats: window.skyDomQuiet };
};
(async () => {
  const server = await serve(+process.env.PORT || 23142), browser = await launch(), out = {};
  try {
    for (const lang of ['ja', 'en']) for (const [name, query] of [['on', ''], ['off', '&domQuiet=0']]) {
      const { page, context, errors, start } = await open(browser, server.url, { query: `&lang=${lang}${query}`, difficulty: 'normal', locale: lang === 'ja' ? 'ja-JP' : 'en-US', viewport: { width: 844, height: 390 } });
      if (name === 'on' && lang === 'en') {
        const r = await page.evaluate(async () => { const e = document.createElement('b'), at = document.querySelector('#hud') || document.body, wait = async () => { for (let i = 0; i < 6; i++) await 0; await new Promise(r => setTimeout(r, 30)); }, seen = []; at.append(e);
          e.textContent = '設定'; await wait(); seen.push(e.textContent); const node = e.firstChild; e.textContent = '設定'; await wait(); seen.push(e.textContent, e.firstChild === node);
          e.textContent = 'ホーム'; await wait(); seen.push(e.textContent); e.textContent = '設定'; await wait(); seen.push(e.textContent); e.textContent = ''; await wait(); seen.push(e.textContent, e.childNodes.length); e.textContent = '設定'; await wait(); seen.push(e.textContent);
          e.innerHTML = '<i>x</i>y'; e.textContent = 'xy'; seen.push(e.innerHTML); e.hidden = true; e.hidden = true; seen.push(e.hidden); e.hidden = false; seen.push(e.hidden, e.hasAttribute('hidden')); e.remove(); return { seen, tr: [skyI18n.tr('設定'), skyI18n.tr('ホーム')], lang: skyI18n.lang }; });
        console.log('部品 1 つ', JSON.stringify(r)); assert.notEqual(r.tr[0], '設定', '訳が無い'); assert.deepEqual(r.seen, [r.tr[0], r.tr[0], true, r.tr[1], r.tr[0], '', 0, r.tr[0], 'xy', true, false, false]);
      }
      if (lang === 'ja') await page.evaluate(async () => {   // (4)
        const e = document.createElement('b'), hits = [0, 0]; document.body.append(e); e.hidden = true; e.textContent = 'x'; new MutationObserver(l => { hits[0] += l.length; }).observe(e, { attributes: true, attributeFilter: ['hidden'] }); new MutationObserver(l => { hits[1] += l.length; }).observe(e, { childList: true });
        e.hidden = true; e.textContent = 'x'; for (let i = 0; i < 6; i++) await 0; e.remove(); window.__seen = { direct: hits, start: {} };
        for (const id of ['ovStart', 'ovPause', 'ovOver', 'hud']) { const at = document.getElementById(id); if (at) { __seen.start[id] = 0; new MutationObserver(l => { __seen.start[id] += l.length; }).observe(at, { attributes: true, attributeFilter: ['hidden'] }); } }
      });
      await start();
      if (lang === 'ja') { out['seen' + name] = await page.evaluate(async () => { for (let i = 0; i < 6; i++) await 0; const first = { ...__seen.start }; __game.startGame(); for (let i = 0; i < 6; i++) await 0; return { direct: __seen.direct, first, again: { ...__seen.start } }; }); }
      out[lang + name] = await page.evaluate(run, { seconds: SECONDS }); assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); server.stop(); }
  console.log('見張りが鳴った回数', JSON.stringify(out.seenon), 'なし', JSON.stringify(out.seenoff)); assert.deepEqual(out.seenon, out.seenoff); assert.ok(out.seenon.direct[0] >= 1 && out.seenon.direct[1] >= 1); assert.ok(out.seenon.first.ovStart >= 1);
  for (const lang of ['ja', 'en']) {
    const a = out[lang + 'on'], b = out[lang + 'off'], per = v => (v / a.frames).toFixed(2);
    console.log(`${lang}：1 コマあたり 文字の入れ直し ${per(b.text)} → ${per(a.text)}・hidden の書き直し ${per(b.hidden)} → ${per(a.hidden)}・見比べた画面 ${a.shots.length}・部品 ${a.shots.at(-1).length}`, JSON.stringify(a.stats.stats));
    assert.equal(a.shots.length, b.shots.length); assert.deepEqual(a.pos, b.pos, '同じランになっていない'); const set = s => [...s].sort(); a.shots.forEach((s, i) => assert.deepEqual(set(s), set(b.shots[i]), `${lang} ${i} 枚め`));   // 部品の並び順は比べない（読み込みの順で、後から足す部品の位置が変わる回がある）
    assert.ok(a.text <= b.text && a.hidden < b.hidden); assert.equal(b.stats.on, false);
  }
  console.log('PASS dom-quiet');
})().catch(e => { console.error(String(e.stack || e).slice(0, 3000)); process.exit(1); });
