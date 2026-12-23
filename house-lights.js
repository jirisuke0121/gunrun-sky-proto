// ?eras=lights（12/23、docs/TOWN_ERAS_2026-12-23.md の 7 章）：助けた家に灯りがともる試作。旧市街だけ。
//   町の人は灯りを消して家に隠れている。走者が屋根を通ると、死者は走者を追って家から離れ、助かった家の人が灯りをつける。朝日は 2 分で町全体に来る＝全部の家を回らなくてよい。
//   夜明け（空・光・鐘・追手）は今のまま。朝になると灯りは消え、どの家も同じ朝になる。画面の「見比べ」（V キー）で今の夜明けと切り替えられる。
//   絵と軒数の表示だけ。当たり・経路・追手・点・順位は変えない。灯りで追手は止まらない。
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('eras') !== 'lights' || /canyon|temple/.test(location.pathname)) return;
  const MAX = 256, GROUND = .35, ROOF = 14, SECONDS = .6;   // ROOF：広い屋根（m²）
  const U = { homeState: { value: null }, homeOn: { value: 1 }, homeNight: { value: 1 } }, state = new Float32Array(MAX), bytes = new Uint8Array(MAX);
  let texture = null, town = null, visited = new Set(), moving = new Set(), dim = () => {};

  // ---- 町を「建物」に分ける：壁のある建物が 1 軒。木の足場・渡り廊下・橋は家ではない（0）。軒先の小さい物は、触れている家に付く ----
  const area = b => (b.maxX - b.minX) * (b.maxZ - b.minZ), over = (a, b, c, d) => Math.min(b, d) - Math.max(a, c);
  const flat = (a, b, m = 0) => Math.max(0, over(a.minX, a.maxX, b.minX - m, b.maxX + m)) * Math.max(0, over(a.minZ, a.maxZ, b.minZ - m, b.maxZ + m));
  const gap = (a, b) => Math.hypot(Math.max(0, -over(a.minX, a.maxX, b.minX, b.maxX)), Math.max(0, -over(a.minZ, a.maxZ, b.minZ, b.maxZ)), Math.max(0, -over(a.minY, a.maxY, b.minY, b.maxY)));
  function build() {
    if (town) return town;
    const all = window.__skyInternals.jn.filter(b => !b.hidden && b.maxY < 60), nodes = window.__game.NAV.nodes, high = all.filter(b => b.maxY > GROUND), feet = new Map();
    const under = (x, y, z, t) => { let best = null; for (const b of all) if (x > b.minX - t && x < b.maxX + t && z > b.minZ - t && z < b.maxZ + t && Math.abs(b.maxY - y) < .4 && (!best || Math.abs(b.maxY - y) < Math.abs(best.maxY - y) - .1 || (Math.abs(b.maxY - y) < Math.abs(best.maxY - y) + .1 && area(b) > area(best)))) best = b; return best; };
    for (const n of nodes) { const b = under(n.x, n.y, n.z, .05); if (b) feet.set(b, (feet.get(b) || 0) + 1); }
    const wide = b => Math.min(b.maxX - b.minX, b.maxZ - b.minZ), body = b => b.type !== 'beam' && b.maxY - b.minY >= 2.4 && wide(b) >= 2.2 && area(b) >= 5 && (area(b) > 18 || b.maxY > 4) && Math.max(b.maxX - b.minX, b.maxZ - b.minZ) < 3.5 * wide(b), bodies = high.filter(body);   // 細長い橋・塀は家ではない
    const hall = b => b.minX > -14.3 && b.maxX < 14.3 && b.minZ > -14.3 && b.maxZ < 14.3;   // 中央の建物は、溝で分かれていても大きな館 1 軒
    const roofs = high.filter(b => body(b) || (b.type !== 'beam' && area(b) >= ROOF && (feet.get(b) || 0) >= 3 && bodies.some(q => gap(q, b) < .5 && flat(q, b, .3) > .5 * Math.min(area(q), area(b))))), parent = new Map(roofs.map(b => [b, b])), root = b => { while (parent.get(b) !== b) b = parent.get(b); return b; };
    roofs.forEach((a, i) => { for (const b of roofs.slice(i + 1)) { if (hall(a) !== hall(b)) continue; if (hall(a)) { parent.set(root(a), root(b)); continue; } const s = area(a) < area(b) ? a : b, l = s === a ? b : a; const level = Math.abs(a.maxY - b.maxY) < .12 && gap(a, b) < .12 && Math.max(over(a.minX, a.maxX, b.minX, b.maxX), over(a.minZ, a.maxZ, b.minZ, b.maxZ)) > .9;
      if (level || (flat(s, l, .3) > .6 * area(s) && gap(a, b) < .5)) parent.set(root(a), root(b)); } });   // 段差なしでつながる床と、同じ家の上と下の面は 1 軒（床の途中で色が切れない）
    const ids = new Map(), group = new Map();
    for (const b of roofs) { const r = root(b); if (!ids.has(r)) ids.set(r, ids.size + 1); group.set(b, ids.get(r)); }
    const main = roofs.find(hall);
    for (const b of high) { if (group.has(b)) continue; if (main && hall(b)) { group.set(b, group.get(main)); continue; } if (b.type === 'beam') { group.set(b, 0); continue; }
      if (area(b) >= ROOF) { const home = roofs.find(a => gap(a, b) < .12 && flat(b, a, .3) > .5 * area(b)); group.set(b, home ? group.get(home) : 0); continue; } let best = 0, near = .6, wide = 0; for (const a of roofs) { const d = gap(a, b), w = flat(b, a, .3); if (d < near - .1 || (d < near + .1 && w > wide)) { near = Math.min(near, d); wide = w; best = group.get(a); } } group.set(b, best); }
    const cell = 4, grid = new Map(), key = (i, j) => i * 4096 + j;
    for (const b of all) for (let i = Math.floor((b.minX - 1) / cell); i <= Math.floor((b.maxX + 1) / cell); i++) for (let j = Math.floor((b.minZ - 1) / cell); j <= Math.floor((b.maxZ + 1) / cell); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
    const at = (x, y, z) => { const list = grid.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []; for (const e of [.03, .35, 1]) { let best = null, size = Infinity; for (const b of list) if (x > b.minX - e && x < b.maxX + e && y > b.minY - e && y < b.maxY + e && z > b.minZ - e && z < b.maxZ + e) { const v = area(b) * (b.maxY - b.minY); if (v < size) { size = v; best = b; } } if (best) return [group.get(best) || 0, best.maxY]; } return [0, 0]; };
    town = { all, group, count: 0, under, at };
    const met = new Set(nodes.map(n => home(n.x, n.y, n.z))); met.delete(0); for (const [b, id] of group) if (id && !met.has(id)) group.set(b, 0);   // 屋根にも脇にも行けない家は数えない
    town.count = met.size; return town;
  }
  // 面ごとに建物の番号を持たせる（look-pass.js から。0 ＝ 地面など、いつも元のまま）
  function mark(mesh, geometry) {
    const T = build(), P = geometry.attributes.position, N = geometry.attributes.normal, index = geometry.index, n = index ? index.count : P.count, out = new Float32Array(P.count), drop = new Float32Array(P.count), seen = new Uint8Array(P.count), m = mesh.matrixWorld.elements; mesh.updateWorldMatrix(true, false);
    for (let t = 0; t + 2 < n; t += 3) { const v = [0, 1, 2].map(k => index ? index.getX(t + k) : t + k), c = [0, 0, 0], w = [0, 0, 0];
      for (const i of v) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N?.getX(i) || 0, ny = N?.getY(i) || 0, nz = N?.getZ(i) || 0; for (let k = 0; k < 3; k++) { c[k] += (m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]) / 3; w[k] += (m[k] * nx + m[k + 4] * ny + m[k + 8] * nz) / 3; } }
      const at = T.at(c[0] - w[0] * .06, c[1] - w[1] * .06, c[2] - w[2] * .06), id = at[0]; for (const i of v) { if (index && seen[i] && out[i] !== id) return mark(mesh, geometry.toNonIndexed()); out[i] = id; drop[i] = at[1] - (m[1] * P.getX(i) + m[5] * P.getY(i) + m[9] * P.getZ(i) + m[13]); if (index) seen[i] = 1; } }   // 角の点を 2 軒が共有していたら、点を分けてやり直す（番号が混ざると途中の色になる）
    geometry.setAttribute('aHome', new P.constructor(out, 1)); geometry.setAttribute('aEave', new P.constructor(drop, 1)); return geometry;
  }

  // ---- 塗り：灯りのともった家（軒下の壁に淡いろうそく色・屋根は足元がほんのり）。夜だけ。朝になると消える ----
  const vertexHead = 'attribute float aHome; attribute float aEave; uniform sampler2D homeState; varying float vHome; varying float vEave;\n', vertex = `\nvEave = aEave; vHome = aHome < .5 ? -1. : texture2D(homeState, vec2((aHome + .5) / ${MAX}., .5)).r;`;
  const head = 'uniform float homeOn, homeNight; varying float vHome; varying float vEave;\n', before = '\n        vec3 homeBase = diffuseColor.rgb;';
  const after = `
        vec3 homeGlow = vec3(0.);
        { float v = clamp(vHome, 0., 1.) * homeOn, up = smoothstep(.6, .8, abs(normalize(cross(dFdx(vTownPos), dFdy(vTownPos))).y)), pulse = 4. * v * (1. - v);
          float sat = max(homeBase.r, max(homeBase.g, homeBase.b)) - min(homeBase.r, min(homeBase.g, homeBase.b)), luma = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));   // まだの家：壁の色みを抑える（明るさは同じ・目印の色には掛けない）
          diffuseColor.rgb = mix(diffuseColor.rgb, luma * vec3(1.0, .99, 1.02), step(-.5, vHome) * homeOn * homeNight * (1. - v) * (1. - up) * .85 * (vTownPalette.a > .01 ? 1. : 1. - smoothstep(.42, .55, sat)));
          float w = v * homeNight * mix(.38 + .72 * exp(-max(vEave, 0.) * .32), .62, up);                                            // 壁は軒下ほど明るい・屋根は一様
          diffuseColor.rgb = mix(diffuseColor.rgb, homeBase * vec3(1.36, .98, .60), min(1., w));
          homeGlow = homeBase * vec3(.52, .30, .12) * w + (homeBase * .55 + .05) * vec3(1., .84, .58) * pulse * homeNight; }`;
  // 軒先の灯籠（eave-lights.js）：助かるまで消えている（鉄の形だけ残る）
  function lanterns(eave) {
    const g = eave.mesh.geometry, P = g.attributes.position, out = new Float32Array(P.count), sites = eave.sites.map(l => [l, town.at(l.x - l.nx * .06, l.y, l.z - l.nz * .06)[0]]), each = sites.length ? P.count / sites.length : 0;
    for (let i = 0; i < P.count; i++) out[i] = sites[Math.min(sites.length - 1, Math.floor(i / each))]?.[1] || 0;
    g.setAttribute('aHome', new P.constructor(out, 1)); const material = eave.mesh.material; material.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'attribute float aHome; uniform sampler2D homeState; uniform float homeOn;\n' + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      if (color.r > .9) { float v = mix(1., texture2D(homeState, vec2((aHome + .5) / ${MAX}., .5)).r, homeOn); if (color.g > .7) vColor.rgb = mix(vec3(.06, .06, .075), vColor.rgb, v); else vColor.a *= v; }`); };
    material.customProgramCacheKey = () => 'house-lights-lantern'; material.needsUpdate = true;
    const set = eave.set; let asked = 0; eave.set = k => { asked = k; set(U.homeOn.value ? U.homeNight.value : k); }; dim = () => eave.set(asked);   // 灯籠も、助けた家の灯りと一緒に消える
  }

  // 軒先に並ぶ小さな灯り：屋根の外の縁に沿って 1.7 m おき。助けた家だけ見える（ほかは大きさ 0）。1 メッシュ・1 回の描画・光源なし・当たりなし
  let beads = 0;
  function garland(game) {
    const T = build(), G = game.Geom, at = [], step = 1.7, covered = (x, y, z) => T.all.some(b => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > y - .3 && b.minY < y + .1);
    for (const [b, id] of T.group) { if (!id || area(b) < 4 || b.type === 'beam' || b.maxY < 2.4) continue; const y = b.maxY;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const lo = nx ? b.minZ : b.minX, len = (nx ? b.maxZ : b.maxX) - lo, n = Math.max(1, Math.round(len / step));
        for (let i = 0; i < n; i++) { const s = lo + len * (i + .5) / n, x = nx ? (nx > 0 ? b.maxX : b.minX) : s, z = nx ? s : (nz > 0 ? b.maxZ : b.minZ);
          if (covered(x + nx * .3, y, z + nz * .3) || covered(x - nx * .3, y + .5, z - nz * .3) || at.some(q => Math.hypot(q[0] - x, q[1] - y, q[2] - z) < 1)) continue; at.push([x + nx * .1, y - .2, z + nz * .1, id]); } } }
    const pos = [], uv = [], home = []; for (const [x, y, z, id] of at) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); uv.push(u, v); home.push(id); }
    const g = new G.BufferGeometry(); g.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); g.setAttribute('aCorner', new G.Float32Attribute(new Float32Array(uv), 2)); g.setAttribute('aHome', new G.Float32Attribute(new Float32Array(home), 1));
    const m = new G.Basic({ transparent: true, depthWrite: false, fog: false }); m.side = 2; m.forceSinglePass = true; m.toneMapped = false;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'attribute float aHome; attribute vec2 aCorner; uniform sampler2D homeState; uniform float homeOn, homeNight; varying vec2 vCorner; varying float vLamp;\n' + s.vertexShader.replace('#include <project_vertex>', `
      float lamp = texture2D(homeState, vec2((aHome + .5) / ${MAX}., .5)).r * homeOn * homeNight; vCorner = aCorner; vLamp = lamp; vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); float far = -mvPosition.z;
      mvPosition.xy += aCorner * (lamp > .01 ? max(.34, min(far * .011, .8)) * (.6 + .4 * lamp) : 0.); mvPosition.xyz *= 1. - min(.4, far * .3) / max(far, .01); gl_Position = projectionMatrix * mvPosition;`);
      s.fragmentShader = 'varying vec2 vCorner; varying float vLamp;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat r = length(vCorner); if (r > 1.) discard; float core = 1. - smoothstep(.2, .34, r); diffuseColor = vec4(mix(vec3(1., .66, .34), vec3(1., .93, .76), core), vLamp * max(core, .55 * (1. - r) * (1. - r)));'); };
    m.customProgramCacheKey = () => 'house-lights-garland'; const mesh = new G.Mesh(g, m); mesh.name = 'House lights'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 2; game.ue.add(mesh); beads = at.length;
  }

  // ---- 踏む ----
  const send = () => { for (let i = 0; i < MAX; i++) bytes[i] = Math.round(state[i] * 255); if (texture) texture.needsUpdate = true; };
  function reset() { visited.clear(); moving.clear(); state.fill(0); send(); }
  // 通った家：足の下の家。渡り廊下・足場の上では、すぐ下（4.5 m 以内）か、すぐ脇（1 m 以内）の屋根の家も数える
  const under = (x, y, z) => (build(), home(x, y, z));
  function home(x, y, z) { const b = town.under(x, y, z, .3); if (!b) return 0; const id = town.group.get(b) || 0; if (id || b.maxY <= GROUND) return id; let best = null, near = 9; for (const q of town.all) if (town.group.get(q) && area(q) >= 4 && q.maxY <= y + .6 && y - q.maxY < 4.5) { const d = Math.hypot(Math.max(0, q.minX - x, x - q.maxX), Math.max(0, q.minZ - z, z - q.maxZ)); if (d < 1 && d + (y - q.maxY) * .3 < near) { near = d + (y - q.maxY) * .3; best = q; } } return best ? town.group.get(best) : 0; }
  function visit(x, y, z, now) { const id = under(x, y, z); if (!id || visited.has(id)) return 0; visited.add(id); if (now) { state[id] = 1; send(); } else moving.add(id); return id; }
  const api = window.skyHomes = { uniforms: U, vertexHead, vertex, head, before, after, mark, visit, reset, dim: () => dim(), under, poke(id, v) { state[id] = Math.min(1, Math.max(0, v)); }, flush: send, hold: false,   // poke・flush・hold：撮影と検査用
    get visited() { return visited.size; }, get beads() { return beads; }, get count() { return town?.count || 0; }, get on() { return U.homeOn.value === 1; }, get town() { return town; },
    set(on) { U.homeOn.value = on ? 1 : 0; paint(); } };
  const nightOf = p => { const t = Math.min(1, Math.max(0, (p - .74) / .22)); return 1 - t * t * (3 - 2 * t); };   // 日が昇っても朝の光が町に行き渡るまではともっている
  let prev = 0, clock = 0, prevMode = '';
  function update(now) {
    const game = window.__skyInternals, dt = Math.min(.1, (now - prev) / 1000 || 0); prev = now; U.homeNight.value = nightOf(Math.max(0, window.skyDawnClock?.progress?.() ?? 0)); dim(); if (!game?.c?.pos || api.hold) return;
    const mode = game.modeRef?.(), t = mode === 'menu' ? 0 : game.z?.t || 0; if (t < clock - .5 || (mode === 'menu' && prevMode !== 'menu')) reset(); clock = t; prevMode = mode;
    if (mode === 'play' && game.c.onGround) { const p = game.c.pos; if (visit(p.x, p.y, p.z)) paint(); }
    if (moving.size && mode !== 'pause') { for (const id of moving) { state[id] = Math.min(1, state[id] + dt / SECONDS); if (state[id] === 1) moving.delete(id); } send(); }
    hud(mode);
  }

  // ---- 画面：左上に軒数と「見比べ」、結果に上から見た町 ----
  let box = null, drawn = false;
  function paint() { if (!box) return; box.querySelector('b').textContent = visited.size; box.querySelector('small').textContent = '/ ' + api.count; box.dataset.on = api.on; for (const q of box.querySelectorAll('button i')) q.dataset.now = (q.dataset.k === '1') === api.on; }
  function hud(mode) {
    if (!box) { const panel = document.getElementById('unityDifficulty'); if (!panel) return; box = document.createElement('div'); box.id = 'homesHud';
      box.innerHTML = '<p><span>助けた家</span><b>0</b><small></small></p><button type="button" aria-label="見比べ"><i data-k="0">夜明け</i><i data-k="1">家に灯り</i><kbd>V</kbd></button>'; panel.after(box);
      const css = document.createElement('style'); css.textContent = '#homesHud{margin-top:4px;width:max-content;color:#fff4e2}#homesHud p{display:flex;align-items:baseline;gap:5px;margin:0 0 4px;padding:2px 9px 3px;border-radius:4px;background:#0f1822c4;font-size:12px}#homesHud[data-on=false] p{display:none}#homesHud b{font-size:19px;line-height:1.25;font-variant-numeric:tabular-nums}#homesHud button{display:flex;align-items:center;gap:2px;padding:3px;border:0;border-radius:5px;background:#0f1822c4;color:#b9c6d6;font:inherit;font-size:11px;pointer-events:auto;cursor:pointer;touch-action:manipulation}#homesHud i{font-style:normal;padding:4px 7px;border-radius:3px}#homesHud i[data-now=true]{background:#fff4e2;color:#17202b}#homesHud kbd{font:inherit;padding:0 5px;opacity:.7}@media(pointer:coarse){#homesHud kbd{display:none}}#homesTown{display:flex;align-items:center;gap:12px;margin:6px 0 2px;color:#fff4e2}#homesTown canvas{width:min(300px,56%);height:auto;border-radius:4px;background:#17181f}#homesTown b{font-size:24px}#homesTown p{margin:0;font-size:13px}@media(max-height:480px){#homesTown{margin:2px 0}#homesTown canvas{width:112px}#homesTown b{font-size:19px}}'; document.head.append(css);
      const button = box.querySelector('button'); for (const type of ['pointerdown', 'touchstart', 'mousedown']) button.addEventListener(type, e => e.stopPropagation()); button.addEventListener('click', e => { e.stopPropagation(); api.set(!api.on); button.blur(); }); paint(); }
    if (mode !== 'over') { drawn = false; return; }
    if (drawn) return; const ledger = document.querySelector('#unityResultCard .uc-breakdown'); if (!ledger) return; drawn = true; document.getElementById('homesTown')?.remove(); if (!api.on) return;
    const row = document.createElement('div'); row.id = 'homesTown'; row.innerHTML = `<canvas width="480" height="240"></canvas><p>助けた家<br><b>${visited.size}</b> / ${api.count}</p>`; draw(row.querySelector('canvas')); ledger.before(row);
  }
  function draw(canvas, debug) { const g = canvas.getContext('2d'), X0 = -80, Z0 = -46, sx = canvas.width / 160, sz = canvas.height / 80; g.fillStyle = '#17181f'; g.fillRect(0, 0, canvas.width, canvas.height);
    for (const b of [...town.all].filter(b => b.maxY > -6 && b.maxY < 40).sort((a, b) => a.maxY - b.maxY)) { const id = town.group.get(b) || 0, h = Math.min(1, Math.max(0, (b.maxY + 2) / 16)); g.fillStyle = !id ? '#262932' : debug ? `hsl(${id * 137.5 % 360} 60% ${32 + 34 * h}%)` : visited.has(id) ? `hsl(${36 + 4 * h} ${70 + 10 * h}% ${58 + 26 * h}%)` : `hsl(228 16% ${20 + 14 * h}%)`; g.fillRect((b.minX - X0) * sx, (b.minZ - Z0) * sz, Math.max(1, (b.maxX - b.minX) * sx - .5), Math.max(1, (b.maxZ - b.minZ) * sz - .5)); } }
  api.draw = draw;
  addEventListener('keydown', e => { if (e.code !== 'KeyV' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return; api.set(!api.on); });

  let tries = 0; const timer = setInterval(() => {
    const game = window.__skyInternals; if (++tries > 600) return clearInterval(timer); if (!game?.Geom || !game.ue) return;
    if (!texture) { const c = document.createElement('canvas'); c.width = c.height = 1; texture = new game.Geom.CanvasTexture(c); Object.assign(texture, { isDataTexture: true, image: { data: bytes, width: MAX, height: 1 }, format: 1028, type: 1009, flipY: false, generateMipmaps: false, minFilter: 1003, magFilter: 1003, unpackAlignment: 1 }); texture.needsUpdate = true; U.homeState.value = texture; }
    if (!window.skyLookInfo || !window.__game?.NAV?.nodes?.length) return;
    if (!window.skyEaveLights && !/0/.test(params.get('eaveLights') || '') && tries < 400) return;
    clearInterval(timer); build(); if (window.skyEaveLights?.sites.length) lanterns(window.skyEaveLights); garland(game); api.ready = true; const loop = now => { update(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }, 50);
})();
