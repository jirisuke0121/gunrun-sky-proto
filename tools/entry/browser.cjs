// 入口と段差の測定（docs/ENTRY_STEP_2026-12-23.md）の共通部品：サーバー 1 つとブラウザを開く。
//   PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH で本体を選ぶ。Mac では GPU（metal）で描く（swiftshader より速い）。
const path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
async function serve(port) {
  const url = `http://127.0.0.1:${port}/`;
  // 同じ Mac で何本も並行する：番号が使われていたら止まる（ほかのフォルダのサーバーにつながって、違う版を測らない）
  if (await fetch(url).then(() => true, () => false)) throw Error(`port ${port} is already in use`);
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { if (await fetch(url + 'favicon.svg').then(r => r.ok, () => false)) return { url, stop: () => server.kill() }; await new Promise(r => setTimeout(r, 100)); }
  server.kill(); throw Error('server did not start on ' + port);
}
async function launch(more = []) {
  const { chromium } = require('playwright');
  const gl = process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  return chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', ...gl, ...more, '--autoplay-policy=no-user-gesture-required'] });
}
const quiet = context => context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
module.exports = { root, serve, launch, quiet };
