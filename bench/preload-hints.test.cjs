// ページの先頭の「先に取りに行く物」の一覧（12/25、tools/preload-hints.py、docs/ENTRY_SMOOTH_2026-12-25.md の 4 章）が、いまのコードと合っているか。
// ずれていると、同じファイルを二重に取る（?v= が違う）・新しく足した import が遅れて届く。落ちたら python3 tools/preload-hints.py → node tools/temple/make-page.cjs。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process'); const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const run = spawnSync('python3', ['tools/preload-hints.py', '--check'], { cwd: root, encoding: 'utf8' }); assert.equal(run.status, 0, run.stdout + run.stderr);
for (const page of ['index.html', 'canyon.html', 'temple.html']) {
  const html = read(page), at = s => { const i = html.indexOf(s); assert.ok(i > 0, `${page}：${s} が無い`); return i; };
  // 一番最初に読む外のファイルは boot-cover.js（ほかが届く前に 1 枚目を出す）。<body> の直後に出し、大きい素材はコードを頼み終わった最後に
  assert.equal(html.match(/<script[^>]*\bsrc="\.\/([^"?]+)/)[1], 'boot-cover.js', page); assert.match(html, /<body><script>window\.skyBoot\?\.mount\(\)<\/script>/);
  assert.ok(at('boot-cover.js') < at('<!--preload-->') && at('<!--preload-->') < at('rel="stylesheet"') && at('<!--late-->') > html.lastIndexOf('<script type="module" src='), page);
  assert.ok(at('render-idle.js') < at('shader-load.js') && at('shader-load.js') < at('start-readiness.js'), page);
  assert.doesNotMatch(html, /rel="preload"[^>]*as="fetch"/, page);   // 受け取る側の条件が少しでも違うと、2 MB を二重に取る
}
console.log('preload-hints: ok');
