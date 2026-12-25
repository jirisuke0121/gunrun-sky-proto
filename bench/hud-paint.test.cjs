// 画面の部品（HUD）を軽く保つ決まり（docs/DEVICE_FPS_2026-12-24.md の 8 章）：ブラウザを開かずに、書き方だけを見張る。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = fs.readdirSync(root).filter(f => /\.(css|js|html)$/.test(f) && f !== 'has-state.js');
const plain = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');   // 注釈の中の例は数えない

test('body・#app・#hud・ホームを起点にした :has() を書かない（中の文字が変わるたびに、画面じゅうの様式を計算し直す。状態は has-state.js のクラスで読む）', () => {
  const bad = [];
  for (const f of files) for (const m of plain(read(f)).matchAll(/(?:^|[\s,>{}'"`(])((?:html|body|:root|#app|#hud|\.sky-lobby)[^\s,>{}()]*:has\()/g)) bad.push(`${f}: ${m[1]}`);
  assert.deepEqual(bad, []);
});

test('has-state.js の状態は、どれも様式のどこかで使われている（使われない状態を毎回調べない）', () => {
  const all = files.map(f => plain(read(f))).join('\n'), names = [...read('has-state.js').matchAll(/^\s*'(has-[a-z-]+)':/gm)].map(m => m[1]);
  assert.ok(names.length > 10); assert.deepEqual(names.filter(n => !all.includes(n)), []);
});

test('画面いっぱいの部品の濃さは、screen-veil.js の skyVeil から書く（見えない間は置かない・変わったときだけ・自分の層）', () => {
  for (const f of ['index.html', 'canyon.html', 'temple.html']) {
    const s = read(f); for (const id of ['blood', 'threat', 'fade']) { assert.ok(s.includes(`skyVeil(J("${id}"),`), `${f} の ${id}（tools/hud-paint-patch.py）`); assert.ok(!s.includes(`J("${id}").style.opacity=`), f + ' ' + id); }
    assert.ok(s.indexOf('./screen-veil.js') > 0 && s.indexOf('./screen-veil.js') < s.indexOf('<script type="module"'), f + '：ページの本体（module）より先に読む');
  }
  // 画面いっぱい・透明で置いて、JS が濃さを書く部品を足したら、skyVeil を使う。使わなくてよい物は、理由を書いてここに足す。
  const fine = { 'enhancements.js': 'DASH があれば常に 0（書いても変わらない）', 'flow-feel.js': '既定では出さない（?flowEdge=1）', 'sniper.js': '覗く 0.12 秒だけ', 'zombie-vault.js': '1 回だけ書く（transition の間は、ブラウザが自分の層にする）', 'voice-sfx.js': '同じ（transition）' };
  const full = /position:\s*'?(?:fixed|absolute)'?[;,]\s*inset:\s*'?0'?[;,][^`]{0,260}?opacity:\s*'?0'?/;
  const missing = files.filter(f => f.endsWith('.js') && full.test(read(f)) && /style\.opacity\s*=[^=]/.test(plain(read(f))) && !read(f).includes('skyVeil') && !fine[f]);
  assert.deepEqual(missing, []);
});

test('skyVeil：見えない濃さは 0 にして外す・0 に近づき続ける値を書き続けない・同じ値は書かない', () => {
  const window = {}; new Function('window', read('screen-veil.js'))(window); let writes = 0;
  const style = {}; for (const k of ['opacity', 'display', 'willChange']) { let v = ''; Object.defineProperty(style, k, { get: () => v, set: x => { v = x; if (k === 'opacity') writes++; } }); }
  const el = { style }; window.skyVeil(el, 0); assert.deepEqual([style.opacity, style.display, style.willChange], ['0', 'none', 'opacity']);
  window.skyVeil(el, .347); assert.deepEqual([style.opacity, style.display], ['0.34', '']); window.skyVeil(el, 7); assert.equal(style.opacity, '1'); window.skyVeil(el, NaN); assert.equal(style.display, 'none');
  writes = 0; for (let i = 0, v = .34; i < 60 * 60; i++, v *= Math.exp(-12 / 60)) window.skyVeil(el, v, .01);   // DASH の線の消え方：1 分
  assert.ok(writes < 30, `書いた回数 ${writes}`); assert.equal(style.display, 'none');
  window.skyVeil(null, 1);
});

test('画面を覆う層に、混ぜ方の指定（mix-blend-mode）を出しっぱなしにしない', () => { assert.ok(!/mix-blend-mode/.test(plain(read('dawn.css')))); });
