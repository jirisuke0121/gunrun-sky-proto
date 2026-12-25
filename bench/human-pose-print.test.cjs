// 人物の決めポーズ（走り・技・かわし・壁走り・着地）の計算が、前と同じ形を出しているか（2026-12-25、docs/ENTRY_SMOOTH_2026-12-25.md の 5 章）。
// 読み込みのたびに 7 部品・約 4,250 頂点 × 500 層あまりを作る所を、同じ計算の順番のまま約 5 倍速くした。書き換えの前後は 1 ビットも違わないことを確かめてある
// （全部の数字の SHA-256 が一致）。ここでは、これから手を入れたときに気づけるように、層ごとの合計を覚えておいて比べる。
//   形をわざと変えたときは  node bench/human-pose-print.test.cjs --write  で覚え直す（変わった層の名前が出るので、狙った層だけかを見る）。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'); const root = path.resolve(__dirname, '..'), file = path.join(__dirname, 'data/human-pose-print.json');
process.chdir(root); globalThis.SKY_VAULT = { on: true, gap: true, auto: true, poses: true };   // 今の既定（vault-switch.js）と同じ層の並び
(async () => {
  const { fixture } = require('./human-running.test.cjs'), { addParkourRun } = await import('../human-running.js'), { gltf, motion } = await fixture(); let A; gltf.scene.traverse(n => { if (n.isMesh) A ||= n.geometry.attributes.position.constructor; });
  const t = performance.now(); addParkourRun(gltf.scene, motion, A, { dodge: true }); const ms = performance.now() - t, now = {}, sum = a => { let s = 0; for (let i = 0; i < a.array.length; i++) s += Math.abs(a.array[i]); return s; };
  gltf.scene.traverse(n => { if (!n.isMesh) return; const names = Object.entries(n.morphTargetDictionary).sort((a, b) => a[1] - b[1]).map(e => e[0]);
    (n.geometry.morphAttributes.position || []).forEach((p, i) => { const row = now[names[i] ?? i] ||= [0, 0], q = n.geometry.morphAttributes.normal?.[i]; row[0] += sum(p); if (q) row[1] += sum(q); }); });
  for (const row of Object.values(now)) row.forEach((v, i) => { row[i] = +v.toFixed(2); });
  const names = Object.keys(now), kept = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}, far = (a, b) => !a || !b || a.some((v, i) => Math.abs(v - b[i]) > .02 + Math.abs(v) * 1e-5), changed = [...new Set([...names, ...Object.keys(kept)])].filter(k => far(now[k], kept[k]));
  if (process.argv.includes('--write')) { fs.writeFileSync(file, '{\n' + names.map(k => `${JSON.stringify(k)}:${JSON.stringify(now[k])}`).join(',\n') + '\n}\n'); console.log(`覚え直した：${names.length} 層・変わった層 ${changed.length ? changed.join(' ') : 'なし'}`); return; }
  assert.deepEqual(changed, [], '形が変わった層（わざとなら --write）'); assert.ok(names.length > 200); assert.equal(Object.keys(kept).length, names.length);
  console.log(`human-pose-print: ok（${names.length} 層・${Math.round(ms)} ms）`);
})().catch(e => { console.error(e); process.exit(1); });
