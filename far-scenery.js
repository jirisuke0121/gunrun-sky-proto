// Far scenery: what lies beyond (and far below) the old town. Look only: ONE merged mesh, vertex colours,
// no texture, no collision, no shadow, no outline, no light. Off with ?scenery=0 (the previous ring of
// silhouettes and the floating domes come back) and whenever the mood is off (?mood=noon).
//
// The town stands on its pillars above a SEA OF CLOUDS. Second version (11/21 evening): the first one was a
// noise terrain of huge random facets ("crumpled paper"), slab clouds that read as snow, and oversized houses.
// Now every shape is deliberate and softly shaded:
//   - a smooth sea of clouds with a path of light toward the sun, and soft billows on it
//   - three layers of mountain ridges, each paler than the one before, fading into mist at the foot,
//     pink where the morning sun hits them (opposite the sun) and dark against the sun
//   - the castle on a slim crag under the sun (the landmark)
//   - three small village islands, low enough that you look down on their roofs
//
// "Can I go there?" rules (docs/FAR_SCENERY_2026-11-21.md) - nothing here may look like a foothold:
//   1. a gap: nothing but cloud within GAP metres of the middle of the map
//   2. below: the cloud top is under the fall line (the run already ends above it); land starts far beyond
//   3. drawn differently: no ink outline, soft gradients, colours fade with distance; cue colours (yellow / orange) are not used
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('scenery') === '0') return;
  const CX = -4, CZ = -6;      // the middle of the map (same as the old skyline ring)
  const GAP = 150;             // land may rise through the cloud only beyond this radius (map half-length is ~66)
  const CLOUD_Y = -34;         // cloud top; the fall line (fallY) is -22
  const FAR = 408;             // outer radius of the land; the sky dome sits at 500 m around the camera

  let seed = 20261121;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const hash = (x, z) => { let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) ^ 0x5bf03635; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t);
  const step = (a, b, x) => smooth(Math.max(0, Math.min(1, (x - a) / (b - a))));
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), u = smooth(x - xi), v = smooth(z - zi);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const angleGap = (a, b) => { let d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };

  function build(game, mood) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom;
    if (window.skyClimb) return window.skyClimb.each('skyFarScenery', (stage, parent) => buildLands(game, stage.mood, stage.lands, parent)); // town-climb.js（?climb=1）：港町と密林の遠景を両方作っておく
    if (window.skyWorld?.far) return buildWorld(game, mood); // town-worlds.js（?world=）：雲海と城の代わりに、その案の遠景を 1 メッシュで描く
    if (window.skyFarLands && !window.skyGuidedScene && !window.SKY_FAR_SCENERY) return buildLands(game, mood); // far-lands.js（12/24）：旧市街の「いつもの町」だけ。入門と寺は下の前の遠景のまま
    const lin = hex => { const c = new Basic({ color: hex }).color; return [c.r, c.g, c.b]; }; // hex -> working colour space
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
    const sunLen = Math.hypot(...mood.sun.dir), SUN = mood.sun.dir.map(v => v / sunLen), sunAz = Math.atan2(SUN[2], SUN[0]);
    const HAZE = lin(mood.haze), WARM = lin(mood.glow), LOW = lin(mood.skyLow), MID = lin(mood.skyMid), COOL = lin(0x9fa6e6);
    const DEEP = mix(lin(mood.skyTop), LOW, 0.4), PALE_SEA = params.get('sea') === 'pale';
    const C = {
      cloud: lin(0xfff1ea), cloudShade: mix(lin(mood.skyLow), lin(0xfff1ea), 0.5), alpen: lin(0xffb7a3), snow: lin(0xfff0f2),
      ridge: [lin(0x57528c), lin(0x8676ad), lin(0xb394ba)],                    // near -> far: deep violet, lavender, pale rose
      meadow: lin(0x86b184), rock: lin(0x7b7396), slate: lin(0x4d5778), roofRed: lin(0x9c5a5e), castle: lin(0xd9c8cc), window: lin(0xfff2cc),
      walls: [0xe6d9c8, 0xd9a6a6, 0xc9c2bc, 0xb9c4a6].map(lin), blossom: lin(0xf3b4cb), blossom2: lin(0xfad7e2),
    };
    const pos = [], col = [];
    const hazeAt = r => Math.pow(Math.max(0, Math.min(1, (r - 200) / 210)), 1.1) * 0.6;

    // The sea of clouds as a colour field: darker and cooler under the town, melting into the horizon colour far away,
    // with a broad path of light toward the sun. The billows and the feet of the mountains take their colour from it.
    const seaColour = (x, z) => {
      const dx = x - CX, dz = z - CZ, r = Math.hypot(dx, dz), da = angleGap(Math.atan2(dz, dx), sunAz);
      // 11/22: the cloud right under the town was almost white, so the pale walls and paving had nothing to stand out
      // against and the gap below read as an unfinished blank. Under the town the sea is now the deep colour of the sky
      // (DEEP), lifting to the old pale cloud by 260 m; the white billows on it then read as clouds. ?sea=pale = before.
      let c = PALE_SEA ? mix(mix(LOW, C.cloud, 0.42), HAZE, step(40, 520, r)) : mix(mix(DEEP, C.cloud, 0.08 + 0.42 * step(30, 260, r)), HAZE, step(120, 520, r));
      c = mix(c, mix(C.cloud, WARM, 0.35), Math.exp(-(da * da) / (2 * 0.3 * 0.3)) * step(50, 300, r) * 0.6);
      return scale(c, 0.965 + 0.07 * noise(x / 70 + 3.1, z / 70 - 8.2));
    };
    // Smooth-shaded triangle: one colour per corner (soft gradients instead of flat facets).
    const soft = (a, ca, b, cb, c, cc) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]); };
    const softQuad = (a, ca, b, cb, c, cc, d, cd) => { soft(a, ca, b, cb, c, cc); soft(a, ca, c, cc, d, cd); };
    // Flat-shaded triangle for the small built things (houses, towers, trees): light baked from the face normal.
    let inside = null;
    const tri = (a, b, c, base, own = 0) => {
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if ((inside ? nx * (a[0] - inside[0]) + ny * (a[1] - inside[1]) + nz * (a[2] - inside[2]) : ny) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const n = Math.hypot(nx, ny, nz) || 1, lit = Math.max(0, ((nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / n + 0.3) / 1.3), up = 0.5 + 0.5 * ny / n;
      const h = hazeAt(Math.hypot((a[0] + b[0] + c[0]) / 3 - CX, (a[2] + b[2] + c[2]) / 3 - CZ)), out = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const shade = base[k] * (COOL[k] * (0.6 + 0.5 * up) + WARM[k] * lit * 1.7); out[k] = (shade + (base[k] - shade) * own) * (1 - h) + MID[k] * h; }
      soft(a, out, b, out, c, out);
    };
    const quad = (a, b, c, d, base, own) => { tri(a, b, c, base, own); tri(a, c, d, base, own); };
    // Night lights (11/29): the windows of the far castle and villages glow while it is night and go out as the day comes
    // (dawn-clock.js fades the mesh; without the clock it stays hidden). A SECOND small mesh, so the night tint on the land
    // does not dim it. Each light is the pane plus a soft halo that fades to nothing (alpha rides in the colour attribute).
    // Far land only - nothing in the town (a lit window there would read as a dive window or a route cue). A pale warm
    // cream, paler than the yellow / orange cues, and small: at 236 m+ a pane is a few pixels.
    const lpos = [], lcol = [], LIGHT = lin(0xffd08f);
    // centre [x, y, z], unit vector along the wall [tx, tz], pane width and height
    const light = (c, tx, tz, w, h, gain = 1) => {
      const P = (u, v) => [c[0] + tx * u, c[1] + v, c[2] + tz * u], on = [...LIGHT, .92 * gain], halo = [...LIGHT, .4 * gain], off = [...LIGHT, 0];
      const put = (a, ca, b, cb, d, cd) => { lpos.push(...a, ...b, ...d); lcol.push(...ca, ...cb, ...cd); };
      put(P(-w / 2, -h / 2), on, P(w / 2, -h / 2), on, P(w / 2, h / 2), on); put(P(-w / 2, -h / 2), on, P(w / 2, h / 2), on, P(-w / 2, h / 2), on);
      const N = 8, rw = w * .9 + 1.1, rh = h * .7 + 1.1;
      for (let k = 0; k < N; k++) { const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2; put(P(0, 0), halo, P(Math.cos(a0) * rw, Math.sin(a0) * rh), off, P(Math.cos(a1) * rw, Math.sin(a1) * rh), off); }
    };
    const townward = (x, z) => { const dx = CX - x, dz = CZ - z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };

    // --- 1. the sea of clouds --------------------------------------------------------------------
    {
      const RINGS = [0, 55, 110, 170, 240, 320, 420, 560], SEG = 48, at = (i, j) => { const a = j / SEG * Math.PI * 2, r = RINGS[i]; return [CX + Math.cos(a) * r, CLOUD_Y - (i === RINGS.length - 1 ? 8 : 0), CZ + Math.sin(a) * r]; };
      for (let i = 0; i < RINGS.length - 1; i++) for (let j = 0; j < SEG; j++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        if (i === 0) soft(a, seaColour(a[0], a[2]), b, seaColour(b[0], b[2]), c, seaColour(c[0], c[2]));
        else softQuad(a, seaColour(a[0], a[2]), b, seaColour(b[0], b[2]), c, seaColour(c[0], c[2]), d, seaColour(d[0], d[2]));
      }
    }

    // --- 2. billows: soft domes whose feet melt into the sea, bright toward the sun ---------------
    // 12/14 (?townLook=0 = before): the billows were 8-sided domes with a white ring half way up, so from the roofs they read as
    // flat ice floes on a blue sea. Now each is a lumpy mound (14 sides, the outline wobbles), the white comes in gradually
    // from a misty foot, a pale skirt of mist lies on the sea around it, and two or three smaller puffs sit on its rim.
    // Same heights (rule 2: under the fall line), same mesh, no texture. Its own hash, so the shared rand() sequence is unchanged.
    const SOFT_CLOUDS = params.get('townLook') !== '0';
    const bhash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
    const billowOld = (cx, cz, rx, ry, rz) => {
      const N = 8, LAT = [0, 0.5, 0.86], rings = LAT.map(s => { const y = s * ry, k = Math.sqrt(1 - s * s); return Array.from({ length: N }, (_, j) => { const a = j / N * Math.PI * 2 + cx * 0.37; return [cx + Math.cos(a) * rx * k, CLOUD_Y - 0.6 + y, cz + Math.sin(a) * rz * k]; }); });
      const top = [cx, CLOUD_Y - 0.6 + ry, cz], h = hazeAt(Math.hypot(cx - CX, cz - CZ)) * 0.8;
      const shade = (p, foot) => {
        if (foot) return seaColour(p[0], p[2]);
        let nx = (p[0] - cx) / (rx * rx), ny = (p[1] - CLOUD_Y) / (ry * ry) * 0.6, nz = (p[2] - cz) / (rz * rz); const n = Math.hypot(nx, ny, nz) || 1;
        const lit = Math.pow(Math.max(0, (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / n * 0.5 + 0.5), 1.4);
        return mix(mix(C.cloudShade, mix(C.cloud, WARM, 0.22), lit), HAZE, h);
      };
      for (let i = 0; i < LAT.length - 1; i++) for (let j = 0; j < N; j++) { const j1 = (j + 1) % N, a = rings[i][j], b = rings[i][j1], c = rings[i + 1][j1], d = rings[i + 1][j]; softQuad(a, shade(a, i === 0), b, shade(b, i === 0), c, shade(c), d, shade(d)); }
      const last = rings[LAT.length - 1], ct = shade(top);
      for (let j = 0; j < N; j++) soft(last[j], shade(last[j]), last[(j + 1) % N], shade(last[(j + 1) % N]), top, ct);
    };
    const mound = (cx, cz, rx, ry, rz, puff) => {
      const N = puff ? 6 : 10, LAT = puff ? [0, 0.45, 0.85] : [0, 0.16, 0.4, 0.68, 0.9], h = hazeAt(Math.hypot(cx - CX, cz - CZ)) * 0.8, ph = bhash(cx, cz) * 6.28;
      const wob = j => 1 + 0.16 * Math.sin(j / N * Math.PI * 2 * 3 + ph) + 0.10 * Math.sin(j / N * Math.PI * 2 * 5 + ph * 1.7);
      const rings = LAT.map(s => { const y = s * ry, k = Math.sqrt(1 - s * s); return Array.from({ length: N }, (_, j) => { const a = j / N * Math.PI * 2 + cx * 0.37, w = wob(j); return [cx + Math.cos(a) * rx * k * w, CLOUD_Y - 0.6 + y, cz + Math.sin(a) * rz * k * w]; }); });
      const top = [cx, CLOUD_Y - 0.6 + ry, cz], FADE = puff ? [0, 0.85, 1] : [0, 0.4, 0.82, 1, 1];
      const shade = (p, i) => {
        const sea = seaColour(p[0], p[2]); if (i === 0) return sea;
        let nx = (p[0] - cx) / (rx * rx), ny = (p[1] - CLOUD_Y) / (ry * ry) * 0.6, nz = (p[2] - cz) / (rz * rz); const n = Math.hypot(nx, ny, nz) || 1;
        const lit = Math.pow(Math.max(0, (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / n * 0.5 + 0.5), 1.4);
        return mix(sea, mix(mix(C.cloudShade, mix(C.cloud, WARM, 0.22), lit), HAZE, h), FADE[i]);
      };
      if (!puff) { // the skirt: a wide, flat ring of thin mist on the sea (the sea colour, a little toward the cloud; nothing at its rim)
        const skirt = rings[0].map(p => [cx + (p[0] - cx) * 1.55, CLOUD_Y - 0.9, cz + (p[2] - cz) * 1.55]);
        for (let j = 0; j < N; j++) { const j1 = (j + 1) % N, a = skirt[j], b = skirt[j1], c = rings[0][j1], d = rings[0][j], m = p => mix(seaColour(p[0], p[2]), C.cloudShade, 0.34); softQuad(a, seaColour(a[0], a[2]), b, seaColour(b[0], b[2]), c, m(c), d, m(d)); }
      }
      const foot = p => puff ? seaColour(p[0], p[2]) : mix(seaColour(p[0], p[2]), C.cloudShade, 0.34);
      for (let i = 0; i < LAT.length - 1; i++) for (let j = 0; j < N; j++) { const j1 = (j + 1) % N, a = rings[i][j], b = rings[i][j1], c = rings[i + 1][j1], d = rings[i + 1][j]; softQuad(a, i === 0 ? foot(a) : shade(a, i), b, i === 0 ? foot(b) : shade(b, i), c, shade(c, i + 1), d, shade(d, i + 1)); }
      const L = LAT.length - 1, last = rings[L], ct = shade(top, L);
      for (let j = 0; j < N; j++) soft(last[j], shade(last[j], L), last[(j + 1) % N], shade(last[(j + 1) % N], L), top, ct);
    };
    const billow = !SOFT_CLOUDS ? billowOld : (cx, cz, rx, ry, rz) => {
      if (Math.hypot(cx - CX, cz - CZ) > 185) return billowOld(cx, cz, rx, ry, rz); // the far banks are a few pixels: the old 40 triangles each
      mound(cx, cz, rx, ry, rz, false);
      const n = 2;
      for (let k = 0; k < n; k++) { const a = bhash(cx + k * 7.1, cz - k * 3.3) * 6.28, d = 0.62 + 0.25 * bhash(cz + k, cx), s = 0.34 + 0.22 * bhash(cx - k * 1.9, cz + 5);
        mound(cx + Math.cos(a) * rx * d, cz + Math.sin(a) * rz * d, rx * s, Math.min(ry * 0.92, rx * s * 0.42), rz * s, true); }
    };
    const bank = (x, z, s, n) => { for (let k = 0; k < n; k++) { const rx = (16 + rand() * 16) * s; billow(x + (rand() - 0.5) * 40 * s, z + (rand() - 0.5) * 40 * s, rx, Math.min(8.4, rx * (0.2 + rand() * 0.1)), rx * (0.7 + rand() * 0.3)); } };

    // --- 3. mountain ridges: three layers, each a clean jagged crest with a misty foot -----------------
    const VILLAGES = [1.25, 2.75, -1.55].map(off => sunAz + off);   // azimuths of the village islands (gaps in the near ridge)
    const ridges = [
      { r: 262, w: 46, base: 20, amp: 50, k: 3.1, tone: C.ridge[0], mist: 0.5, gaps: [[sunAz, 0.36], ...VILLAGES.map(a => [a, 0.2])], snowY: 1e9 },
      { r: 330, w: 50, base: 48, amp: 72, k: 2.3, tone: C.ridge[1], mist: 0.6, gaps: [[sunAz, 0.2]], snowY: 1e9 },
      { r: 396, w: 46, base: 76, amp: 102, k: 1.7, tone: C.ridge[2], mist: 0.7, gaps: [[sunAz, 0.3]], snowY: 106 },
    ];
    ridges.forEach((R, layer) => {
      const SEG = 112, crest = [], mid = [], foot = [], back = [], cc = [], cm = [], cf = [], cb = [];
      for (let j = 0; j < SEG; j++) {
        const a = j / SEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const n1 = noise(ca * R.k + layer * 17.3 + 40, sa * R.k - layer * 9.1 + 40), n2 = noise(ca * R.k * 3.3 + 80, sa * R.k * 3.3 + 80);
        let open = 1; for (const [g, w] of R.gaps) { const d = angleGap(a, g); open *= 1 - (layer === 0 || g !== sunAz ? 1 : 0.8) * Math.exp(-(d * d) / (2 * w * w)); }
        const rise = (R.base + R.amp * (Math.pow(1 - Math.abs(2 * n1 - 1), 1.5) * 0.72 + 0.28 * n2)) * open, y = CLOUD_Y - 4 + rise;
        const rj = R.r + (hash(j, layer + 5) - 0.5) * 10, at = (rr, yy) => [CX + ca * rr, yy, CZ + sa * rr];
        crest.push(at(rj, y)); mid.push(at(rj - R.w * (0.4 + 0.1 * hash(j, layer + 9)), CLOUD_Y - 4 + rise * (0.5 + 0.14 * hash(j, layer + 13))));
        foot.push(at(rj - R.w, CLOUD_Y - 4)); back.push(at(rj + R.w * 0.7, CLOUD_Y - 4));
        // light: faces look toward the middle of the map, so the ridges opposite the sun catch the morning light (pink),
        // the ones toward the sun are dark with a warm rim on the crest
        const facing = Math.max(0, -Math.cos(a - sunAz)), rim = Math.exp(-(angleGap(a, sunAz) ** 2) / (2 * 0.55 * 0.55));
        const body = mix(R.tone, C.alpen, 0.5 * facing), snow = step(R.snowY, R.snowY + 22, y);
        cc.push(scale(mix(mix(body, C.snow, snow * 0.6), WARM, rim * 0.45), 0.96 + 0.08 * hash(j, layer + 21)));
        cm.push(mix(scale(body, 0.9), seaColour(foot[j][0], foot[j][2]), R.mist * 0.42));
        cf.push(mix(R.tone, seaColour(foot[j][0], foot[j][2]), 0.96)); cb.push(scale(R.tone, 0.85));
      }
      for (let j = 0; j < SEG; j++) {
        const j1 = (j + 1) % SEG; if (Math.max(crest[j][1], crest[j1][1]) < CLOUD_Y + 1) continue; // sunk under the cloud (a gap)
        softQuad(foot[j], cf[j], foot[j1], cf[j1], mid[j1], cm[j1], mid[j], cm[j]);
        softQuad(mid[j], cm[j], mid[j1], cm[j1], crest[j1], cc[j1], crest[j], cc[j]);
        softQuad(crest[j], cc[j], crest[j1], cc[j1], back[j1], cb[j1], back[j], cb[j]);
      }
    });

    // --- 4. small built things (flat-shaded) ------------------------------------------------------
    const OWN = 0.38; // how much of a wall's own colour survives the baked light
    const house = (x, y, z, w, d, h, roof, rot, wall, top, own = OWN) => {
      const c = Math.cos(rot), s = Math.sin(rot), P = (lx, ly, lz) => [x + lx * c - lz * s, y + ly, z + lx * s + lz * c];
      const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2, y0 = -3, e = 0.5; inside = [x, y + h * 0.5, z];
      quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, h, z1), P(x0, h, z1), wall, own); quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, h, z0), P(x1, h, z0), wall, own);
      quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, h, z0), P(x1, h, z1), wall, own); quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, h, z1), P(x0, h, z0), wall, own);
      tri(P(x0, h, z1), P(x0, h, z0), P(x0, h + roof, 0), wall, own); tri(P(x1, h, z0), P(x1, h, z1), P(x1, h + roof, 0), wall, own);
      quad(P(x0 - e, h - 0.3, z1 + e), P(x1 + e, h - 0.3, z1 + e), P(x1 + e, h + roof, 0), P(x0 - e, h + roof, 0), top);
      quad(P(x1 + e, h - 0.3, z0 - e), P(x0 - e, h - 0.3, z0 - e), P(x0 - e, h + roof, 0), P(x1 + e, h + roof, 0), top);
    };
    const tower = (x, y, z, w, h, spire, wall, top, sides = 4, a0 = 0, own = OWN) => { // a0: direction one flat side faces
      inside = [x, y + h * 0.5, z];
      const ring = (yy, k) => Array.from({ length: sides }, (_, i) => { const a = a0 + (i + 0.5) / sides * Math.PI * 2; return [x + Math.cos(a) * w * k, yy, z + Math.sin(a) * w * k]; });
      const lo = ring(y - 3, 0.7), hi = ring(y + h, 0.7), eave = ring(y + h - 0.2, 0.86), tip = [x, y + h + spire, z];
      for (let i = 0; i < sides; i++) { const i1 = (i + 1) % sides; quad(lo[i1], lo[i], hi[i], hi[i1], wall, own); tri(eave[i1], eave[i], tip, top); }
    };
    const tree = (x, y, z, s, base) => {
      const top = [x, y + 4.6 * s, z], N = 5, ring = [], foot = []; inside = [x, y + 2 * s, z];
      for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2 + x; ring.push([x + Math.cos(a) * 2.5 * s, y + 2.7 * s, z + Math.sin(a) * 2.5 * s]); foot.push([x + Math.cos(a) * 1.9 * s, y + 0.4 * s, z + Math.sin(a) * 1.9 * s]); }
      for (let k = 0; k < N; k++) { const k1 = (k + 1) % N; tri(top, ring[k1], ring[k], base, 0.4); quad(ring[k], ring[k1], foot[k1], foot[k], base, 0.4); }
    };
    // A soft-shaded island: flat green top, rocky flank, foot lost in the mist. Returns the height of the top.
    const island = (x, z, topR, topY, footR, grass, rock) => {
      const N = 14, top = [], shoulder = [], foot = [], ct = [], cs = [], cf = [], h = hazeAt(Math.hypot(x - CX, z - CZ));
      for (let k = 0; k < N; k++) {
        const a = k / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), j = 0.86 + 0.28 * hash(k, Math.round(x)), midR = topR + (footR - topR) * 0.42 * j;
        top.push([x + ca * topR * j, topY, z + sa * topR * j]); shoulder.push([x + ca * midR, CLOUD_Y + (topY - CLOUD_Y) * 0.45, z + sa * midR]); foot.push([x + ca * footR * j, CLOUD_Y - 3, z + sa * footR * j]);
        const lit = Math.max(0, (ca * SUN[0] + sa * SUN[2]) * 0.5 + 0.5);
        ct.push(mix(scale(grass, 0.8 + 0.3 * lit), MID, h)); cs.push(mix(mix(scale(rock, 0.62), C.alpen, 0.5 * lit), MID, h)); cf.push(mix(rock, seaColour(foot[k][0], foot[k][2]), 0.95));
      }
      const centre = [x, topY + 0.6, z], cc = mix(scale(grass, 1.05), MID, h);
      for (let k = 0; k < N; k++) { const k1 = (k + 1) % N; soft(centre, cc, top[k], ct[k], top[k1], ct[k1]); softQuad(top[k], ct[k], top[k1], ct[k1], shoulder[k1], cs[k1], shoulder[k], cs[k]); softQuad(shoulder[k], cs[k], shoulder[k1], cs[k1], foot[k1], cf[k1], foot[k], cf[k]); }
    };

    // --- 5. three village islands: low (you look down on the roofs), small, between the near ridges ----
    let houses = 0, trees = 0;
    const BUILT = !(window.SKY_FAR_SCENERY && window.SKY_FAR_SCENERY.noBuilt); // お寺：遠くの城と村（洋風の家）は描かない。島と木だけ
    const VILLAGE_R = 236, VILLAGE_Y = -7;
    const villageAt = VILLAGES.map(a => [CX + Math.cos(a) * VILLAGE_R, CZ + Math.sin(a) * VILLAGE_R]);
    for (const [vx, vz] of villageAt) {
      island(vx, vz, 30, VILLAGE_Y, 54, C.meadow, C.rock);
      if (!BUILT) { for (let k = 0; k < 12; k++) { const a = rand() * Math.PI * 2, r = rand() * 24; tree(vx + Math.cos(a) * r, VILLAGE_Y, vz + Math.sin(a) * r, 0.9 + rand() * 0.6, C.blossom2 || C.blossom); } continue; }
      const red = rand() < 0.5, church = rand() * Math.PI * 2;
      tower(vx + Math.cos(church) * 6, VILLAGE_Y, vz + Math.sin(church) * 6, 3, 12, 8, C.castle, C.slate);
      { // the belfry: one light near the top of the church tower, on the side of the town
        const cx = vx + Math.cos(church) * 6, cz = vz + Math.sin(church) * 6, [fx, fz] = townward(cx, cz);
        light([cx + fx * 2.3, VILLAGE_Y + 9.4, cz + fz * 2.3], -fz, fx, 1.3, 2.2);
      }
      for (let k = 0; k < 13; k++) {
        const a = rand() * Math.PI * 2, r = 5 + Math.sqrt(rand()) * 18, x = vx + Math.cos(a) * r, z = vz + Math.sin(a) * r;
        const hw = 6 + rand() * 4, hd = 5 + rand() * 2, hh = 3.6 + rand() * 2.4, hroof = 2.4 + rand() * 1.6, hrot = rand() * Math.PI;
        house(x, VILLAGE_Y, z, hw, hd, hh, hroof, hrot, C.walls[Math.floor(rand() * C.walls.length)], red && rand() < 0.7 ? C.roofRed : C.slate); houses++;
        if (hash(k * 7 + 3, Math.round(vx)) < .62) { // about six houses in ten keep a light on: a window in the wall that faces the town
          const c = Math.cos(hrot), sn = Math.sin(hrot), [fx, fz] = townward(x, z), dx = c * fx + sn * fz, dz = -sn * fx + c * fz; // the town's direction in the house's own axes
          const along = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx) * (hw / 2 + .15), 0] : [0, Math.sign(dz) * (hd / 2 + .15)], t = Math.abs(dx) > Math.abs(dz) ? [-sn, c] : [c, sn];
          light([x + along[0] * c - along[1] * sn, VILLAGE_Y + hh * .5, z + along[0] * sn + along[1] * c], t[0], t[1], 1.5, 1.7);
        }
      }
      for (let k = 0; k < 7; k++) { const a = rand() * Math.PI * 2, r = 20 + rand() * 7; tree(vx + Math.cos(a) * r, VILLAGE_Y, vz + Math.sin(a) * r, 0.8 + rand() * 0.5, rand() < 0.6 ? C.blossom : C.blossom2); trees++; }
    }

    // --- 6. the castle on a slim crag under the sun (the landmark) ---------------------------------
    const PEAK_R = 250, PEAK_Y = 16, peakX = CX + Math.cos(sunAz) * PEAK_R, peakZ = CZ + Math.sin(sunAz) * PEAK_R;
    {
      island(peakX, peakZ, 29, PEAK_Y, 58, C.meadow, C.rock);
      if (BUILT) {
      const y = PEAK_Y, ax = Math.cos(sunAz), az = Math.sin(sunAz), at = (f, s) => [peakX + ax * f - az * s, peakZ + az * f + ax * s]; // f: away from the town, s: sideways
      const rot = Math.atan2(ax, -az), town = sunAz + Math.PI, CW = 0.2, faced = sides => town - Math.PI / sides;
      const N = 8, wallR = 24, ringAt = (rr, yy) => Array.from({ length: N }, (_, k) => { const a = (k + 0.5) / N * Math.PI * 2; return [peakX + Math.cos(a) * rr, yy, peakZ + Math.sin(a) * rr]; });
      const w0 = ringAt(wallR, y - 3), w1 = ringAt(wallR, y + 7);
      inside = [peakX, y, peakZ];
      for (let k = 0; k < N; k++) { const k1 = (k + 1) % N; quad(w0[k1], w0[k], w1[k], w1[k1], C.castle, CW); }
      for (let k = 0; k < N; k++) tower(w1[k][0], y, w1[k][2], 4.4, 13, 9, C.castle, C.slate, 6, 0, CW);              // wall towers
      const HALL = [5, 0, 30, 16, 20, 11], KEEP = [-3, -12, 9, 44, 22], TALL = [7, 12, 6.4, 62, 34], SMALL = [-11, 7, 4.2, 28, 15];
      let p = at(HALL[0], HALL[1]); house(p[0], y, p[1], HALL[2], HALL[3], HALL[4], HALL[5], rot, C.castle, C.slate, CW);
      p = at(KEEP[0], KEEP[1]); tower(p[0], y, p[1], KEEP[2], KEEP[3], KEEP[4], C.castle, C.slate, 4, faced(4), CW);
      p = at(TALL[0], TALL[1]); tower(p[0], y, p[1], TALL[2], TALL[3], TALL[4], C.castle, C.roofRed, 6, faced(6), CW);
      p = at(SMALL[0], SMALL[1]); tower(p[0], y, p[1], SMALL[2], SMALL[3], SMALL[4], C.castle, C.slate, 6, faced(6), CW);
      // Lit windows on the sides that face the town: pale cream (never the yellow / orange of the route cues), unshaded.
      const W = 2.4, H = 4.6, win = (f, sc, yy) => { const a = at(f, sc - W / 2), b = at(f, sc + W / 2); soft([a[0], y + yy, a[1]], C.window, [b[0], y + yy, b[1]], C.window, [b[0], y + yy + H, b[1]], C.window); soft([a[0], y + yy, a[1]], C.window, [b[0], y + yy + H, b[1]], C.window, [a[0], y + yy + H, a[1]], C.window);  const m = at(f - .3, sc); light([m[0], y + yy + H / 2, m[1]], -az, ax, W, H); };
      const front = (t, sides) => t[0] - t[2] * 0.7 * Math.cos(Math.PI / sides) - 0.35;
      for (const sc of [-12, -6, 0, 6, 12]) for (const yy of [4, 12]) win(HALL[0] - HALL[3] / 2 - 0.35, sc, yy);
      for (const yy of [24, 34]) win(front(KEEP, 4), KEEP[1], yy);
      for (const yy of [36, 46, 55]) win(front(TALL, 6), TALL[1], yy);
      win(front(SMALL, 6), SMALL[1], 19);
      }
      for (let k = 0; k < 10; k++) { const a = rand() * Math.PI * 2; tree(peakX + Math.cos(a) * 27.5, PEAK_Y - 1, peakZ + Math.sin(a) * 27.5, 1 + rand() * 0.6, rand() < 0.75 ? C.blossom : C.blossom2); trees++; }
    }

    // --- 7. billows: a few close under the town, a ring lapping at the feet of the land, the rest scattered ---
    const clear = (x, z) => Math.hypot(x - peakX, z - peakZ) > 66 && villageAt.every(v => Math.hypot(x - v[0], z - v[1]) > 60);
    for (let i = 0; i < 9; i++) { const a = rand() * Math.PI * 2, r = 60 + rand() * 75; bank(CX + Math.cos(a) * r, CZ + Math.sin(a) * r, 0.75 + rand() * 0.25, 3); }
    for (let i = 0; i < 16; i++) { const a = (i + rand() * 0.6) / 16 * Math.PI * 2, r = 196 + rand() * 26, x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r; if (clear(x, z)) bank(x, z, 1 + rand() * 0.3, 3); }
    for (let i = 0; i < 12; i++) { const a = rand() * Math.PI * 2, r = 280 + rand() * 90, x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r; if (clear(x, z)) bank(x, z, 1.3 + rand() * 0.5, 2); }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3));
    geometry.setAttribute('color', new Float32Attribute(new Float32Array(col), 3));
    const material = new Basic({ vertexColors: true, fog: false }); material.side = 2; // both sides: the shapes are built without caring about winding
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Far scenery'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
    game.ue.add(mesh);
    let lights = null;
    if (lpos.length && !window.skyGuidedScene && params.get('farLights') !== '0') { // the guided course is always full dawn: no lights there
      const lg = new BufferGeometry();
      lg.setAttribute('position', new Float32Attribute(new Float32Array(lpos), 3));
      lg.setAttribute('color', new Float32Attribute(new Float32Array(lcol), 4));
      const lm = new Basic({ vertexColors: true, transparent: true, depthWrite: false, fog: false }); lm.side = 2; lm.opacity = 0;
      lights = new Mesh(lg, lm);
      lights.name = 'Far lights'; lights.frustumCulled = false; lights.castShadow = lights.receiveShadow = false; lights.matrixAutoUpdate = false; lights.renderOrder = 1;
      lights.visible = false; // dawn-clock.js shows it while the night lasts
      game.ue.add(lights);
    }
    // The first-play course is a lane 270 m long, not a town around one middle: keep the land centred on the camera
    // (a backdrop without parallax), so rule 1 - nothing but cloud within GAP metres - holds along the whole lane.
    if (window.skyGuidedScene) mesh.onBeforeRender = (renderer, scene, camera) => { mesh.matrix.makeTranslation(camera.position.x - CX, 0, camera.position.z - CZ); mesh.matrixWorld.copy(mesh.matrix); };

    // The old floating domes and minarets (enhancements.js) hang in mid-air with nothing under them: hide them.
    let hidden = 0;
    game.ue.traverse(o => {
      if (!o.isMesh || o === mesh || !o.geometry || o.name === 'Far skyline') return;
      const hex = o.material?.color?.getHex?.(); if (hex !== 0xd9bf94 && hex !== 0xc9a46a) return;
      o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
      if (Math.hypot(c.x - CX, c.z - CZ) > 110 && o.geometry.boundingSphere.radius < 60) { o.visible = false; hidden++; }
    });
    window.skyFarScenery = { mesh, lights, lightCount: lpos.length / 9 / 10, triangles: pos.length / 9, villages: villageAt.length, houses, trees, ridges: ridges.length, hidden, gap: GAP, cloudY: CLOUD_Y, far: FAR, peak: [peakX, PEAK_Y, peakZ] };
    document.body.dataset.skyFarScenery = 'on';
    window.skyDawnClock?.refresh?.(); // if the clock started first, let it tint the land and set the lights now
  }

  function buildWorld(game, mood) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom, made = window.skyWorld.far(game, mood, { CX, CZ, CLOUD_Y, FAR, noise, hash, step });
    const put = (name, positions, colours, size, options) => {
      const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32Attribute(new Float32Array(positions), 3)); geometry.setAttribute('color', new Float32Attribute(new Float32Array(colours), size));
      const material = new Basic({ vertexColors: true, fog: false, ...options }); material.side = 2;
      const mesh = new Mesh(geometry, material); mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; game.ue.add(mesh); return mesh;
    };
    const mesh = put('Far scenery', made.pos, made.col, 3, {});
    let lights = null; if (made.lpos.length && params.get('farLights') !== '0') { lights = put('Far lights', made.lpos, made.lcol, 4, { transparent: true, depthWrite: false }); lights.material.forceSinglePass = true; lights.material.opacity = 0; lights.renderOrder = 1; lights.visible = false; }
    let hidden = 0; // 宙に浮いた古い丸屋根（enhancements.js）は、どの案でも隠す
    game.ue.traverse(o => { if (!o.isMesh || o === mesh || !o.geometry) return; const hex = o.material?.color?.getHex?.(); if (hex !== 0xd9bf94 && hex !== 0xc9a46a) return;
      o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld); if (Math.hypot(c.x - CX, c.z - CZ) > 110 && o.geometry.boundingSphere.radius < 60) { o.visible = false; hidden++; } });
    window.skyFarScenery = { mesh, lights, lightCount: made.lpos.length / 9, triangles: made.pos.length / 9, hidden, gap: GAP, cloudY: CLOUD_Y, far: FAR, world: window.skyWorld.id };
    document.body.dataset.skyFarScenery = 'on'; window.skyDawnClock?.refresh?.();
  }

  // far-lands.js（12/24）の遠景：色を頂点ごとに 2 つ（夜・朝）持ち、夜明けで混ぜる 1 メッシュ。月と風車の羽根は別の小さなメッシュ
  function buildLands(game, mood, lands = window.skyFarLands, parent = game.ue) {
    const began = performance.now();
    const { BufferGeometry, Float32Attribute, Mesh, Basic, Sprite, SpriteMaterial, CanvasTexture } = game.Geom, made = lands(game, mood, { CX, CZ, CLOUD_Y, FAR, noise, hash, step });
    const attr = (list, n) => new Float32Attribute(new Float32Array(list), n), uDay = { value: 1 }, uTime = { value: 0 }, ease = (a, b, x) => step(a, b, x);
    const dawnOf = () => { const p = window.skyDawnClock ? Math.max(0, window.skyDawnClock.progress()) : 1; return { p, day: p >= 1 ? 1 : .45 * p * p * p + .55 * ease(.44, .86, p) }; };
    const shaded = (key, vertex = '') => { const material = new Basic({ vertexColors: true, fog: false }); material.side = 2; material.onBeforeCompile = shader => { shader.uniforms.uDay = uDay; shader.uniforms.uTime = uTime;
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec3 aNight; varying vec3 vNight; uniform float uTime;' + (vertex ? ' attribute vec4 aHub; attribute vec2 aTurn;' : '') + '\nvoid main() {\nvNight = aNight;').replace('#include <begin_vertex>', vertex || '#include <begin_vertex>');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec3 vNight; uniform float uDay;\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vNight, vColor.rgb, uDay);'); }; material.customProgramCacheKey = () => key; return material; };
    const put = (name, geometry, material) => { const mesh = new Mesh(geometry, material); mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; parent.add(mesh); return mesh; };
    const geometry = new BufferGeometry(); geometry.setAttribute('position', attr(made.pos, 3)); geometry.setAttribute('color', attr(made.col, 3)); geometry.setAttribute('aNight', attr(made.night, 3));
    const mesh = put('Far scenery', geometry, shaded('sky-far-lands-v1')); mesh.renderOrder = 1; // 町を描いた後に描く：町に隠れた画素は計算しない（雲海はさらに後）
    let moon = null;
    const tick = () => { const { p, day } = dawnOf(); uDay.value = day; uTime.value = performance.now() / 1000 % 10000; if (moon) moon.visible = !!window.skyDawnClock && p < .7; }; mesh.onBeforeRender = tick;
    // 夜の灯り
    let lights = null; if (made.lpos.length && params.get('farLights') !== '0') { const lg = new BufferGeometry(); lg.setAttribute('position', attr(made.lpos, 3)); lg.setAttribute('color', attr(made.lcol, 4)); const lm = new Basic({ vertexColors: true, transparent: true, depthWrite: false, fog: false }); lm.side = 2; lm.forceSinglePass = true; lm.opacity = 0; lights = put('Far lights', lg, lm); lights.renderOrder = 1; lights.visible = false; }
    // 風車の羽根：頂点シェーダーで回す
    if (made.mills.length) { const P = [], H = [], T = [], DC = [], NC = [], lin = hex => { const c = new Basic({ color: hex }).color; return [c.r, c.g, c.b]; }, spar = lin(0x6a4f4c), sail = lin(0xf2e4d6), spN = lin(0x1c2248), saN = lin(0x4a5890);
      for (const m of made.mills) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), q = (u, v, z) => [u * c - v * s, u * s + v * c, z]; for (const [w0, w1, r0, r1, z, dc, nc] of [[-.22, .22, 0, m.len, 0, spar, spN], [.22, 2.5, m.len * .2, m.len * .97, .1, sail, saN]]) for (const p of [q(w0, r0, z), q(w1, r0, z), q(w1, r1, z), q(w0, r0, z), q(w1, r1, z), q(w0, r1, z)]) { P.push(...p); H.push(...m.at, m.az); T.push(m.speed, m.turn); DC.push(...dc); NC.push(...nc); } }
      const g = new BufferGeometry(); g.setAttribute('position', attr(P, 3)); g.setAttribute('color', attr(DC, 3)); g.setAttribute('aNight', attr(NC, 3)); g.setAttribute('aHub', attr(H, 4)); g.setAttribute('aTurn', attr(T, 2));
const blades = put('Far mills', g, shaded('sky-far-mills-v1', 'float ma = uTime * aTurn.x + aTurn.y; vec2 mq = vec2(position.x * cos(ma) - position.y * sin(ma), position.x * sin(ma) + position.y * cos(ma)); vec3 transformed = aHub.xyz + vec3(-sin(aHub.w), 0., cos(aHub.w)) * mq.x + vec3(0., 1., 0.) * mq.y - vec3(cos(aHub.w), 0., sin(aHub.w)) * position.z;')); blades.renderOrder = 1; blades.onBeforeRender = tick; }
    // 画質：0.75 倍・0.5 倍では雲の目と入道雲を出さない
    const uFine = { value: 0 }, uMap = { value: null }; let clouds = null, painted = false;
    const quality = () => { const low = ['performance', 'minimum'].includes(document.body.dataset.skyRenderQuality); uFine.value = painted && !low ? 1 : 0; if (clouds) clouds.visible = !low; };
    document.addEventListener('sky-render-quality-change', quality);
    { // 雲海：絵ができるまでと、軽い画質（0.75 倍・0.5 倍）では、頂点の色だけで描く
      const g = new BufferGeometry(); g.setAttribute('position', attr(made.sea.pos, 3)); g.setAttribute('color', attr(made.sea.day, 3)); g.setAttribute('aNight', attr(made.sea.night, 3)); g.setIndex(made.sea.index);
      const LEAF = !!made.sea.leaves; // town-climb.js の樹海：流れる雲の目ではなく、動かない樹冠の目
      const material = new Basic({ vertexColors: true, fog: false }), blank = new CanvasTexture(Object.assign(document.createElement('canvas'), { width: 1, height: 1 })); uMap.value = blank; material.side = 2;
      material.onBeforeCompile = shader => { Object.assign(shader.uniforms, { uDay, uTime, uPuff: uMap, uFine });
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec3 aNight; varying vec3 vNight; varying vec2 vSea; varying float vDown;\nvoid main() {\nvNight = aNight; vSea = position.xz; vDown = normalize(cameraPosition - position).y;');
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec3 vNight; varying vec2 vSea; varying float vDown; uniform float uDay, uTime, uFine; uniform sampler2D uPuff;\nvoid main() {').replace('#include <color_fragment>', `
          vec3 base = mix(vNight, vColor.rgb, uDay); diffuseColor.rgb = base;
          if (uFine > .5) {
            vec2 s1 = vSea / ${LEAF ? '58.' : '132. + uTime * vec2(.0042, .0016)'}, s2 = vec2(vSea.x * .83 - vSea.y * .56, vSea.x * .56 + vSea.y * .83) / ${LEAF ? '27.' : '61. + uTime * vec2(.0060, .0010)'};
            vec3 a = texture2D(uPuff, s1).rgb, b = texture2D(uPuff, s2).rgb; float sun = a.r * .66 + b.r * .34, moon = a.g * .66 + b.g * .34, k = (mix(moon, sun, uDay) - .5) * mix(.30, 1., smoothstep(.05, .42, vDown)); // 浅い角度では目が筋に見えるので弱める
            float near = 1. - smoothstep(330., 520., length(vSea - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)})));
            diffuseColor.rgb = base * (1. + k * near * mix(${LEAF ? '2.1, 1.7' : '1.25, .80'}, uDay)) + mix(vec3(${LEAF ? '.004, .022, .010), vec3(.05, .060, .010' : '.030, .040, .085), vec3(.16, .085, .045'}), uDay) * max(k, 0.) * near;
          }`); };
      material.customProgramCacheKey = () => 'sky-far-sea-v1' + (LEAF ? '-leaves' : ''); const seaMesh = put('Sea of clouds', g, material); seaMesh.renderOrder = 2; made.seaMesh = seaMesh; }
    // 月：夜の間だけ、朝日と反対の空に。夜明けに向けて沈みながら薄れる
    if (params.get('clock') !== '0' && params.get('moon') !== '0') { const S = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = S; const x = canvas.getContext('2d'), halo = x.createRadialGradient(S / 2, S / 2, S * .16, S / 2, S / 2, S / 2); halo.addColorStop(0, 'rgba(150,175,255,.42)'); halo.addColorStop(.35, 'rgba(120,145,235,.14)'); halo.addColorStop(1, 'rgba(100,125,220,0)'); x.fillStyle = halo; x.fillRect(0, 0, S, S);
      const R = S * .2, disc = x.createRadialGradient(S * .47, S * .46, R * .1, S / 2, S / 2, R); disc.addColorStop(0, '#f4f6ff'); disc.addColorStop(.8, '#dfe6ff'); disc.addColorStop(1, '#b9c6f4'); x.fillStyle = disc; x.beginPath(); x.arc(S / 2, S / 2, R, 0, 7); x.fill(); x.save(); x.clip(); x.fillStyle = 'rgba(112,130,196,.42)'; for (const [u, v, r] of [[-.35, -.3, .3], [.1, -.42, .2], [-.12, .08, .26], [.38, .2, .24], [-.45, .3, .16], [.2, .52, .18], [.5, -.25, .13]]) { x.beginPath(); x.arc(S / 2 + u * R, S / 2 + v * R, r * R, 0, 7); x.fill(); } x.restore();
      const sm = new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false, fog: false }); moon = new Sprite(sm); moon.name = 'Moon'; moon.scale.set(210, 210, 1); moon.frustumCulled = false; moon.renderOrder = 1; const az = made.moonAz + .03;
      moon.onBeforeRender = (r, s, cam) => { const { p } = dawnOf(), el = (17 - 13 * Math.min(1, p / .62)) * Math.PI / 180; moon.position.set(cam.position.x + Math.cos(az) * Math.cos(el) * 470, cam.position.y + Math.sin(el) * 470, cam.position.z + Math.sin(az) * Math.cos(el) * 470); moon.updateMatrixWorld(); sm.opacity = window.skyDawnClock ? 1 - ease(.46, .7, p) : 0; };
      parent.add(moon); }
    // 絵は 2 回に分けて作る（続けて計算して読み込みの画面を止めない）
    if (params.get('farClouds') !== '0') setTimeout(() => {
    // 雲の目：丸い盛り上がりを重ねた、継ぎ目の無い高さの絵（256×256）。雲海の細かい凹凸と、入道雲の輪郭の両方に使う（画像ファイルなし）
    const NS = 256, cells = (f, k) => Array.from({ length: f * f }, (_, i) => [hash(i % f + k, (i / f | 0) + k * 3), hash((i / f | 0) - k * 5, i % f + k), .62 + .38 * hash(i, k)]), puffs = new Float32Array(NS * NS); let top = 0;
    for (const [f, amp, k] of [[5, 1, 11], [11, .5, 23], [23, .24, 37]]) { const C = cells(f, k); for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { const u = x / NS * f, v = y / NS * f, gx = u | 0, gy = v | 0; let best = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const c = C[((gy + b + f) % f) * f + (gx + a + f) % f], dx = gx + a + c[0] - u, dy = gy + b + c[1] - v, q = 1 - (dx * dx + dy * dy) / (c[2] * c[2] * 1.15); if (q > best) best = q; } puffs[y * NS + x] += Math.sqrt(best) * amp; } }
    for (const v of puffs) top = Math.max(top, v); const puff = (x, y) => puffs[((y | 0) & 255) * NS + ((x | 0) & 255)] / top, soft = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b; return (puff(a & 255, b & 255) * (1 - u) + puff((a + 1) & 255, b & 255) * u) * (1 - v) + (puff(a & 255, (b + 1) & 255) * (1 - u) + puff((a + 1) & 255, (b + 1) & 255) * u) * v; };
      { const canvas = document.createElement('canvas'); canvas.width = canvas.height = NS; const x = canvas.getContext('2d'), img = x.createImageData(NS, NS), sx = Math.cos(made.sunAz), sz = Math.sin(made.sunAz);
      for (let v = 0; v < NS; v++) for (let u = 0; u < NS; u++) { const h = puff(u, v), gx = (puff(u + 2, v) - puff(u - 2, v)) * 5, gz = (puff(u, v + 2) - puff(u, v - 2)) * 5, slope = -(gx * sx + gz * sz), i = (v * NS + u) * 4, c = k => Math.round(255 * Math.min(1, Math.max(0, k))); img.data[i] = c(.5 + slope * .42 + (h - .55) * .7); img.data[i + 1] = c(.5 - slope * .42 + (h - .55) * .7); img.data[i + 2] = c(h); img.data[i + 3] = 255; } // R＝朝日の側から・G＝月の側から当てた明るさ
      x.putImageData(img, 0, 0); const map = new CanvasTexture(canvas); map.wrapS = map.wrapT = 1000; map.anisotropy = 1; map.flipY = false; uMap.value = map; painted = true; quality(); }
      setTimeout(() => {
    // 入道雲と、山や岩にかかる霧の帯：雲の目から描いた明るさの絵を、夜と朝の色で塗る。1 メッシュの板
    if (made.cloudsAt?.length && params.get('farClouds') !== '0') { const W = 512, Hc = 256, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = Hc; const x = canvas.getContext('2d'), img = x.createImageData(W, Hc);
      const BODY = [[[118, 80, 58], [62, 102, 42], [182, 98, 46], [138, 52, 36], [218, 114, 27], [28, 114, 24], [92, 60, 34]], [[90, 98, 48], [156, 80, 58], [208, 100, 38], [44, 110, 32], [172, 50, 34], [234, 116, 19], [120, 66, 30]]]; // 円の重なり [横, 縦（下が 128）, 半径]
      const thick = (k, u, v) => { let t = 0; for (const [cx, cy, r] of BODY[k]) { const q = 1 - Math.hypot(u - cx, v - cy) / r; t = Math.max(t, q); } return t; }, field = (k, u, v) => { const t = thick(k, u, v); return t <= 0 ? -1 : t * 1.05 - .10 + (.95 * (soft(u * 1.15 + k * 90, v * 1.15) - .60) + .42 * (soft(u * 2.9, v * 2.9 + k * 50) - .55)) * Math.min(1, .25 + t * 2.2); };
      const set = (px, py, lum, alpha) => { const i = (py * W + px) * 4, c = q => Math.round(255 * Math.min(1, Math.max(0, q))); img.data[i] = img.data[i + 1] = img.data[i + 2] = c(lum); img.data[i + 3] = c(alpha); };
      for (let k = 0; k < 2; k++) { const F = new Float32Array(256 * 128), F_ = (u, v) => F[Math.min(127, Math.max(0, v)) * 256 + Math.min(255, Math.max(0, u))]; for (let v = 0; v < 128; v++) for (let u = 0; u < 256; u++) F[v * 256 + u] = field(k, u, v);
        for (let v = 0; v < 128; v++) for (let u = 0; u < 256; u++) { const f = F[v * 256 + u]; if (f <= 0) continue; const dx = F_(u + 2, v) - F_(u - 2, v), dy = F_(u, v + 2) - F_(u, v - 2), edge = Math.min(1, f / .16), base = Math.min(1, Math.max(0, (124 - v) / 40)), side = Math.min(1, Math.min(u, 255 - u) / 10); set(k * 256 + u, v, .34 + Math.max(-.4, Math.min(.5, dy * 1.7 - dx * .5)) + .46 * (1 - v / 105), edge * edge * (3 - 2 * edge) * base * side); } }
      for (let v = 0; v < 128; v++) for (let u = 0; u < 512; u++) { const a = Math.max(0, 1 - ((u - 256) / 250) ** 2), b = Math.max(0, 1 - ((v - 64) / (18 + 44 * a)) ** 2), n = soft(u * .5, v * 1.3) * .7 + soft(u * 1.3, v * 2.6) * .3; set(u, 128 + v, .62 + .4 * (n - .5), Math.pow(a, 1.2) * b * Math.min(1, Math.max(0, n * 1.9 - .55))); }
      x.putImageData(img, 0, 0);
      const P = [], U = [], A = [], DC = [], NC = [], shade = made.cloudShade; for (const [az, r, y, w, h, kind, speed] of made.cloudsAt) { const uv = kind === 2 ? [0, 0, 1, .5] : [kind * .5, .5, kind * .5 + .5, 1], tone = shade(az, r); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push((u - .5) * w, y + v * h, r); U.push(uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v); A.push(az, speed, 0, 0); DC.push(...tone.day); NC.push(...tone.night); } }
      const g = new BufferGeometry(); g.setAttribute('position', attr(P, 3)); g.setAttribute('uv', attr(U, 2)); g.setAttribute('aHub', attr(A, 4)); g.setAttribute('color', attr(DC, 3)); g.setAttribute('aNight', attr(NC, 3)); // 色＝日なたの色（朝／夜）。陰の色は下の uShade
      const map = new CanvasTexture(canvas), material = new Basic({ map, vertexColors: true, transparent: true, depthWrite: false, fog: false }), shadeDay = { value: made.shade.day }, shadeNight = { value: made.shade.night }; material.side = 2; material.forceSinglePass = true;
      material.onBeforeCompile = shader => { Object.assign(shader.uniforms, { uDay, uTime, uShadeDay: shadeDay, uShadeNight: shadeNight });
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec3 aNight; attribute vec4 aHub; varying vec3 vNight; uniform float uTime;\nvoid main() {\nvNight = aNight;').replace('#include <begin_vertex>', `float ca = aHub.x + uTime * aHub.y; vec3 transformed = vec3(${CX.toFixed(1)} + cos(ca) * position.z - sin(ca) * position.x, position.y, ${CZ.toFixed(1)} + sin(ca) * position.z + cos(ca) * position.x);`);
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec3 vNight; uniform float uDay; uniform vec3 uShadeDay, uShadeNight;\nvoid main() {').replace('#include <map_fragment>', 'vec4 cl = texture2D(map, vMapUv); diffuseColor.a *= cl.a;').replace('#include <color_fragment>', 'float k = smoothstep(.12, .95, cl.g); diffuseColor.rgb = mix(mix(uShadeNight, vNight, k), mix(uShadeDay, vColor.rgb, k), uDay);'); }; material.customProgramCacheKey = () => 'sky-far-clouds-v2';
      clouds = put('Far clouds', g, material); clouds.renderOrder = 1; quality(); }
      info.clouds = clouds; info.ready = true; }, 0);
    }, 0);
    let hidden = 0; // 宙に浮いた古い丸屋根（enhancements.js）は隠す
    game.ue.traverse(o => { if (!o.isMesh || o === mesh || !o.geometry) return; const hex = o.material?.color?.getHex?.(); if (hex !== 0xd9bf94 && hex !== 0xc9a46a) return; o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld); if (Math.hypot(c.x - CX, c.z - CZ) > 110 && o.geometry.boundingSphere.radius < 60) { o.visible = false; hidden++; } });
    const info = window.skyFarScenery = { mesh, lights, moon, lightCount: made.lamps, houses: made.houses, landmarks: made.landmarks, triangles: made.pos.length / 9 + (made.seaMesh ? made.sea.index.length / 3 : 0), sea: made.seaMesh, parts: made.parts, hidden, gap: GAP, cloudY: CLOUD_Y, far: FAR, peak: made.peak, lands: true, fine: uFine, ms: Math.round(performance.now() - began) };
    document.body.dataset.skyFarScenery = 'on'; window.skyDawnClock?.refresh?.();
  }

  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals, mood = window.skyMood;
    // noon / other maps: no scenery. The one exception is the first-play course (guided-dawn.js loads this file there).
    if (window.skyMood === null || (window.SKY_CANYON_MAP && !window.skyGuidedScene && !window.SKY_FAR_SCENERY) || ++tries > 400) return clearInterval(timer); // SKY_FAR_SCENERY: ほかのマップが使うときの合図（お寺）
    if (!game?.ue || !game.Geom || !mood || !document.body.dataset.skyMood) return;  // wait until mood.js has set the light
    clearInterval(timer);
    try { build(game, mood); } catch (error) { console.warn('far scenery skipped', error); }
  }, 100);
})();
