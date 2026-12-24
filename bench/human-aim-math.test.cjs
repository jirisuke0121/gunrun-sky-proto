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

  // 12/24: the runner's normals and waist turn work on number arrays. Reference: three.js's own methods.
  globalThis.self ??= globalThis; globalThis.location ??= { search: '' };
  const { vertexNormalsInto, turnVerticesInto } = await import('../human-aim.js'), T = await import('../three-core.js');
  const { P: Vector3, fn: BufferGeometry, un: BufferAttribute, En: Group } = T, Matrix4 = new Group().matrixWorld.constructor, Quaternion = new Group().quaternion.constructor;
  const same = (a, b, what) => { assert.equal(a.length, b.length); for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) assert.fail(`${what}: [${i}] ${a[i]} vs ${b[i]}`); };
  let normals = 0, turned = 0;
  for (let n = 0; n < 60; n++) {
    const count = 30 + Math.floor(rnd() * 400), position = new Float32Array(count * 3).map(() => rnd() * 3 - 1.5), Index = n % 2 ? Uint32Array : Uint16Array;
    const index = new Index((40 + Math.floor(rnd() * 700)) * 3).map(() => Math.floor(rnd() * count));
    if (n % 5 === 0) { index[1] = index[0]; index[5] = index[3]; }                         // triangles without an area
    if (n % 7 === 0) position.fill(.5, 0, 30);                                               // vertices on one spot
    const g = new BufferGeometry(); g.setIndex(new BufferAttribute(index, 1)); g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(count * 3).fill(.3), 3));
    g.computeVertexNormals(); const mine = new Float32Array(count * 3).fill(9); vertexNormalsInto(index, position, mine);
    same(mine, g.attributes.normal.array, 'normal'); normals += count;
    const axis = () => new Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize();
    const matrix = () => new Matrix4().compose(new Vector3(...vec()), new Quaternion().setFromAxisAngle(axis(), rnd() * 6), new Vector3(.4 + rnd(), .4 + rnd(), .4 + rnd()));
    const toModel = matrix(), toMesh = toModel.clone().invert(), pivot = new Vector3(...vec()), rotation = new Quaternion().setFromAxisAngle(axis(), rnd() * 3 - 1.5);
    const list = Uint32Array.from({ length: count >> 1 }, () => Math.floor(rnd() * count)), a = position.slice(), b = position.slice(), v = new Vector3();
    turnVerticesInto(list, position, a, toModel.elements, toMesh.elements, pivot, rotation);
    for (const i of list) v.fromArray(position, i * 3).applyMatrix4(toModel).sub(pivot).applyQuaternion(rotation).add(pivot).applyMatrix4(toMesh).toArray(b, i * 3);
    same(a, b, 'turn'); turned += list.length;
  }
  console.log('PASS vertex normals (' + normals + ') and waist turn (' + turned + ') match three.js bit for bit');
})().catch(e => { console.error(e); process.exit(1); });
