// Town life (12/19, docs/TOWN_LOOK_2026-12-19.md part 2): nothing in the old town MOVED except the runner and the chasers.
//   - smoke rises from a few chimneys of the lower town (town-foundation.js) outside the edges of the map,
//   - two small flocks circle over the lower town, well outside the map,
//   - a few birds sit on the edges of high roofs and fly off when the runner comes near (they come back later).
// ONE mesh (one draw call), 600-odd triangles, animated in the vertex shader; no collision, no light, no shadow, no texture.
// Nothing here can be stood on, picked up or aimed at, and nothing uses the yellow / orange cue colours: the smoke takes the
// colour of the haze, the birds are dark. Off with ?townLife=0 (or ?townLife=birds / ?townLife=smoke for one of the two),
// with far scenery off (?scenery=0, ?mood=noon) and in the lowest render quality.
(() => {
  const params = new URLSearchParams(location.search), mode = params.get('townLife');
  if (mode === '0' || params.get('scenery') === '0') return;
  const BIRDS = mode !== 'smoke', SMOKE = mode !== 'birds' && params.get('lowerTown') !== '0';
  const hash = (x, z) => { let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) ^ 0x2a7c19e3; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const CX = -4, CZ = -6;                                   // the middle of the old town (far-scenery.js)
  const NEAR = 7.5, BACK_AFTER = 30, BACK_FAR = 28;        // a perched group flies when the runner is this near; it is back after 30 s once the runner is 28 m away

  // Where birds sit: the middle of a free top edge of a high roof (the roof top is open to the sky and the edge drops 2.5 m or more).
  function perches(game) {
    const out = [];
    game.jn.forEach((b, index) => {
      if (b.hidden || b.shape || !['slab', 'mono'].includes(b.type) || b.maxY < 5.5 || b.maxY > 17 || b.maxX - b.minX < 2.5 || b.maxZ - b.minZ < 2.5) return;
      const mx = (b.minX + b.maxX) / 2, mz = (b.minZ + b.maxZ) / 2;
      for (const [x, z, nx, nz, len] of [[b.maxX, mz, 1, 0, b.maxZ - b.minZ], [b.minX, mz, -1, 0, b.maxZ - b.minZ], [mx, b.maxZ, 0, 1, b.maxX - b.minX], [mx, b.minZ, 0, -1, b.maxX - b.minX]]) {
        const ix = x - nx * .22, iz = z - nz * .22, on = game.raycast(ix, b.maxY + 3, iz, 0, -1, 0, 4.5), off = game.raycast(x + nx * .7, b.maxY + 3, z + nz * .7, 0, -1, 0, 5.6);
        if (!on || Math.abs(b.maxY + 3 - on.t - b.maxY) > .06 || off) continue;      // something stands on the edge / a floor within 2.6 m under the edge
        out.push({ x: ix, y: b.maxY, z: iz, nx, nz, len: Math.min(len, 3.2), key: hash(index * 4 + (nx + 1) * 2 + nz + 1, 91) });
      }
    });
    out.sort((a, b) => a.key - b.key);
    const picked = [];
    for (const p of out) { if (picked.length >= 8) break; if (!picked.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 18)) picked.push(p); }
    return picked;
  }

  function build(game) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom;
    const pos = [], A = [], B = [];
    const push = (p, a, b) => { pos.push(...p); A.push(...a); B.push(...b); };
    // one bird = body + two wings + keel (z = forward, metres). The wing tips (|x| > .06) flap in the shader.
    const BIRD = [[0, 0, .16], [-.05, 0, -.14], [.05, 0, -.14], [-.03, .02, .06], [-.03, .02, -.07], [-.36, .02, -.03], [.03, .02, -.07], [.03, .02, .06], [.36, .02, -.03], [0, 0, .17], [0, .15, .0], [0, 0, -.15]]; // body, two wings, and an upright keel so it also shows from the side
    const bird = (a, b) => { for (const v of BIRD) push(v, a, b); };
    const groups = [];
    if (BIRDS) {
      // flocks over the lower town, 12 m and more outside the map: [centre x, y, z, radius 0..1, birds]
      for (const [fx, fy, fz, r0, r1, n, turn] of [[CX - 26, 7, CZ + 72, 12, 24, 11, 1], [CX + 114, 12, CZ - 14, 12, 22, 8, -1]])
        for (let i = 0; i < n; i++) { const s = hash(i + 3, fx | 0); bird([fx + (hash(i, 5) - .5) * 5, fy + (hash(i, 9) - .5) * 5, fz + (hash(i, 13) - .5) * 5, s], [r0 + (r1 - r0) * hash(i, 17), turn * (.42 + .22 * hash(i, 21)) * 18 / (r0 + r1), 1.2 + 1.6 * hash(i, 25), 0]); }
      for (const p of perches(game)) {
        const n = 3 + ((p.key * 97) | 0) % 3, first = B.length / 4, tx = -p.nz, tz = p.nx;      // along the edge
        for (let i = 0; i < n; i++) { const off = (i - (n - 1) / 2) * Math.min(.55, p.len / n) + (hash(i, (p.x * 7) | 0) - .5) * .12; bird([p.x + tx * off, p.y + .07, p.z + tz * off, hash(i + 7, (p.z * 5) | 0)], [p.nx, p.nz, 1e9, 1]); }
        groups.push({ x: p.x, y: p.y, z: p.z, nx: p.nx, nz: p.nz, first, count: n * BIRD.length, flew: -1e9 });
      }
    }
    let plumes = 0;
    const chimneys = SMOKE ? (window.skyTownFoundation?.lower?.chimneys || []) : [];
    if (chimneys.length) {
      const picked = [];
      for (const c of [...chimneys].sort((a, b) => hash(a[0] | 0, a[2] | 0) - hash(b[0] | 0, b[2] | 0))) { if (picked.length >= 7) break; if (!picked.some(q => Math.hypot(q[0] - c[0], q[2] - c[2]) < 30)) picked.push(c); }
      const SEG = 10;
      for (const [x, y, z] of picked) {
        const seed = hash(x | 0, z | 0) * 6.283, H = 30 + 9 * hash(z | 0, x | 0);           // from a roof in the clouds to about the height of the town's roofs
        for (const [sx, sz] of [[1, 0], [0, 1]]) for (let k = 0; k < SEG; k++) {
          const h0 = k / SEG, h1 = (k + 1) / SEG, a = [x, y, z, seed], b = [sx, sz, H, 2];
          for (const [u, h] of [[-1, h0], [1, h0], [1, h1], [-1, h0], [1, h1], [-1, h1]]) push([u, h, 0], a, b);
        }
        plumes++;
      }
    }
    if (!pos.length) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3));
    geometry.setAttribute('aA', new Float32Attribute(new Float32Array(A), 4));
    const attrB = new Float32Attribute(new Float32Array(B), 4); geometry.setAttribute('aB', attrB);
    const material = new Basic({ color: 0xffffff, transparent: true, depthWrite: false }); material.side = 2; material.forceSinglePass = true; // double-sided AND transparent is drawn twice (back, then front) unless told otherwise: one draw call
    const uniforms = { uLife: { value: 0 } };
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute vec4 aA; attribute vec4 aB; uniform float uLife; varying vec3 vLife;\nvoid main() {')
        .replace('#include <begin_vertex>', `
          vec3 transformed; float lifeSeed = aA.w;
          if (aB.w > 1.5) {                                   // smoke: a ribbon that widens, leans with the wind and wavers
            float h = position.y, wide = mix(.45, 4.6, h);
            vec2 lean = vec2(.86, .5) * (h * h * 11.0) + vec2(sin(uLife * .45 + h * 7.0 + lifeSeed), cos(uLife * .37 + h * 5.5 + lifeSeed * 1.3)) * (h * 2.6);
            transformed = aA.xyz + vec3(lean.x + aB.x * position.x * wide, h * aB.z, lean.y + aB.y * position.x * wide);
            vLife = vec3(position.x, smoothstep(.0, .07, h) * pow(1.0 - h, 1.1) * .7 * (.66 + .34 * sin(h * 15.0 - uLife * 1.3 + lifeSeed)), 1.0);
          } else {
            vec3 L = position, base; vec2 fwd; float flap, size = 1.0;
            if (aB.w < .5) {                                  // a bird of a flock: round and round, bobbing
              float ang = uLife * aB.y + lifeSeed * 6.283;
              base = aA.xyz + vec3(cos(ang) * aB.x, sin(uLife * .6 + lifeSeed * 9.0) * aB.z, sin(ang) * aB.x * .8);
              fwd = normalize(vec2(-sin(ang), cos(ang) * .8)) * sign(aB.y);
              flap = sin(uLife * 8.0 + lifeSeed * 40.0) * .75; size = 1.9;
            } else {                                          // a bird on a roof edge: sits until aB.z, then flies out over the edge and away
              float tau = uLife - aB.z - lifeSeed * .35;
              if (tau < 0.0) { base = aA.xyz; fwd = aB.xy; flap = -.9; L.x *= .34; size = 1.05; }
              else {
                float k = min(tau, 8.0); vec2 side = vec2(-aB.y, aB.x) * (lifeSeed - .5) * 2.4;
                base = aA.xyz + vec3(aB.x * (2.0 + 5.2 * k) + side.x * k, 1.1 * k + .9 * sqrt(k) + sin(tau * 3.0 + lifeSeed * 9.0) * .25, aB.y * (2.0 + 5.2 * k) + side.y * k);
                fwd = normalize(aB.xy * 5.2 + side); flap = sin(tau * 15.0 + lifeSeed * 40.0) * .95; size = 1.0 - smoothstep(5.0, 7.5, tau);
              }
            }
            float span = abs(L.x);
            if (span > .06) { L.y += span * sin(flap); L.x *= cos(flap); }
            transformed = base + (vec3(fwd.y, 0.0, -fwd.x) * L.x + vec3(0.0, 1.0, 0.0) * L.y + vec3(fwd.x, 0.0, fwd.y) * L.z) * size;
            vLife = vec3(0.0, 1.0, 0.0);
          }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying vec3 vLife;\nvoid main() {')
        .replace('#include <color_fragment>', `#include <color_fragment>
          #ifdef USE_FOG
          diffuseColor.rgb = vLife.z > .5 ? fogColor * 1.22 + vec3(.035) : vec3(.035, .034, .045); // smoke: a little paler than the haze it rises through, at any hour (a fixed white read as a beam of light at night)
          #else
          diffuseColor.rgb = vLife.z > .5 ? vec3(.8) : vec3(.035, .034, .045);
          #endif
          diffuseColor.a *= vLife.y * (1.0 - vLife.x * vLife.x);`);
    };
    material.customProgramCacheKey = () => 'sky-town-life-v1';
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Town life'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 1;
    let frame = 0;
    const fly = (g, now) => { g.flew = now; for (let i = 0; i < g.count; i++) attrB.array[(g.first + i) * 4 + 2] = now; attrB.needsUpdate = true; };
    const sit = g => { g.flew = -1e9; for (let i = 0; i < g.count; i++) attrB.array[(g.first + i) * 4 + 2] = 1e9; attrB.needsUpdate = true; };
    mesh.onBeforeRender = () => {
      const now = performance.now() / 1000 % 100000; uniforms.uLife.value = now;
      if (!groups.length || ++frame % 5) return;
      const p = window.__game?.P?.pos; if (!p) return;
      for (const g of groups) {
        const d = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z);
        if (g.flew < 0 && d < NEAR) fly(g, now);
        else if (g.flew >= 0 && (now < g.flew || (now - g.flew > BACK_AFTER && d > BACK_FAR))) sit(g);
      }
    };
    const apply = () => { mesh.visible = document.body.dataset.skyRenderQuality !== 'minimum'; };
    apply(); document.addEventListener('sky-render-quality-change', apply);
    game.ue.add(mesh);
    window.skyTownLife = { mesh, triangles: pos.length / 9, groups, plumes, flockBirds: BIRDS ? 19 : 0, fly: i => groups[i] && fly(groups[i], performance.now() / 1000 % 100000), sitAll: () => groups.forEach(sit) };
    document.body.dataset.skyTownLife = 'on';
    return mesh;
  }

  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals;
    if (window.skyMood === null || window.SKY_CANYON_MAP || ++tries > 500) return clearInterval(timer);
    if (!game?.ue || !game.Geom || !game.raycast || !game.jn || !document.body.dataset.skyFarScenery) return;
    if (params.get('foundation') !== '0' && !window.skyTownFoundation && tries < 300) return;   // the smoke needs the lower town's chimneys
    if (document.body.dataset.skyLook === undefined && tries < 300) return;                     // after the map's boxes are final (map-prune / map-links run before the look pass)
    clearInterval(timer);
    try { build(game); } catch (error) { console.warn('town life skipped', error); }
  }, 100);
})();
