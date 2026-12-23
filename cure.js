// ?eras=cure（12/23、docs/TOWN_ERAS_2026-12-23.md の 6 章）：踏んだ建物だけ、その場で丸ごと色が戻る試作。
//   夜明け（空・光・鐘・追手）は今のまま。建物は色が抜けて始まり、屋根に乗った瞬間に 1 軒ぶんの色が戻る。変わる理由は「自分が踏んだから」だけ。
//   地面（石畳・低い渡り板）は建物に数えない＝いつも元のまま。画面の「見比べ」（V キー）で、今の夜明けと切り替えられる。
//   絵と軒数の表示だけ。当たり・経路・追手・点・順位は変えない。
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('eras') !== 'cure' || /canyon|temple/.test(location.pathname)) return;
  const MAX = 256, GROUND = .35, ROOF = 14, SECONDS = .55;   // ROOF：1 軒と数える屋根の広さ（m²）
  const U = { cureState: { value: null }, cureOn: { value: 1 } }, state = new Float32Array(MAX), bytes = new Uint8Array(MAX);
  let texture = null, town = null, visited = new Set(), moving = new Set();

  // ---- 町を「建物」に分ける：人が立てる広い屋根が 1 軒の芯。壁・木箱・小さい台は、触れている（一番近い）芯に付く ----
  const area = b => (b.maxX - b.minX) * (b.maxZ - b.minZ), over = (a, b, c, d) => Math.min(b, d) - Math.max(a, c);
  const flat = (a, b, m = 0) => Math.max(0, over(a.minX, a.maxX, b.minX - m, b.maxX + m)) * Math.max(0, over(a.minZ, a.maxZ, b.minZ - m, b.maxZ + m));
  const gap = (a, b) => Math.hypot(Math.max(0, -over(a.minX, a.maxX, b.minX, b.maxX)), Math.max(0, -over(a.minZ, a.maxZ, b.minZ, b.maxZ)), Math.max(0, -over(a.minY, a.maxY, b.minY, b.maxY)));
  function build() {
    if (town) return town;
    const all = window.__skyInternals.jn.filter(b => !b.hidden && b.maxY < 60), nodes = window.__game.NAV.nodes, high = all.filter(b => b.maxY > GROUND), feet = new Map();
    const under = (x, y, z, t) => { let best = null; for (const b of all) if (x > b.minX - t && x < b.maxX + t && z > b.minZ - t && z < b.maxZ + t && Math.abs(b.maxY - y) < .4 && (!best || Math.abs(b.maxY - y) < Math.abs(best.maxY - y) - .1 || (Math.abs(b.maxY - y) < Math.abs(best.maxY - y) + .1 && area(b) > area(best)))) best = b; return best; };
    for (const n of nodes) { const b = under(n.x, n.y, n.z, .05); if (b) feet.set(b, (feet.get(b) || 0) + 1); }
    const roofs = high.filter(b => area(b) >= ROOF && (feet.get(b) || 0) >= 3), parent = new Map(roofs.map(b => [b, b])), root = b => { while (parent.get(b) !== b) b = parent.get(b); return b; };
    roofs.forEach((a, i) => { for (const b of roofs.slice(i + 1)) { const s = area(a) < area(b) ? a : b, l = s === a ? b : a; const level = Math.abs(a.maxY - b.maxY) < .12 && gap(a, b) < .12 && Math.max(over(a.minX, a.maxX, b.minX, b.maxX), over(a.minZ, a.maxZ, b.minZ, b.maxZ)) > .9;
      if (level || (flat(s, l, .3) > .6 * area(s) && gap(a, b) < .5)) parent.set(root(a), root(b)); } });   // 段差なしでつながる床と、同じ家の上と下の面は 1 軒（床の途中で色が切れない）
    const ids = new Map(), group = new Map(), heads = [];
    for (const b of roofs) { const r = root(b); if (!ids.has(r)) { ids.set(r, ids.size + 1); heads.push([]); } group.set(b, ids.get(r)); heads[ids.get(r) - 1].push(b); }
    for (const b of high) { if (group.has(b)) continue; let best = 0, near = 2.5, wide = 0; for (const a of roofs) { const d = gap(a, b), w = flat(b, a, .3); if (d < near - .1 || (d < near + .1 && w > wide)) { near = Math.min(near, d); wide = w; best = group.get(a); } } group.set(b, best); }
    const cell = 4, grid = new Map(), key = (i, j) => i * 4096 + j;
    for (const b of all) for (let i = Math.floor((b.minX - 1) / cell); i <= Math.floor((b.maxX + 1) / cell); i++) for (let j = Math.floor((b.minZ - 1) / cell); j <= Math.floor((b.maxZ + 1) / cell); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
    const at = (x, y, z) => { const list = grid.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []; for (const e of [.03, .35, 1]) { let best = null, size = Infinity; for (const b of list) if (x > b.minX - e && x < b.maxX + e && y > b.minY - e && y < b.maxY + e && z > b.minZ - e && z < b.maxZ + e) { const v = area(b) * (b.maxY - b.minY); if (v < size) { size = v; best = b; } } if (best) return group.get(best) || 0; } return 0; };
    return town = { all, group, count: ids.size, under, at, heads };
  }
  // 面ごとに建物の番号を持たせる（look-pass.js から。0 ＝ 地面など、いつも元のまま）
  function mark(mesh, geometry) {
    const T = build(), P = geometry.attributes.position, N = geometry.attributes.normal, index = geometry.index, n = index ? index.count : P.count, out = new Float32Array(P.count), seen = new Uint8Array(P.count), m = mesh.matrixWorld.elements; mesh.updateWorldMatrix(true, false);
    for (let t = 0; t + 2 < n; t += 3) { const v = [0, 1, 2].map(k => index ? index.getX(t + k) : t + k), c = [0, 0, 0], w = [0, 0, 0];
      for (const i of v) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N?.getX(i) || 0, ny = N?.getY(i) || 0, nz = N?.getZ(i) || 0; for (let k = 0; k < 3; k++) { c[k] += (m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]) / 3; w[k] += (m[k] * nx + m[k + 4] * ny + m[k + 8] * nz) / 3; } }
      const id = T.at(c[0] - w[0] * .06, c[1] - w[1] * .06, c[2] - w[2] * .06); for (const i of v) { if (index && seen[i] && out[i] !== id) return mark(mesh, geometry.toNonIndexed()); out[i] = id; if (index) seen[i] = 1; } }   // 角の点を 2 軒が共有していたら、点を分けてやり直す（番号が混ざると途中の色になる）
    geometry.setAttribute('aCure', new P.constructor(out, 1)); return geometry;
  }

  // ---- 塗り：色の抜けた建物／色の戻った建物（夜でも朝の色のまま） ----
  const vertexHead = 'attribute float aCure; uniform sampler2D cureState; varying float vCure;\n', vertex = `\nvCure = aCure < .5 ? 2. : texture2D(cureState, vec2((aCure + .5) / ${MAX}., .5)).r;`;
  const head = 'uniform float cureOn; varying float vCure;\n';
  const before = `
        vec3 cureBase = diffuseColor.rgb; float cureHas = vCure > 1.5 ? 0. : cureOn, cureV = clamp(vCure, 0., 1.), cureSat = max(cureBase.r, max(cureBase.g, cureBase.b)) - min(cureBase.r, min(cureBase.g, cureBase.b));
        cureHas *= vTownPalette.a > .01 ? 1. : 1. - smoothstep(.42, .55, cureSat);                    // 目印の色には掛けない
        float cureNight = townNight * (1. - .9 * cureV * cureHas);`;
  const after = `
        { float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)), floorish = smoothstep(.6, .8, abs(normalize(cross(dFdx(vTownPos), dFdy(vTownPos))).y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(l, .1)) * mix(vec3(.60, .64, .72), vec3(1.03, .90, .70), townNight) * mix(.84, .94, floorish), cureHas * (1. - cureV));      // 踏んでいない：色も朝日も無い灰色（青い夜の光を打ち消す）
          diffuseColor.rgb = mix(diffuseColor.rgb, cureBase * mix(vec3(1.45, 1.10, .74), vec3(1.40, 1.12, .78), floorish), cureHas * cureV * (.35 + .55 * townNight)); }   // 踏んだ：夜でも朝日の色
        vec3 cureGlow = cureHas * ((cureBase * .55 + .05) * vec3(1., .88, .66) * 4. * cureV * (1. - cureV) + cureBase * vec3(.34, .21, .10) * cureV * townNight);`;
  // まとめ描きに入らない木箱・板
  function coat(mesh) {
    mesh.geometry = mark(mesh, mesh.geometry.clone()); const material = mesh.material; if (material.userData.cure) return; material.userData.cure = true;
    const was = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = function (s, r) { was?.call(this, s, r); Object.assign(s.uniforms, U); s.vertexShader = vertexHead + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + vertex);
      s.fragmentShader = head + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), vec3(1.4, 1.1, .8), vCure > 1.5 ? 0. : cureOn), vec3(l) * vec3(.66, .62, .54), vCure > 1.5 ? 0. : cureOn * (1. - clamp(vCure, 0., 1.))); }'); };
    material.customProgramCacheKey = () => key() + '|cure-coat-2'; material.needsUpdate = true;
  }

  // ---- 踏む ----
  const send = () => { for (let i = 0; i < MAX; i++) bytes[i] = Math.round(state[i] * 255); if (texture) texture.needsUpdate = true; };
  function reset() { visited.clear(); moving.clear(); state.fill(0); send(); }
  function visit(x, y, z, now) { const b = build().under(x, y, z, .3), id = b && b.maxY > GROUND ? town.group.get(b) : 0; if (!id || visited.has(id)) return 0; visited.add(id); if (now) { state[id] = 1; send(); } else moving.add(id); return id; }
  const api = window.skyCure = { uniforms: U, vertexHead, vertex, head, before, after, mark, coat, visit, reset, poke(id, v) { state[id] = Math.min(1, Math.max(0, v)); }, flush: send, hold: false,   // poke・flush・hold：撮影と検査用
    get visited() { return visited.size; }, get count() { return town?.count || 0; }, get on() { return U.cureOn.value === 1; }, get town() { return town; },
    set(on) { U.cureOn.value = on ? 1 : 0; paint(); } };
  let prev = 0, clock = 0, prevMode = '';
  function update(now) {
    const game = window.__skyInternals, dt = Math.min(.1, (now - prev) / 1000 || 0); prev = now; if (!game?.c?.pos || api.hold) return;
    const mode = game.modeRef?.(), t = mode === 'menu' ? 0 : game.z?.t || 0; if (t < clock - .5 || (mode === 'menu' && prevMode !== 'menu')) reset(); clock = t; prevMode = mode;
    if (mode === 'play' && game.c.onGround) { const p = game.c.pos; if (visit(p.x, p.y, p.z)) paint(); }
    if (moving.size && mode !== 'pause') { for (const id of moving) { state[id] = Math.min(1, state[id] + dt / SECONDS); if (state[id] === 1) moving.delete(id); } send(); }
    hud(mode);
  }

  // ---- 画面：左上に軒数と「見比べ」、結果に上から見た町 ----
  let box = null, drawn = false;
  function paint() { if (!box) return; box.querySelector('b').textContent = visited.size; box.querySelector('small').textContent = '/ ' + api.count; box.dataset.on = api.on; for (const q of box.querySelectorAll('button i')) q.dataset.now = (q.dataset.k === '1') === api.on; }
  function hud(mode) {
    if (!box) { const panel = document.getElementById('unityDifficulty'); if (!panel) return; box = document.createElement('div'); box.id = 'cureHud';
      box.innerHTML = '<p><span>色が戻った建物</span><b>0</b><small></small></p><button type="button" aria-label="見比べ"><i data-k="0">夜明け</i><i data-k="1">踏んで色が戻る</i><kbd>V</kbd></button>'; panel.after(box);
      const css = document.createElement('style'); css.textContent = '#cureHud{margin-top:4px;width:max-content;color:#fff4e2}#cureHud p{display:flex;align-items:baseline;gap:5px;margin:0 0 4px;padding:2px 9px 3px;border-radius:4px;background:#0f1822c4;font-size:12px}#cureHud[data-on=false] p{display:none}#cureHud b{font-size:19px;line-height:1.25;font-variant-numeric:tabular-nums}#cureHud button{display:flex;align-items:center;gap:2px;padding:3px;border:0;border-radius:5px;background:#0f1822c4;color:#b9c6d6;font:inherit;font-size:11px;pointer-events:auto;cursor:pointer;touch-action:manipulation}#cureHud i{font-style:normal;padding:4px 7px;border-radius:3px}#cureHud i[data-now=true]{background:#fff4e2;color:#17202b}#cureHud kbd{font:inherit;padding:0 5px;opacity:.7}@media(pointer:coarse){#cureHud kbd{display:none}}#cureTown{display:flex;align-items:center;gap:12px;margin:6px 0 2px;color:#fff4e2}#cureTown canvas{width:min(300px,56%);height:auto;border-radius:4px;background:#17181f}#cureTown b{font-size:24px}#cureTown p{margin:0;font-size:13px}@media(max-height:480px){#cureTown{margin:2px 0}#cureTown canvas{width:112px}#cureTown b{font-size:19px}}'; document.head.append(css);
      const button = box.querySelector('button'); for (const type of ['pointerdown', 'touchstart', 'mousedown']) button.addEventListener(type, e => e.stopPropagation()); button.addEventListener('click', e => { e.stopPropagation(); api.set(!api.on); button.blur(); }); paint(); }
    if (mode !== 'over') { drawn = false; return; }
    if (drawn) return; const ledger = document.querySelector('#unityResultCard .uc-breakdown'); if (!ledger) return; drawn = true; document.getElementById('cureTown')?.remove(); if (!api.on) return;
    const row = document.createElement('div'); row.id = 'cureTown'; row.innerHTML = `<canvas width="480" height="240"></canvas><p>色が戻った建物<br><b>${visited.size}</b> / ${api.count}</p>`; draw(row.querySelector('canvas')); ledger.before(row);
  }
  function draw(canvas, debug) { const g = canvas.getContext('2d'), X0 = -80, Z0 = -46, sx = canvas.width / 160, sz = canvas.height / 80; g.fillStyle = '#17181f'; g.fillRect(0, 0, canvas.width, canvas.height);
    for (const b of [...town.all].filter(b => b.maxY > -6 && b.maxY < 40).sort((a, b) => a.maxY - b.maxY)) { const id = town.group.get(b) || 0, h = Math.min(1, Math.max(0, (b.maxY + 2) / 16)); g.fillStyle = !id ? '#262932' : debug ? `hsl(${id * 137.5 % 360} 60% ${32 + 34 * h}%)` : visited.has(id) ? `hsl(${34 - 8 * h} ${46 + 10 * h}% ${48 + 32 * h}%)` : `hsl(225 6% ${26 + 16 * h}%)`; g.fillRect((b.minX - X0) * sx, (b.minZ - Z0) * sz, Math.max(1, (b.maxX - b.minX) * sx - .5), Math.max(1, (b.maxZ - b.minZ) * sz - .5)); } }
  api.draw = draw;
  addEventListener('keydown', e => { if (e.code !== 'KeyV' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return; api.set(!api.on); });

  let tries = 0; const timer = setInterval(() => {
    const game = window.__skyInternals; if (++tries > 600) return clearInterval(timer); if (!game?.Geom || !game.ue) return;
    if (!texture) { const c = document.createElement('canvas'); c.width = c.height = 1; texture = new game.Geom.CanvasTexture(c); Object.assign(texture, { isDataTexture: true, image: { data: bytes, width: MAX, height: 1 }, format: 1028, type: 1009, flipY: false, generateMipmaps: false, minFilter: 1003, magFilter: 1003, unpackAlignment: 1 }); texture.needsUpdate = true; U.cureState.value = texture; }
    if (!window.skyLookInfo || !window.__game?.NAV?.nodes?.length) return;
    clearInterval(timer); build(); api.ready = true; const loop = now => { update(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }, 50);
})();
