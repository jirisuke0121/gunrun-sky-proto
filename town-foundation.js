// Town foundation (2026-11-24): the old town looked like a thin tray floating on a few sticks - from a roof edge or
// in a wide shot there was nothing under the paving to say how high up you are. Now the town stands on its old STONE
// footing: a sheer stone wall under the outer edge of the paving (8-14 m deep, like a fortress wall) and massive
// tapering piers that drop through the sea of clouds. Stone = what has always stood (towers, footings, high walls).
//
// Look only: ONE merged mesh, vertex colours, no texture, no collision, no shadow, no outline, no light.
// Off with ?foundation=0 (and whenever far-scenery is off: ?scenery=0, ?mood=noon, the canyon map).
//
// "Can I go there?" rules (same as far-scenery.js / AGENTS.md):
//   - everything is BELOW the paving: the top of the wall sits 0.6 m under the floor it hangs from
//   - it is set at least one 2 m cell IN from the outer edge of the paving, so a body falling off an edge moves away
//     from it, and thin decks / beams over the void get none (the outline is taken from the floor after an opening)
//   - holes inside the town (not connected to the outside) get no wall, so nothing shows through them as a floor
//   - the lower part melts into the deep colour of the sea under the town; no ink outline; cue colours are not used
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('foundation') === '0' || params.get('scenery') === '0') return;
  const CELL = 2, X0 = -82, X1 = 74, Z0 = -46, Z1 = 32;   // the grid covers the whole town (map half-length ~66)
  const CX = -4, CZ = -6, CLOUD_Y = -34;                  // same middle and cloud top as far-scenery.js
  // 12/19 (?lowerTown=0 = before, docs/TOWN_LOOK_2026-12-19.md part 2): from a wide shot the town was still "a tray on legs"
  // (a thin wall and 18 piers), and beyond the roofs there was nothing but cloud. Now the wall goes down as a rock face to
  // just under the fall line, flares into a steep skirt that sinks into the sea of clouds, and a LOWER TOWN stands in the
  // clouds around it: only its roofs, a few towers and its chimney smoke show. Still this ONE mesh (no draw call added).
  // "Can I go there?": everything outside the wall is BELOW the fall line (FALL_Y - 1 at the highest), the roofs stand in the
  // cloud layer 8 m and more under it, nothing is built inside the town's own gaps (they stay open to the clouds).
  const LOWER = params.get('lowerTown') !== '0';
  const FALL_Y = -22;                                     // far-scenery.js: "the fall line (fallY) is -22"

  const hash = (x, z) => { let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) ^ 0x2a7c19e3; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t);
  const step = (a, b, x) => smooth(Math.max(0, Math.min(1, (x - a) / (b - a))));
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), u = smooth(x - xi), v = smooth(z - zi);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };

  // ---- 12/19 the skirt of the rock and the lower town in the clouds ---------------------------------------------------
  // A wider grid (the town's grid plus PAD cells all round). d = distance in metres from the CLOSED footprint of the town
  // (gaps narrower than ~16 m are filled first, so nothing is built in the town's own gaps). The rock leaves the foot of the
  // wall (FALL_Y - 1.4) and drops steeply under the cloud top by d = 9; houses stand on the ground under the clouds
  // (CLOUD_Y - 1.6) from d = 11 to 44, so only the upper wall, the roof and the chimney are above the cloud floor.
  function buildLower({ NX, NZ, body, quad, vert, mix, lin, misted, rockAt, rockLit, SUN, COOL, WARM, DEEP }) {
    const PAD = 26, GX = NX + PAD * 2, GZ = NZ + PAD * 2, gid = (i, j) => j * GX + i;
    const wx = i => X0 + (i - PAD) * CELL, wz = j => Z0 + (j - PAD) * CELL;      // world position of lattice corner (i, j)
    let mask = new Uint8Array(GX * GZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (body[j * NX + i]) mask[gid(i + PAD, j + PAD)] = 1;
    const grow = (src, on) => { const out = new Uint8Array(src); for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { if (src[gid(i, j)] === on) continue; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < GX && b < GZ && src[gid(a, b)] === on) { out[gid(i, j)] = on; dj = 2; break; } } } return out; };
    const real = mask; let closed = mask;
    for (let k = 0; k < 4; k++) closed = grow(closed, 1);
    for (let k = 0; k < 4; k++) closed = grow(closed, 0);
    for (let k = 0; k < closed.length; k++) if (real[k]) closed[k] = 1;
    // chamfer distance (metres) on the lattice corners: 0 on any corner of a closed cell
    const LX = GX + 1, LZ = GZ + 1, lid = (i, j) => j * LX + i, dist = new Float32Array(LX * LZ).fill(1e6);
    for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) if (closed[gid(i, j)]) dist[lid(i, j)] = dist[lid(i + 1, j)] = dist[lid(i, j + 1)] = dist[lid(i + 1, j + 1)] = 0;
    const relax = (i, j, a, b, w) => { if (a < 0 || b < 0 || a >= LX || b >= LZ) return; const v = dist[lid(a, b)] + w; if (v < dist[lid(i, j)]) dist[lid(i, j)] = v; };
    const A = CELL, D = CELL * Math.SQRT2;
    for (let j = 0; j < LZ; j++) for (let i = 0; i < LX; i++) { relax(i, j, i - 1, j, A); relax(i, j, i, j - 1, A); relax(i, j, i - 1, j - 1, D); relax(i, j, i + 1, j - 1, D); }
    for (let j = LZ - 1; j >= 0; j--) for (let i = LX - 1; i >= 0; i--) { relax(i, j, i + 1, j, A); relax(i, j, i, j + 1, A); relax(i, j, i + 1, j + 1, D); relax(i, j, i - 1, j + 1, D); }
    const WALL_FOOT = FALL_Y - 1.4, GROUND = CLOUD_Y - 1.6;
    const skirtY = (d, x, z) => {                              // the rock: a steep, uneven drop from the wall foot to under the clouds
      const k = Math.min(1, d / (8 + 3 * noise(x / 11 + 3, z / 11 + 7)));
      return WALL_FOOT + (GROUND - 1.5 - WALL_FOOT) * Math.pow(k, .8) - 1.1 * noise(x / 3.1, z / 3.1) * Math.min(1, d / 3);
    };
    const hgt = new Float32Array(LX * LZ);
    for (let j = 0; j < LZ; j++) for (let i = 0; i < LX; i++) hgt[lid(i, j)] = skirtY(dist[lid(i, j)], wx(i), wz(j));
    // the skirt: every open cell whose highest corner is above the cloud floor; a wall cell of the real footprint never
    let skirt = 0;
    for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
      if (closed[gid(i, j)]) continue;
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], y = c.map(([a, b]) => hgt[lid(a, b)]);
      if (Math.max(...y) < CLOUD_Y - .4 || Math.min(...c.map(([a, b]) => dist[lid(a, b)])) > 12) continue;
      const p = c.map(([a, b], k) => [wx(a), y[k], wz(b)]);
      const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const nl = Math.hypot(...n) || 1; n = n.map(v => v / nl); if (n[1] < 0) n = n.map(v => -v);
      const cc = p.map(q => misted(rockLit(n, rockAt(q[0], q[2], 2)), q[1]));
      quad(p[0], p[1], p[2], p[3], cc[0], cc[1], cc[2], cc[3]); skirt++;
    }
    // the lower town: houses on the ground under the clouds, ridge along the contour, never above FALL_Y - 8
    const F = window.skyWorld?.foundation; // town-worlds.js（?world=）
    const WALLS = (F?.walls || [0xd2c7b2, 0xc6baa0, 0xc2b3a2]).map(lin), ROOFS = (F?.roofs || [0x8e5c4c, 0x7c5446, 0x6c6259, 0x94685a]).map(lin);
    const HAZE = mix(DEEP, lin(F?.mist ?? 0xcfc8e4), .45);                                   // what the air between the roofs and the eye adds
    const lit = (n, base, k = 1) => { const l = Math.max(0, (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) * 0.75 + 0.25); return mix([0, 1, 2].map(c => base[c] * (COOL[c] * 0.6 + WARM[c] * l * 1.05) * k), HAZE, .22); };
    const sink = (c, y) => mix(c, DEEP, .5 * step(CLOUD_Y + 5, CLOUD_Y - 2, y));       // the foot of a house fades into the cloud it stands in
    const tri = (a, b, c, ca, cb, cc) => { vert(a, ca); vert(b, cb); vert(c, cc); };
    const dAt = (x, z) => { const i = Math.round((x - X0) / CELL) + PAD, j = Math.round((z - Z0) / CELL) + PAD; return i < 0 || j < 0 || i >= LX || j >= LZ ? 1e6 : dist[lid(i, j)]; };
    const placed = [], chimneys = []; let houses = 0, towers = 0, top = -1e9;
    const box = (x, z, ax, az, hw, hd, y0, y1, roof, wallC, roofC) => {            // (ax, az) = unit vector along the ridge
      const px = -az, pz = ax, P = (u, v, y) => [x + ax * u + px * v, y, z + az * u + pz * v];
      const sides = [[[-hw, -hd], [hw, -hd], [-px, -pz]], [[hw, -hd], [hw, hd], [ax, az]], [[hw, hd], [-hw, hd], [px, pz]], [[-hw, hd], [-hw, -hd], [-ax, -az]]];
      for (const [[u0, v0], [u1, v1], [nx, nz]] of sides) { const c1 = lit([nx, 0, nz], wallC), c0 = sink(c1, y0); quad(P(u0, v0, y1), P(u1, v1, y1), P(u1, v1, y0), P(u0, v0, y0), c1, c1, c0, c0); }
      const e = .35, r0 = P(-hw - e, 0, y1 + roof), r1 = P(hw + e, 0, y1 + roof);                                     // ridge
      for (const s of [-1, 1]) { const n = [px * s * .7, .7, pz * s * .7], c = lit(n, roofC); quad(P(-hw - e, s * (hd + e), y1 - .15), P(hw + e, s * (hd + e), y1 - .15), r1, r0, c, c, c, c); }
      for (const s of [-1, 1]) { const c = lit([ax * s, 0, az * s], wallC, .92); tri(P(s * hw, -hd, y1), P(s * hw, hd, y1), P(s * hw, 0, y1 + roof), c, c, c); }
      top = Math.max(top, y1 + roof);
    };
    for (let j = 1; j < GZ - 1; j++) for (let i = 1; i < GX - 1; i++) {
      const x = wx(i) + (hash(i, j + 77) - .5) * CELL * 2, z = wz(j) + (hash(i + 31, j) - .5) * CELL * 2, d = dAt(x, z);
      if (d < 11 || d > 44) continue;
      { const lane = [13, 19.5, 26.5, 34, 42].reduce((best, r) => Math.abs(d - r) < Math.abs(d - best) ? r : best, 13); if (Math.abs(d - lane) > 1.7) continue; } // rows round the rock (streets), not a scatter
      const density = .62 * (1 - .8 * step(24, 44, d)) * (.45 + .9 * noise(x / 23 + 1.7, z / 23 - 8.2));   // thinning out with distance, in clusters with gaps between them
      if (hash(i * 7 + 3, j * 13 + 5) > density) continue;
      const hw = 2.2 + 1.5 * hash(i, j + 5), hd = 1.7 + .9 * hash(i + 9, j), reach = Math.hypot(hw, hd) + .8;
      if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + reach)) continue;
      // ridge along the contour: perpendicular to the gradient of d, with a little disorder
      const gx = dAt(x + CELL, z) - dAt(x - CELL, z), gz = dAt(x, z + CELL) - dAt(x, z - CELL), gl = Math.hypot(gx, gz) || 1, turn = (hash(i + 3, j + 3) - .5) * .3 + (hash(i, j) < .14 ? Math.PI / 2 : 0);
      const bx = -gz / gl, bz = gx / gl, ax = bx * Math.cos(turn) - bz * Math.sin(turn), az = bx * Math.sin(turn) + bz * Math.cos(turn);
      const tower = hash(i * 3 + 1, j * 3 + 2) < .04 && d > 24;                    // far enough out that nobody falls past one
      const y0 = GROUND - 1, wallH = tower ? 8.2 + 2 * hash(i, j + 1) : 4.4 + 1.6 * hash(i + 2, j), roof = tower ? 3.2 : 1.5 + .9 * hash(i, j + 9);
      const y1 = Math.min(y0 + 1 + wallH, FALL_Y - (tower ? 4 : 6.5) - roof);       // a ridge stays 6.5 m and more under the fall line, a tower top 4 m
      if (F?.unit) { top = Math.max(top, F.unit({ x, z, ax, az, hw, hd, y0, y1, roof, tower, max: FALL_Y - 5, k: hash(i + 5, j + 11), quad, tri, lit, sink, lin, mix })); placed.push([x, z, tower ? 2.2 : reach - .8]); if (tower) towers++; else houses++; continue; }
      const tw = tower ? 1.5 : hw, td = tower ? 1.5 : hd;
      box(x, z, ax, az, tw, td, y0, y1, roof, WALLS[(hash(i + 1, j + 8) * 3) | 0], ROOFS[(hash(i + 4, j + 2) * 4) | 0]);
      placed.push([x, z, tower ? 2.2 : reach - .8]); if (tower) towers++; else houses++;
      if (!tower && hash(i + 13, j + 21) < .16) { // a chimney on the ridge (a small stone box); its smoke is town-life.js
        const cx = x + ax * hw * .5, cz = z + az * hw * .5, cy0 = y1 + roof * .6, cy1 = y1 + roof + .9, c = lit([0, .3, .9], lin(0x8c8274));
        for (const [u, v] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) quad([cx - v * .3 + u * .3, cy1, cz + u * .3 + v * .3], [cx + v * .3 + u * .3, cy1, cz - u * .3 + v * .3], [cx + v * .3 + u * .3, cy0, cz - u * .3 + v * .3], [cx - v * .3 + u * .3, cy0, cz + u * .3 + v * .3], c, c, c, c);
        chimneys.push([cx, cy1, cz]); top = Math.max(top, cy1);
      }
    }
    return { skirt, houses, towers, top, chimneys };
  }

  const lowTops = new Map();   // face -> top of its wall (see wallTop)
  function build(game, mood, parent = game.ue) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom;
    const NX = Math.round((X1 - X0) / CELL), NZ = Math.round((Z1 - Z0) / CELL);
    const id = (i, j) => j * NX + i, inside = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ;
    // 1) the floor seen from above: the height of the first surface under each cell centre (null = open sky)
    const floor = new Array(NX * NZ).fill(null);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = X0 + (i + .5) * CELL, z = Z0 + (j + .5) * CELL; let y = 40, hit = game.raycast(x, y, z, 0, -1, 0, 50);
      // 12/29：南の縁の外へ張り出した薄い板の道（z 18〜20。元からの 8.7 m と、trap-spots.js で延ばした分）は床に数えない。数えると、岩の壁が板の下まで 2 m 出て、舗装の横の面とちょうど重なってちらつく。
      while (hit?.b && hit.b.maxY - hit.b.minY < .5 && (hit.b.trapFix || Math.abs(hit.b.minZ - 18) < .01)) { y = hit.b.minY - .001; hit = game.raycast(x, y, z, 0, -1, 0, y + 10); }
      if (hit && y - hit.t > -8) floor[id(i, j)] = y - hit.t;
    }
    const solid = floor.map(v => v !== null);
    // 2) opening (erode then dilate): drops thin decks and beams over the void; then erode once more = the inset
    const erode = (src, full) => src.map((on, k) => {
      if (!on) return false; const i = k % NX, j = (k / NX) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!full && di && dj) continue;
        if (!inside(i + di, j + dj) || !src[id(i + di, j + dj)]) return false;
      }
      return true;
    });
    const dilate = src => src.map((on, k) => {
      if (on) return true; const i = k % NX, j = (k / NX) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (inside(i + di, j + dj) && src[id(i + di, j + dj)]) return true;
      return false;
    }).map((on, k) => on && solid[k]);
    const body = erode(dilate(erode(solid, true)), false);
    // 3) outside = open cells reachable from the border (holes inside the town are not outside)
    const outside = new Array(NX * NZ).fill(false), queue = [];
    const seed = (i, j) => { const k = id(i, j); if (!body[k] && !outside[k]) { outside[k] = true; queue.push(k); } };
    for (let i = 0; i < NX; i++) { seed(i, 0); seed(i, NZ - 1); }
    for (let j = 0; j < NZ; j++) { seed(0, j); seed(NX - 1, j); }
    while (queue.length) { const k = queue.pop(), i = k % NX, j = (k / NX) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(i + di, j + dj)) seed(i + di, j + dj); }

    // colours (working colour space), lit like far-scenery's small built things
    const lin = hex => { const c = new Basic({ color: hex }).color; return [c.r, c.g, c.b]; };
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const sunLen = Math.hypot(...mood.sun.dir), SUN = mood.sun.dir.map(v => v / sunLen);
    const F = window.skyWorld?.foundation; // town-worlds.js（?world=）：土台・岩・下町の色
    const WARM = lin(mood.glow), COOL = lin(F?.cool ?? 0x9fa6e6), LOW = lin(mood.skyLow);
    const DEEP = F?.deep ? lin(F.deep) : mix(lin(mood.skyTop), LOW, 0.4);
    const STONE = (F?.stone || [0xa89e90, 0x9a9184, 0xb0a596]).map(lin);          // weathered footing stone, three tones
    const stoneLit = (n, k) => {
      const base = STONE[k], lit = Math.max(0, (n[0] * SUN[0] + n[2] * SUN[2]) * 0.8 + 0.2);
      return [0, 1, 2].map(c => base[c] * (COOL[c] * 0.62 + WARM[c] * lit * 1.05));
    };
    // darker right under the paving (its shadow), then the stone, then melting into the deep sea colour far below
    const shade = (c, y, top) => mix(c.map(v => v * (0.62 + 0.38 * step(top, top - 4, y))), DEEP, step(-9, CLOUD_Y - 2, y) * 0.88);

    // 12/19 rock (the natural stone the town was built on): darker and browner than the dressed footing, in soft strata
    const ROCK = (F?.rock || [0x8c8274, 0x7c7468, 0x9a8e7c]).map(lin);
    const rockAt = (x, z, level) => { const t = noise(x / 7 + level * 3.1, z / 7 - level * 1.7); return mix(mix(ROCK[0], ROCK[1], smooth(t)), ROCK[2], .35 * noise(x / 2.3 + 5, z / 2.3 + level)); };
    // The rock does not sink into the DEEP colour (a 22 m face of it was near-black at the start of a Hard night, bench/mood-browser.cjs 4b):
    // it pales into the mist of the cloud layer it stands in, like the foot of a mountain.
    const MIST = mix(DEEP, lin(F?.mist ?? 0xcfc8e4), .6), misted = (c, y) => mix(c, MIST, .2 + .62 * step(-11, CLOUD_Y, y));
    const rockLit = (n, base) => { const lit = Math.max(0, (n[0] * SUN[0] + n[1] * SUN[1] * .6 + n[2] * SUN[2]) * 0.8 + 0.2); return [0, 1, 2].map(c => base[c] * (COOL[c] * 0.62 + WARM[c] * lit * 1.05)); };
    const pos = [], col = [];
    const vert = (p, c) => { pos.push(p[0], p[1], p[2]); col.push(c[0], c[1], c[2]); };
    const quad = (a, b, c, d, ca, cb, cc, cd) => { vert(a, ca); vert(b, cb); vert(c, cc); vert(a, ca); vert(c, cc); vert(d, cd); };

    // 12/29: some of the paving has a LOWER walkway under it or right beside it (3.5 m down: the west and the north-east stairs). The wall
    // hung from the paving stood in the middle of that walkway - it looked like a dead end, nobody bumped into it, and it hid the runner
    // from the camera. "Everything is below the paving" now holds for the low walkways too: near one, a wall that stood higher than 0.6 m
    // over it starts 0.6 m under IT. ?lowPath=0 = before.
    // The tops are the same for every scenery, and only a few faces have a box low enough beside them: look the boxes up first, cast rays
    // only there, and keep the answers for the next build (the harbour and the jungle build this twice while the town is loading).
    const LOW_NEAR = 1.3, LOW_ROOM = .9, REACH = Math.hypot(LOW_NEAR, .9) + .1, lowPath = params.get('lowPath') !== '0';
    const lowFloor = (x, z, from) => {                       // the lowest walkable surface under (x, z), between the wall's top and the fall
      let y = 40, best = null;
      for (let guard = 0; guard < 12; guard++) {
        const hit = game.raycast(x, y, z, 0, -1, 0, y + 8); if (!hit?.b) break;
        const at = y - hit.t; if (at < from - .1 && y - at > LOW_ROOM) best = at;
        y = hit.b.minY - .001; if (y < -8) break;
      }
      return best;
    };
    const wallTop = (top, cx, cz, di, dj) => {              // (cx, cz) = middle of the face, (di, dj) = its outward normal
      if (!lowPath) return top; const key = [cx, cz, di, dj].join(' '); if (lowTops.has(key)) return lowTops.get(key);
      let low = top, seen = 0;
      if (game.jn.some(b => b.maxY > -8 && b.maxY < top - .6 && b.maxX > cx - REACH && b.minX < cx + REACH && b.maxZ > cz - REACH && b.minZ < cz + REACH))
        for (let u = -.9; u <= .91; u += .45) for (let v = -LOW_NEAR; v <= LOW_NEAR + .01; v += LOW_NEAR / 3) { const y = lowFloor(cx + di * v - dj * u, cz + dj * v + di * u, top); seen++; if (y !== null) low = Math.min(low, y); }
      low = low < top - .6 ? low - .6 : top; lowTops.set(key, low); lowTops.looked = (lowTops.looked || 0) + (seen ? 1 : 0); return low;
    };
    // 12/29: the footing hangs on the same whole-metre lines as the side walls of the paving and the houses. Where both stood in ONE plane the
    // picture was a flickering grid of the two (108 m2 open to view). Nothing touches this mesh, so it hangs 2 cm inside its line: the wall of a
    // real box is always the one in front. The ends follow the neighbouring faces, so the corners stay closed.
    const INSET = .02, on = (i, j) => inside(i, j) && body[id(i, j)];
    const turn = (i, j, di, dj, ti, tj) => !on(i + ti, j + tj) ? -INSET : on(i + ti + di, j + tj + dj) ? INSET : 0;   // (ti, tj) = the way along the wall: back at an outer corner, on to the next wall at an inner one
    // 4) the sheer wall: one face per cell side between the footing and the outside, in three bands (soft gradient)
    let faces = 0; const rim = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = id(i, j); if (!body[k]) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inside(i + di, j + dj) && !outside[id(i + di, j + dj)]) continue;
        const cx = X0 + (i + .5) * CELL, cz = Z0 + (j + .5) * CELL, h = CELL / 2;
        const a = [cx + di * h - dj * h, 0, cz + dj * h + di * h], b = [cx + di * h + dj * h, 0, cz + dj * h - di * h];
        const top = wallTop(Math.min(0, floor[k]) - .6, cx + di * h, cz + dj * h, di, dj);
        // ragged foot: neighbouring faces share a corner height; broad swells (9 m) plus small breaks (2.5 m)
        const foot = p => -7.5 - 5 * noise(p[0] / 9 + 11.3, p[2] / 9 - 4.7) - 2 * noise(p[0] / 2.5, p[2] / 2.5);
        const tone = (hash(i * 3 + di, j * 5 + dj) * 3) | 0, n = [di, 0, dj], base = stoneLit(n, tone);
        const ea = turn(i, j, di, dj, -dj, di), eb = turn(i, j, di, dj, dj, -di), A = [a[0] - di * INSET - dj * ea, a[2] - dj * INSET + di * ea], B = [b[0] - di * INSET + dj * eb, b[2] - dj * INSET - di * eb];
        const at = (p, y) => p === a ? [A[0], y, A[1]] : [B[0], y, B[1]];   // drawn here; heights and colours are read at the corner of the grid, so neighbours agree
        const fa = foot(a), fb = foot(b);
        const mid = p => Math.max(top - 3.2, (top + p) / 2), rows = [[top, top], [mid(fa), mid(fb)], [(mid(fa) + fa) / 2, (mid(fb) + fb) / 2], [fa, fb]];
        for (let r = 0; r < 3; r++) {
          const [ya0, yb0] = rows[r], [ya1, yb1] = rows[r + 1];
          quad(at(a, ya0), at(b, yb0), at(b, yb1), at(a, ya1), shade(base, ya0, top), shade(base, yb0, top), shade(base, yb1, top), shade(base, ya1, top));
        }
        if (LOWER) { // the rock under the masonry: the same face, straight down (it must not come out under a falling body), in strata of its own tone
          const bottom = FALL_Y - 1.7, levels = [0, .34, .68, 1];           // .3 m under the top of the skirt: no slit between the two
          for (let r = 0; r < 3; r++) {
            const ya0 = fa + (bottom - fa) * levels[r], yb0 = fb + (bottom - fb) * levels[r], ya1 = fa + (bottom - fa) * levels[r + 1], yb1 = fb + (bottom - fb) * levels[r + 1];
            const ra = rockAt(a[0], a[2], r), rb = rockAt(b[0], b[2], r), ra1 = rockAt(a[0], a[2], r + 1), rb1 = rockAt(b[0], b[2], r + 1);
            quad(at(a, ya0), at(b, yb0), at(b, yb1), at(a, ya1), misted(rockLit(n, ra), ya0), misted(rockLit(n, rb), yb0), misted(rockLit(n, rb1), yb1), misted(rockLit(n, ra1), ya1));
          }
        }
        faces++; rim.push({ x: cx, z: cz, di, dj, top });
      }
    }

    // 5) piers: tapering eight-sided stone columns down through the clouds, one every ~14 m along the wall
    let piers = 0; const placed = [];
    rim.sort((p, q) => (Math.atan2(p.z - CZ, p.x - CX) - Math.atan2(q.z - CZ, q.x - CX)));
    for (const r of LOWER ? [] : rim) {
      const px = r.x - r.di * 2.6, pz = r.z - r.dj * 2.6;                    // a little in from the wall face
      const ci = Math.floor((px - X0) / CELL), cj = Math.floor((pz - Z0) / CELL);
      if (!inside(ci, cj) || !body[id(ci, cj)] || placed.some(p => Math.hypot(p[0] - px, p[1] - pz) < 14)) continue;
      placed.push([px, pz]);
      const SIDES = 8, top = r.top - 1, bottom = CLOUD_Y - 26, R0 = 2.5 + 0.6 * hash(ci, cj), R1 = 1.5;
      const levels = [top, top - 6, -16, CLOUD_Y + 2, bottom], rad = y => R0 + (R1 - R0) * step(top, bottom, y) + (y > top - 2.2 ? 0.7 * step(top - 2.2, top, y) : 0);
      const tone = (hash(cj, ci) * 3) | 0;
      for (let s = 0; s < SIDES; s++) {
        const a0 = (s / SIDES) * Math.PI * 2, a1 = ((s + 1) / SIDES) * Math.PI * 2, am = (a0 + a1) / 2, n = [Math.cos(am), 0, Math.sin(am)], base = stoneLit(n, tone);
        for (let l = 0; l < levels.length - 1; l++) {
          const y0 = levels[l], y1 = levels[l + 1], r0 = rad(y0), r1 = rad(y1);
          const p = (a, rr, y) => [px + Math.cos(a) * rr, y, pz + Math.sin(a) * rr];
          quad(p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y1), p(a0, r1, y1), shade(base, y0, top), shade(base, y0, top), shade(base, y1, top), shade(base, y1, top));
        }
      }
      piers++;
    }

    const lower = LOWER ? buildLower({ NX, NZ, body, quad, vert, mix, lin, misted, rockAt, rockLit, SUN, COOL, WARM, DEEP }) : null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3));
    geometry.setAttribute('color', new Float32Attribute(new Float32Array(col), 3));
    const material = new Basic({ vertexColors: true }); material.side = 2;   // fog on, like the town it hangs from
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Town foundation'; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
    geometry.computeBoundingSphere();
    parent.add(mesh);
    const count = a => a.filter(Boolean).length;
    window.skyTownFoundation = { mesh, triangles: pos.length / 9, faces, piers, cells: count(body), floorCells: count(solid), lower: lower && { skirt: lower.skirt, houses: lower.houses, towers: lower.towers, top: lower.top, chimneys: lower.chimneys } };
    document.body.dataset.skyTownFoundation = 'on';
  }

  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals, mood = window.skyMood;
    if (window.skyMood === null || window.SKY_CANYON_MAP || ++tries > 400) return clearInterval(timer);
    if (!game?.ue || !game.Geom || !game.raycast || !mood || !document.body.dataset.skyMood || !document.body.dataset.skyFarScenery) return;
    clearInterval(timer);
    try { if (window.skyClimb) window.skyClimb.each('skyTownFoundation', (stage, parent) => build(game, stage.mood, parent)); else build(game, mood); } catch (error) { console.warn('town foundation skipped', error); }
  }, 100);
})();
