// ほかのワークフローに入っていないブラウザ検査を、まとめて回す（12/24、docs/OLD_CHECKS_2026-12-24.md）。
//   node tools/rest-checks.cjs --list            対象の一覧（プルリクエストで走るワークフローのどこにも名前が出てこない bench/*-browser.cjs。新しく足した検査も自動で入る）
//   node tools/rest-checks.cjs [--shard=1/8]     回す（GitHub では rest-checks.yml が 8 つに分けて回す）
//   node tools/rest-checks.cjs jump-keep sniper  名前で選んで回す
// 落ちたら 1 回だけ回し直す。2 回めで通った物は「揺れ」として名前を出し、合格に数える。両方落ちた物があれば失敗で終わる。
// 前は 60 本ほどがどこにも入っておらず、作りを変えて壊れても（検査が古くなっても）誰も気づけなかった（12/24 に 17 本が落ちたままだった）。
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), OWN = 'rest-checks.yml', LIMIT = 12 * 60e3;
const MEASURE = new Set(['auto-fire-ammo']);   // 数字を出すだけの道具（合否が無い。長い）
const files = fs.readdirSync(path.join(root, '.github/workflows')).filter(f => f !== OWN).map(f => fs.readFileSync(path.join(root, '.github/workflows', f), 'utf8')).filter(t => /^\s*pull_request/m.test(t)), workflows = files.join('\n');   // プルリクエストで走る物だけ（entry-checks.yml は entry-* のブランチだけ）
// 「bench/${{ matrix.… }}-browser.cjs」の形で回しているワークフローは、matrix の [ … ] に名前だけが書いてある
const inMatrix = new Set(files.filter(t => /bench\/\$\{\{ *matrix/.test(t)).flatMap(t => [...t.matchAll(/^\s+[\w-]+: *\[([^\]]*)\]/gm)].flatMap(m => m[1].split(',').map(v => v.trim().replace(/^['"]|['"]$/g, '')))));
const all = fs.readdirSync(path.join(root, 'bench')).filter(f => f.endsWith('-browser.cjs')).map(f => f.slice(0, -12)).sort(), rest = all.filter(b => !MEASURE.has(b) && !workflows.includes(`bench/${b}-browser.cjs`) && !inMatrix.has(b));
module.exports = { rest };
if (require.main !== module) return;
const args = process.argv.slice(2), names = args.filter(a => !a.startsWith('--')), shard = /^--shard=(\d+)\/(\d+)$/.exec(args.find(a => a.startsWith('--shard=')) || '');
if (args.includes('--list')) { console.log(rest.join('\n')); console.log(`${rest.length} 本（全部で ${all.length} 本）`); process.exit(0); }
const mine = names.length ? names : shard ? rest.filter((_, i) => i % +shard[2] === +shard[1] - 1) : rest, rows = [];
for (const b of mine) {
  const run = () => { const t = Date.now(), r = spawnSync(process.execPath, [`bench/${b}-browser.cjs`], { cwd: root, encoding: 'utf8', timeout: LIMIT, killSignal: 'SIGKILL', maxBuffer: 64e6, env: { ...process.env, ...(b === 'spawn-arrival' && { ARRIVAL_ASSERT: '1' }) } }); return { ok: r.status === 0, sec: Math.round((Date.now() - t) / 1000), out: (r.stdout || '') + (r.stderr || '') + (r.error ? String(r.error) : '') }; };
  let r = run(), state = '合格'; if (!r.ok) { console.log(`--- ${b}：1 回め 失敗（${r.sec} 秒）\n${r.out.slice(-3500)}`); const again = run(); state = again.ok ? '揺れ' : '失敗'; if (!again.ok) console.log(`--- ${b}：2 回め 失敗（${again.sec} 秒）\n${again.out.slice(-3500)}`); r = again; }
  rows.push([b, state, r.sec]); console.log(`${state}  ${b}  ${r.sec} 秒`);
}
const count = s => rows.filter(r => r[1] === s), bad = count('失敗'), shaky = count('揺れ');
const line = `${rows.length} 本：合格 ${count('合格').length}・揺れ ${shaky.length}${shaky.length ? '（' + shaky.map(r => r[0]).join('・') + '）' : ''}・失敗 ${bad.length}${bad.length ? '（' + bad.map(r => r[0]).join('・') + '）' : ''}`;
console.log('\n' + line); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n');
process.exit(bad.length ? 1 : 0);
