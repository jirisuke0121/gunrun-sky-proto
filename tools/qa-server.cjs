// ブラウザ検査の土台のサーバー（12/24、docs/OLD_CHECKS_2026-12-24.md）：RUNNING_QA_URL があればそれ、無ければ自分で立てる。
// 前は「別の窓で http.server を立ててから」が前提の検査があり、そのまま回すと中身を見る前に落ちていた。
//   const base = await require('../tools/qa-server.cjs')(8882);   // 'http://127.0.0.1:8882/'（使われていれば次の番号）
const { spawn } = require('node:child_process'), net = require('node:net'), path = require('node:path'); const root = path.resolve(__dirname, '..');
const free = port => new Promise(done => { const s = net.createServer().once('error', () => done(false)).once('listening', () => s.close(() => done(true))).listen(port, '127.0.0.1'); });
async function start(port) {
  if (process.env.RUNNING_QA_URL) return process.env.RUNNING_QA_URL;
  while (!await free(port)) port++;
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' }), url = `http://127.0.0.1:${port}/`;
  child.unref(); process.on('exit', () => child.kill()); for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1));
  for (let i = 0; i < 80 && !await fetch(url).then(r => r.ok, () => false); i++) await new Promise(r => setTimeout(r, 100));
  return url;
}
let made; module.exports = port => made ||= start(port);   // 1 回の検査で何度呼んでも、立てるのは 1 つ
