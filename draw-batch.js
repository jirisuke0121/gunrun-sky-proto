// 小物の描画命令を減らす（2026-12-23、docs/ANDROID_DRAWS_2026-12-23.md）。?drawBatch=0 で前。
// Y8 の Android は 1 コマの半分が描画命令の発行だった。町の平均 約 260 回のうち約 100 回は、灯り・鉄棒・樽・蝶番などを 1 個ずつ描く分と、
// 何も映らない物（撃っていない弾の線・地下に置いた予備）を描く分。絵は変えずに、この 2 つを減らす。
//   1. 動かない不透明の小物を、同じ見え方の材質ごとに 1 つのメッシュに写す（絵や模様の無い材質は、色を頂点に焼いて色違いもまとめる）。
//      元の物はそのまま残し、描画の対象からだけ外す（layers）。毎フレーム描く直前に見て、動いた・消えた・色や形が変わった物は
//      写しから抜いて元の物を描く。元に戻ったら写しに戻す。だから壊れる樽・動く扉・取られる箱を、ここで区別しなくてよい。
//   2. 透明度 0・地下 400 m より下の物は描かない。形の決まった物（球・箱など）は、画面の外なら描かない（frustumCulled）。
// 大きな壁・床（Merged static world / material groups）は触らない：手前から描く順が崩れると、画素の計算が増える。
// 例外は、材質ごとの合計が 130 m² 以下の細い飾り（屋根の縁・金具・印）。32 m の区画ごとに分かれていたのを 1 つにする。
(() => {
  const query = new URLSearchParams(location.search);
  const state = window.skyDrawBatch = { enabled: false, sources: 0, meshes: 0, triangles: 0, out: 0, hidden: 0, passes: 0, retired: 0 };
  if (query.get('drawBatch') === '0' || query.get('nomerge') === '1') return;
  const NAME = 'Batched small props', CELL = 32, WHOLE = 6000, HEAVY = 4000, FLIPS = 24, BURIED = -400, THIN = 130;
  const SKIP = /^(Unity challenge human|Occluded player silhouette|Parkour weapon supplies|DASH pickups|JUMP item|Merged static world|Ink outline|Batched small props)/;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const patched = m => own(m, 'onBeforeCompile') || own(m, 'customProgramCacheKey');
  const LOOK = ['type', 'side', 'shadowSide', 'fog', 'depthTest', 'depthWrite', 'depthFunc', 'colorWrite', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'toneMapped', 'alphaTest', 'blending', 'dithering',
    'premultipliedAlpha', 'flatShading', 'wireframe', 'roughness', 'metalness', 'envMapIntensity', 'emissiveIntensity', 'opacity'];
  const textured = m => Object.keys(m).some(k => m[k]?.isTexture);
  const lookKey = m => LOOK.map(k => m[k]).join() + ',' + (m.emissive ? m.emissive.getHex() : '');
  // 毎フレーム見る「材質が変わっていないか」。色の数字を直に比べる（文字列を作らない）。
  const facts = m => [m.color?.r, m.color?.g, m.color?.b, m.emissive?.r, m.emissive?.g, m.emissive?.b, m.emissiveIntensity, m.opacity, m.version, m.map];
  const same = (m, f) => { const c = m.color, e = m.emissive; return c?.r === f[0] && c?.g === f[1] && c?.b === f[2] && e?.r === f[3] && e?.g === f[4] && e?.b === f[5] && m.emissiveIntensity === f[6] && m.opacity === f[7] && m.version === f[8] && m.map === f[9]; };
  let tracked = new WeakSet(), bodies = new Set(), wide = new Set();
  const batches = [], quiet = [], looks = new Map();   // looks: 材質 -> { facts, ok }
  let scene, game;

  const shown = o => { for (let p = o; p; p = p.parent) { if (p === scene) return true; if (!p.visible) return false; } return false; };
  function waiting(o) { for (let p = o; p && p !== scene; p = p.parent) if (p.userData.skyStaticBatch) return true; return false; }   // late-batch.js がこれからまとめる物

  function candidate(o, last) {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || tracked.has(o) || Array.isArray(o.material) || o.name === 'Merged static material groups' && wide.has(o.material)) return null;
    const m = o.material, g = o.geometry, a = g?.attributes;
    if (!m || !['MeshStandardMaterial', 'MeshBasicMaterial'].includes(m.type) || m.transparent || !m.visible || m.vertexColors || m.clippingPlanes?.length || !a?.position || !a.normal) return null;
    if (own(o, 'onBeforeRender') || own(o, 'onAfterRender') || Object.keys(g.morphAttributes).length || o.layers.mask !== 1 || o.renderOrder) return null;
    if (Object.keys(a).some(k => !['position', 'normal', 'uv'].includes(k) || a[k].isInterleavedBufferAttribute || a[k].normalized)) return null;
    const total = g.index?.count ?? a.position.count;
    if (!total || total % 3 || total / 3 > HEAVY || g.drawRange.start !== 0 || g.drawRange.count < total) return null;
    const e = o.matrixWorld.elements;
    if (e[13] < BURIED || !last && waiting(o)) return null;
    if (patched(m) && !(m.type === 'MeshStandardMaterial' && e.every((v, i) => v === (i % 5 ? 0 : 1)))) return null;   // 書き足された塗りは、物の座標＝町の座標の物だけ
    return { o, m, total };
  }

  function area(g) {
    const p = g.attributes.position, ix = g.index, n = ix?.count ?? p.count, at = i => { const v = ix ? ix.getX(i) : i; return [p.getX(v), p.getY(v), p.getZ(v)]; }; let sum = 0;
    for (let t = 0; t + 2 < n; t += 3) { const a = at(t), b = at(t + 1), c = at(t + 2), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; }
    return sum;
  }
  function measure() {   // 町のまとめのうち、広い面を持つ材質
    const sums = new Map(); wide = new Set();
    for (const o of scene.children) if (o.name === 'Merged static material groups') sums.set(o.material, (sums.get(o.material) || 0) + area(o.geometry));
    for (const [m, sum] of sums) if (sum > THIN) wide.add(m);
  }

  const menu = () => window.__skyInternals.modeRef?.() === 'menu';
  // three.js は物を 1 つ作るたびに Math.random を 4 回使う。ゲームの乱数の並びをずらさないよう、作る間だけ自前の乱数にする。
  let seed = 0x5eed;
  const roll = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function build(last) {
    const random = Math.random; Math.random = roll;
    try { gather(last); } finally { Math.random = random; }
  }
  function gather(last) {
    const began = performance.now(); measure();
    scene.updateMatrixWorld(true); bodies = new Set((window.__game?.zombies || []).map(z => z.m?.root));   // ホームに立つ追手は、始めると消える
    const groups = new Map(), found = [];
    (function walk(o) {
      if (!o.visible || o.isCamera || SKIP.test(o.name) || o.isSkinnedMesh || bodies.has(o)) return;
      const c = o !== scene && candidate(o, last); if (c) found.push(c);
      else if (o !== scene) calm(o);
      for (const child of o.children) walk(child);
    })(scene);
    for (const c of found) {
      const plain = !patched(c.m) && !textured(c.m);
      c.key = [plain ? lookKey(c.m) : c.m.uuid, c.o.castShadow, c.o.receiveShadow, !!c.o.geometry.attributes.uv && !plain].join('|'); c.plain = plain;
      (groups.get(c.key) || groups.set(c.key, []).get(c.key)).push(c);
    }
    const lots = [];
    for (const list of groups.values()) {
      if (list.reduce((n, c) => n + c.total / 3, 0) <= WHOLE) { lots.push(list); continue; }
      const cells = new Map();
      for (const c of list) { const e = c.o.matrixWorld.elements, k = Math.floor(e[12] / CELL) + ',' + Math.floor(e[14] / CELL); (cells.get(k) || cells.set(k, []).get(k)).push(c); }
      lots.push(...cells.values());
    }
    state.loose = 0;
    for (const list of lots) if (list.length > 1) make(list); else state.loose++;
    state.passes++; state.sources = batches.reduce((n, b) => n + b.items.length, 0); state.meshes = batches.length; state.quiet = quiet.length;
    // 新しい材質のシェーダーは、プレイの途中で初めて映ったときではなく、ここで組む。
    if (menu() || state.passes === 1) try { const d = window.__game.debug; d.renderer.compile(d.scene, d.camera); } catch {}
    state.ms = Math.round(performance.now() - began);
  }

  function make(list) {
    const { BufferGeometry, Float32Attribute, Mesh, Vector3 } = game.Geom, first = list[0], { plain } = first, uv = !plain && !!first.o.geometry.attributes.uv;
    const count = list.reduce((n, c) => n + c.total, 0), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uvs = uv && new Float32Array(count * 2), col = plain && new Float32Array(count * 3);
    const index = new Array(count), items = []; let at = 0;
    for (const { o, m, total } of list) {
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld), { position, normal } = g.attributes, flip = o.matrixWorld.determinant() < 0, start = at;
      for (let i = 0; i < total; i++, at++) {
        const corner = i % 3, k = flip && corner ? i + (corner === 1 ? 1 : -1) : i, v = g.index ? g.index.getX(k) : k;
        pos.set([position.getX(v), position.getY(v), position.getZ(v)], at * 3); nor.set([normal.getX(v), normal.getY(v), normal.getZ(v)], at * 3);
        if (uv) uvs.set([g.attributes.uv.getX(v), g.attributes.uv.getY(v)], at * 2);
        if (col) col.set([m.color.r, m.color.g, m.color.b], at * 3);
        index[at] = at;
      }
      g.dispose();
      if (plain && !looks.has(m)) looks.set(m, { facts: facts(m), key: lookKey(m), ok: true });   // 色を焼かない組は同じ材質で描くので、材質の変化はそのまま出る
      items.push({ o, m, look: plain ? looks.get(m) : { ok: true }, geometry: o.geometry, version: o.geometry.attributes.position.version, matrix: Float64Array.from(o.matrixWorld.elements), cast: o.castShadow, start, total, on: true, flips: 0 });
      tracked.add(o); o.layers.mask = 0;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32Attribute(pos, 3)); geometry.setAttribute('normal', new Float32Attribute(nor, 3));
    if (uv) geometry.setAttribute('uv', new Float32Attribute(uvs, 2));
    if (col) geometry.setAttribute('color', new Float32Attribute(col, 3));
    geometry.setIndex(index); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    let material = first.m;
    if (plain) { material = first.m.clone(); material.color.setRGB(1, 1, 1); material.vertexColors = true; material.name = NAME; }
    const mesh = new Mesh(geometry, material);
    mesh.name = NAME; mesh.matrixAutoUpdate = false; mesh.castShadow = first.o.castShadow; mesh.receiveShadow = first.o.receiveShadow;
    scene.add(mesh); mesh.updateMatrixWorld(true);
    batches.push({ mesh, items, on: items.length }); state.triangles += count / 3;
  }

  // 全部を元の描き方に戻す（組み直しの前）。
  function clear() {
    for (const { mesh, items } of batches) { for (const i of items) i.o.layers.mask = 1; scene.remove(mesh); mesh.geometry.dispose(); if (mesh.material.name === NAME) mesh.material.dispose(); }
    for (const i of quiet) i.o.layers.mask = 1;
    batches.length = quiet.length = 0; looks.clear(); tracked = new WeakSet(); state.triangles = 0;
  }
  // はしご・フックなどのモデルは後から届いて、作りかけの箱と入れ替わる。ホームにいる間だけ 3 秒ごとに見て、外れた物が増えたか、
  // まとめられる新しい物があれば組み直す（プレイ中は組み直さない。外れた物は元の描き方のまま）。
  function settle() {
    setTimeout(settle, 3000);
    if (!menu() || state.passes > 12) return;
    let fresh = 0; bodies = new Set((window.__game?.zombies || []).map(z => z.m?.root));
    (function walk(o) { if (!o.visible || o.isCamera || SKIP.test(o.name) || o.isSkinnedMesh || bodies.has(o)) return; if (o !== scene && candidate(o, true)) fresh++; for (const c of o.children) walk(c); })(scene);
    if (state.out < 8 && fresh <= state.loose) return;
    try { clear(); build(true); } catch (error) { console.warn('draw batch rebuild skipped', error); }
  }

  // まとめない物のうち、映らないときに描かなくてよい物。
  function calm(o) {
    if (tracked.has(o) || !(o.isMesh || o.isLine) || o.isSkinnedMesh || Array.isArray(o.material) || o.layers.mask !== 1 || own(o, 'onBeforeRender') || o.children.length) return;
    const m = o.material; if (!m || patched(m) || m.isShaderMaterial) return;
    if (o.isMesh && !o.frustumCulled && o.parent === scene && o.geometry?.parameters && !Object.keys(o.geometry.morphAttributes).length) o.frustumCulled = true;
    if (o.parent === scene && (m.transparent || o.matrixWorld.elements[13] < BURIED)) { tracked.add(o); quiet.push({ o, off: false }); }
  }

  const still = item => {
    const { o, matrix } = item;
    if (!item.look.ok || o.material !== item.m || o.geometry !== item.geometry || o.geometry.attributes.position.version !== item.version || o.castShadow !== item.cast) return false;
    const e = o.matrixWorld.elements; for (let i = 0; i < 16; i++) if (e[i] !== matrix[i]) return false;
    return shown(o);
  };
  function watch() {
    let out = 0;
    for (const [m, look] of looks) {
      // 画質を替えると全部の材質が組み直しになる（version が進む）。見え方が同じなら、そのまま写しでよい。
      if (m.version !== look.facts[8] && lookKey(m) === look.key && !patched(m) && !textured(m)) look.facts[8] = m.version;
      look.ok = same(m, look.facts) && m.visible && !m.transparent;
    }
    for (const batch of batches) {
      if (!batch.mesh.visible) continue;   // home-warm.js が一部だけを描く間（場面の物を全部隠している）
      let dirty = false;
      for (const item of batch.items) {
        const on = item.flips < FLIPS && still(item);
        if (on === item.on) continue;
        item.on = on; item.o.layers.mask = on ? 0 : 1; batch.on += on ? 1 : -1; dirty = true;
        if (++item.flips === FLIPS) state.retired++;   // 何度も動く物は、もう写しに戻さない
        const array = batch.mesh.geometry.index.array;
        for (let i = 0; i < item.total; i++) array[item.start + i] = on ? item.start + i : item.start;
      }
      if (dirty) { batch.mesh.geometry.index.needsUpdate = true; batch.mesh.layers.mask = batch.on ? 1 : 0; }
      out += batch.items.length - batch.on;
    }
    let hidden = 0;
    for (const item of quiet) {
      const off = item.o.material.transparent && item.o.material.opacity <= 0 || item.o.matrixWorld.elements[13] < BURIED;
      if (off !== item.off) { item.off = off; item.o.layers.mask = off ? 0 : 1; }
      hidden += off;
    }
    state.out = out; state.hidden = hidden;
  }

  function start() {
    game = window.__skyInternals; scene = game.ue;
    build(false);
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (...args) { before?.apply(this, args); watch(); };
    state.enabled = true; state.off = () => { clear(); }; state.on = () => { clear(); build(true); watch(); };   // 検査用（bench/draw-batch-browser.cjs）
    state.watch = watch; state.batches = batches; state.quietItems = quiet;
    setTimeout(() => { try { if (menu()) clear(); build(true); } catch (error) { console.warn('draw batch second pass skipped', error); } settle(); }, 2800);   // late-batch.js の 2 回め（2.5 秒後）の後。もう始まっていたら、組み直さずに足すだけ
  }
  let tries = 0;
  (function wait() {
    if (window.__skyInternals?.Geom && document.body.dataset.skyGameExtensionsReady === 'true') {
      if (window.skyGuidedScene) return;
      setTimeout(() => { try { start(); } catch (error) { console.warn('draw batch skipped', error); } }, 200); return;
    }
    if (tries++ < 600) setTimeout(wait, 100);
  })();
})();
