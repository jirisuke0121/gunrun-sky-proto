// Paint only the faces accepted by the same registry used by player movement.
// These are visual meshes, never collision objects or extra jump permissions.
const sky = window.__skyInternals, game = window.__game;
const { c, z, Geom: T, ue, Se: camera } = sky;
const root = new T.Group(); root.name = 'Wall-run shortcut guides'; root.visible = false; ue.add(root);
const guides = [], geometries = new Map();

function panelGeometry(width, height) {
  const key = `${width},${height}`;
  if (geometries.has(key)) return geometries.get(key);
  const x = width / 2, y = height / 2, geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32Attribute(new Float32Array([-x,-y,0,x,-y,0,x,y,0,-x,-y,0,x,y,0,-x,y,0]), 3));
  geometry.setAttribute('uv', new T.Float32Attribute(new Float32Array([0,0,1,0,1,1,0,0,1,1,0,1]), 2));
  geometries.set(key, geometry); return geometry;
}
function material(width, height, paint) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  return new T.Basic({ map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false });
}
// 12/14 (?townLook=0 = before): the band and the JUMP board were a neon strip and a plastic plate on an old stone town.
// Same meshes, same size and place, same cue colours (teal = wall-run, yellow = jump) - only what is painted on the canvas:
// the band is worn paint on the wall (no glowing rims, chipped, chevrons brushed in off-white) and the board is a wooden
// signboard (planks, an iron strap and nails, the letters painted in the cue yellow).
const DRESSED = !/[?&]townLook=0(&|$)/.test(globalThis.location?.search || ''); // no URLSearchParams here: bench/editor-autosave.test.cjs runs this file in a bare vm
const rnd = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
function chip(ctx, w, h, r, count, size) { // knock flakes out of the paint: more of them along the top and bottom edges
  ctx.save(); ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < count; i++) { const edge = r() < .6, x = r() * w, y = edge ? (r() < .5 ? r() * h * .16 : h - r() * h * .16) : r() * h, a = size * (.35 + r());
    ctx.globalAlpha = .55 + .45 * r(); ctx.beginPath(); ctx.ellipse(x, y, a * (1 + r() * 1.6), a * .7, r() * 3.14, 0, 6.283); ctx.fill(); }
  ctx.restore();
}
const bands = new Map();
function bandMaterial(sign) {
  if (bands.has(sign)) return bands.get(sign);
  const mat = material(1024, 128, (ctx, w, h) => {
    if (!DRESSED) {
      ctx.fillStyle = 'rgba(3,40,40,.82)'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#75ffe1'; ctx.fillRect(0, 0, w, 9); ctx.fillRect(0, h - 9, w, 9);
    } else {
      const r = rnd(sign > 0 ? 77 : 191);
      ctx.fillStyle = 'rgba(4,44,46,.86)'; ctx.fillRect(0, 10, w, h - 20);            // the paint: the same teal, a shade deeper, not glowing
      for (let i = 0; i < 46; i++) { ctx.fillStyle = `rgba(${r() < .5 ? '0,26,30' : '16,70,66'},${(.12 + .2 * r()).toFixed(2)})`; ctx.fillRect(r() * w, 10 + r() * (h - 26), 40 + r() * 190, 3 + r() * 7); } // brush strokes
      ctx.fillStyle = 'rgba(150,226,206,.8)'; ctx.fillRect(0, 16, w, 5); ctx.fillRect(0, h - 21, w, 5);  // two thin brushed lines
    }
    for (let x = 72; x < w; x += 150) {
      ctx.beginPath(); ctx.moveTo(x - sign * 30, 31); ctx.lineTo(x + sign * 5, h / 2);
      ctx.lineTo(x - sign * 30, h - 31); ctx.lineWidth = 16;
      ctx.strokeStyle = DRESSED ? '#e6f4ea' : '#b3ffed'; if (DRESSED) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; } ctx.stroke();
    }
    if (DRESSED) chip(ctx, w, h, rnd(sign > 0 ? 5 : 9), 70, 6);
  }); bands.set(sign, mat); return mat;
}
const jumpMaterial = material(768, 256, (ctx, w, h) => {
  const note = 'ここで壁ジャンプ';
  if (!DRESSED) {
    ctx.fillStyle = 'rgba(44,30,5,.92)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffdc79'; ctx.lineWidth = 16; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffdc79'; ctx.font = '900 100px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('↑ JUMP', w / 2, 127);
    ctx.fillStyle = '#fff6d9'; ctx.font = '700 50px system-ui'; ctx.fillText(window.skyI18n?.tr(note) || note, w / 2, 207, w - 60);
    return;
  }
  const r = rnd(4242), planks = 4, ph = (h - 12) / planks;
  for (let i = 0; i < planks; i++) { // dark timber planks (the town's frame colour), each its own tone, with grain
    const t = .82 + .32 * r(); ctx.fillStyle = `rgb(${Math.round(24 * t)},${Math.round(14 * t)},${Math.round(9 * t)})`; ctx.fillRect(6, 6 + i * ph, w - 12, ph - 2);
    for (let g = 0; g < 9; g++) { ctx.fillStyle = `rgba(${r() < .5 ? '6,3,2' : '52,32,20'},${(.10 + .16 * r()).toFixed(2)})`; ctx.fillRect(6 + r() * (w - 240), 6 + i * ph + 4 + r() * (ph - 10), 90 + r() * 220, 2); }
  }
  for (const x of [58, w - 58]) { ctx.fillStyle = 'rgba(5,5,7,.92)'; ctx.fillRect(x - 13, 6, 26, h - 12); // iron straps and nails
    for (let i = 0; i < planks; i++) { ctx.fillStyle = '#3c3a40'; ctx.beginPath(); ctx.arc(x, 6 + (i + .5) * ph, 5.5, 0, 6.283); ctx.fill(); } }
  ctx.strokeStyle = '#ffb92a'; ctx.lineWidth = 7; ctx.strokeRect(90, 22, w - 180, h - 44);            // a thin painted frame in the cue yellow
  ctx.fillStyle = '#ffb92a'; ctx.font = '900 100px Georgia, "Times New Roman", serif'; ctx.textAlign = 'center';
  ctx.fillText('↑ JUMP', w / 2, 127);
  ctx.fillStyle = '#ffe6a6'; ctx.font = '700 48px system-ui'; ctx.fillText(window.skyI18n?.tr(note) || note, w / 2, 203, w - 230);
  chip(ctx, w, h, rnd(31), 26, 5);
});
function addPanel(route, along, y, width, height, mat, offset) {
  const [nx, nz] = route.normal, mesh = new T.Mesh(panelGeometry(width, height), mat);
  mesh.rotation.y = Math.atan2(nx, nz);
  mesh.position.set(nx ? route.at[0] + nx * offset : along, y, nz ? route.at[2] + nz * offset : along);
  root.add(mesh); return mesh;
}
function rebuildGuides() {
  root.clear();
  guides.length = 0;
  for (const geometry of geometries.values()) geometry.dispose();
  geometries.clear();
  for (const route of window.__skyWallRunRoutes || []) {
    const [nx, nz] = route.normal, normal = { x: nx, z: nz };
    const wall = game.solids.find(wall => window.__skyCanWallRunOnFace?.(wall, normal)
      // Parallel shortcut faces can overlap along the run direction. Match this
      // route's own face plane before using a wall's dimensions for the paint.
      && Math.abs((nx ? (nx > 0 ? wall.maxX : wall.minX) : (nz > 0 ? wall.maxZ : wall.minZ)) - (nx ? route.at[0] : route.at[2])) < .05
      && (nx ? route.at[2] > wall.minZ && route.at[2] < wall.maxZ : route.at[0] > wall.minX && route.at[0] < wall.maxX)
      && route.at[1] >= wall.minY && route.at[1] < wall.maxY);
    if (!wall) continue;
    // A route with a run span is painted across every box of that face (a window
    // may have split the wall); other routes keep the single box at the marker.
    let spanLow = nx ? wall.minZ : wall.minX, spanHigh = nx ? wall.maxZ : wall.maxX;
    if (route.run) for (const part of game.solids) {
      if (part === wall || !window.__skyCanWallRunOnFace?.(part, normal)) continue;
      if (Math.abs((nx ? (nx > 0 ? part.maxX : part.minX) : (nz > 0 ? part.maxZ : part.minZ)) - (nx ? route.at[0] : route.at[2])) >= .05
        || !(route.at[1] >= part.minY && route.at[1] < part.maxY)
        || (nx ? part.minZ : part.minX) < route.run[0] - .05 || (nx ? part.maxZ : part.maxX) > route.run[1] + .05) continue;
      spanLow = Math.min(spanLow, nx ? part.minZ : part.minX); spanHigh = Math.max(spanHigh, nx ? part.maxZ : part.maxX);
    }
    const low = spanLow + .08, high = spanHigh - .08;
    const along = nx ? route.at[2] : route.at[0];
    const y = Math.max(wall.minY + .65, Math.min(wall.maxY - .7, route.at[1] + .85));
    const sign = Math.sign(nz * route.direction[0] - nx * route.direction[1]);
    const band = addPanel(route, (low + high) / 2, y, high - low, .64, route.run && bandMaterial(sign).clone ? bandMaterial(sign).clone() : bandMaterial(sign), .028);   // run：駆け上がりの帯と重なる壁。1 枚だけ薄くできるように
    band.name = `${route.name}: wall-run arrows`;
    // The horizontal paint matches the existing +/-2 m acceptance window, clipped
    // to the actual wall face, including the short take-off at the west wall end.
    const a = Math.max(low, along - 2), b = Math.min(high, along + 2);
    const bottom = Math.max(wall.minY + .08, y + .14), top = Math.min(wall.maxY - .08, y + 1.26);
    const launch = addPanel(route, (a + b) / 2, (bottom + top) / 2, b - a, top - bottom, jumpMaterial, .042);
    launch.name = `${route.name}: jump zone`;
    guides.push({ ...route, wall, band, launch, normal });
  }
}
rebuildGuides();
window.addEventListener('sky-walljump-layout-change', rebuildGuides);

const style = document.createElement('style');
style.textContent = `
#wallrunGuide{position:absolute;left:50%;top:90px;transform:translateX(-50%);box-sizing:border-box;max-width:calc(100% - 300px);width:max-content;padding:3px 9px;border-left:2px solid #75ffe1;border-radius:4px;background:#082b29b3;color:#e1fff5;text-align:center;font:600 11px/1.5 var(--font);text-shadow:none;pointer-events:none;white-space:nowrap}
#wallrunGuide[hidden]{display:none}#wallrunGuide strong{color:#8fffe2;font-size:11px;margin-right:8px}#wallrunGuide[data-ready=true]{border-color:#ffdc79;background:#382a0bd9}#wallrunGuide[data-ready=true] strong{color:#ffdc79}
.has-hud-wallrun:not(#_) #hud .hint{opacity:0}
@media(max-width:700px){#wallrunGuide{font-size:10px}#wallrunGuide strong{font-size:10px;margin-right:5px}}
`;
document.head.appendChild(style);
const hint = document.createElement('div'); hint.id = 'wallrunGuide'; hint.hidden = true;
const title = document.createElement('strong'), instruction = document.createElement('span');
hint.append(title, instruction); document.getElementById('hud').appendChild(hint);
const look = new T.Vector3();
const seen = new Set();
let shownRoute = null, shownAt = 0, lastTime = 0;
const getWall = (x, y, zz) => game.solids.find(wall => !wall.off && wall.type === 'mono' && wall.wr !== false
  && x > wall.minX && x < wall.maxX && y > wall.minY && y < wall.maxY && zz > wall.minZ && zz < wall.maxZ && wall.maxY - c.pos.y > 1.6);

function update() {
  root.visible = sky.modeRef() === 'play' && !z.over;
  // Explain each route briefly once per run; the actionable jump cue stays live.
  if (z.t < lastTime || sky.modeRef() === 'menu') { seen.clear(); shownRoute = null; }
  lastTime = z.t;
  for (const guide of guides)
    guide.band.visible = guide.launch.visible = !!window.__skyCanWallRunOnFace?.(guide.wall, guide.normal);
  if (root.visible) for (const guide of guides) if (guide.run && guide.band.material) { const to = window.skyWallKicks?.choice === 'up' ? .34 : 1, m = guide.band.material; if (Math.abs(m.opacity - to) > .01) m.opacity += (to - m.opacity) * .4; }   // 壁へ倒している＝駆け上がりが出るので、横の帯は薄く
  hint.hidden = true;
  if (!root.visible) return;
  const ready = c.state === 'wallrun' && window.__skyCanWallJumpAtSpot?.(c, getWall, c.wallN);
  let nearest = null, distance = Infinity;
  for (const guide of guides) {
    if (!guide.band.visible) continue;
    const { at: [x, y, zz], normal: { x: nx, z: nz } } = guide;
    if (ready) {
      if (nx !== c.wallN.x || nz !== c.wallN.z) continue;
      const d = Math.hypot(c.pos.x - x, c.pos.y - y, c.pos.z - zz);
      if (d < distance) { nearest = guide; distance = d; }
      continue;
    }
    const outside = (c.pos.x - x) * nx + (c.pos.z - zz) * nz;
    const along = Math.abs(nx ? c.pos.z - zz : c.pos.x - x);
    if (outside < 0 || outside > 5 || along > 10 || Math.abs(c.pos.y - y) > 4) continue;
    look.set(x + nx * .08, y + 1.45, zz + nz * .08);
    const eye = window.skyCamRoom?.start(camera, look) || camera.position, dx = look.x - eye.x, dy = look.y - eye.y, dz = look.z - eye.z;
    const d = Math.hypot(dx, dy, dz);
    look.project(camera);
    if (look.z < -1 || look.z > 1 || Math.abs(look.x) > 1.15 || Math.abs(look.y) > 1.15) continue;
    if (sky.raycast(eye.x, eye.y, eye.z, dx / d, dy / d, dz / d, Math.max(0, d - .15))) continue;
    if (d < distance) { nearest = guide; distance = d; }
  }
  if (!nearest || !ready && nearest.run && window.skyWallKicks?.choice === 'up') return;   // 壁へ倒している間は、横走りの案内を出さない
  if (!ready) {
    if (!seen.has(nearest.name)) { seen.add(nearest.name); shownRoute = nearest.name; shownAt = z.t; }
    if (shownRoute !== nearest.name || z.t - shownAt > 2.4) return;
  }
  const touch = document.documentElement.classList.contains('touch');
  title.textContent = ready ? '今ジャンプ！' : '壁走り';
  instruction.textContent = ready ? (touch ? '「ジャンプ」をタップ' : 'Space で壁ジャンプ') : '矢印に沿う → 金枠でジャンプ';
  hint.dataset.ready = String(!!ready); hint.hidden = false;
}
window.skyWallRunGuides = { root, routes: guides, update };
let last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  if (now - last < 80) return;
  last = now; update();
}
update(); requestAnimationFrame(tick);
