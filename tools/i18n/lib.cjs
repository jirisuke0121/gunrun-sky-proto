// Shared helpers for the i18n tools. Keys are Japanese UI strings; ids are append-only (see keys.tsv).
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const LANGS = ['es', 'pt', 'tr', 'vi', 'th'];
const esc = s => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
const unesc = s => s.replace(/\\(n|t|\\)/g, (_, c) => c === 'n' ? '\n' : c === 't' ? '\t' : '\\');
const readTsv = file => !fs.existsSync(file) ? [] : fs.readFileSync(file, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t').map(unesc));

// Extra patterns for strings that the guided scripts assemble from pieces. They are appended after the 95 base patterns.
const EXTRA_PATTERNS = [
  ['^(.+)を試す$', '$1 — try'],
  ['^(.+)の実際のゲーム画面$', '$1 in the actual game'],
  ['^「(.+)」を押す$', 'Press $1'],
  ['^全(\\d+)ステップを通過しました。覚えた操作を、このあと本番（イージー）で使ってみましょう。$', 'You passed all $1 steps. Next, try these moves in a real run on Easy.'],
  ['^お試し：(.+)$', 'Try: $1'],
  ['^ゾンビ (\\d+) · (\\d+)m四方$', 'Zombies $1 · $2m square'],
  ['^全ゾンビ (\\d+)体$', 'All zombies: $1'],
  ['^閃光弾 (.+)キー 残り(\\d+)個 周囲(\\d+)mのゾンビを(\\d+)秒停止。離すと使用、外へずらすと取消$', 'Flashbang, key $1. $2 left. Stops zombies within $3 m for $4 s. Release to use, slide away to cancel.'],
  ["^フック待ち ([\\d.]+)秒 · 北は屋上／西へ跳ぶと下の復帰路$", "Hook ready in $1 s · North is the rooftop / jump west for the way back down"],
  ["^足元への自動射撃での目安：約([\\d.]+)m（天井などで変わります）$", "Rough guide with auto-fire at your feet: about $1 m (varies under ceilings, etc.)"],
  ["^([\\d.]+) / ([\\d.]+)秒$", "$1 / $2 s"],
  ["^(.+) のゴースト · (\\d+)点$", "$1's ghost · $2 pts"],
  ["^記録 (\\d{4}/\\d{2}/\\d{2} \\d{2}:\\d{2})（日本時間）$", "Recorded $1 (Japan time)"],
  // 2026-11-29 (dawn.js): the result when a run ends short of sunrise, and the clock line under the HUD.
  ['^あと([\\d.]+)秒で夜明け$', '$1 s until sunrise'],
  ['^夜明けまで あと(\\d+:\\d{2})$', '$1 until sunrise'],
  // 2026-12-01 (challenge-score.js): the result line when a run falls short of the personal best.
  ['^自己ベストまで あと([\\d,]+) pt$', '$1 pts short of your best'],
  // 2026-12-07 (flashbang.js, game-menu.js): 衝撃玉（閃光玉から作り替え）。docs/SHOCK_DECOY_2026-12-07.md
  ["^衝撃玉 (.+)キー 残り(\\d+)個 周囲(\\d+)mのゾンビを吹き飛ばす。離すと使用、外へずらすと取消$", "Shockwave, key $1. $2 left. Blasts zombies within $3 m away. Release to use, slide away to cancel"],
  ["^衝撃！ (\\d+)体を吹き飛ばした$", "Shockwave! $1 zombies blasted away"],
  ["^衝撃玉は残り0個 · あと技(\\d+)回で1個補充$", "No Shockwaves · Complete $1 more parkour moves to refill one"],
  ["^ライフ (.+) 衝撃玉 (.+) 撃破 (.+)（落下 (.+)） ゾンビ (.+)$", "Life $1 · Shockwave $2 · Kills $3 (drops $4) · Zombies $5"],
  // 2026-12-23 (night-steps.js): how far the run ended short of the 60 / 90 s goal on Normal. docs/FIRST_THREE_2026-12-23.md
  ['^目標(\\d+)秒まで あと([\\d.]+)秒$', '$2 s short of $1 s'],
  // 2026-12-25 (challenge-score.js): the 1.3x line once kicks and knife kills no longer lose it. docs/STRIKE_2026-12-25.md
  ['^銃撃なしで完走 小計 × ([\\d.]+)$', 'Finished with no shots: subtotal × $1'],
  // 2026-12-31 (dawn.js, challenge-score.js): one way to write the time left. docs/CONFUSING_SIX_2026-12-31.md
  ['^夜明けまで あと(\\d+)秒$', '$1 s until sunrise'],
  ['^あと([\\d.]+)秒$', '$1 s left'],
];

function loadBase() {
  const sandbox = { window: { skyI18n: { tr: t => t } } };
  const vm = require('vm');
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'i18n-en.js'), 'utf8'), sandbox);
  const base = sandbox.window.skyI18nEn;
  return { exact: Object.entries(base.exact), patterns: base.patterns.map(([re, rep]) => [re.source, rep]) };
}
function loadExtras() { return readTsv(path.join(__dirname, 'extra-src.tsv')); }
module.exports = { ROOT, LANGS, esc, unesc, readTsv, loadBase, loadExtras, EXTRA_PATTERNS };
