// Contact shadow: a soft dark band on the ground where a wall meets the floor. Without it the floor looks
// lit right up to the wall and the building seems to float. It is ONE transparent mesh built from the
// collision boxes at load: for every wall box (>= 1.4 m high) and each of its four sides, runs of 0.5 m
// samples are kept only where a floor top lies at the wall's foot and no other box stands in the way.
// Colour only: no texture, no collision, no shadow casting. +1 draw call, a few hundred triangles.
//   ?contact=0   off      (hidden in the lowest render quality unless ?contact=1)
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('contact') === '0') return;
  const UPPER = params.get('townLook') !== '0';
  const WIDTH = 1.0, LIFT = .014, STEP = .5, INK = window.skyWorld?.shade ?? 0x2a1a28, STRENGTH = .62, KERB = window.skyWorld?.kerb; // KERB（town-worlds.js）：縁石の色 [r, g, b, 濃さ]。陰と同じメッシュのまま、縁石だけ明るい色にする

  function build(game) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom;
    const boxes = game.jn.filter(b => !b.hidden && !b.shape);
    const CELL = 8, grid = new Map(), key = (i, j) => i * 100003 + j;
    for (const b of boxes) for (let i = Math.floor(b.minX / CELL); i <= Math.floor(b.maxX / CELL); i++) for (let j = Math.floor(b.minZ / CELL); j <= Math.floor(b.maxZ / CELL); j++) {
      const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(b);
    }
    const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];
    const inside = (b, x, z) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ;
    // the floor top at (x, z) that lies at height y (walkable surfaces only: slabs, solid blocks)
    const floorAt = (x, z, y, self) => near(x, z).find(b => b !== self && (b.type === 'slab' || b.type === 'mono') && Math.abs(b.maxY - y) < .12 && inside(b, x, z));
    const blocked = (x, z, y, self, floor) => near(x, z).some(b => b !== self && b !== floor && inside(b, x, z) && b.minY < y + 1.2 && b.maxY > y + .06);
    const pos = [], shade = [];
    const quad = (a, b, c, d, sa, sb) => { // a-b along the wall (shade sa), c-d outer edge (shade 0)
      for (const [p, s] of [[a, sa], [b, sb], [c, 0], [a, sa], [c, 0], [d, 0]]) { pos.push(p[0], p[1], p[2]); shade.push(s); }
    };
    let runs = 0;
    for (const w of boxes) {
      if (w.type !== 'slab' && w.type !== 'mono' && w.type !== 'beam') continue;
      const height = w.maxY - w.minY, footprint = (w.maxX - w.minX) * (w.maxZ - w.minZ);
      if (w.tint || height < (UPPER ? .8 : 1.4) || height > 40 || footprint > 700) continue;
      const levels = [w.minY];
      if (UPPER) { const seen = new Set(); for (let cx = Math.floor((w.minX - 1) / CELL); cx <= Math.floor((w.maxX + 1) / CELL); cx++) for (let cz = Math.floor((w.minZ - 1) / CELL); cz <= Math.floor((w.maxZ + 1) / CELL); cz++) for (const f of grid.get(key(cx, cz)) || []) {
        if (f === w || (f.type !== 'slab' && f.type !== 'mono') || f.maxY <= w.minY + .12 || f.maxY > w.maxY - .45) continue;
        if (f.maxX < w.minX - 1 || f.minX > w.maxX + 1 || f.maxZ < w.minZ - 1 || f.minZ > w.maxZ + 1) continue;
        const q = Math.round(f.maxY * 8); if (!seen.has(q)) { seen.add(q); levels.push(f.maxY); } } }
      // [fixed axis value, outward sign, range start, range end, is the fixed axis x]
      for (const [fixed, sign, lo, hi, fixedIsX] of [[w.minX, -1, w.minZ, w.maxZ, true], [w.maxX, 1, w.minZ, w.maxZ, true], [w.minZ, -1, w.minX, w.maxX, false], [w.maxZ, 1, w.minX, w.maxX, false]]) {
        // 12/14 (?townLook=0 = before): also every floor that meets the wall HIGHER up. Most buildings are one box from the
        // street to the roof, so the roofs and decks beside them had no band and the wall seemed to pass through the floor.
        for (const base of levels) {
          const y = base + LIFT; let start = null, last = null;
          const flush = () => {
            if (start === null) return;
            const a = start, b = last + STEP * .5, at = (t, d) => fixedIsX ? [fixed + sign * d, y, t] : [t, y, fixed + sign * d];
            quad(at(a, 0), at(b, 0), at(a, WIDTH), at(b, WIDTH), 1, 1); runs++; start = null;
          };
          for (let t = lo + STEP / 2; t < hi; t += STEP) {
            const ox = fixedIsX ? fixed + sign * WIDTH * .5 : t, oz = fixedIsX ? t : fixed + sign * WIDTH * .5;
            const floor = floorAt(ox, oz, base, w);
            const ok = floor && !blocked(ox, oz, base, w, floor) && !blocked(fixedIsX ? fixed + sign * WIDTH : t, fixedIsX ? t : fixed + sign * WIDTH, base, w, floor);
            if (ok) { if (start === null) start = t - STEP / 2; last = t; } else flush();
          }
          flush();
        }
      }
    }
    // 12/14 kerb stones (?townLook=0 = before): the roofs and terraces were bare slabs that just stopped. Along every free
    // edge of a stone floor (a drop of half a metre or more beyond it, nothing standing on it) a row of kerb stones is
    // painted, 0.34 m deep, each stone its own tone. Same mesh and material as the bands above: paint only, no draw call.
    // It also marks where the floor ends, which is what a runner reads before a jump.
    let kerbs = 0;
    if (UPPER) {
      const DEPTH = .34, LEN = 1.15, covers = (x, z, lo, hi, self) => near(x, z).some(b => b !== self && inside(b, x, z) && b.maxY > lo && b.minY < hi);
      const kh = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
      for (const f of boxes) {
        if ((f.type !== 'slab' && f.type !== 'mono') || f.tint != null || f.mesh?.visible === false) continue;
        const sx = f.maxX - f.minX, sz = f.maxZ - f.minZ, top = f.maxY; if (Math.min(sx, sz) < 1.6 || sx * sz < 6 || sx * sz > 2500) continue;
        if (near((f.minX + f.maxX) / 2, (f.minZ + f.maxZ) / 2).some(b => b !== f && b.minY < top + .05 && b.maxY > top + 2.2 && b.minX <= f.minX && b.maxX >= f.maxX && b.minZ <= f.minZ && b.maxZ >= f.maxZ)) continue; // buried in a bigger block
        for (const [fixed, sign, lo, hi, fixedIsX] of [[f.minX, -1, f.minZ, f.maxZ, true], [f.maxX, 1, f.minZ, f.maxZ, true], [f.minZ, -1, f.minX, f.maxX, false], [f.maxZ, 1, f.minX, f.maxX, false]]) {
          const n = Math.max(1, Math.round((hi - lo) / LEN)), len = (hi - lo) / n, y = top + LIFT;
          for (let i = 0; i < n; i++) {
            const t = lo + (i + .5) * len, P = d => fixedIsX ? [fixed + sign * d, t] : [t, fixed + sign * d];
            const [ox, oz] = P(.3), [ix, iz] = P(-DEPTH * .5);
            if (covers(ox, oz, top - .5, top + 1.9, f) || covers(ix, iz, top + .06, top + 1.9, f)) continue; // a floor or a wall beyond the edge / something standing on the stone
            const a = t - len / 2 + .025, b = t + len / 2 - .025, at = (u, d) => fixedIsX ? [fixed - sign * d, y, u] : [u, y, fixed - sign * d];
            const sh = (KERB ? -1 : 1) * (.56 + .18 * kh(Math.round(t * 7) + fixed, top));
            for (const [q, v] of [[at(a, .03), sh], [at(b, .03), sh], [at(b, DEPTH), sh], [at(a, .03), sh], [at(b, DEPTH), sh], [at(a, DEPTH), sh]]) { pos.push(q[0], q[1], q[2]); shade.push(v); }
            kerbs++;
          }
        }
      }
    }
    if (!pos.length) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3));
    geometry.setAttribute('aShade', new Float32Attribute(new Float32Array(shade), 1));
    const material = new Basic({ color: INK, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float aShade; varying float vShade;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = aShade;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vShade;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>\n ${KERB ? `if (vShade < 0.) { diffuseColor = vec4(vec3(${KERB.slice(0, 3).map(v => v.toFixed(3)).join(', ')}) * (.72 - .4 * vShade), ${KERB[3].toFixed(2)}); } else ` : ''}diffuseColor.a *= ${STRENGTH.toFixed(2)} * pow(vShade, 1.5);`);
    };
    const NEXT = window.skyWorld?.next; // ?eras=1（town-worlds.js）：波の向こう側は、次の時代の陰と縁石の色
    if (NEXT) { const before = material.onBeforeCompile, c = new Basic({ color: NEXT.shade }).color, v = a => `vec3(${a.map(x => x.toFixed(4)).join(', ')})`;
      material.onBeforeCompile = shader => { before(shader); Object.assign(shader.uniforms, window.skyWorld.uniforms);
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vEra;\nvoid main() {').replace('vShade = aShade;', 'vShade = aShade; vEra = (modelMatrix * vec4(transformed, 1.0)).xz;');
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec2 vEra; uniform float eraFront; uniform vec2 eraDir;\nvoid main() {')
          .replace('if (vShade < 0.) {', `bool eraNext = dot(vEra, eraDir) > eraFront; if (eraNext) diffuseColor.rgb = ${v([c.r, c.g, c.b])};\n if (eraNext && vShade < 0.) { diffuseColor = vec4(${v(NEXT.kerb.slice(0, 3))} * (.72 - .4 * vShade), ${NEXT.kerb[3].toFixed(2)}); } else if (vShade < 0.) {`); }; }
    material.customProgramCacheKey = () => 'sky-contact-shadow-v1' + (KERB ? '-' + window.skyWorld.id : '');
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Contact shadow'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = 1;
    const apply = () => { mesh.visible = params.get('contact') === '1' || document.body.dataset.skyRenderQuality !== 'minimum'; };
    apply(); document.addEventListener('sky-render-quality-change', apply);
    game.ue.add(mesh);
    window.skyContactShadow = { runs, kerbs, triangles: pos.length / 9, mesh };
    return mesh;
  }

  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals;
    if (!game?.ue || !game.jn?.length || !game.Geom) { if (++tries > 200) clearInterval(timer); return; }
    if (!window.skyLookInfo && ++tries < 150) return; // after the look pass, so the walls are final
    clearInterval(timer);
    try { build(game); } catch (error) { console.warn('contact shadow skipped', error); }
  }, 200);
})();
