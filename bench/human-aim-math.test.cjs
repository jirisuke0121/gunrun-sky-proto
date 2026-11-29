// human-aim.js maps every arm vertex through three boneMap rotations each frame. boneMapInto does the same arithmetic
// without allocating arrays; it must give bit-identical numbers, so the drawn arm cannot change.
const assert = require('node:assert/strict');
(async () => {
  const { boneMap, boneMapInto, solveLimb } = await import('../human-actions.js');
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, vec = (s = 2) => [rnd() * s - s / 2, rnd() * s, rnd() * s - s / 2];
  const out = new Float64Array(5); let checked = 0;
  for (let n = 0; n < 400; n++) {
    const a = vec(), b = vec(), ta = vec(), tb = vec();
    const maps = [boneMap(a, b, ta, tb), boneMap(a, b, a, b), boneMap(a, b, ta, ta.map((v, k) => v - (b[k] - a[k])))]; // general, identity, opposite
    const ik = solveLimb(a, tb, .42, .37, [1, -.3, -.5]); maps.push(boneMap(a, b, a, ik.joint));
    for (const map of maps) for (let k = 0; k < 25; k++) {
      const p = vec(), want = map(p); boneMapInto(map, p, out, 1);
      for (let c = 0; c < 3; c++) assert.ok(Object.is(out[1 + c], want[c]), `component ${c}: ${out[1 + c]} vs ${want[c]}`);
      checked++;
    }
  }
  console.log('PASS boneMapInto matches boneMap exactly (' + checked + ' points)');
})().catch(e => { console.error(e); process.exit(1); });
