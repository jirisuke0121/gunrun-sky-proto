// ブラウザ検査の共通部品：遊びのページを配るサーバーの場所を返す。
//   const base = await require('../tools/qa-server.cjs')();   // 'http://127.0.0.1:<番号>/'
// RUNNING_QA_URL があれば、それを使う（ワークフローや、別の版・公開中のページを見るとき）。
// 無ければ、この検査の中で、このファイルのあるフォルダを配る。番号は空いている物を OS が選ぶので、ほかのフォルダのサーバーが
// 残っていても、そこへつながらない（決め打ちの番号だと、別の版を黙って検査する）。別のプロセスを作らないので、途中で落ちても残らない。
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', mp4: 'video/mp4', m4a: 'audio/mp4', wav: 'audio/wav', mp3: 'audio/mpeg', woff2: 'font/woff2', glb: 'model/gltf-binary', gz: 'application/gzip' };
function answer(req, res) {
  let file; try { file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x/').pathname)); } catch { file = root + '-'; }
  if (file.endsWith(path.sep)) file += 'index.html';
  if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream', 'Content-Length': fs.statSync(file).size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}
module.exports = async () => {
  const given = process.env.RUNNING_QA_URL; if (given) return given.endsWith('/') ? given : given + '/';
  const server = http.createServer(answer);
  await new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', ok));
  server.unref();   // 検査が終われば、このサーバーも一緒に終わる
  return `http://127.0.0.1:${server.address().port}/`;
};
