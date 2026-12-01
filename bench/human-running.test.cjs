const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const zlib = require('node:zlib');

// Use the game's actual bundled GLTFLoader and actual downloaded human asset.
// Images are removed only in this Node fixture; production keeps its textures.
async function loadHuman() {
  // 2026-12-01: the loader bundle moved out of index.html/canyon.html into three-loader.js (shared by both pages).
  const script = fs.readFileSync('three-loader.js', 'utf8');
  assert.ok(script.startsWith('var T2='), 'three-loader.js is the bundled loader');
  assert.ok(script, 'bundled Three loader');
  const context = vm.createContext({ console, TextDecoder, TextEncoder, URL, Blob, fetch, setTimeout, clearTimeout });
  vm.runInContext(script + '\nthis.loader = new T2.GLTFLoader();', context);
  const source = zlib.gunzipSync(fs.readFileSync('assets/human-gunrun-animated.glb.gz'));
  const jsonLength = source.readUInt32LE(12);
  const json = JSON.parse(source.subarray(20, 20 + jsonLength));
  json.images = []; json.textures = [];
  json.materials = [{ pbrMetallicRoughness: { baseColorFactor: [.5, .6, .7, 1] } }];
  const text = JSON.stringify(json), padded = Buffer.from(text + ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4));
  const binary = source.subarray(20 + jsonLength), header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + padded.length + binary.length, 8); header.writeUInt32LE(padded.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  const buffer = Buffer.concat([header, padded, binary]);
  // The loader checks the ArrayBuffer realm when deciding GLB vs JSON.
  context.bytes = [...buffer];
  return new Promise((resolve, reject) => {
    context.resolve = resolve; context.reject = reject;
    vm.runInContext('loader.parse(new Uint8Array(bytes).buffer, "", resolve, reject)', context);
  });
}

async function fixture() {
  const gltf = await loadHuman(), motion = JSON.parse(fs.readFileSync('assets/human-gunrun-animated.json'));
  // The shipped GLB stores morphs as int16; the game restores Float32 right after parsing.
  const { dequantizeMorphs } = await import('../human-running.js');
  let Attribute; gltf.scene.traverse(n => { if (!Attribute && n.isMesh) Attribute = n.geometry.attributes.position.constructor; });
  fixture.restored = dequantizeMorphs(gltf.scene, Attribute);
  return { gltf, motion };
}

if (require.main === module) (async () => {
  const { addParkourRun, sampleClip, strideAdvance, runningBlend, runningVertex, armWeight } = await import('../human-running.js');
  assert.equal(armWeight([-.55, .94, -.05]), 1, 'the fingertips must follow the hand instead of staying in the armed pose');
  assert.ok(Math.abs(strideAdvance(.2, 0) - .2) < 1e-9);
  assert.ok(Math.abs(strideAdvance(.2, 3.36) - .2) < 1e-9);
  let p = 0; for (let i = 0; i < 60; i++) p = strideAdvance(p, 6 / 60);
  let q = 0; for (let i = 0; i < 30; i++) q = strideAdvance(q, 6 / 30);
  assert.ok(Math.abs(p - q) < 1e-9, 'same distance gives same foot phase at 30/60 FPS');
  assert.equal(runningBlend(4.6, 4.6, 6), 0); assert.equal(runningBlend(6, 4.6, 6), 1);
  const { gltf, motion } = await fixture(), meshes = [];
  gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const body = meshes.find(o => o.name.startsWith('Body_mesh'));
  assert.equal(fixture.restored, 3, 'the three morphing meshes are restored from int16');
  for (const mesh of meshes) for (const a of mesh.geometry.morphAttributes.position || []) {
    assert.ok(a.array instanceof Float32Array && a.itemSize === 3 && a.array.length === a.count * 3, 'morph arrays are plain Float32 after restore');
  }
  const originalNames = Object.keys(body.morphTargetDictionary);
  const positions = body.geometry.morphAttributes.position.map(a => Array.from(a.array));
  const start = performance.now();
  assert.equal(addParkourRun(gltf.scene, motion, body.geometry.attributes.position.constructor), true);
  const elapsed = performance.now() - start;
  const clip = motion.clips.parkourRun;
  const dash = motion.clips.parkourDash;
  assert.equal(dash.frames.length,25);
  assert.equal(clip.frames.length, 25); assert.equal(clip.duration, .56);
  for (const mesh of meshes) {
    const geometry = mesh.geometry, names = mesh.morphTargetDictionary;
    assert.equal(geometry.morphAttributes.position.length, geometry.morphAttributes.normal.length);
    for (const name of clip.frames) {
      assert.ok(Number.isInteger(names[name]), `${mesh.name}: named run target ${name}`);
      const a = geometry.morphAttributes.position[names[name]];
      assert.equal(a.count, geometry.attributes.position.count);
      assert.ok(a.array.every(Number.isFinite), `${mesh.name}: finite vertices`);
    }
    const first = geometry.morphAttributes.position[names[clip.frames[0]]].array;
    const last = geometry.morphAttributes.position[names[clip.frames.at(-1)]].array;
    assert.ok(first.every((value, i) => Math.abs(value - last[i]) < .0001), `${mesh.name}: seamless loop`);
    assert.ok(geometry.morphAttributes.normal.every(a => a.array.every(Number.isFinite)));
    for(const name of dash.frames) assert.ok(geometry.morphAttributes.position[names[name]].array.every(Number.isFinite));
    assert.ok(geometry.morphAttributes.position.length<=256,'boost remains within the minimum WebGL2 array-layer limit');
    assert.deepEqual(Array.from(geometry.morphAttributes.position[names[dash.frames[0]]].array),Array.from(geometry.morphAttributes.position[names[dash.frames.at(-1)]] .array),'seamless boost run loop');
    if(mesh.name.startsWith('Eyes')||mesh.name.startsWith('Gaz_mask')){
      const slide=geometry.morphAttributes.position[names[motion.clips.slide.frames[0]]];
      assert.ok(slide,`${mesh.name}: face equipment follows original slide`);
      assert.ok(slide.array.some((v,i)=>i%3===1&&Math.abs(v)>.2),`${mesh.name}: equipment lowers with the sliding head`);
    }
  }
  for (let i = 0; i < originalNames.length; i++) {
    assert.equal(body.morphTargetDictionary[originalNames[i]], i, 'jump/slide/ladder targets keep their original indices');
    assert.deepEqual(Array.from(body.geometry.morphAttributes.position[i].array), positions[i], 'existing motion vertices unchanged');
  }
  const grips = motion.grips.parkourRun;
  assert.ok(Math.max(...grips.map(p => p[2])) - Math.min(...grips.map(p => p[2])) > .6, 'hand swings forward and back');
  assert.ok(grips.every(p => p.every(Number.isFinite)));
  assert.ok(sampleClip(clip, 1).hi === 24);
  const head = runningVertex([0, 2.3, 0], [0, 2.3, 0], 0);
  assert.ok(head[2] > .35 && head[1] < 2.3, 'head leans forward without scaling the body');
  console.log(`PASS real human asset: ${meshes.length} meshes, 25 run poses, continuous loop, moving grip, forward lean, original clips retained; generation ${elapsed.toFixed(0)} ms`);
})().catch(error => { console.error(error); process.exitCode = 1; });

module.exports = { fixture };
