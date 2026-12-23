// 1 ランごとの「静かな時だけ」（docs/ENTRY_STEP_2026-12-23.md）。同じ Mac でほかの計測が動いている間は始めず、途中で動き出したらその回を捨てる。
// 自分（このプロセス）の子孫を除いた headless ブラウザの CPU の合計と、CPU の空きだけを見る。
const { execFile } = require('node:child_process'), os = require('node:os');
const LIMIT = { others: 25, idle: 40, during: 60 };   // 始める：ほかが 25% 未満・空き 40% 以上／途中：ほかの平均が 60% を超えたら捨てる（100% ＝ 1 コア）
const sleep = ms => new Promise(r => setTimeout(r, ms));
const others = () => new Promise(done => execFile('ps', ['-Ao', 'pid,ppid,%cpu,command'], { maxBuffer: 1 << 26 }, (e, out = '') => {
  const parent = new Map(), cpu = [];
  for (const line of out.split('\n')) { const m = line.match(/^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+(.*)/); if (!m) continue; parent.set(+m[1], +m[2]); if (/chrome-headless-shell|Chrome for Testing|chrome-mac\/Chromium/.test(m[4])) cpu.push([+m[1], +m[3]]); }
  const mine = p => { for (let i = 0; p > 1 && i < 40; i++) { if (p === process.pid) return true; p = parent.get(p) || 0; } return false; };
  done(cpu.filter(([p]) => !mine(p)).reduce((s, [, c]) => s + c, 0));
}));
const times = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + c.times.idle, a[1] + t]; }, [0, 0]);
async function calm(state) { for (let ok = 0; ok < 2;) { const a = times(); await sleep(1000); const b = times(), idle = 100 * (b[0] - a[0]) / (b[1] - a[1]), o = await others(); if (o < LIMIT.others && idle >= LIMIT.idle) ok++; else ok = 0; state.waited++; } }
// fn を静かな時に 1 回。混んだらやり直し。state：{waited 秒, redo 回}
async function gated(fn, state) {
  if (process.env.ENTRY_DEDICATED === '1') return fn();   // 専用の機械（CI）では、ほかの計測が無いので待たない
  for (;;) {
    await calm(state); const seen = []; let on = true; const watch = (async () => { while (on) { seen.push(await others()); await sleep(700); } })();
    const r = await fn(); on = false; await watch; seen.push(await others());
    if (seen.reduce((a, b) => a + b, 0) / seen.length <= LIMIT.during) return r;
    state.redo++;
  }
}
module.exports = { gated, others, LIMIT };
