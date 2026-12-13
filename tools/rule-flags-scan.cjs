// 公開ページのコードが読む URL の切り替え（?名前=…）を洗い出す。rule-flags.js の一覧と食い違ったら bench/rule-flags.test.cjs が落ちる。
//   node tools/rule-flags-scan.cjs        … 見つかった名前を 1 行ずつ
//   node tools/rule-flags-scan.cjs --new  … rule-flags.js のどちらの一覧にも無い名前だけ
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
// 公開ページに載らない物（three.js 本体・言語パック・エディター・管理画面）は見ない
const SKIP = /^(three-core|three-loader|i18n-[a-z]+|hook-editor|owner|owner-token|privacy)\.(js|html)$/;
function scan() {
  const names = new Map();
  const add = (n, f) => { if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(n)) return; if (!names.has(n)) names.set(n, new Set()); names.get(n).add(f); };
  for (const f of fs.readdirSync(root).filter(f => /\.(js|html)$/.test(f) && !SKIP.test(f))) {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    // 正規表現で読む形：/[?&]名前=/、/[?&](a|b)=/、/(?:^|[?&])名前=/、/[?&](?:a|b)=/
    for (const m of s.matchAll(/[?&]\]\)?\((?:\?:)?([A-Za-z][\w|]*)\)=/g)) m[1].split('|').forEach(n => add(n, f));
    for (const m of s.matchAll(/[?&]\]\)?([A-Za-z][\w]*)=/g)) add(m[1], f);
    // URLSearchParams で読む形と、その場の読み取り関数（temple-world.js の LOOKQ、parry.js の bounded）
    for (const m of s.matchAll(/(?:\.(?:get|has|getAll)|\bLOOKQ|\bbounded)\(\s*['"]([A-Za-z][\w]*)['"]/g)) add(m[1], f);
    // 名前の配列を回して読む形：['a','b'].some(k => q.has(k))
    for (const m of s.matchAll(/\[((?:\s*['"][A-Za-z][\w]*['"]\s*,?)+)\]\s*\.(?:some|every|filter|forEach|map|find)\(\s*\(?(\w+)\)?\s*=>\s*\w+\.(?:has|get)\(\s*\2\s*\)/g))
      for (const n of m[1].matchAll(/['"]([A-Za-z][\w]*)['"]/g)) add(n[1], f);
  }
  return names;
}
module.exports = { scan };
if (require.main === module) {
  const names = scan();
  if (process.argv.includes('--new')) {
    const { RULE, LOOK } = require('../rule-flags.js');
    const missing = [...names.keys()].filter(n => !RULE.includes(n) && !LOOK.includes(n)).sort();
    for (const n of missing) console.log(n + '\t' + [...names.get(n)].join(' '));
    process.exitCode = missing.length ? 1 : 0;
  } else for (const n of [...names.keys()].sort()) console.log(n + '\t' + [...names.get(n)].join(' '));
}
