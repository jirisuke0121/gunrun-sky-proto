// Look pass: cool blue sky and haze so distant pillars separate from the sand-coloured foreground,
// and a gentle colour shift per district (west brick, east slate-teal, north moss, south dusty rose)
// so the player can tell where they are. Colour only: no new meshes, lights or textures, so draw
// calls do not change.
//   (default)        sky + haze + district colours + town palette (plaster walls per building, slate roofs)
//   ?look=district   sky + haze + district colours only (the previous default)
//   ?look=sky        sky + haze only
//   ?look=townDebug  town palette with a random colour per building, to check how buildings were grouped
//
// Why the world gets NEW geometry objects instead of a new attribute on the existing ones:
// three.js creates a GPU buffer for an attribute only when it runs its once-per-frame update for
// that geometry. That update can be skipped for a frame (this game refreshes the shadow map only
// every other frame, and the main pass skips geometries the previous shadow pass already updated).
// If a geometry that has already been drawn gets a "color" attribute in such a frame, its vertex-array
// state is built WITHOUT the colour buffer and then cached as up to date, so the shader reads the
// default colour (0,0,0) and the surface is drawn black for good. A geometry that has never been drawn
// always gets its buffers before its first draw, so we hand the renderer fresh geometry objects.
(() => {
  const params = new URLSearchParams(location.search), mode = params.get('look');
  window.skyLook = mode === 'sky' ? 'sky' : mode === 'district' ? 'district' : mode === 'townDebug' ? 'townDebug' : 'town';

  const NEXT = window.skyWorld?.next || null; // town-climb.js（?climb=1）：昇った先の景色。色を頂点ごとに 2 つ持ち、読み込み直さずに塗り替える
  const WORLD = window.skyWorld || null; // town-worlds.js（?world=sea|ruins|neon）：塗りと色の差し替え。無ければ今までどおり
  const MOOD = window.skyMood; // set by mood.js (?mood=dusk|dawn); null = the noon look
  const HAZE = MOOD?.haze ?? 0xbcd2e4, SKY_TOP = MOOD?.skyTop ?? 0x6f9fd6, SKY_LOW = MOOD?.skyLow ?? 0xa9bccb;
  const NAMES = new Set(['Merged static world', 'Merged static material groups']);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  function recolourSky(game) {
    const scene = game.ue, camera = game.Se;
    scene.background?.set?.(HAZE);
    scene.fog?.color.set(HAZE);
    // The dome follows the camera and carries a vertical colour gradient in a "color" attribute.
    for (const child of camera?.children || []) {
      const geometry = child.geometry, color = geometry?.attributes?.color, position = geometry?.attributes?.position;
      if (!color || !position) continue;
      const horizon = child.material.color.clone().set(HAZE), top = horizon.clone().set(SKY_TOP), low = horizon.clone().set(SKY_LOW);
      const mix = horizon.clone(), mid = horizon.clone().set(MOOD?.skyMid ?? HAZE);
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i) / 500;
        mix.copy(horizon);
        if (y > 0 && MOOD?.skyMid) { // three stops: warm horizon glow -> mid band -> deep top
          const t = Math.pow(y, 0.5);
          if (t < 0.5) mix.lerp(mid, t * 2); else { mix.copy(mid); mix.lerp(top, (t - 0.5) * 2); }
        } else if (y > 0) mix.lerp(top, Math.pow(y, 0.6)); else mix.lerp(low, Math.min(1, -y * 2));
        color.setXYZ(i, mix.r, mix.g, mix.b);
      }
      color.needsUpdate = true;
    }
  }

  // West: warm brick. East: cool slate-teal. North: moss. South: dusty rose. Centre stays sand.
  // u, v in [-1, 1] across the playable area; the colour changes smoothly with position.
  // One world (11/22, second pass): the surfaces this tint still reaches are STONE (paving, bases, tower shafts, the
  // blocks under the town). Stone is one material, so the district shift is kept at DISTRICT_SHIFT of what it was:
  // a warm / cool lean of the same stone instead of teal blocks in the north-east and pink paving in the south.
  // ?walls=plain keeps the previous full-strength tint for comparison.
  const DISTRICT_SHIFT = WORLD ? 0 : params.get('walls') === 'plain' ? 1 : .3;
  function districtTint(u, v) {
    const w = Math.max(0, -u), e = Math.max(0, u), n = Math.max(0, -v), s = Math.max(0, v), k = DISTRICT_SHIFT;
    return [
      1 + k * (clamp(1 + 0.18 * w - 0.40 * e - 0.22 * n + 0.06 * s, 0.45, 1.35) - 1),
      1 + k * (clamp(1 - 0.24 * w - 0.12 * e + 0.08 * n - 0.20 * s, 0.45, 1.35) - 1),
      1 + k * (clamp(1 - 0.48 * w + 0.20 * e - 0.42 * n - 0.12 * s, 0.45, 1.35) - 1),
    ];
  }

  // ---- Town palette -------------------------------------------------------------------------
  // Plaster walls get one colour per building and the stepped terracotta roofs turn slate, so walkable
  // pale roof decks and paving stand out from the walls around them. The merged world no longer knows
  // which box a vertex came from, so we look it up again: a vertex belongs to the collision box whose
  // face it lies on (game.jn). Colour goes into a per-vertex attribute and one fragment-shader line, so
  // there are no new meshes, lights or textures and draw calls stay the same.
  // One world (11/22): a fortress town above the clouds, built of three things - STONE (what has always stood: towers,
  // bases, big walls), PLASTER between dark TIMBER frames (the houses) and WOOD (what people added later: decks and
  // walkways). The plaster is one warm, light family; districts differ by a gentle shift, not by unrelated hues, so the
  // yellow / orange route cues are the only saturated colours on screen. (Before: 0xc0635c 0xd58f50 0xd9b765 0x93a672 0x74a3a4 0xd2c6a8.)
  // 12/19 (?town19=0 = before, docs/TOWN_LOOK_2026-12-19.md): the night read as an ice-and-candy toy town (royal blue roofs, pink
  // walls and pink stairs, ice-white plaster), the streets were as bright as the roofs (no height in the picture) and the central
  // roof was a grey slab. Colour only: the night colour of the faces, stone stairs, one plaster tone, a haze on what lies far below
  // the eye and a sundial laid into the central roof. No mesh, light, texture or draw call.
  const TOWN19 = params.get('town19') !== '0' && params.get('townLook') !== '0' && params.get('walls') !== 'plain';
  const WALL_HEX = WORLD ? WORLD.walls : params.get('walls') === 'plain'
    ? { rose: 0xc0635c, terracotta: 0xd58f50, ochre: 0xd9b765, sage: 0x93a672, teal: 0x74a3a4, stone: 0xd2c6a8 }
    : { rose: TOWN19 ? 0xcb9d80 : 0xd2988c, terracotta: 0xd8aa7c, ochre: 0xdcc48c, sage: 0xc4c39a, teal: 0xe6dac4, stone: 0xcbbba6 }; // 'teal' is now a pale cream (the names are kept for the district table)
  const WOOD_TINT = 0x8ea4bd, WOOD_HEX = WORLD?.wood ?? 0x8f6a49; // the blue-grey decks and pads of the map data become timber
  // Plaster choices per district (first listed colour is the district's signature), centre mixes all.
  const DISTRICT_WALLS = {
    west: ['rose', 'terracotta', 'ochre', 'stone'], east: ['teal', 'stone', 'sage', 'ochre'],
    north: ['sage', 'ochre', 'stone', 'teal'], south: ['rose', 'terracotta', 'stone', 'ochre'],
    centre: ['stone', 'ochre', 'terracotta', 'rose', 'sage', 'teal'],
  };
  const SLATE_TOP = WORLD?.roofTop ?? 0x5a6975, SLATE_SIDE = WORLD?.roofSide ?? 0x424f5a;
  const ROOF_TINT = 0xe39a4a; // tint of the stepped roof boxes in the map data
  // The last unrelated colours of the map data (11/22, second pass): the red-brown warehouse walls of the west become
  // plaster like every other house, and the green / red / navy cargo stacked beside them (steps of 2.7 / 4.0 / 4.4 m),
  // the thin red board walls and their canopy become WOOD - three tones, so the three step heights still read apart.
  // The yellow crates (the first step of each stack) stay yellow: that is the cue colour. ?walls=plain keeps the old colours.
  const HOUSE_TINTS = params.get('walls') === 'plain' ? new Set() : new Set([0xb5604a, 0x8f4a3a]);
  const CRATE_WOOD = params.get('walls') === 'plain' ? {} : WORLD ? WORLD.crates : { 0x5f9c6c: 0xa5805a, 0xc2624e: 0x8f6a49, 0x5b88c2: 0x74573f };
  const STEP_STONE = WORLD?.step ?? 0xb4a999; // 12/19: the risers of stone stairs (they took the plaster of the house they lean on: pink stairs)
  const BOARD_WOOD = WORLD?.board ?? 0x8f6a49, HOUSE_TOP = WORLD?.houseTop ?? 0xc9bda4; // thin tinted panels (under 0.35 m); the flat top of a recoloured wall (pale stone)
  const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  const sizeOf = (b) => [b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ];

  // wall = plaster building volume, roof = stepped terracotta box, skip = everything that keeps its colour
  function boxRole(b) {
    if (b.hidden || b.shape || !b.mesh?.isMesh || !['slab', 'mono', 'beam'].includes(b.type)) return 'skip';
    if (b.tint === ROOF_TINT) return 'roof';
    if (b.tint != null) {
      const [w, h, d] = sizeOf(b), thin = Math.min(w, h, d) < .35;
      if (CRATE_WOOD[b.tint] != null && !thin) return 'crate';
      if (HOUSE_TINTS.has(b.tint)) return thin ? 'board' : 'house';
      return 'skip'; // route cues, rails, door frames
    }
    const [w, h, d] = sizeOf(b);
    if (h > 40 || w * d > 700 || b.lookSky) return 'skip'; // sky pillars and the ground (lookSky: a piece cut out of a pillar, trap-spots.js)
    return 'wall';
  }

  function buildTown(game, Color) {
    const pairOf = (c, hex) => { if (NEXT) c.next = new Color().set(hex); return c; }; // 昇った先の色（NEXT が無ければ何もしない）
    // street-line.js (?street=1). A wall cut in two storeys is painted as the one wall it was: lookLike = the lower box (same tone), lookTop = the original top.
    // A lean-to against a house is painted as part of that house: lookPart = a box of the house (its plaster and tone; it does not join or split buildings).
    const boxes = game.jn.map((box, index) => ({ box, index: box.lookLike || box.lookPart ? game.jn.indexOf(box.lookLike || box.lookPart) : index, role: boxRole(box) })).filter(entry => entry.role !== 'skip');
    const cell = 6, grid = new Map(), key = (i, j) => i * 4096 + j;
    const was = (box) => box.lookWas || box;   // trap-spots.js が切った・動かした箱は、前の形で建物のまとまりを決める（色が入れ替わらない）
    for (const entry of boxes) {
      const b = was(entry.box);
      for (let i = Math.floor(b.minX / cell); i <= Math.floor(b.maxX / cell); i++)
        for (let j = Math.floor(b.minZ / cell); j <= Math.floor(b.maxZ / cell); j++) {
          const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(entry);
        }
    }
    // Group wall boxes into buildings: volumes that overlap, or are stacked on top of each other.
    const walls = boxes.filter(entry => entry.role === 'wall' && entry.box.type !== 'beam' && (!entry.box.lookPart || entry.box.lookWas));   // lookPart boxes take the building of the box they name (below)
    const parent = new Map(walls.map(entry => [entry, entry]));
    const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    const union = (x, y) => { x = find(x); y = find(y); if (x !== y) parent.set(y, x); };
    const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    const near = (entry, margin) => {
      const b = was(entry.box), found = new Set();
      for (let i = Math.floor((b.minX - margin) / cell); i <= Math.floor((b.maxX + margin) / cell); i++)
        for (let j = Math.floor((b.minZ - margin) / cell); j <= Math.floor((b.maxZ + margin) / cell); j++)
          for (const other of grid.get(key(i, j)) || []) if (other !== entry) found.add(other);
      return found;
    };
    const joined = (a, b) => {
      const ox = overlap(a.minX, a.maxX, b.minX, b.maxX), oy = overlap(a.minY, a.maxY, b.minY, b.maxY), oz = overlap(a.minZ, a.maxZ, b.minZ, b.maxZ);
      if (ox > .05 && oy > .05 && oz > .05) return true; // interpenetrating volumes
      const footprint = Math.min((a.maxX - a.minX) * (a.maxZ - a.minZ), (b.maxX - b.minX) * (b.maxZ - b.minZ));
      return Math.abs(oy) <= .05 && ox > 0 && oz > 0 && ox * oz >= footprint * .5; // stacked storeys
    };
    for (const entry of walls) for (const other of near(entry, .1)) if (parent.has(other) && joined(was(entry.box), was(other.box))) union(entry, other);
    const clusterOf = new Map(), clusters = [];
    for (const entry of walls) {
      const root = find(entry);
      if (!clusterOf.has(root)) { clusterOf.set(root, clusters.length); clusters.push({ id: clusters.length, boxes: [], minX: 1e9, maxX: -1e9, minY: 1e9, minZ: 1e9, maxZ: -1e9, neighbours: new Set() }); }
      const cluster = clusters[clusterOf.get(root)]; cluster.boxes.push(entry); entry.cluster = cluster;
      const shape = was(entry.box);
      cluster.minX = Math.min(cluster.minX, shape.minX); cluster.maxX = Math.max(cluster.maxX, shape.maxX);
      cluster.minZ = Math.min(cluster.minZ, shape.minZ); cluster.maxZ = Math.max(cluster.maxZ, shape.maxZ);
      cluster.minY = Math.min(cluster.minY, shape.minY);
    }
    { const entryOf = new Map(boxes.map(entry => [entry.box, entry])); for (const entry of boxes) if (entry.role === 'wall' && entry.box.lookPart && !entry.box.lookWas) entry.cluster = entryOf.get(entry.box.lookPart)?.cluster || null; }
    // Small wall pieces (ledges, chimneys) join the building they touch; loose ones keep their colour.
    for (const entry of boxes) {
      if (entry.role !== 'wall' || entry.cluster) continue;
      const b = entry.box, m = .15;
      for (const other of near(entry, m)) {
        if (!other.cluster) continue;
        const o = other.box;
        if (overlap(b.minX, b.maxX, o.minX - m, o.maxX + m) > 0 && overlap(b.minY, b.maxY, o.minY - m, o.maxY + m) > 0 && overlap(b.minZ, b.maxZ, o.minZ - m, o.maxZ + m) > 0) { entry.cluster = other.cluster; break; }
      }
    }
    // 12/19 stone stairs: a run of narrow beams, each a step higher than the one beside it. They are stone, not the plaster
    // of the building they touch (and get no timber frame painted on their risers).
    if (TOWN19) {
      const stepColour = pairOf(new Color().set(STEP_STONE), NEXT?.step);
      const beams = boxes.filter(entry => entry.role === 'wall' && entry.box.type === 'beam' && Math.min(entry.box.maxX - entry.box.minX, entry.box.maxZ - entry.box.minZ) < .9);
      for (const entry of beams) {
        const b = entry.box;
        for (const other of near(entry, .1)) {
          const o = other.box; if (other.role !== 'wall' || o.type !== 'beam') continue;
          const rise = Math.abs(b.maxY - o.maxY); if (rise < .12 || rise > .5) continue;
          const alongX = (Math.abs(b.maxX - o.minX) < .04 || Math.abs(b.minX - o.maxX) < .04) && Math.abs(b.minZ - o.minZ) < .06 && Math.abs(b.maxZ - o.maxZ) < .06;
          const alongZ = (Math.abs(b.maxZ - o.minZ) < .04 || Math.abs(b.minZ - o.maxZ) < .04) && Math.abs(b.minX - o.minX) < .06 && Math.abs(b.maxX - o.maxX) < .06;
          if (alongX || alongZ) { entry.step = stepColour; break; }
        }
      }
    }
    // Neighbouring buildings must not share a colour: assign in a stable order, avoiding used ones.
    for (const cluster of clusters) for (const entry of cluster.boxes) for (const other of near(entry, .3))
      if (other.cluster && other.cluster !== cluster && !other.box.lookNew) { cluster.neighbours.add(other.cluster); other.cluster.neighbours.add(cluster); }
    // Extent of the playable area for the district split (ignore the far skyline).
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const entry of boxes) {
      const b = was(entry.box); if (entry.box.lookNew || Math.abs(b.minX) > 110 || Math.abs(b.minZ) > 110 || Math.abs(b.maxX) > 110 || Math.abs(b.maxZ) > 110) continue;
      minX = Math.min(minX, b.minX); maxX = Math.max(maxX, b.maxX); minZ = Math.min(minZ, b.minZ); maxZ = Math.max(maxZ, b.maxZ);
    }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, hx = Math.max(10, (maxX - minX) / 2), hz = Math.max(10, (maxZ - minZ) / 2);
    const districtOf = (u, v) => {
      const w = -u, e = u, n = -v, s = v, top = Math.max(w, e, n, s);
      return top < .28 ? 'centre' : top === w ? 'west' : top === e ? 'east' : top === n ? 'north' : 'south';
    };
    const colour = (hex) => new Color().set(hex);
    for (const cluster of [...clusters].sort((a, b) => a.minX - b.minX || a.minZ - b.minZ)) {
      const u = clamp(((cluster.minX + cluster.maxX) / 2 - cx) / hx, -1, 1), v = clamp(((cluster.minZ + cluster.maxZ) / 2 - cz) / hz, -1, 1);
      const choices = DISTRICT_WALLS[districtOf(u, v)];
      const taken = new Set([...cluster.neighbours].map(other => other.name).filter(Boolean));
      const start = Math.floor(hash(cluster.id * 7919 + 13) * choices.length);
      let pick = null;
      for (let i = 0; i < choices.length && !pick; i++) { const candidate = choices[(start + i) % choices.length]; if (!taken.has(candidate)) pick = candidate; }
      // every colour of the district is already next door: borrow one from the other districts rather than repeat
      if (!pick) pick = Object.keys(WALL_HEX).find(name => !taken.has(name));
      cluster.name = pick || choices[start];
      cluster.colour = pairOf(colour(WALL_HEX[cluster.name]), NEXT?.walls[cluster.name]);
      cluster.debug = colour(0xffffff).setHSL(hash(cluster.id * 31 + 5), .8, .5);
    }
    { const entryOf = new Map(boxes.map(entry => [entry.box, entry])); for (const entry of boxes) if (entry.role === 'wall' && entry.box.lookPart && entry.box.lookWas) entry.cluster = entryOf.get(entry.box.lookPart)?.cluster || entry.cluster; }   // 切って、別の建物の一部にした箱（色を決めた後に移す＝ほかの建物の色は同じ）
    // Recoloured boxes of the map data. They are not part of the building grouping above (so no building changes its
    // colour): a warehouse wall takes a plaster of its district that the buildings next to it do not use, and all the
    // warehouse boxes that touch share it; cargo and board walls carry a wood colour.
    const houses = boxes.filter(entry => entry.role === 'house'), houseGroup = new Map(houses.map(entry => [entry, entry]));
    const groupOf = (x) => { while (houseGroup.get(x) !== x) x = houseGroup.get(x); return x; };
    for (const entry of houses) for (const other of near(entry, .1)) if (houseGroup.has(other)) {
      const a = entry.box, b = other.box;
      if (overlap(a.minX, a.maxX, b.minX, b.maxX) > -.06 && overlap(a.minY, a.maxY, b.minY, b.maxY) > -.06 && overlap(a.minZ, a.maxZ, b.minZ, b.maxZ) > -.06) { const x = groupOf(entry), y = groupOf(other); if (x !== y) houseGroup.set(y, x); }
    }
    const extra = new Map();
    for (const entry of houses) {
      const root = groupOf(entry);
      if (!extra.has(root)) extra.set(root, { id: clusters.length + extra.size, boxes: [], minY: 1e9, taken: new Set(), sumX: 0, sumZ: 0 });
      const cluster = extra.get(root); cluster.boxes.push(entry); entry.cluster = cluster; cluster.minY = Math.min(cluster.minY, entry.box.minY);
      cluster.sumX += (entry.box.minX + entry.box.maxX) / 2; cluster.sumZ += (entry.box.minZ + entry.box.maxZ) / 2;
      for (const other of near(entry, .3)) if (other.cluster?.name && other.cluster !== cluster) cluster.taken.add(other.cluster.name);
    }
    for (const cluster of extra.values()) {
      const n = cluster.boxes.length, u = clamp((cluster.sumX / n - cx) / hx, -1, 1), v = clamp((cluster.sumZ / n - cz) / hz, -1, 1);
      const choices = DISTRICT_WALLS[districtOf(u, v)];
      cluster.name = choices.find(name => !cluster.taken.has(name)) || choices[0];
      cluster.colour = cluster.debug = pairOf(colour(WALL_HEX[cluster.name]), NEXT?.walls[cluster.name]);
    }
    for (const entry of boxes) {
      if (entry.role === 'crate') entry.wood = pairOf(colour(CRATE_WOOD[entry.box.tint]), NEXT?.crates[entry.box.tint]);
      else if (entry.role === 'board') entry.wood = pairOf(colour(BOARD_WOOD), NEXT?.board);
    }
    const houseTop = pairOf(colour(HOUSE_TOP), NEXT?.houseTop);
    let sameColour = 0;
    for (const cluster of clusters) for (const other of cluster.neighbours) if (other.id > cluster.id && other.name === cluster.name) sameColour++;
    return { entries: boxes, grid, key, cell, clusters, sameColour, steps: boxes.filter(entry => entry.step).length, houseTop, extraWalls: houses.length, extraWood: boxes.filter(entry => entry.wood).length, slateTop: pairOf(colour(SLATE_TOP), NEXT?.roofTop), slateSide: pairOf(colour(SLATE_SIDE), NEXT?.roofSide), cx, cz, hx, hz };
  }

  // The box whose face the vertex lies on (first match), or null when the vertex belongs to something else.
  // A recoloured tinted box (crate, board wall, warehouse wall) only owns the vertices of its own mesh (meshTint = the
  // colour of the mesh's material = the tint of the boxes merged into it), so it can never take a face from a wall beside it.
  function ownerOf(town, x, y, z, nx, ny, nz, meshTint) {
    const list = town.grid.get(town.key(Math.floor(x / town.cell), Math.floor(z / town.cell)));
    if (!list) return null;
    const eps = .035, ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    let found = null;
    for (const entry of list) {
      const b = entry.box;
      if (x < b.minX - eps || x > b.maxX + eps || y < b.minY - eps || y > b.maxY + eps || z < b.minZ - eps || z > b.maxZ + eps) continue;
      const onFace = ax >= ay && ax >= az ? Math.abs(x - (nx > 0 ? b.maxX : b.minX)) < eps
        : ay >= az ? Math.abs(y - (ny > 0 ? b.maxY : b.minY)) < eps : Math.abs(z - (nz > 0 ? b.maxZ : b.minZ)) < eps;
      if (!onFace) continue;
      if (entry.box.tint != null && entry.role !== 'roof') { if (entry.box.tint === meshTint) return entry; continue; }
      if (!found || entry.role === 'roof' || (found.role !== 'roof' && entry.cluster && !found.cluster)) found = entry;
    }
    return found;
  }

  // Palette for one mesh: Float32Array(count*4) rgb + strength, or null when no vertex is recoloured.
  // A face is only recoloured when all three of its corners lie on the same building (or roof box): a
  // cliff side that merely shares a corner with a house wall must not get a colour gradient.
  function paletteFor(town, geometry, debug, meshTint) {
    const position = geometry.attributes.position, normal = geometry.attributes.normal;
    if (!position || !normal) return null;
    const count = position.count, owners = new Array(count).fill(null), groups = new Array(count).fill(null);
    for (let i = 0; i < count; i++) {
      const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
      const entry = ownerOf(town, position.getX(i), position.getY(i), position.getZ(i), nx, ny, nz, meshTint);
      if (!entry) continue;
      if (entry.role === 'roof') groups[i] = 'roof'; // stepped roof boxes are stacked and coplanar: any roof box will do
      else if (entry.wood) groups[i] = 'w' + entry.box.tint; // boxes of one tint share a colour, so a corner shared by two stacked crates is fine
      else if (entry.step) groups[i] = 'step';
      else if (entry.cluster) groups[i] = 'c' + entry.cluster.id;
      else continue;
      owners[i] = entry;
    }
    const bad = new Uint8Array(count), index = geometry.index, corners = index ? index.count : count;
    for (let t = 0; t + 2 < corners; t += 3) {
      const a = index ? index.getX(t) : t, b = index ? index.getX(t + 1) : t + 1, c = index ? index.getX(t + 2) : t + 2;
      if (groups[a] === null || groups[a] !== groups[b] || groups[a] !== groups[c]) {
        // 12/29: the pieces of a wall that was cut for a doorway (trap-spots.js, cutPart) share corners with each other and with the boxes
        // beside them. The piece under the middle of the triangle owns it.
        const mid = (f) => (f(a) + f(b) + f(c)) / 3, e = ownerOf(town, mid(i => position.getX(i)), mid(i => position.getY(i)), mid(i => position.getZ(i)), normal.getX(a), normal.getY(a), normal.getZ(a), meshTint);
        if (e?.box.cutPart && e.cluster && !e.wood && !e.step && e.role !== 'roof') for (const i of [a, b, c]) { owners[i] = e; groups[i] = 'c' + e.cluster.id; bad[i] = 0; }
        else bad[a] = bad[b] = bad[c] = 1;
      }
    }
    const out = new Float32Array(count * 4), band = new Float32Array(count * 2), next = NEXT ? new Float32Array(count * 4) : null; let hits = 0;
    const also = (i, c, k, a) => { if (next && c.next) { next[i * 4] = c.next.r * k; next[i * 4 + 1] = c.next.g * k; next[i * 4 + 2] = c.next.b * k; next[i * 4 + 3] = a; } };
    for (let i = 0; i < count; i++) {
      const entry = owners[i];
      if (!entry || bad[i]) continue;
      const up = normal.getY(i);
      let c, shade;
      if (entry.role === 'roof') { c = up > .5 ? town.slateTop : town.slateSide; shade = .92 + .16 * hash(entry.index * 17 + 3); }
      else if (entry.wood) { // every face of a crate or a board wall; alpha 2 = the wood shader
        out[i * 4] = entry.wood.r; out[i * 4 + 1] = entry.wood.g; out[i * 4 + 2] = entry.wood.b; out[i * 4 + 3] = 2; also(i, entry.wood, 1, 2); hits++; continue;
      }
      else if (entry.role === 'house' && up > .5) { c = town.houseTop; shade = .96 + .08 * hash(entry.index * 29 + 7); } // the top of a recoloured wall would keep the red of its material
      else if (entry.step) { if (Math.abs(up) >= .5) continue; c = entry.step; shade = .93 + .12 * hash(entry.index * 29 + 7); } // risers and cheeks; the tread stays paving
      else if (Math.abs(up) < .5) {
        c = debug ? entry.cluster.debug : entry.cluster.colour; shade = .96 + .08 * hash(entry.index * 29 + 7);
        // painted plinth and cornice bands (colour only) on walls taller than a storey
        if (entry.box.lookBand) { band[i * 2] = entry.box.lookBand[0]; band[i * 2 + 1] = entry.box.lookBand[1]; }   // 塔の足（map-prune.js のアーチ）：足ぜんぶを石積みに
        else { const top = entry.box.lookTop ?? entry.box.maxY; if (top - entry.cluster.minY > 2.2) { band[i * 2] = entry.cluster.minY; band[i * 2 + 1] = top; } }
      }
      else continue; // flat tops stay as paving, undersides untouched
      out[i * 4] = c.r * shade; out[i * 4 + 1] = c.g * shade; out[i * 4 + 2] = c.b * shade; out[i * 4 + 3] = 1; also(i, c, shade, 1); hits++;
    }
    return hits ? { colours: out, band, next } : null;
  }

  // Terracotta roof tiles are decoration without a collision box, so they are found by their texture:
  // a saturated red-orange average colour. Returns the average in sRGB (0..1), or null if unreadable.
  const averages = new WeakMap();
  function textureAverage(texture) {
    if (!texture?.image) return null;
    if (averages.has(texture)) return averages.get(texture);
    let average = null;
    try {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 16;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(texture.image, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0;
      for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
      const n = data.length / 4 * 255; average = [r / n, g / n, b / n];
    } catch { average = null; }
    averages.set(texture, average);
    return average;
  }
  const isTerracottaTile = (material) => { const a = textureAverage(material.map); return !!a && a[0] > a[1] * 1.5 && a[1] > a[2] * 1.3 && a[0] > .4; };
  const linearLuma = (r, g, b) => { const f = c => Math.pow((c + .055) / 1.055, 2.4); return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };

  // Every vertex of a terracotta tile mesh becomes slate: tops lighter, sides darker.
  function tilePalette(town, geometry) {
    const position = geometry.attributes.position, normal = geometry.attributes.normal;
    if (!position || !normal) return null;
    const out = new Float32Array(position.count * 4), next = NEXT ? new Float32Array(position.count * 4) : null;
    for (let i = 0; i < position.count; i++) {
      const c = normal.getY(i) > .5 ? town.slateTop : town.slateSide;
      const shade = .94 + .12 * hash(Math.floor(position.getX(i) / 2.5) * 73 + Math.floor(position.getZ(i) / 2.5) * 19 + Math.floor(position.getY(i)));
      out[i * 4] = c.r * shade; out[i * 4 + 1] = c.g * shade; out[i * 4 + 2] = c.b * shade; out[i * 4 + 3] = 1;
      if (next) { next[i * 4] = c.next.r * shade; next[i * 4 + 1] = c.next.g * shade; next[i * 4 + 2] = c.next.b * shade; next[i * 4 + 3] = 1; }
    }
    return { colours: out, band: new Float32Array(position.count * 2), next };
  }

  // Applies the palette inside the material's own shader, after any custom hooks it already has. The
  // surface's own brightness variation (texture detail) is kept, scaled against what that material
  // normally looks like (colour x texture average), so a recoloured wall still shows its texture.
  // Cheap value noise for the plaster (a hash of four lattice corners, no texture).
  const PLASTER_GLSL = `
    float plasterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float plasterNoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(plasterHash(i), plasterHash(i + vec2(1., 0.)), f.x), mix(plasterHash(i + vec2(0., 1.)), plasterHash(i + vec2(1., 1.)), f.x), f.y);
    }
    // Masonry joints (running bond), 1 on the joint. uv in metres. Anti-aliased with the screen-space derivative,
    // so thin lines do not shimmer far away.
    float townJoint(vec2 uv, vec2 size, float width) {
      vec2 g = uv / size; g.x += floor(g.y) * .5;
      vec2 d = (.5 - abs(fract(g) - .5)) * size;
      vec2 line = 1.0 - smoothstep(vec2(width * .5), vec2(width * .5) + fwidth(uv) + 1e-4, d);
      return max(line.x, line.y);
    }
    float townBlock(vec2 uv, vec2 size) { vec2 g = uv / size; g.x += floor(g.y) * .5; return plasterHash(floor(g)); }
  `;
  // The morning reaches the town (11/29 night). The dawn in the sky was only seen by someone looking at the sky; the
  // player looks at walls, floors and chasers. So the sunrise is also drawn ON the town:
  //   - the sunlit line: everything above townSunH gets the warm colour of the morning sun. It starts above every roof
  //     and comes down the town in steps with the bells (tower tops -> high roofs -> middle -> the streets), so the time
  //     left can be read off the walls. Faces turned to the sun take more of it. Only brightens (readability limit).
  //   - the bell sweep: on each bell a band of sunlight runs across the town from the sun's side to the far side.
  // Colour only, in the shader that already paints the town: no mesh, no light, no draw call. Off without dawn-clock.js.
  // 12/14 the night on the town (dawn-clock.js moves townNight: 1 until just before sunrise, 0 after; 0 without the clock):
  // every painted face leans to moonlight - bluer, a fifth of its colour taken out, the SAME brightness (the weights below
  // sum to .9975), so nothing a runner stands on gets darker. Route cues and anything vivid keep their colour.
  const TOWN_LOOK14 = params.get('townLook') !== '0'; // 12/14: night colour, deeper foot shade and eave shade on plaster walls (docs/TOWN_LOOK_2026-12-14.md)
  // 12/19 (?town19=0 = the 12/14 night): the night light itself is blue (hemisphere 0xaab6ec), and the 12/14 colour pushed the
  // faces bluer on top of it: slate roofs came out royal blue, clay plaster pink and pale plaster ice white. Now the faces lose
  // most of their COLOUR at night (it comes back with the sun) and lean a little the other way, so the blue light gives
  // moonlit stone: silver plaster, charcoal slate. Already-cool faces (slate, grey-blue stone) lose more. Same brightness
  // (both tints keep the luma of the weights below within 1%), cues and anything vivid untouched.
  // 12/19 part 2 (?townGrain=0 = before): the painted joints were drawn for giants - 1.3 x 0.62 m stone blocks, deck boards
  // 0.26 m wide - which made every wall and deck look like a small model seen close up. Blocks are 0.92 x 0.44 m and boards
  // 0.19 m now; the block-to-block tone fades out with distance together with the joints (smaller blocks would shimmer).
  const GRAIN = params.get('townGrain') !== '0' && TOWN19;
  const TOWN_NIGHT_GLSL = !TOWN_LOOK14 ? '' : TOWN19 ? `
        if (townNight > 0.001) {
          float nSat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          float nCue = smoothstep(.40, .52, nSat);
          float nl = dot(diffuseColor.rgb, vec3(.3, .55, .15));
          float nCool = smoothstep(-.01, .06, diffuseColor.b - diffuseColor.r);
          vec3 moon = (vec3(nl) + (diffuseColor.rgb - vec3(nl)) * mix(.42, .26, nCool)) * mix(vec3(1.06, 1.01, .84), vec3(1.14, 1.0, .72), nCool);
          diffuseColor.rgb = mix(diffuseColor.rgb, moon, townNight * .9 * (1.0 - nCue));
        }` : `
        if (townNight > 0.001) {
          float nSat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          float nCue = smoothstep(.40, .52, nSat); // plaster and wood (warm, but soft) take the moonlight; the yellow / orange cues and signs do not
          float nl = dot(diffuseColor.rgb, vec3(.3, .55, .15));
          vec3 moon = (vec3(nl) + (diffuseColor.rgb - vec3(nl)) * .8) * vec3(.86, .99, 1.30);
          diffuseColor.rgb = mix(diffuseColor.rgb, moon, townNight * .7 * (1.0 - nCue));
        }`;
  const SUNLIT_GLSL = `
        if (townSunK > 0.001 || townSweepK > 0.001) {
          vec3 sunN = normalize(cross(dFdx(vTownPos), dFdy(vTownPos)));
          vec3 sunTo = normalize(townSunDir);
          // only faces turned to the sun take it (the far side stays in the night): light, not a layer of paint. Floors
          // (facing up, the sun low) get about .4 - a whole street turning orange hid the route cues.
          float facing = smoothstep(.0, .45, dot(sunN, sunTo));
          float lit = smoothstep(townSunH - .35, townSunH + .35, vTownPos.y) * facing * townSunK;
          float edgeY = vTownPos.y - townSunH, rim = exp(-edgeY * edgeY / .10) * step(.3, 1.0 - abs(sunN.y)) * townSunK; // the line itself, on walls
          vec2 across = normalize(sunTo.xz + 1e-5);
          float d = dot(vTownPos.xz, across) - townSweep;
          float sweep = exp(-d * d / 70.0) * townSweepK * facing;
          vec3 warm = vec3(1.25, 1.0, .62); // a hue shift more than a brightening: pale plaster is near white and would just clip (luma stays >= 1)
          diffuseColor.rgb *= mix(vec3(1.0), warm, clamp(lit, 0., 1.)) * mix(vec3(1.0), vec3(1.30, 1.12, .92), clamp(sweep, 0., 1.));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, .80, .56), clamp(rim * .55, 0., 1.)); // a thin bright edge where the sunlight stops
        }`;
  // Crisp masonry painted on the walls (11/21): a cut-stone base, a string course per storey and patches of
  // brick where the plaster has fallen off. Paint only - nothing a runner could mistake for a window, a door
  // or a ledge. ?walls=plain turns it off (compile-time, so it then costs nothing).
  const MASONRY = params.get('walls') !== 'plain';
  function paletteMaterial(material, clone, vivid) {
    const previous = material.onBeforeCompile, average = textureAverage(material.map);
    const reference = Math.max(.02, linearLuma(material.color.r, material.color.g, material.color.b) * (average ? linearLuma(...average) : 1));
    clone.onBeforeCompile = function (shader, renderer) {
      previous?.call(this, shader, renderer);
      shader.uniforms.townLumaRef = { value: reference };
      if (WORLD) shader.uniforms.townVivid = { value: vivid ? 1 : 0 };
      if (NEXT) Object.assign(shader.uniforms, WORLD.uniforms);
      // The morning on the town (dawn-clock.js moves these; without the clock they stay off): see SUNLIT_GLSL.
      const sun = window.skySunlit ||= { height: { value: 999 }, strength: { value: 0 }, sweep: { value: 0 }, sweepK: { value: 0 }, dir: { value: window.skySunDir } };
      shader.uniforms.townSunH = sun.height; shader.uniforms.townSunK = sun.strength; shader.uniforms.townSweep = sun.sweep; shader.uniforms.townSweepK = sun.sweepK;
      shader.uniforms.townSunDir = { get value() { return window.skySunDir; } };
      shader.uniforms.townNight = window.skyTownNight ||= { value: 0 };
      shader.vertexShader = 'attribute vec4 aTownPalette;\nattribute vec2 aTownBand;\nvarying vec4 vTownPalette;\nvarying vec2 vTownBand;\nvarying float vTownY;\nvarying vec3 vTownPos;\n' +
        (NEXT ? 'attribute vec4 aTownNext;\nvarying vec4 vTownNext;\n' : '') + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (NEXT ? 'vTownNext = aTownNext; ' : '') + 'vTownPalette = aTownPalette; vTownBand = aTownBand; vTownPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vTownY = vTownPos.y;');
      shader.fragmentShader = (MASONRY ? '#define TOWN_MASONRY\n' : '') + 'varying vec4 vTownPalette;\nvarying vec2 vTownBand;\nvarying float vTownY;\nvarying vec3 vTownPos;\nuniform float townLumaRef;\nuniform float townSunH, townSunK, townSweep, townSweepK;\nuniform vec3 townSunDir;\nuniform float townNight;\n' + (WORLD ? 'uniform float townVivid;\n' : '') + PLASTER_GLSL + (WORLD?.glslHead || '') + shader.fragmentShader.replace('#include <color_fragment>', WORLD ? '#include <color_fragment>\n' + WORLD.glsl + SUNLIT_GLSL : `#include <color_fragment>
        #ifdef TOWN_MASONRY
        if (vTownPalette.a > 1.5) {
          // WOOD: the decks and walkways people added. Boards run along x on the deck (0.26 m wide), and lie flat on the
          // sides (the edge of the deck); every board has its own tone, with thin joints that fade out far away.
          vec3 woodN = normalize(cross(dFdx(vTownPos), dFdy(vTownPos)));
          float deck = step(.7, abs(woodN.y));
          vec2 woodUv = deck > .5 ? vTownPos.xz : vec2(vTownPos.x + vTownPos.z, vTownPos.y);
          vec2 boardSize = ${GRAIN ? 'vec2(1.9, mix(.16, .19, deck))' : 'vec2(2.4, mix(.22, .26, deck))'}, woodFw = fwidth(woodUv) + 1e-4;
          vec2 boardUv = vec2(woodUv.x / boardSize.x + floor(woodUv.y / boardSize.y) * .43, woodUv.y / boardSize.y);
          vec2 toJoint = (.5 - abs(fract(boardUv) - .5)) * boardSize;
          float joint = max(1.0 - smoothstep(.012, .012 + woodFw.x, toJoint.x), 1.0 - smoothstep(.012, .012 + woodFw.y, toJoint.y));
          float woodLod = clamp(1.25 - max(woodFw.x, woodFw.y) * 14.0, 0., 1.);
          float woodLuma = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
          vec3 woodColour = vTownPalette.rgb * mix(1.0, clamp(woodLuma / townLumaRef, .72, 1.28), .5) * ${GRAIN ? 'mix(1.0, .82 + .36 * plasterHash(floor(boardUv)), .3 + .7 * woodLod)' : '(.82 + .36 * plasterHash(floor(boardUv)))'};
          diffuseColor.rgb = woodColour * (1.0 - .36 * joint * woodLod) * mix(.76, 1.0, deck);
        } else
        #endif
        if (vTownPalette.a > .0) {
          float townLuma = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
          vec3 townColour = vTownPalette.rgb * mix(1.0, clamp(townLuma / townLumaRef, .72, 1.28), .45);
          if (vTownBand.y > vTownBand.x) {
            float plinth = 1.0 - smoothstep(vTownBand.x + .50, vTownBand.x + .56, vTownY);
            float cornice = smoothstep(vTownBand.y - .36, vTownBand.y - .32, vTownY);
            float shadow = smoothstep(vTownBand.y - .46, vTownBand.y - .42, vTownY) * (1.0 - cornice);
            #ifdef TOWN_MASONRY
            plinth = 0.; cornice = 0.; shadow = 0.; // the cut-stone base and the timber wall plate replace the flat bands
            #endif
            townColour *= (1.0 - .24 * plinth) * (1.0 + .16 * cornice) * (1.0 - .16 * shadow);
            // Plaster that is not one flat colour: patchy mottling, drip streaks, soft shade towards the ground
            // and a little damp near the foot. A wall's two horizontal axes are folded into one (x + z; the
            // other is constant along any wall), so every wall gets its own pattern.
            vec2 wall = vec2(vTownPos.x + vTownPos.z, vTownPos.y);
            float blotch = plasterNoise(wall * .42) - .5, grain = plasterNoise(wall * 1.9) - .5;
            float streak = plasterNoise(vec2(wall.x * 2.3, wall.y * .16)) - .5;
            float rise = clamp((vTownY - vTownBand.x) / 1.7, 0., 1.);
            float foot = 1.0 - smoothstep(.0, 1.7, vTownY - vTownBand.x);
            #ifdef TOWN_MASONRY
            townColour *= 1.0 + .22 * blotch + .10 * grain - .20 * streak * (1.0 - .5 * cornice);
            townColour = mix(townColour, townColour * vec3(.80, .75, .70), foot * .30);
            townColour *= mix(${TOWN_LOOK14 ? '.82' : '.90'}, 1.0, rise);
            float townH = vTownY - vTownBand.x, townTop = vTownBand.y - vTownY;
            vec2 townFw = fwidth(wall);
            float townLod = clamp(1.25 - max(townFw.x, townFw.y) * 14.0, 0., 1.); // fine joints fade out with distance
            // (1) brick showing where the plaster has fallen off: crisp-edged patches, more of them low on the wall
            float bare = blotch + .16 * grain + .10 * (1.0 - clamp(townH / 6.0, 0., 1.));
            float patchMask = smoothstep(.150, .162, bare) * step(.9, townH) * step(.55, townTop);
            float lip = (smoothstep(.118, .150, bare) - smoothstep(.150, .162, bare)) * step(.9, townH) * step(.55, townTop);
            vec2 brickSize = vec2(.52, .17);
            vec3 brick = mix(townColour * .62, vec3(.36, .27, .24), .5) * (.86 + .28 * townBlock(wall, brickSize));
            brick = mix(brick, townColour * .92, townJoint(wall, brickSize, .022) * .75 * townLod);
            townColour = mix(townColour * (1.0 - .22 * lip), brick, patchMask);
            // (2) timber frame: dark posts, rails and a few braces painted on the plaster, and a wall plate under every
            // roof edge. Panels are 2.9 m and start on top of the stone base. Far away the lines fade to a faint grid.
            float bay = 2.9, wallHigh = vTownBand.y - vTownBand.x;
            vec2 cellUv = vec2(wall.x / bay, (townH - .9) / bay), inCell = fract(cellUv), frameFw = townFw + 1e-4;
            vec2 toEdge = (.5 - abs(inCell - .5)) * bay;
            float post = 1.0 - smoothstep(.085, .085 + frameFw.x, toEdge.x);
            float rail = 1.0 - smoothstep(.075, .075 + frameFw.y, toEdge.y);
            float plate = 1.0 - smoothstep(.26, .26 + frameFw.y, townTop);
            float braceRoll = plasterHash(floor(cellUv) + 3.7);
            float diag = braceRoll < .11 ? abs(inCell.x - inCell.y) : (braceRoll < .22 ? abs(inCell.x + inCell.y - 1.0) : 1.0);
            float brace = 1.0 - smoothstep(.03, .03 + (frameFw.x + frameFw.y) / bay, diag);
            float framed = step(3.4, wallHigh) * step(.9, townH);
            float timberMask = max(plate, framed * max(max(post, rail), brace));
            float frameLod = clamp(1.6 - max(townFw.x, townFw.y) * 6.0, 0., 1.);
            vec3 timber = vec3(.15, .097, .068) * (1.05 + .5 * grain + .25 * blotch);
            ${TOWN_LOOK14 ? 'townColour *= 1.0 - .17 * (1.0 - smoothstep(.26, 1.2, townTop)); // the shade under the eave: darkest right under the wall plate, gone 1.2 m down' : ''}
            townColour = mix(townColour, timber, timberMask * mix(.3, .93, frameLod));
            // (3) cut-stone base: two courses, greyer and darker than the wall, each block a little different
            float baseMask = 1.0 - smoothstep(.88, .90, townH);
            vec2 stoneUv = vec2(wall.x, townH), stoneSize = vec2(.95, .45);
            vec3 stone = mix(vTownPalette.rgb, vec3(dot(vTownPalette.rgb, vec3(.33))), .6) * (.66 + .16 * townBlock(stoneUv, stoneSize)) * (1.0 + .10 * grain);
            stone *= 1.0 - .34 * townJoint(stoneUv, stoneSize, .03) * townLod;
            stone *= 1.0 - .18 * (1.0 - smoothstep(.0, .25, townH));          // a little darker right at the ground
            townColour = mix(townColour, stone, baseMask) * (1.0 - .16 * (smoothstep(.90, .93, townH) - smoothstep(.93, .99, townH)));
            #else
            townColour *= 1.0 + .34 * blotch + .12 * grain - .24 * streak * (1.0 - .5 * cornice);
            townColour = mix(townColour, townColour * vec3(.80, .75, .70), foot * .45);
            townColour *= mix(.84, 1.0, rise);
            #endif
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, townColour, vTownPalette.a);
        } else {
          // Paving that is not one flat colour: only brightness (no hue), so route cues keep standing out.
          vec3 floorNormal = normalize(cross(dFdx(vTownPos), dFdy(vTownPos)));
          if (abs(floorNormal.y) > .85) {
            vec2 ground = vTownPos.xz;
            float broad = plasterNoise(ground * .30), fine = plasterNoise(ground * 1.7 + vTownPos.y) - .5;
            // The paving is close to white, so the variation only darkens (patches of worn, dirty stone).
            float floorLuma = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
            float paving = smoothstep(.06, .32, floorLuma); // dark floors (shade, wood) are left alone
            diffuseColor.rgb *= mix(1.0, mix(.76, 1.0, smoothstep(.28, .72, broad)) * (1.0 + .10 * fine), paving);
            #ifdef TOWN_MASONRY
            vec2 groundFw = fwidth(ground) + 1e-4;
            float groundLod = clamp(1.25 - max(groundFw.x, groundFw.y) * 14.0, 0., 1.);
            #ifdef USE_MAP
            // Flagstones (brightness only): every slab of the paving gets its own tone, and about a third are cut in two.
            // The slabs are the tiles of the paving texture, so the tones line up with the joints that are already there.
            vec2 slab = floor(vMapUv), inSlab = fract(vMapUv);
            float slabTone = plasterHash(slab), slabCut = plasterHash(slab + 17.3);
            float across = slabCut < .17 ? inSlab.x : inSlab.y, isCut = step(slabCut, .34);
            float cutLine = isCut * (1.0 - smoothstep(.010, .010 + fwidth(across) * 1.2, abs(across - .5)));
            float stoneTone = .90 + .20 * fract(slabTone + isCut * step(.5, across) * .41);
            diffuseColor.rgb *= mix(1.0, stoneTone * (1.0 - .17 * cutLine * groundLod), paving);
            #endif
            ${TOWN19 ? `// 12/19 the sundial of the central roof (brightness only, never brighter: the paving is near white). The roof was
            // one grey slab with a dark cross (the trenches). The cross is now the cardinal lines of a dial laid into the paving:
            // an inner ring, a ring through the ends of the north-south trench (8.6 m), a ring through the ends of the east-west
            // trench (11 m), wedge-shaped flags between the rings and twelve hour marks in the outer band.
            if (abs(vTownPos.y - 8.0) < .12 && abs(vTownPos.x) < 14.05 && abs(vTownPos.z) < 14.05) {
              vec2 dialD = vTownPos.xz - vec2(0., 2.5);
              float dialR = length(dialD), dialA = atan(dialD.y, dialD.x), dialFw = fwidth(dialR) + 1e-4;
              float ringLine = max(max(1.0 - smoothstep(.22, .22 + dialFw, abs(dialR - 5.0)), 1.0 - smoothstep(.26, .26 + dialFw, abs(dialR - 8.6))), 1.0 - smoothstep(.32, .32 + dialFw, abs(dialR - 11.0)));
              float inBand = step(5.0, dialR) * step(dialR, 11.0), outer = step(8.6, dialR);
              float wedges = mix(24.0, 12.0, outer), wa = dialA / 6.2831853 * wedges;
              float toRay = (.5 - abs(fract(wa) - .5)) / wedges * 6.2831853 * dialR;                  // metres to the nearest radial joint
              float rayLine = (1.0 - smoothstep(.022, .022 + dialFw, toRay)) * inBand;
              float wedgeTone = mix(1.0, (.84 + .16 * plasterHash(vec2(floor(wa), 3.0 + outer))) * mix(1.0, .93, outer), inBand);
              float hourAt = (.5 - abs(fract(dialA / 6.2831853 * 12.0 + .5) - .5)) / 12.0 * 6.2831853 * dialR; // metres to the nearest hour line (the middle of an outer wedge)
              float hour = (1.0 - smoothstep(.21, .21 + dialFw, hourAt)) * smoothstep(9.2, 9.25, dialR) * (1.0 - smoothstep(10.4, 10.45, dialR));
              float hub = 1.0 - smoothstep(4.83, 4.9, dialR);
              float dial = wedgeTone * (1.0 - .40 * max(ringLine, hour)) * (1.0 - .22 * rayLine * groundLod) * (1.0 - .10 * hub);
              diffuseColor.rgb *= mix(1.0, dial, paving);
            }` : ''}
            // Floorboards on the dark warm floors (indoors): each board its own tone, thin joints. Brightness only.
            float wood = (1.0 - smoothstep(.035, .075, floorLuma)) * step(diffuseColor.b * 1.3, diffuseColor.r) * step(diffuseColor.g * .9, diffuseColor.r); // only the really dark warm floors, never paving in shade
            vec2 boardDim = ${GRAIN ? 'vec2(2.0, .24)' : 'vec2(2.6, .32)'};
            vec2 board = vec2(ground.x / boardDim.x + floor(ground.y / boardDim.y) * .37, ground.y / boardDim.y);
            vec2 toJoint = (.5 - abs(fract(board) - .5)) * boardDim;
            float boardLine = max(1.0 - smoothstep(.012, .012 + groundFw.x, toJoint.x), 1.0 - smoothstep(.012, .012 + groundFw.y, toJoint.y));
            diffuseColor.rgb *= mix(1.0, (1.02 + .36 * plasterHash(floor(board))) * (1.0 - .22 * boardLine * groundLod), wood); // boards only brighten: a dark floor must not get darker (readability limit in bench/mood-browser.cjs)
            #endif
          }
          #ifdef TOWN_MASONRY
          else if (abs(floorNormal.y) < .3) {
            // The big unpainted walls (tower shafts, tall dividing walls): large cut-stone coursing, each block a
            // little different, with soft weathering. Route cues (saturated yellow / orange / red) are left alone.
            float townSat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float cue = max(step(.22, townSat) * step(.12, diffuseColor.r - diffuseColor.b), step(.5, townSat)); // warm cues, and anything vivid (signs, markers)
            vec2 ashlar = vec2(vTownPos.x + vTownPos.z, vTownPos.y), ashlarSize = ${GRAIN ? 'vec2(.92, .44)' : 'vec2(1.3, .62)'};
            vec2 ashlarFw = fwidth(ashlar);
            float ashlarLod = clamp(1.25 - max(ashlarFw.x, ashlarFw.y) * 9.0, 0., 1.);
            float ashlarBlock = townBlock(ashlar, ashlarSize);
            float tone = ${GRAIN ? 'mix(1.0, .93 + .14 * ashlarBlock, .25 + .75 * ashlarLod)' : '(.93 + .14 * ashlarBlock)'} * (.94 + .12 * plasterNoise(ashlar * .35));
            tone *= 1.0 - .22 * townJoint(ashlar, ashlarSize, .035) * ashlarLod;
            ${TOWN_LOOK14 ? `// 12/14: the stone districts were one flat grey-blue. Rain streaks run down the wall (a noise stretched 9:1), and
            // about one block in five is a warmer or a cooler stone. No height is known for these walls, so nothing is tied to the ground.
            float streak = smoothstep(.48, .8, plasterNoise(vec2(ashlar.x * 1.15, ashlar.y * .13)));
            tone *= 1.0 - .19 * streak;
            vec3 stoneHue = mix(vec3(1.0), ashlarBlock > .5 ? vec3(1.11, 1.0, .87) : vec3(.89, .98, 1.09), step(.3, abs(ashlarBlock - .5)) * (1.0 - cue));` : 'vec3 stoneHue = vec3(1.0);'}
            // Never darken a face that is already dark (a shaded brown roof rim sat right on the readability limit).
            float dimFace = 1.0 - smoothstep(.02, .07, dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)));
            diffuseColor.rgb *= mix(tone, mix(max(tone, 1.0), 1.0, cue), max(cue, dimFace)) * stoneHue;
          }
          #endif
        }
        ${TOWN_NIGHT_GLSL}
        ${SUNLIT_GLSL}`);
      // 12/19 height in the picture: what lies far BELOW the eye and low in the town sinks into the haze (the fog colour:
      // indigo at night, lilac at dawn). From a roof the streets fall away; standing in the street nothing changes (the haze
      // needs 3.5 m of drop to start), and the roofs never take it (it ends at 9 m), so a wide shot from the sky keeps the
      // roofs clear above hazy streets. Two smoothsteps and a mix per fragment; chasers and props are not hazed (they stand out).
      if (WORLD) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += worldGlow;');
      if (TOWN19) shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
        #ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(.80, .82, .92), ${WORLD?.sink ?? '.52'} * smoothstep(3.5, 13.0, cameraPosition.y - vTownPos.y) * (1.0 - smoothstep(1.0, 9.0, vTownPos.y)));
        #endif`);
    };
    const keyBefore = material.customProgramCacheKey.bind(material);
    clone.customProgramCacheKey = () => keyBefore() + '|town-palette-v15' + (TOWN_NIGHT_GLSL ? '-night' : '') + (TOWN19 ? '-t19' : '') + (GRAIN ? '-g' : '') + (MASONRY ? '-masonry' : '') + (WORLD ? '-world-' + WORLD.id : '');
  }

  // Every vertex of a deck mesh gets the wood colour; alpha 2 tells the shader "wood" (0 = untouched, 0..1 = plaster).
  function woodPalette(geometry, Color) {
    const count = geometry.attributes.position.count, c = new Color(WOOD_HEX), colours = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { colours[i * 4] = c.r; colours[i * 4 + 1] = c.g; colours[i * 4 + 2] = c.b; colours[i * 4 + 3] = 2; }
    let next = null; if (NEXT) { const n = new Color(NEXT.wood); next = new Float32Array(count * 4); for (let i = 0; i < count; i++) next.set([n.r, n.g, n.b, 2], i * 4); }
    return { colours, band: new Float32Array(count * 2), next };
  }

  // Colour is stored per vertex (the world is merged into a few big meshes), so the draw call
  // count stays exactly the same. One material clone per original material turns vertex colours on.
  function tintWorld(game, townMode) {
    const scene = game.ue, meshes = [];
    scene.children.forEach(child => { if (child.isMesh && NAMES.has(child.name) && child.geometry?.attributes?.position) meshes.push(child); });
    if (!meshes.length) return { tinted: 0 };
    // Extent of the playable area (ignore the far skyline).
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const mesh of meshes) {
      const position = mesh.geometry.attributes.position;
      for (let i = 0; i < position.count; i += 7) {
        const x = position.getX(i), z = position.getZ(i);
        if (Math.abs(x) > 110 || Math.abs(z) > 110) continue;
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const hx = Math.max(10, (maxX - minX) / 2), hz = Math.max(10, (maxZ - minZ) / 2);
    const town = townMode ? buildTown(game, scene.fog.color.constructor) : null;
    // The tallest shafts and widest slabs are single boxes that were never merged (one material each), so the
    // list above misses them - and they are the largest blank faces on screen. They only get the wall shader
    // (cut-stone coursing); their colour is left as it is.
    const loose = new Set();
    if (town && MASONRY) for (const b of game.jn) {
      const m = b.mesh;
      if (!m?.isMesh || m.parent !== scene || !m.visible || b.hidden || b.shape || b.tint != null || Array.isArray(m.material) || NAMES.has(m.name) || loose.has(m) || !['slab', 'mono'].includes(b.type)) continue;
      if (b.maxY - b.minY > 40 || (b.maxX - b.minX) * (b.maxZ - b.minZ) > 700) { loose.add(m); meshes.push(m); }
    }
    const clones = new Map(), replaced = [], hsl = { h: 0, s: 0, l: 0 };
    // A tinted board wall that was never merged (the long fence of the far-east deck) has a mesh of its own: it only
    // gets the wood colour (a material clone; no shader change, same draw call).
    let looseBoards = 0;
    if (town && MASONRY) for (const b of game.jn) {
      const m = b.mesh;
      if (!m?.isMesh || m.parent !== scene || b.hidden || b.shape || NAMES.has(m.name) || Array.isArray(m.material) || boxRole(b) !== 'board' || m.material.color?.getHex() !== b.tint) continue;
      m.material = m.material.clone(); m.material.color.set(BOARD_WOOD); looseBoards++;
    }
    // A cargo box that was never merged (the plaza piles of the west: green / red / navy steps beside the houses) kept its
    // map-data colour: the palette above only reaches merged meshes. Same treatment as the loose boards: one material
    // clone per tint, colour only (12/06).
    let looseCrates = 0;
    const crateClones = new Map();
    if (town && MASONRY) for (const b of game.jn) {
      const m = b.mesh;
      if (!m?.isMesh || m.parent !== scene || b.hidden || b.shape || NAMES.has(m.name) || Array.isArray(m.material) || boxRole(b) !== 'crate' || m.material.color?.getHex() !== b.tint) continue;
      let clone = crateClones.get(m.material.uuid);
      if (!clone) { clone = m.material.clone(); clone.color.set(CRATE_WOOD[b.tint]); crateClones.set(m.material.uuid, clone); }
      m.material = clone; looseCrates++;
    }
    let tinted = 0, recoloured = 0, tiles = 0, woodMeshes = 0;
    for (const mesh of meshes) {
      const material = mesh.material;
      if (!material || Array.isArray(material) || !material.color || material.transparent) continue;
      material.color.getHSL(hsl);
      const district = !loose.has(mesh) && !material.vertexColors && hsl.s <= .5; // bright accent colours (route cues) keep their colour
      const tile = town && material.map && isTerracottaTile(material);
      const isWood = !!town && MASONRY && !loose.has(mesh) && material.color.getHex() === WOOD_TINT;
      if (isWood) { woodMeshes++; }
      const palette = !town || loose.has(mesh) ? null : isWood ? woodPalette(mesh.geometry, material.color.constructor) : tile ? tilePalette(town, mesh.geometry) : paletteFor(town, mesh.geometry, townMode === 'debug', material.color.getHex());
      if (!district && !palette && !loose.has(mesh) && !(town && MASONRY)) continue;
      const original = mesh.geometry, position = original.attributes.position, Attribute = position.constructor;
      // Neutral meshes with no building in them (tower shafts, tall dividing walls) still get the wall shader, with an
      // empty palette, so their big faces get the cut-stone coursing instead of staying one flat colour.
      // So does every other opaque static mesh: the coloured accent walls (navy, etc.) get the coursing too; the
      // cue colours (yellow / orange / red, and anything vivid) are skipped in the shader.
      const shaded = palette || (town && MASONRY ? { colours: new Float32Array(position.count * 4), band: new Float32Array(position.count * 2) } : null);
      const geometry = original.clone(); // a new object the renderer has never seen (see the note at the top)
      if (district) {
        const colors = new Float32Array(position.count * 3);
        for (let i = 0; i < position.count; i++) {
          const u = clamp((position.getX(i) - cx) / hx, -1, 1), v = clamp((position.getZ(i) - cz) / hz, -1, 1);
          const [r, g, b] = districtTint(u, v);
          colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
        }
        geometry.setAttribute('color', new Attribute(colors, 3));
      }
      if (shaded) { geometry.setAttribute('aTownPalette', new Attribute(shaded.colours, 4)); geometry.setAttribute('aTownBand', new Attribute(shaded.band, 2)); if (NEXT) geometry.setAttribute('aTownNext', new Attribute(shaded.next || new Float32Array(position.count * 4), 4)); }
      const cacheKey = material.uuid + (district ? 'd' : '') + (shaded ? 'p' : '');
      let clone = clones.get(cacheKey);
      if (!clone) {
        clone = material.clone();
        // Material.copy omits custom shader hooks (e.g. the facade's coping).
        clone.onBeforeCompile = material.onBeforeCompile;
        clone.customProgramCacheKey = material.customProgramCacheKey.bind(material);
        if (shaded) paletteMaterial(material, clone, hsl.s > .5);
        if (district) clone.vertexColors = true;
        clone.needsUpdate = true; clones.set(cacheKey, clone);
      }
      mesh.geometry = geometry;
      mesh.material = clone;
      replaced.push(original);
      if (district) tinted++;
      if (palette) recoloured++;
      if (tile) tiles++;
    }
    for (const original of replaced) original.dispose(); // free the old GPU copies
    return { tinted, recoloured, tiles, loose: loose.size, wood: woodMeshes, extraWalls: town?.extraWalls ?? 0, extraWood: town?.extraWood ?? 0, looseBoards, looseCrates, buildings: town?.clusters.length ?? 0, sameColour: town?.sameColour ?? 0, steps: town?.steps ?? 0 };
  }

  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals;
    if (!game || !game.ue) { if (++tries > 200) clearInterval(timer); return; }
    if (!window.__staticMerge?.materialGroups && ++tries < 150) return; // wait for the static merge
    clearInterval(timer);
    try {
      recolourSky(game);
      window.skyDawnClock?.refresh?.(); // the sky above is the plain dawn; during a run the dawn clock owns it (it also notices by itself)
      const world = window.skyLook === 'sky' ? { tinted: 0 }
        : tintWorld(game, window.skyLook === 'town' ? 'town' : window.skyLook === 'townDebug' ? 'debug' : null);
      window.skyLookInfo = { tinted: world.tinted, recoloured: world.recoloured ?? 0, tileMeshes: world.tiles ?? 0, buildings: world.buildings ?? 0, loose: world.loose ?? 0, wood: world.wood ?? 0, extraWalls: world.extraWalls ?? 0, extraWood: world.extraWood ?? 0, looseBoards: world.looseBoards ?? 0, looseCrates: world.looseCrates ?? 0, masonry: MASONRY, sameColourNeighbours: world.sameColour ?? 0, town19: TOWN19, grain: GRAIN, steps: world.steps ?? 0 };
      document.body.dataset.skyLook = window.skyLook;
    } catch (error) { console.warn('look pass skipped', error); }
  }, 200);
})();
