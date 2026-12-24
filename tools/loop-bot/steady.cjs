// 同じ試行番号で同じ結果になるように開く：仮想時計（virtual-clock.js）＋ 絵と音だけの乱数を別の列へ（ページへ配るときに Math.random を __vrand に差し替える。ファイルは変えない）。
const fs = require('node:fs'), path = require('node:path'); const { open, root } = require('../temple/harness.cjs');
const LOOKS = /\/(wind-fx|three-core|three-loader|voice-sfx|unity-explosion-fx|flow-feel|gun-recoil|character-look|temple-dress|paraglider-opening|dog-model|dodge-show|zombie-vault|[\w-]*(?:sfx|audio|music))\.js(\?|$)/;
async function steady({ difficulty = 'extreme', query = '', port, page: file = 'index.html', patch = null } = {}) {
  const { page, close, context, errors } = await open({ page: file, port, difficulty: null, query });
  await context.addInitScript({ path: __dirname + '/virtual-clock.js' });
  await context.addInitScript(() => { let v = 12345; window.__vrand = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); });
  await context.route(u => LOOKS.test(u.pathname) || (patch && patch.test.test(u.pathname)), r => {
    const name = new URL(r.request().url()).pathname; let body = fs.readFileSync(path.join(root, name), 'utf8');
    if (LOOKS.test(name)) body = body.replace(/\bMath\.random\b/g, 'window.__vrand'); if (patch && patch.test.test(name)) body = patch.edit(body, name);
    r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body }); });
  // 試行ごとに開き直す：前のランの覚え（経路の確かめ・時計）を持ち越さない
  async function fresh() {
    // 開き直した瞬間に、前のページの読み込み途中の画像が切れて「Couldn't load texture blob:」が 1 行出る（12/24、GitHub の機械で要求の 10〜20 ms 後）。前のページの分だけ数えない
    const n = errors.length, gone = page.waitForEvent('framenavigated', f => f === page.mainFrame()), again = page.reload(); await gone;
    errors.push(...errors.splice(n).filter(e => !/Couldn't load texture blob:/.test(e))); await again;
    await page.waitForFunction(() => window.__game && window.skySwing && window.skyZombieClimb && window.skyStartReadiness?.ready);
    await page.evaluate(d => { for (const el of document.querySelectorAll('details')) el.open = true; document.querySelector(`[data-difficulty=${d}]`)?.click(); document.querySelector('#bStart')?.click(); }, difficulty);
    await page.waitForFunction(() => __game.mode === 'play');
    // 追手のモデルは後から読み込まれ、種類の割り当て（zombie-types.js）がそれで変わる：全部そろうまで待つ
    await page.waitForFunction(d => d !== 'extreme' || (window.__skyInternals?.zombieModels?.() || []).some(m => m.kind === 'unity-evolved'), difficulty, { timeout: 60000 });
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(300);
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;visibility:hidden!important}' });
  }
  return { page, close, fresh, errors };
}
module.exports = { steady };
