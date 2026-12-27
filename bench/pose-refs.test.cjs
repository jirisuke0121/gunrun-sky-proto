// 技の並び（human-dodge.js の DODGE_MOVES）が、載せていない姿勢を指していないか。指していると人物の読み込みが例外で止まり、ゲームが始まらない
// （12/27：決め技を切ると、つながる道・お寺の通しの並びが無い姿勢を指していた）。切り替えの組み合わせを全部回す。
//   node bench/pose-refs.test.cjs
const assert = require('node:assert/strict'), { spawnSync } = require('node:child_process'), path = require('node:path'), url = require('node:url').pathToFileURL(path.join(__dirname, '../human-dodge.js')).href;
const OLD = ['parkourRoll_tuck', 'parkourLand_compress'];   // 前からある層（human-running.js が手の位置を足す 2 つ）
const RUN = `const on = +process.env.BITS, b = i => !!(on >> i & 1); globalThis.SKY_VAULT = { poses: b(0), gap: b(1) }; globalThis.SKY_FLING = { on: b(2) }; globalThis.SKY_TOWN_LINE = { on: b(3) }; globalThis.SKY_STRIKE = { on: b(4) }; globalThis.SKY_BIG_LEAP = { on: b(5) };
const m = await import(${JSON.stringify(url)}), have = new Set([...m.DODGE_POSES, ...${JSON.stringify(OLD)}]), bad = []; for (const [k, v] of Object.entries(m.DODGE_MOVES)) for (const f of v) if (!have.has(f[1])) bad.push(k + ':' + f[1]); process.stdout.write(JSON.stringify({ n: Object.keys(m.DODGE_MOVES).length, poses: m.DODGE_POSES.length, bad: [...new Set(bad)] }));`;
let most = 0; for (let bits = 0; bits < 64; bits++) { const r = spawnSync(process.execPath, ['--input-type=module', '-e', RUN], { env: { ...process.env, BITS: String(bits) }, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); const o = JSON.parse(r.stdout); most = Math.max(most, o.poses);
  assert.deepEqual(o.bad, [], `切り替え ${bits.toString(2).padStart(6, '0')}（下の桁から 跳び箱・決め技・滑って飛ぶ・つながる道・蹴り・大跳び）で、載せていない姿勢を指している`); }
console.log('PASS pose-refs：64 通り・足す姿勢は最大', most);
