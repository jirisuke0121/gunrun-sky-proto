// gz-unpack.js：assets/*.gz を全部、JS の展開と zlib で突き合わせる／展開済みはそのまま返す／空・壊れたデータの扱い。
const fs = require('fs'), path = require('path'), zlib = require('zlib'), assert = require('assert');
require('../gz-unpack.js');
const g = globalThis.skyGunzip;
const dir = path.join(__dirname, '..', 'assets');
(async () => {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.gz'));
  assert(files.length >= 10, 'assets/*.gz が見つからない');
  for (const f of files) {
    const raw = fs.readFileSync(path.join(dir, f));
    const want = zlib.gunzipSync(raw);
    const t = Date.now();
    const viaJs = Buffer.from(g.js(raw));
    assert(viaJs.equals(want), f + ': JS の展開が zlib と違う');
    const viaApi = Buffer.from(await g(new Uint8Array(raw)));
    assert(viaApi.equals(want), f + ': skyGunzip が zlib と違う');
    const plain = Buffer.from(await g(new Uint8Array(want)));   // 配信側が先に展開した場合
    assert(plain.equals(want), f + ': 展開済みがそのまま返らない');
    console.log('ok', f, want.length, 'bytes, js', Date.now() - t, 'ms');
  }
  // 小さな入力：stored ブロック・固定ハフマン・空
  for (const level of [0, 1, 9]) for (const s of ['', 'a', 'hello hello hello hello', Buffer.alloc(70000, 7).toString()]) {
    const raw = zlib.gzipSync(Buffer.from(s), { level });
    assert(Buffer.from(g.js(raw)).equals(Buffer.from(s)), 'small level ' + level + ' len ' + s.length);
  }
  const text = await g.json(new Uint8Array(zlib.gzipSync(Buffer.from('{"a":[1,2,3]}'))));
  assert.deepStrictEqual(text, { a: [1, 2, 3] });
  assert.throws(() => g.js(zlib.gzipSync(Buffer.from('abcdef')).subarray(0, 14)), /inflate|gzip/);
  assert.strictEqual(g.stats.failed, 0);
  console.log('gz-unpack: all passed');
})().catch(e => { console.error(e); process.exit(1); });
