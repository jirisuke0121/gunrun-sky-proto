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

test('画面いっぱいの赤（#threat）は、変わったときだけ書く・自分の層に載る', () => {
  for (const f of ['index.html', 'canyon.html', 'temple.html']) { const s = read(f); assert.ok(s.includes('e.skyShown!==v&&(e.skyShown=v,e.style.opacity=String(v))'), f + '（tools/hud-paint-patch.py）'); assert.ok(!s.includes('J("threat").style.opacity='), f); }
  assert.match(read('threat-edge.css'), /#threat\{will-change:opacity\}/);
});

test('画面を覆う層に、混ぜ方の指定（mix-blend-mode）を出しっぱなしにしない', () => { assert.ok(!/mix-blend-mode/.test(plain(read('dawn.css')))); });
