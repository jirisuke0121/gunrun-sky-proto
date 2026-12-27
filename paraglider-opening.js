// Paraglider opening (old town): a plane flies in, drops the player over the middle of the town, and the player steers
// a paraglider down to any spot they like. Jump lets go of the glider and drops fast; no fall damage either way.
//
// Until the player lands, the run has not started: the run clock (z.t, so survival points, weapon-drop timers, respawns)
// and every zombie's thinking are held. Zombies are already standing on the ground while the player is in the air.
// Landing (touching the ground, or any parkour state: ledge, ladder, wall run, hook...) starts the clock and the chase.
//
// Retry skips the plane and starts straight in the glide. The first view of each run from the home screen has the plane.
//
// Core hooks (index.html): br() asks anchor() for the ground spot used to spawn the first zombies (a measured start spot)
// and then calls begin();
// Da() calls beforePlayerStep()/afterPlayerStep() around each physics substep; wv() returns early while holdWorld() is true;
// xp() calls frame() before rendering.
(function (root) {
  // Metres, seconds. Measured against the old town: the playable nav graph spans about x -70..62, z -34..26 and the
  // rooftops are 4-10 m high, so from 46 m at 5.5 m/s the glide lasts about 6-7 s and covers 55-65 m at 9.5 m/s,
  // which reaches every edge from the middle.
  const CONFIG = Object.freeze({
    center: Object.freeze({ x: 0, z: -4 }), dropJitter: 6, dropY: 46,
    planeSeconds: 2.6, planeSpeed: 30, planeLeave: 4,
    glideSpeed: 12.5, glideAccel: 3.2, glideSink: 5.5, glideStartSpeed: 6,
    releaseSink: 2, boundsMargin: -2, fallRescueY: -22,
    // Town footprint: within `footprintReach` m of a walkable node. Gaps inside it (roof trenches, gaps between blocks) can be
    // crossed high up; only below `lowY` does a gap push the player back to ground, so nobody drops into one.
    footprintCell: 2, footprintReach: 6, lowY: 14,
    // Ground lower than this is not a landing (the lowest walkable floor is -3.5 m; under the town there is deep structure).
    groundMinY: -6,
    landInvuln: 1.5, zombieReaction: .4,
  });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---- Pure parts (unit-tested in bench/paraglider-opening.test.cjs) ----

  // Same conditions as the random high-ground start (start-spots.js): off on the canyon, practice, owner replays,
  // `?start=default` and `?start_spot=<id>`; off in automated browsers unless a test opts in with `?paraglider=1`.
  function enabled(env = root) {
    const params = new URLSearchParams(env.location?.search || '');
    // 暁鐘の寺 (temple.html) sets SKY_CANYON_MAP too (it is built from the canyon page) but has its own opening (SKY_PARAGLIDER).
    if ((env.SKY_CANYON_MAP && !env.SKY_PARAGLIDER) || env.skyPracticeMode || env.skyOwnerReplay || params.has('practice')) return false;
    if (params.get('paraglider') === '0' || params.get('start') === 'default' || params.has('start_spot')) return false;
    const automated = env.navigator?.webdriver === true;
    return !automated || params.get('paraglider') === '1';
  }
  // Rectangle of the walkable town (nav nodes), shrunk by the margin. The glide never leaves it.
  function bounds(nodes, margin = CONFIG.boundsMargin) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const n of nodes) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minZ = Math.min(minZ, n.z); maxZ = Math.max(maxZ, n.z); }
    if (!Number.isFinite(minX)) return null;
    return { minX: minX + margin, maxX: maxX - margin, minZ: minZ + margin, maxZ: maxZ - margin };
  }
  // Camera-relative steering. yaw 0 looks toward -z (forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw)).
  function steer(vel, input, yaw, dt, config = CONFIG) {
    let f = input.fwdIn || 0, s = input.strIn || 0;
    const m = Math.hypot(f, s); if (m > 1) { f /= m; s /= m; }
    const tx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * config.glideSpeed;
    const tz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * config.glideSpeed;
    const k = 1 - Math.exp(-config.glideAccel * dt);
    return { x: vel.x + (tx - vel.x) * k, y: -config.glideSink, z: vel.z + (tz - vel.z) * k };
  }
  // Keeps a point inside the rectangle; the velocity component that points out of it is removed.
  function contain(pos, vel, box) {
    if (!box) return false;
    let hit = false;
    if (pos.x < box.minX) { pos.x = box.minX; if (vel.x < 0) vel.x = 0; hit = true; }
    if (pos.x > box.maxX) { pos.x = box.maxX; if (vel.x > 0) vel.x = 0; hit = true; }
    if (pos.z < box.minZ) { pos.z = box.minZ; if (vel.z < 0) vel.z = 0; hit = true; }
    if (pos.z > box.maxZ) { pos.z = box.maxZ; if (vel.z > 0) vel.z = 0; hit = true; }
    return hit;
  }
  // Grid of the town's footprint (cells within `reach` m of a node). test(x, z) -> true over the town or a gap inside it.
  function footprint(nodes, cell = CONFIG.footprintCell, reach = CONFIG.footprintReach) {
    const box = bounds(nodes, -reach - cell); if (!box) return { test: () => false };
    const w = Math.ceil((box.maxX - box.minX) / cell) + 1, h = Math.ceil((box.maxZ - box.minZ) / cell) + 1;
    const grid = new Uint8Array(w * h), r = Math.ceil(reach / cell);
    for (const n of nodes) {
      const cx = Math.round((n.x - box.minX) / cell), cz = Math.round((n.z - box.minZ) / cell);
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x >= w || z >= h || Math.hypot(dx, dz) * cell > reach + cell * .5) continue;
        grid[z * w + x] = 1;
      }
    }
    return { test(x, z) {
      const cx = Math.round((x - box.minX) / cell), cz = Math.round((z - box.minZ) / cell);
      return cx >= 0 && cz >= 0 && cx < w && cz < h && grid[cz * w + cx] === 1;
    } };
  }
  // The plane comes in from `angle` and passes over the drop point after `planeSeconds`.
  function planeAt(drop, angle, t, config = CONFIG) {
    const dx = Math.cos(angle), dz = Math.sin(angle), along = (t - config.planeSeconds) * config.planeSpeed;
    return { x: drop.x + dx * along, y: drop.y, z: drop.z + dz * along, dx, dz };
  }
  const yawFor = (dx, dz) => Math.atan2(-dx, -dz);
  // Harness (2026-11-29): the pilot sits in the harness and holds a riser in each hand, at about ear height and a little
  // ahead and outside the shoulders; the canopy lines come down to the hands and a short riser runs on from each hand
  // to the harness at the hips. Glider-local metres (feet at 0, local -z = travel, +x = the pilot's right). human-view.js
  // poses the arms onto these same points (skyParaglider.grips), so the cloth, the lines and the hands stay together.
  const HARNESS = Object.freeze({ hand: Object.freeze({ x: .36, y: 1.72, z: -.12 }), hip: Object.freeze({ x: .19, y: 1.02, z: .02 }) });
  // Glider heading: the way it travels, or the camera's way when (nearly) still. Same as the canopy's rotation.
  const headingFor = (vel, yaw) => Math.hypot(vel.x, vel.z) > .5 ? Math.atan2(-vel.x, -vel.z) : yaw;
  // World position of a glider-local point for a glider at `pos` turned to `heading` (three.js rotation.y).
  function harnessPoint(pos, heading, local, side) {
    const x = local.x * side, cs = Math.cos(heading), sn = Math.sin(heading);
    return { x: pos.x + x * cs + local.z * sn, y: pos.y + local.y, z: pos.z - x * sn + local.z * cs };
  }
  // Opening crates: where the waiting zombies stand thickest. danger(n) adds up every zombie within `radius`
  // (height counts 1.5x), the best spot gets the strongest weapon. Never on top of a zombie, and spread apart.
  const OPENING = Object.freeze({ radius: 16, minZombie: 4, apart: 14, types: [2, 1, 0] });
  function rankDanger(candidates, zombies, opening = OPENING) {
    const scored = [];
    for (const n of candidates) {
      let danger = 0, closest = Infinity;
      for (const e of zombies) {
        const d = Math.hypot(e.x - n.x, e.z - n.z) + Math.abs(e.y - n.y) * 1.5;
        closest = Math.min(closest, d);
        if (d < opening.radius) danger += 1 - d / opening.radius;
      }
      if (closest < opening.minZombie) continue;
      scored.push({ node: n, danger });
    }
    scored.sort((a, b) => b.danger - a.danger || a.node.id - b.node.id);
    const picks = [];
    for (const s of scored) {
      if (picks.length >= opening.types.length) break;
      if (picks.some(p => Math.hypot(p.node.x - s.node.x, p.node.z - s.node.z) < opening.apart)) continue;
      picks.push({ node: s.node, danger: +s.danger.toFixed(3), type: opening.types[picks.length] });
    }
    return picks;
  }

  const api = { CONFIG, OPENING, HARNESS, enabled, bounds, footprint, steer, contain, planeAt, yawFor, headingFor, harnessPoint, rankDanger };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  // ---- Runtime (browser) ----
  // A map other than the old town can bring its own centre, drop height, margin and anchor spots: root.SKY_PARAGLIDER =
  // { config: { center, dropY, boundsMargin, ... }, spots: { choose(random, previousId) -> { id, x, y, z, yaw } } }.
  const MAP = root.SKY_PARAGLIDER || null, C = MAP?.config ? Object.freeze({ ...CONFIG, ...MAP.config }) : CONFIG;
  let pick = null, supplied = false;
  // A pass of the plane over a point: from the sun's side, overhead after (-d0 / 34) s. With a low engine hum (synthesized,
  // no file) so it is noticed without looking up.
  function pass(x, y, z, d0, h, life, hold) {
    const sun = root.skySunDir || { x: 0, z: 1 }, l = Math.hypot(sun.x, sun.z) || 1;
    pick = { t: 0, x, y, z, fx: -sun.x / l, fz: -sun.z / l, d0, h, life, hold };
    hum(-d0 / 34);
    return true;
  }
  function hum(peak) {
    const ut = sky()?.Ut, ctx = ut?.ctx; if (!ctx || !ut.master || new URLSearchParams(root.location?.search || '').get('planeHum') === '0') return;
    try {
      const t0 = ctx.currentTime, end = t0 + peak + 2.2, out = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420; out.connect(ut.master); lp.connect(out);
      out.gain.setValueAtTime(1e-4, t0); out.gain.exponentialRampToValueAtTime(.09, t0 + peak); out.gain.exponentialRampToValueAtTime(1e-4, end);
      for (const [f, type] of [[88, 'sawtooth'], [91.5, 'sawtooth'], [44, 'triangle']]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f * 1.06, t0); o.frequency.linearRampToValueAtTime(f * .94, end); // a slight drop as it passes
        o.connect(lp); o.start(t0); o.stop(end + .05);
      }
    } catch { /* sound is optional */ }
  }
  let phase = 'off', planeT = 0, angle = 0, drop = null, box = null, anchor = null, built = null, leaveT = 0, canopyFold = 0;
  let notice = '', stats = null, armed = false, over = null, overVoid = false, probeT = 0, inside = false, town = null, landable = null, settle = null, airT = 0;
  const sky = () => root.__skyInternals, game = () => root.__game;

  function graph() { return game()?.NAV || null; }
  function anchorPoint() {
    if (!enabled()) return null;
    const nav = graph(); if (!nav?.nodes?.length) return null;
    box = box || bounds(nav.nodes, C.boundsMargin); town = town || footprint(nav.nodes, C.footprintCell, C.footprintReach);
    // Spots the player can come straight down on: a solid top within 0.3 m of the node, found by a ray from 3 m above
    // (ropes, bars and other thin parts have nodes but nothing a falling body would stop on).
    if (!landable) {
      const s = sky();
      landable = nav.nodes.filter(n => { const hit = s.raycast(n.x, n.y + 3, n.z, 0, -1, 0, 3.5); return hit && Math.abs(n.y + 3 - hit.t - n.y) < .3; });
    }
    // The run is set up from one of the measured high-ground start spots (start-spots.js), as before: the first zombies are
    // placed from it and the crate candidates are found from it. Then the player is lifted into the plane. So the waiting
    // zombies (and the dangerous spots) change from run to run, and every spot is one whose zombie arrival was measured.
    const spots = MAP?.spots || root.skyStartSpots; if (!spots?.choose) return null;
    const spot = spots.choose(Math.random, anchor?.id || null);
    anchor = { id: spot.id, x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw }; armed = true;
    return { x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw };
  }
  // The follow camera is pulled back while riding the plane, so the plane shows three-quarters on instead of the underside
  // of its tail. dash-boost.js sets the chase distance every frame (skyDash.frame, just before the camera is placed), so
  // the override is applied right after it, and eases back to the normal chase over about 0.4 s after the jump.
  const RIDE_CAMERA = Object.freeze({ distance: 9.5, height: 1.3, shoulder: .2 });
  let rideView = 0, dashPatched = false;
  function patchDashCamera() {
    const dash = root.skyDash; if (dashPatched || !dash?.frame || !dash.camera) return;
    dashPatched = true;
    const original = dash.frame.bind(dash);
    dash.frame = (...args) => {
      const out = original(...args);
      if (rideView > 0) for (const key of ['distance', 'height', 'shoulder']) dash.camera[key] += (RIDE_CAMERA[key] - dash.camera[key]) * rideView;
      return out;
    };
  }
  function build() {
    patchDashCamera();
    if (built) return built;
    const s = sky(); if (!s?.Geom || !s.ue) return null;
    const T = s.Geom;
    // Plane: a high-wing twin-turboprop transport with an open rear ramp (the player stands at its end, local z +8.6,
    // y -2.8). Local -z is the nose. Built from a few primitives (no model file); slate/stone greys and the canopy's slate
    // blue for the stripe, red/green wing-tip lights (no yellow/orange: those are marker colours).
    const plane = new T.Group(); plane.name = 'Opening plane';
    const skin = new T.Standard({ color: 0xb4bdc5, roughness: .5, metalness: .1 });
    const belly = new T.Standard({ color: 0x8c96a0, roughness: .6, metalness: .08 });
    const trim = new T.Standard({ color: 0x5f7f9c, roughness: .5, metalness: .2 });
    const glass = new T.Standard({ color: 0x1b2833, roughness: .15, metalness: .6 });
    const metal = new T.Standard({ color: 0x3a434c, roughness: .4, metalness: .7 });
    const inner = new T.Standard({ color: 0x2a3036, roughness: .9 });
    const add = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, parent = plane) => {
      const mesh = new T.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
      mesh.scale.set(sx, sy, sz); parent.add(mesh); return mesh;
    };
    const R = 1.35, half = Math.PI / 2;
    // Fuselage: round tube, rounded nose, tapering tail cone swept up, darker belly and a slate-blue cheat line.
    add(new T.Cylinder(R, R, 10.5, 18), skin, 0, 0, 0, half);
    add(new T.Box(2.1, .5, 10.4), belly, 0, -1.08, 0);
    add(new T.Sphere(R, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin, 0, 0, -5.25, -half, 0, 0, 1, 1.55, 1);
    add(new T.Cylinder(.42, R, 5.4, 18), skin, 0, .55, 7.85, half + .2); // narrows toward the tail
    for (const side of [-1, 1]) add(new T.Box(.04, .16, 10), trim, side * (R - .01), .18, -.2);
    // Cockpit glass (wrap-around strip) and a row of cabin windows each side.
    add(new T.Box(2.05, .42, .9), glass, 0, .72, -6.05, -.55);
    for (const side of [-1, 1]) {
      add(new T.Box(.06, .38, .75), glass, side * 1.05, .64, -5.55, 0, side * .5);
      for (let i = 0; i < 6; i++) add(new T.Box(.05, .32, .34), glass, side * (R - .005), .5, -3.4 + i * 1.25);
    }
    // Open rear ramp, hinged under the tail, its dark inside showing.
    add(new T.Box(2.2, .14, 3.9), belly, 0, -1.92, 7.05, .38);
    add(new T.Box(2.3, 2.1, .1), inner, 0, -.25, 5.18);
    // High wing with tips, two engines (nacelle, spinner, spinning three-blade props), red/green lights.
    const wing = new T.Box(24, .3, 3.1);
    add(wing, skin, 0, 1.38, -1.1); add(new T.Box(24.1, .12, .5), belly, 0, 1.22, .3);
    add(new T.Box(3.4, 1.05, 2.6), skin, 0, 1.0, -1.1);
    const props = [];
    for (const side of [-1, 1]) {
      add(new T.Cylinder(.55, .45, 4.2, 14), belly, side * 4.6, .95, -1.9, half);
      add(new T.Sphere(.32, 12, 8), metal, side * 4.6, .95, -4.15, 0, 0, 0, 1, 1, 1.5);
      const hub = new T.Group(); hub.position.set(side * 4.6, .95, -4.1); plane.add(hub);
      for (let k = 0; k < 3; k++) add(new T.Box(.16, 1.75, .05), metal, 0, 0, 0, 0, 0, k * Math.PI * 2 / 3, 1, 1, 1, hub)
        .geometry.translate(0, .87, 0);
      props.push(hub);
      const light = add(new T.Sphere(.16, 8, 6), new T.Basic({ color: side < 0 ? 0xff3b3b : 0x3bff7a }), side * 12.05, 1.38, -1.1);
      light.userData.navLight = true;
    }
    // T-tail: swept fin with a slate-blue cap, stabiliser on top.
    add(new T.Box(.24, 3.4, 2.6), skin, 0, 2.6, 9.0, -.32);
    add(new T.Box(.26, .5, 2.4), trim, 0, 4.05, 9.55, -.32);
    add(new T.Box(7.4, .2, 1.7), skin, 0, 4.3, 9.95);
    plane.userData.props = props;
    plane.scale.setScalar(1);
    plane.visible = false; s.ue.add(plane);
    // Canopy: an arc of cloth cells above the player, with four lines down to the harness.
    const glider = new T.Group(); glider.name = 'Paraglider';
    const cloth = new T.Standard({ color: 0x5f7f9c, roughness: .85 }), stripe = new T.Standard({ color: 0xdfe6ec, roughness: .85 });
    // High and a little ahead, so the follow camera (about 3 m behind, 1-2 m above the head) stays under the cloth:
    // the lines lead up from the shoulders and the canopy shows when the player looks up.
    const cells = 7, span = 1.1 * Math.PI / 2, radius = 5, top = 6.6, ahead = -1.2;
    for (let i = 0; i < cells; i++) {
      const a = -span / 2 + span * (i + .5) / cells, mesh = new T.Mesh(new T.Box(1.5, .18, 1.8), i === 3 ? stripe : cloth);
      mesh.position.set(Math.sin(a) * radius, Math.cos(a) * radius - radius + top, ahead); mesh.rotation.z = -a; glider.add(mesh);
    }
    const line = new T.Basic({ color: 0x2b3238 }), webbing = new T.Basic({ color: 0x343b42 });
    // A thin cylinder from a to b (length along local +z after the rotateX, then lookAt; the group is still unrotated here).
    const strand = (a, b, radius, material) => {
      const shape = new T.Cylinder(radius, radius, 1, 4, 1, true); shape.translate(0, .5, 0); shape.rotateX(Math.PI / 2);
      const mesh = new T.Mesh(shape, material), len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      mesh.position.set(a.x, a.y, a.z); mesh.scale.set(1, 1, len); mesh.lookAt(b.x, b.y, b.z); glider.add(mesh); return mesh;
    };
    const edge = span / 2 * .82, edgeX = Math.sin(edge) * radius, edgeY = Math.cos(edge) * radius - radius + top - .1;
    const mid = span / 2 * .4, midX = Math.sin(mid) * radius, midY = Math.cos(mid) * radius - radius + top - .1;
    for (const side of [-1, 1]) {
      const hand = { x: side * HARNESS.hand.x, y: HARNESS.hand.y, z: HARNESS.hand.z }, hip = { x: side * HARNESS.hip.x, y: HARNESS.hip.y, z: HARNESS.hip.z };
      // Lines from the cloth (outer and inner cells, front and back) gather at the hand; the riser goes on to the harness.
      for (const [x, y] of [[edgeX, edgeY], [midX, midY]]) for (const z of [ahead - .6, ahead + .6]) strand(hand, { x: side * x, y, z }, .012, line);
      strand(hip, hand, .028, webbing);
    }
    // Harness seat board behind the hips (the pilot sits in it).
    const seat = new T.Mesh(new T.Box(.42, .08, .4), webbing); seat.position.set(0, .86, .14); glider.add(seat);
    glider.visible = false; s.ue.add(glider);
    // Landing mark: a pale ring straight below the player.
    const mark = new T.Mesh(new T.Torus(1.1, .07, 4, 28), new T.Basic({ color: 0xe8f1f7, transparent: true, opacity: .75, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2; mark.visible = false; s.ue.add(mark);
    built = { plane, glider, mark };
    return built;
  }
  function say(text) { notice = text; sky()?.rn?.(text); }
  // The jump button / Space does one thing during the opening: jump off (the plane, then the glider).
  function controlsText(where) {
    const touch = root.matchMedia?.('(pointer: coarse)')?.matches;
    if (where === 'plane') return touch ? '「飛び降りる」でいつでも降下 · 待てば中央で降下' : 'スペースで飛び降りる · 待てば中央で降下';
    return touch ? 'スティックで移動 · 「飛び降りる」で急降下' : 'WASDで移動 · スペースで飛び降りる';
  }
  // Touch jump button label: 「飛び降りる」 while on the plane or under the glider, back to its own label after landing.
  // The original label is read once (already translated if the page is not Japanese); i18n.js translates the new text.
  const JUMP_OFF = '飛び降りる';
  let jumpLabel = null;
  function jumpButtonLabel(off) {
    const button = root.document?.getElementById?.('tJump'); if (!button) return;
    if (jumpLabel === null && !button.dataset.paraglider) jumpLabel = button.textContent;
    if (off) { button.dataset.paraglider = '1'; if (button.dataset.paragliderText !== 'off') { button.textContent = JUMP_OFF; button.dataset.paragliderText = 'off'; } }
    else if (button.dataset.paraglider) { delete button.dataset.paraglider; delete button.dataset.paragliderText; if (jumpLabel !== null) button.textContent = jumpLabel; }
  }
  function placeOnPlane() {
    const s = sky(), c = s.c, p = planeAt(drop, angle, planeT);
    // Standing at the open rear ramp: behind and below the tail, so the follow camera shows the plane ahead and the town below.
    c.pos.set(p.x - p.dx * 8.6, p.y - 1.4, p.z - p.dz * 8.6);
    c.vel.set(p.dx * C.planeSpeed, 0, p.dz * C.planeSpeed);
    c.onGround = false; c.state = 'normal'; c.airT = 0; c.jumpBuf = 0;
  }
  function startGlide() {
    const c = sky().c;
    phase = 'glide';
    const dx = Math.cos(angle), dz = Math.sin(angle);
    c.vel.set(dx * C.glideStartSpeed, -C.glideSink, dz * C.glideStartSpeed);
    c.onGround = false; c.state = 'normal'; c.airT = 0; c.jumpBuf = 0;
    canopyFold = 0; leaveT = 0; over = null; overVoid = false; probeT = 0; inside = false; settle = null; airT = 0;
    // Look down at the town (the plane's view looked ahead).
    c.pitch = Math.min(c.pitch, -.72);
    say(controlsText('glide'));
  }
  // retry: true when the run is a retry (not started from the home screen), which skips the plane.
  function begin(retry = false) {
    phase = 'off'; leaveT = 0; notice = ''; jumpButtonLabel(false); pick = null; supplied = false;
    // Only a run that br() set up from anchor() (not an explicit start such as a mission or a test position).
    const ready = armed; armed = false;
    if (!ready || !enabled() || !anchor || !build()) { stats = null; publish(); return false; }
    const s = sky(), c = s.c;
    // The plane flies toward the castle (the sun's side, where the far lights are), give or take 35 degrees, so the ride
    // shows what the night watch keeps safe. Still exactly one Math.random() call (the game's random order is unchanged).
    const sunDir = root.skySunDir, toSun = sunDir ? Math.atan2(sunDir.z, sunDir.x) : null;
    angle = toSun === null ? Math.random() * Math.PI * 2 : toSun + (Math.random() - .5) * 1.2;
    const j = () => (Math.random() * 2 - 1) * C.dropJitter;
    drop = { x: C.center.x + j(), y: C.dropY, z: C.center.z + j() };
    const first = root.skyFirstNight?.spot;   // 12/28 ?firstNight=1 (first-night.js): the very first run lands on a fixed roof
    if (first) drop = { x: first.x, y: root.skyFirstNight.CFG.dropY, z: first.z };
    stats = { retry: !!retry, anchor: anchor.id, angle: +angle.toFixed(3), drop: [+drop.x.toFixed(2), drop.y, +drop.z.toFixed(2)], released: null, landed: null, rescued: false };
    // Opening crates are placed from the waiting zombies, before the player leaves the ground anchor.
    stats.crates = root.skyWeaponDrops?.seedOpening?.(s.Jt.filter(e => !e.dead).map(e => ({ x: e.pos.x, y: e.pos.y, z: e.pos.z }))) || [];
    // On the plane the first view is from behind and to one side (about 35 degrees), so the plane shows three-quarters on.
    c.yaw = yawFor(Math.cos(angle), Math.sin(angle)) + (retry ? 0 : .6); c.pitch = retry ? -.42 : -.12;
    // No damage can happen before landing, so no invulnerability blink in the air; landing gives the usual 1.5 s.
    c.invuln = s.ceRef() - 1;
    rideView = retry ? 0 : 1;
    if (retry) { planeT = C.planeSeconds; c.pos.set(drop.x, drop.y, drop.z); startGlide(); }
    else { phase = 'plane'; planeT = 0; placeOnPlane(); say(controlsText('plane')); }
    jumpButtonLabel(true);
    publish();
    return true;
  }
  const flying = () => phase === 'plane' || phase === 'glide' || phase === 'fall';
  // Before one physics substep. true = skip the player step (riding the plane).
  function beforePlayerStep(dt) {
    if (!flying()) return false;
    const s = sky(), c = s.c;
    if (phase === 'plane') {
      // Jump off the ramp at any moment (from wherever the plane is), or be dropped over the middle when it gets there.
      if (c.jumpBuf > 0) { stats.jumpedOff = +planeT.toFixed(2); startGlide(); s.Tt?.jump?.(); return false; }
      planeT += dt;
      if (planeT >= C.planeSeconds) { c.pos.set(drop.x, drop.y, drop.z); startGlide(); return false; }
      placeOnPlane(); return true;
    }
    if (phase === 'glide' && c.jumpBuf > 0) {
      // Let go: keep the horizontal speed, gravity takes over in the player step.
      c.jumpBuf = 0; phase = 'fall'; c.vel.y = Math.min(c.vel.y, -C.releaseSink);
      stats.released = [+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2)];
      s.Tt?.jump?.();
    }
    return false;
  }
  function input() {
    const s = sky(), k = s.keys || {}, t = s.inputState || {};
    let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), st = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const m = t.on ? Math.hypot(t.x, t.y) : 0;
    if (m > .18) { f = clamp(f - t.y / m * Math.min(1, m), -1, 1); st = clamp(st + t.x / m * Math.min(1, m), -1, 1); }
    return root.skyFollowCamera?.input?.({ fwdIn: f, strIn: st, tmag: m }) ?? { fwdIn: f, strIn: st, tmag: m };
  }
  function afterPlayerStep(dt) {
    if (phase !== 'glide' && phase !== 'fall') return;
    const c = sky().c;
    if (c.onGround || c.state !== 'normal') { land(false); return; }
    if (phase === 'glide') { const v = steer(c.vel, input(), c.yaw, dt); c.vel.set(v.x, v.y, v.z); }
    // Where the player may go: anywhere over the town's footprint (gaps inside it included, high up). Outside the footprint
    // (the cloud sea around the town) the edge acts like a soft wall; low over a gap inside the town, the player is steered
    // back to ground so nobody sinks into one. Ground is probed straight down 30 times a second.
    probeT -= dt;
    if (probeT <= 0) {
      probeT = 1 / 30;
      const hit = sky().raycast(c.pos.x, c.pos.y - .1, c.pos.z, 0, -1, 0, 160);
      const ground = !!hit && c.pos.y - .1 - hit.t > C.groundMinY;
      overVoid = !ground; if (ground) over = { x: c.pos.x, z: c.pos.z };
    }
    // Settling onto a chosen spot: moved there directly (not by velocity, so no wall or ledge of the physics can hold the
    // player in the air), across at 12 m/s keeping a little above the spot, then straight down onto it.
    const first = root.skyFirstNight?.spot; if (first && !settle && c.pos.y < first.y + root.skyFirstNight.CFG.pull) settle = { ...first };
    if (settle) {
      c.vel.set(0, 0, 0);
      const dx = settle.x - c.pos.x, dz = settle.z - c.pos.z, across = Math.hypot(dx, dz), step = 12 * dt;
      if (across > step) {
        c.pos.x += dx / across * step; c.pos.z += dz / across * step;
        c.pos.y = Math.max(c.pos.y - C.glideSink * dt, settle.y + .8);
      } else {
        c.pos.x = settle.x; c.pos.z = settle.z; c.pos.y -= 9 * dt;
        if (c.pos.y <= settle.y + .05) { c.pos.y = settle.y + .05; land(false); }
      }
      return;
    }
    // Last resort: the opening never lasts more than 14 s in the air (the nearest spot is used, as for the cloud sea).
    if ((airT += dt) > 14) { land(true); return; }
    // Below the rooftops with nothing underneath (a gap in the town, or past its edge): settle onto the nearest spot
    // that can be landed on from above, below the player if there is one.
    if (overVoid && c.pos.y < C.lowY) {
      const best = nearestLandable(c.pos, c.pos.y - .3, c.vel) || nearestLandable(c.pos, Infinity, c.vel);
      if (best) { settle = { x: best.x, y: best.y, z: best.z }; return; }
    }
    const outside = !town?.test(c.pos.x, c.pos.z);
    if (!outside && overVoid && phase === 'fall') {
      // Let go over a gap: drift toward the nearest spot below while falling (and settle onto it if still over the gap
      // below the rooftops).
      const best = nearestLandable(c.pos, c.pos.y - .3, c.vel);
      if (best) {
        const d = Math.hypot(best.x - c.pos.x, best.z - c.pos.z) || 1, speed = Math.max(10, Math.hypot(c.vel.x, c.vel.z));
        c.vel.x = (best.x - c.pos.x) / d * speed; c.vel.z = (best.z - c.pos.z) / d * speed;
      }
    } else if (outside) {
      // Past the edge of the town (or jumped off the plane before reaching it): head back to the last point with ground
      // under it, or to the drop point.
      const to = over || drop, dx = to.x - c.pos.x, dz = to.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
      const back = over ? Math.max(phase === 'glide' ? C.glideSpeed * .6 : 6, Math.hypot(c.vel.x, c.vel.z))
        : Math.max(phase === 'glide' ? C.glideSpeed : 12, Math.hypot(c.vel.x, c.vel.z));
      c.vel.x = dx / d * back; c.vel.z = dz / d * back;
    }
    // The rectangle only holds once the player is inside it (a jump from the plane starts outside the town).
    if (!inside && box) inside = c.pos.x >= box.minX && c.pos.x <= box.maxX && c.pos.z >= box.minZ && c.pos.z <= box.maxZ;
    if (inside) contain(c.pos, c.vel, box);
    // A map with invisible walls around its edge (the temple: 見えない壁 up to 40 m, hidden from raycasts) gives `clearY`: until the
    // player is inside the rectangle (an early jump from the plane starts far outside), they stay above it and head for the
    // rectangle at `clearSpeed`. Gliding in below it would meet the wall from the side and the body ends up standing on top of
    // it, in mid-air (the player step stops there and land() then starts the run). The wait is not counted against the 14 s limit.
    else if (C.clearY != null && box) {
      if (c.pos.y < C.clearY) { c.pos.y = C.clearY; if (c.vel.y < 0) c.vel.y = 0; airT -= dt; }
      const dx = clamp(c.pos.x, box.minX, box.maxX) - c.pos.x, dz = clamp(c.pos.z, box.minZ, box.maxZ) - c.pos.z, d = Math.hypot(dx, dz);
      if (d > .01) { const sp = Math.max(C.clearSpeed ?? C.glideSpeed, Math.hypot(c.vel.x, c.vel.z)); c.vel.x = dx / d * sp; c.vel.z = dz / d * sp; }
    }
  }
  // Nearest spot that can be landed on from above (no higher than maxY). With a heading (horizontal velocity), spots ahead
  // count as closer and spots behind as farther, so a player crossing a gap is set down on its far side, not turned back.
  function nearestLandable(pos, maxY, vel = null) {
    const speed = vel ? Math.hypot(vel.x, vel.z) : 0, hx = speed > 1 ? vel.x / speed : 0, hz = speed > 1 ? vel.z / speed : 0;
    let best = null, score = Infinity;
    for (const n of landable || graph()?.nodes || []) {
      if (n.y > maxY) continue;
      const dx = n.x - pos.x, dz = n.z - pos.z, k = Math.hypot(dx, dz) - .7 * (dx * hx + dz * hz);
      if (k < score) { score = k; best = n; }
    }
    return best;
  }
  function land(rescued) {
    const s = sky(), c = s.c;
    phase = 'off'; canopyFold = 1e-3; jumpButtonLabel(false);
    if (rescued) {
      // Fell through a gap into the cloud sea while the run had not started: put down on the nearest walkable node.
      const nav = graph(); let best = anchor, d = Infinity;
      for (const n of nav?.nodes || []) { const k = Math.hypot(n.x - c.pos.x, n.z - c.pos.z); if (k < d && (nav.out[n.id]?.length || 0) >= 3) { d = k; best = n; } }
      c.pos.set(best.x, best.y + .05, best.z); c.vel.set(0, 0, 0); c.state = 'normal';
    }
    c.invuln = s.ceRef() + C.landInvuln;
    for (const e of s.Jt) if (!e.dead) e.spawnT = Math.min(e.spawnT, C.zombieReaction);
    if (stats) { stats.landed = [+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2)]; stats.rescued = !!rescued; }
    // The run starts here: the replay is recorded from the landing, not from the sky.
    root.skyReplay?.start?.();
    if (notice) { if (!root.skyEntry?.coach) s.rn?.('着地 · 逃げ切れ'); notice = ''; }   // 2026-12-25: on the very first run the line that says how to move comes up here (entry-flow.js)
    publish();
  }
  // Called by wv() before the run clock moves. true = the world waits (no clock, no zombie thinking, no respawns).
  function holdWorld(dt) {
    if (!flying()) return false;
    const s = sky(), c = s.c;
    for (const e of s.Jt) e.anim?.(dt);
    if (c.pos.y < C.fallRescueY) land(true);
    return flying();
  }
  function frame(dt) {
    const s = sky(); if (!built || !s) return;
    const { plane, glider, mark } = built, c = s.c, playing = s.modeRef() === 'play';
    // The pick-up (clear-scene.js / dawn.js call pickup() at sunrise): the same plane comes out of the sunrise, passes low
    // over the runner and flies on. Look only; it also runs behind the result screen.
    if (pick) {
      pick.t += dt;
      // d: metres along the flight, 0 = right over the point; it comes out of the sunrise (pick.f is away from the sun)
      const d = pick.d0 + pick.t * 34, y = pick.y + pick.h + Math.max(0, d) * .1;
      plane.visible = true; glider.visible = mark.visible = false;
      plane.position.set(pick.x + pick.fx * d, y, pick.z + pick.fz * d); plane.rotation.set(0, yawFor(pick.fx, pick.fz), Math.sin(pick.t * .9) * .05);
      for (const hub of plane.userData.props) hub.rotation.z += dt * 38;
      if (pick.t > pick.life) { pick = null; plane.visible = false; }
      if (pick?.hold) return; // the pick-up owns the frame (the run is over); a supply pass lets the rest run
    }
    rideView = phase === 'plane' ? 1 : Math.max(0, rideView - dt * 2.5);
    // Home / result screens: hide everything (begin() resets the phase for the next run).
    if (!playing && s.modeRef() !== 'pause') { plane.visible = glider.visible = mark.visible = false; jumpButtonLabel(false); return; }
    // Plane: visible while it carries the player and for a few seconds after the drop, flying on out of the town.
    // After a jump the plane flies on (from wherever it was) until it has left the town.
    const showPlane = phase === 'plane' || (drop && stats && !stats.retry && leaveT < C.planeLeave + C.planeSeconds - planeT);
    if (phase !== 'plane' && showPlane && playing) leaveT += dt;
    plane.visible = !!showPlane || !!pick; // a supply pass (pick) keeps it
    if (showPlane && !pick) {
      const p = planeAt(drop, angle, phase === 'plane' ? planeT : planeT + leaveT);
      plane.position.set(p.x, p.y + 1.2, p.z); plane.rotation.set(0, yawFor(p.dx, p.dz), Math.sin(leaveT * .8) * .04);
      for (const hub of plane.userData.props) hub.rotation.z += dt * 38;
    }
    // Canopy: open over the player while gliding; folds away quickly after release or landing.
    if (phase === 'glide') canopyFold = 0; else if (canopyFold > 0) canopyFold += dt * 4;
    glider.visible = phase === 'glide' || (canopyFold > 0 && canopyFold < 1);
    if (glider.visible) {
      const k = phase === 'glide' ? 1 : 1 - canopyFold;
      glider.position.set(c.pos.x, c.pos.y + (1 - k) * 1.5, c.pos.z);
      const heading = headingFor(c.vel, c.yaw);
      glider.rotation.set(0, heading, 0); glider.scale.setScalar(Math.max(.05, k));
    }
    // Landing mark straight below while in the air.
    mark.visible = false;
    if (phase === 'glide' || phase === 'fall') {
      const hit = s.raycast(c.pos.x, c.pos.y - .1, c.pos.z, 0, -1, 0, 120);
      if (hit && c.pos.y - .1 - hit.t > C.groundMinY) { mark.visible = true; mark.position.set(c.pos.x, c.pos.y - .1 - hit.t + .06, c.pos.z); }
    }
  }
  // World positions of the two hands on the risers while gliding (null otherwise). left/right are the pilot's.
  function grips(c = sky()?.c) {
    if (phase !== 'glide' || !c) return null;
    const heading = headingFor(c.vel, c.yaw);
    return { heading, left: harnessPoint(c.pos, heading, HARNESS.hand, -1), right: harnessPoint(c.pos, heading, HARNESS.hand, 1) };
  }
  function publish() {
    if (!root.document?.body) return;
    root.document.body.dataset.skyParaglider = JSON.stringify({ phase, ...(stats || {}) });
  }
  setInterval?.(() => { if (flying()) publish(); }, 250);

  // defineProperties, not Object.assign: assign would copy the getters' current values instead of the getters.
  Object.defineProperties(api, Object.getOwnPropertyDescriptors({ anchor: anchorPoint, begin, beforePlayerStep, afterPlayerStep,
    holdWorld, frame, grips, holding: flying, pickup() { const s = sky(); if (!s || !built || phase !== 'off' || new URLSearchParams(root.location?.search || '').get('pickup') === '0') return false; const c = s.c; return pass(c.pos.x, c.pos.y, c.pos.z, -100, 10, 8, true); },
    // the first supply after the landing (weapon-drops.js step()): the same plane passes over the runner as the crate drops
    flyover(x, y, z, inSeconds = 1.8) { if (supplied || !built || phase !== 'off' || pick || new URLSearchParams(root.location?.search || '').get('supplyPlane') === '0') return false; supplied = true; return pass(x, y, z, -34 * inSeconds, 11, inSeconds + 3.5, false); }, get picking() { return !!pick; }, get phase() { return phase; }, get stats() { return stats; } }));
  root.skyParaglider = api;
})(globalThis);
