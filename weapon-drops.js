import { segmentDistance } from './dash-boost.js?v=20261225-leap2-v10';

// Unity WeaponItem.prefab / WeaponGenerator: one box every 10 seconds, cap 5.
// The 30-second clock belongs to Unity's six-participant infection mode.
export const WEAPON_DROP_INTERVAL = 10;
export const WEAPON_DROP_LIMIT = 5;
const FALL_SECONDS = 1.4, ITEM_SECONDS = 50;
// A tall thin pillar of light over every landed crate, so the supply is findable from far away over the rooftops. It is
// deliberately unlike the route marker (orange, 70 m high, 1 m wide): thin, in the weapon's own colour, pulsing, and it
// never uses orange/yellow (those are marker colours). Walls hide it (depth test on), so only the tip shows from behind a roof.
const OPENING_HUD = /[?&]openingHud=1(&|$)/.test(String(globalThis.location?.search || ''));
const PILLAR_HEIGHT = 60, PILLAR_RADIUS = .22, PILLAR_GLOW_RADIUS = .6, PILLAR_OPACITY = .8, PILLAR_GLOW_OPACITY = .22, PILLAR_NEAR = 6, PILLAR_FAR = 16, PILLAR_NEAR_FADE = .25;
// color: crate band / label / ring. pillar: a more saturated variant, because the pale dawn sky washes out light colours.
const TYPES = [
  { index: 1, name: 'SG', color: 0x6cc8ff, pillar: 0x1f9bff, height: 3.5, distance: 15 },
  { index: 2, name: 'SMG', color: 0x78e7b0, pillar: 0x14c97a, height: 5, distance: 23 },
  { index: 3, name: 'MG', color: 0xc0a0ff, pillar: 0x9a5cff, height: 8, distance: 30 },
  // 12/10: the handgun is a pickup too (it no longer comes with the runner). Only the opening puts it down (seedOpening); the
  // 10-second supplies cycle through the three above. Pink: not a marker colour (orange/yellow) and not the pursuers' red.
  { index: 0, name: 'HG', color: 0xffa6dc, pillar: 0xe8379b, height: 3.5, distance: 12 },
  // 12/11: SR (sniper.js, docs/SNIPER_2026-12-11.md). White: not a marker, pursuer or other weapon colour. High and far.
  { index: 13, name: 'SR', color: 0xdfe8f0, pillar: 0x10162a, wide: 2.5, coreOpacity: 1, glowOpacity: .25, pulse: [3.2, .2], stripes: true, height: 8, distance: 28 },
  // 12/12 その 2（本人「見えづらいのは SR の箱だけ」）: SR only: core 0.22 -> 0.55 m, opaque, navy and white bands (0.6 m each)
  // that climb about 1 m/s. One plain dark colour went grey through the town's mist and a plain light one vanished on the dawn
  // sky; bands keep one of the two in contrast on any background, and the movement catches the eye. Other crates unchanged.
];
const ROTATION = TYPES.slice(0, 3), HG_TYPE = 3, SR_TYPE = 4;
// The 4th and 8th timed crates (40 s, 80 s) are SR; the SG/SMG/MG turn moves one back. No random numbers.
// Automated browsers (the measuring tools run on auto fire) get no SR unless ?sniper=1. ?sniper=0 none, ?sniper=all every crate.
// 12/12: the second SR is the 6th crate (60 s), not the 8th (80 s): on hard the boss comes at 75 s. ?srDrop=old for before.
const DROP_QUERY = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
export const SNIPER_SEQUENCE = Object.freeze(DROP_QUERY.get('srDrop') === 'old' ? [3, 7] : [3, 5]);
export function sniperMode(search = '', webdriver = false) {
  const q = new URLSearchParams(search).get('sniper');
  return q === '0' ? 'off' : q === 'all' ? 'all' : q === '1' ? 'on' : webdriver ? 'off' : 'on';
}
// 12/12: SR rounds after taking an SR crate. Holding SR already: add one crate's worth (keep what is left), up to `cap`.
export function srAmmo(left, holding, mag = 5, cap = 8) { return holding ? Math.min(cap, Math.max(0, left) + mag) : mag; }
export function crateType(sequence, rotation, mode) {
  if (mode === 'all' || mode === 'on' && SNIPER_SEQUENCE.includes(sequence)) return SR_TYPE;
  return rotation % ROTATION.length;
}
const SNIPER_MODE = (() => { try { return sniperMode(location.search, navigator.webdriver === true); } catch { return 'off'; } })();
// 12/12 (docs/WEAPON_DROPS_2026-12-12.md): where a 10-second crate lands. Before: a straight-line distance from the runner
// (15-30 m by weapon) and an absolute height, whichever way the runner was going. 80% of the crates were never taken.
// Now: the distance is the walk along the traversal graph (what it costs to get there), the side the runner is moving
// towards is preferred, easy / normal get them nearer, and a runner with empty hands or no rounds left gets the next
// crate close by. The order of the weapons, the 10 s clock and the cap are unchanged. ?drops=old for before.
export const DROP_ROUTE = Object.freeze({
  on: DROP_QUERY.get('drops') !== 'old',
  scale: Object.freeze({ easy: .6, mid: .7, normal: .8 }),   // hard and above: 1
  need: 10,       // m of walking: empty hands, or magazine and reserve both empty
  min: 6, max: 60, // m: straight-line minimum (not on the runner's head), walk maximum
  climb: 3.25,    // m: a step higher than this is the pursuers' only (the runner cannot mantle it)
  speed: 2, behind: 4, // moving faster than `speed` m/s: up to 2 x `behind` m of penalty for a crate straight behind
});
export function dropScale(difficulty, cfg = DROP_ROUTE) { return cfg.scale[difficulty] ?? 1; }
// Walking distance from `start` to every node (Infinity: not reachable within `limit`). Binary-heap Dijkstra, once a crate.
export function routeDistances(graph, start, limit = 80, climb = DROP_ROUTE.climb) {
  const dist = new Float64Array(graph.nodes.length).fill(Infinity); // 64-bit: a rounded-up 32-bit entry is beaten by its own value again and again
  if (!(start >= 0)) return dist;
  const heap = [[0, start]]; dist[start] = 0;
  const push = e => { let i = heap.push(e) - 1; for (; i > 0;) { const p = i - 1 >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; } heap[i] = last; }
    return top;
  };
  while (heap.length) {
    const [d, id] = pop();
    if (d > dist[id]) continue;
    const a = graph.nodes[id];
    for (const eid of graph.out[id] || []) {
      const edge = graph.E[eid];
      if (edge.door && !edge.door.off || edge.climb > climb) continue;
      const b = graph.nodes[edge.to], nd = d + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      if (nd < dist[edge.to] && nd <= limit) { dist[edge.to] = nd; push([nd, edge.to]); }
    }
  }
  return dist;
}
// The score of one spot (lower is better; null: not allowed). `route` is the walk to it, `noise` the game's random 0-1.
export function dropScore(node, player, type, route, opts = {}, cfg = DROP_ROUTE) {
  const dx = node.x - player.x, dz = node.z - player.z, flat = Math.hypot(dx, dz);
  if (flat < cfg.min || !(route <= cfg.max)) return null;
  const target = opts.need ? cfg.need : type.distance * (opts.scale ?? 1);
  const speed = Math.hypot(player.vx || 0, player.vz || 0);
  const behind = speed > cfg.speed ? (1 - (dx * player.vx + dz * player.vz) / (flat * speed)) * cfg.behind : 0;
  return Math.abs(route - target) + behind + (opts.noise || 0) * 3;
}

// ?startGun=1 starts with the handgun in hand (the way it was until 12/09).
const START_ARMED = (() => { try { return new URLSearchParams(location.search).get('startGun') === '1'; } catch { return false; } })();

// 12/25（本人「素手だけど、銃が切れたら、素手にならないんだね」）：撃ち切ったら、最後の反動の後に銃を手放して素手にする
// （走り方も素手、射撃ボタンはナイフ）。武器箱を取れば銃に戻る。弾切れの表示と箱の印は残す（edge-pins.js）。
// ?dryBare=0 で前（空の銃を持ったまま）。入門コースは前のまま。
export const DRY_DROP = Object.freeze({ on: DROP_QUERY.get('dryBare') !== '0', after: .35 }); // after: s, the last recoil
// No round left anywhere (not while reloading; the jump gun, weapon 12, is not a gun to drop; 99 = unlimited reserve).
export function gunSpent(U, Et) {
  return (U.weapon | 0) !== 12 && Et.ammo <= 0 && !(Et.reloadT > 0) && U.reserveAmmo < 99 && !(Et.reserve > 0);
}

// Use the actual directed traversal graph in both directions. A roof must be
// reachable from the start and offer a way back, including climbs and ladders.
function reachable(graph, start, reverse = false) {
  const seen = new Uint8Array(graph.nodes.length), queue = [start]; seen[start] = 1;
  for (let i = 0; i < queue.length; i++) for (const id of (reverse ? graph.inn : graph.out)[queue[i]] || []) {
    const edge = graph.E[id], next = reverse ? edge.from : edge.to;
    if (seen[next] || edge.door && !edge.door.off) continue;
    seen[next] = 1; queue.push(next);
  }
  return seen;
}

export function createWeaponDrops(sky, game) {
  const { c, z, U, Et, Geom: T } = sky;
  const root = new T.Group(); root.name = 'Parkour weapon supplies'; sky.ue.add(root);
  const geometry = new T.Box(.54, .38, .54), bandGeometry = new T.Box(.58, .09, .58);
  const ringGeometry = new T.Torus(.58, .035, 5, 28), beamGeometry = new T.Cylinder(.025, .025, 2.6, 5);
  const pillarGeometry = new T.Cylinder(PILLAR_RADIUS, PILLAR_RADIUS, PILLAR_HEIGHT, 8), glowGeometry = new T.Cylinder(PILLAR_GLOW_RADIUS, PILLAR_GLOW_RADIUS, PILLAR_HEIGHT, 10);
  const crateMaterial = new T.Standard({ color: 0x303b3c, roughness: .8 });
  // SR pillar bands (one texture for every crate that is SR): navy / white, repeated along the 60 m pillar.
  // Made the first time an SR crate lands, NOT at load: a three.js texture draws a uuid from Math.random(), which would move
  // the game's random order for every player (and the measuring tools, which never get SR) -- found 12/12 when bench/red-cue-browser.cjs
  // (temple, 48 scenes) went from 35 to 34 on the floor and failed in CI.
  let stripes = null, stripesTried = false;
  const stripeTexture = () => {
    if (stripesTried) return stripes;
    stripesTried = true;
    try {
      const canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 16;
      const g = canvas.getContext('2d'); g.fillStyle = '#10162a'; g.fillRect(0, 0, 2, 8); g.fillStyle = '#ffffff'; g.fillRect(0, 8, 2, 8);
      stripes = new T.CanvasTexture(canvas); stripes.wrapS = stripes.wrapT = 1000; stripes.colorSpace = 'srgb'; stripes.repeat.set(1, PILLAR_HEIGHT / 1.2);
    } catch { stripes = null; }
    return stripes;
  };
  const materials = TYPES.map(type => {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 96;
    const ctx = canvas.getContext('2d'); ctx.font = '800 54px system-ui'; ctx.textAlign = 'center';
    ctx.lineWidth = 9; ctx.strokeStyle = '#1b242c'; ctx.fillStyle = `#${type.color.toString(16)}`;
    ctx.strokeText(type.name, 128, 68); ctx.fillText(type.name, 128, 68);
    return { color: new T.Basic({ color: type.color }), label: new T.SpriteMaterial({ map: new T.CanvasTexture(canvas), depthWrite: false }) };
  });
  const items = Array.from({ length: WEAPON_DROP_LIMIT }, () => {
    const body = new T.Group(), group = new T.Group(), crate = new T.Mesh(geometry, crateMaterial);
    const band = new T.Mesh(bandGeometry, materials[0].color), ring = new T.Mesh(ringGeometry, materials[0].color);
    const beam = new T.Mesh(beamGeometry, materials[0].color), label = new T.Sprite(materials[0].label);
    const pillarMaterial = new T.Basic({ color: TYPES[0].color, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const pillar = new T.Mesh(pillarGeometry, pillarMaterial);
    const glowMaterial = new T.Basic({ color: TYPES[0].pillar, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const glow = new T.Mesh(glowGeometry, glowMaterial); glow.renderOrder = 1; glow.frustumCulled = false; pillar.add(glow);
    ring.rotation.x = -Math.PI / 2; beam.position.y = 1.3;
    pillar.position.y = PILLAR_HEIGHT / 2 - .93; pillar.renderOrder = 2; pillar.frustumCulled = false;
    label.position.y = 1; label.scale.set(1.4, .525, 1);
    body.add(crate, band, label); group.add(body, ring, beam, pillar); root.add(group); group.visible = false;
    return { group, body, band, ring, beam, pillar, pillarMaterial, glowMaterial, label, node: null, type: 0, age: 0 };
  });
  const status = document.createElement('div'); status.id = 'weaponSupplyStatus'; status.hidden = true;
  document.getElementById('hud').append(status);
  let candidates = [], previous = null, recent = [], elapsed = 0, next = WEAPON_DROP_INTERVAL, sequence = 0, rotation = 0;
  let spawned = 0, collected = 0, announced = false, unarmed = false, lastDrop = null;
  let ranDry = false, spentFor = 0; // ranDry: empty hands because the gun ran out (not the unarmed opening)

  function reset() {
    if (ranDry) U.gunOn = true; // the next run starts as a run always did
    ranDry = false; spentFor = 0;
    sky.resetWeaponRun();
    elapsed = sequence = rotation = spawned = collected = 0; next = WEAPON_DROP_INTERVAL; announced = false; unarmed = false;
    previous = null; recent = []; candidates = [];
    game.stats.weaponPickups = 0;
    items.forEach(item => { item.node = null; item.group.visible = false; });
    status.hidden = true;
  }
  function placePickups(position) {
    // Called once at the round spawn; respawns do not move existing supplies.
    if (candidates.length || z.mission) return;
    const graph = game.NAV, start = game.nodeAt(position.x, position.y + .1, position.z);
    if (start < 0) return;
    const from = reachable(graph, start), back = reachable(graph, start, true);
    syncRoom();
    candidates = graph.nodes.filter(n => {
      if (!from[n.id] || !back[n.id] || !eligible(n)) return false;
      const height = roomAt(n);
      if (height < 0) return false;
      n.weaponDropHeight = height;
      return n.weaponDropHeight >= 2;
    });
  }
  // The landing and headroom test only depends on the boxes, so it is remembered per node while the boxes (and which of
  // them are switched off) stay the same, and worked out on the home screen (warm). It used to run for every candidate
  // inside the start tap: 0.2-0.6 s on the temple map (2026-12-04, docs/TEMPLE_PERF_2026-12-04.md). Same answers.
  const room = new Map();
  let roomKey = null, warmAt = 0;
  function syncRoom() {
    // Off flags and a sum of every box's bounds (old-town doors are thinned once, when first set up).
    const boxes = sky.jn; let key = boxes.length + ':', sum = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]; if (b.off) key += i + ',';
      sum += b.minX + 2 * b.maxX + 3 * b.minY + 5 * b.maxY + 7 * b.minZ + 11 * b.maxZ;
    }
    key += ':' + sum;
    if (key !== roomKey) { roomKey = key; room.clear(); warmAt = 0; }
  }
  function eligible(n) {
    if (n.y < 1.5 || n.id % 3) return false;
    return (game.NAV.out[n.id] || []).filter(id => game.NAV.E[id].kind === 0).length >= 3;
  }
  // -1: no wide landing / headroom; otherwise the drop height (capped at 6 m).
  function roomAt(n) {
    let height = room.get(n.id);
    if (height !== undefined) return height;
    height = -1;
    test: {
      // Wide landing and headroom; reject walls, thin ledges and covered floors.
      for (const [dx, dz] of [[0, 0], [.65, 0], [-.65, 0], [0, .65], [0, -.65]]) {
        if (!sky.oe(n.x + dx, n.y + .05, n.z + dz, .28, 2.6)) break test;
        const floor = sky.raycast(n.x + dx, n.y + .2, n.z + dz, 0, -1, 0, .4);
        if (!floor || Math.abs(floor.b.maxY - n.y) > .12) break test;
      }
      const ceiling = sky.raycast(n.x, n.y + 1, n.z, 0, 1, 0, 6);
      height = ceiling ? Math.min(6, ceiling.t - .4) : 6;
    }
    room.set(n.id, height);
    return height;
  }
  function warm(budgetMs = 4) {
    syncRoom();
    const nodes = game.NAV.nodes, begin = performance.now();
    while (warmAt < nodes.length) {
      const n = nodes[warmAt++];
      if (eligible(n)) roomAt(n);
      if ((warmAt & 15) === 0 && performance.now() - begin >= budgetMs) return false;
    }
    return true;
  }
  function spawn() {
    const item = items.find(i => !i.node);
    if (!item) return;
    const typeIndex = crateType(sequence, rotation, SNIPER_MODE), type = TYPES[typeIndex];
    const otherItems = [...(window.skyDash?.pickups || []), ...(window.skyJumpPickups?.pickups || [])];
    let pick = null, best = Infinity;
    // Route placement: only when the runner's spot on the graph is known (in the air it is the floor below).
    const here = DROP_ROUTE.on ? game.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z) : -1;
    const route = here >= 0 ? routeDistances(game.NAV, here) : null;
    const player = { x: c.pos.x, z: c.pos.z, vx: c.vel.x, vz: c.vel.z };
    const opts = { need: unarmed || U.gunOn && Et.ammo + Et.reserve <= 0, scale: dropScale(window.skyChallenge?.id) * (window.skySkills?.has?.('dropNear') ? .7 : 1) /* 12/20 スキル「武器箱が近くに落ちる」 */ };
    lastDrop = null;
    for (const n of candidates) {
      const distance = Math.hypot(n.x - c.pos.x, n.z - c.pos.z);
      if (!route && (distance < 8 || distance > 48)) continue;
      if (recent.some(p => Math.hypot(p.x - n.x, p.z - n.z) < 10)) continue;
      if (items.some(i => i.node && Math.hypot(i.node.x - n.x, i.node.z - n.z) < 7)) continue;
      if (otherItems.some(p => Math.hypot(p.position[0] - n.x, p.position[1] - n.y, p.position[2] - n.z) < 3)) continue;
      const base = route ? dropScore(n, player, type, route[n.id], opts) : Math.abs(distance - type.distance) + Math.abs(n.y - type.height) * 2;
      if (base === null) continue;
      const score = base + Math.random() * 3;
      if (score < best) { best = score; pick = n; }
    }
    if (pick) lastDrop = { weapon: type.name, id: pick.id, flat: +Math.hypot(pick.x - c.pos.x, pick.z - c.pos.z).toFixed(1), route: route ? +route[pick.id].toFixed(1) : null, need: !!(route && opts.need), scale: +opts.scale.toFixed(2) };
    if (!pick) return;
    item.node = pick; item.type = typeIndex; item.age = 0;
    const material = materials[item.type];
    item.band.material = item.ring.material = item.beam.material = material.color;
    item.pillarMaterial.color.setHex(TYPES[item.type].pillar); item.glowMaterial.color.setHex(TYPES[item.type].glow ?? TYPES[item.type].pillar);
    item.label.material = material.label; item.group.position.set(pick.x, pick.y + 1, pick.z);
    recent.push(pick); if (recent.length > 2) recent.shift();
    sequence++; spawned++; if (typeIndex !== SR_TYPE) rotation++;
    if(!window.skyPlayerClarity)sky.rn(`${type.name}の武器箱が出現 · 光る箱に触れると装備・弾を補充`);
  }
  // Paraglider opening (paraglider-opening.js): crates are put down before the player lands, on the spots where the waiting
  // zombies stand thickest (strongest weapon at the most dangerous spot). They are already on the ground, so their light
  // pillars can be seen from the glider. Returns what was placed (for the test hook).
  function seedOpening(zombies) {
    const rank = window.skyParaglider?.rankDanger;
    if (!rank || !candidates.length || z.mission) return [];
    const placed = [];
    for (const pick of rank(candidates, zombies)) {
      const item = items.find(i => !i.node);
      if (!item) break;
      item.node = pick.node; item.type = SNIPER_MODE === 'all' ? SR_TYPE : pick.type; item.age = FALL_SECONDS; // ?sniper=all: the opening three are SR too
      const material = materials[item.type];
      item.band.material = item.ring.material = item.beam.material = material.color;
      item.pillarMaterial.color.setHex(TYPES[item.type].pillar); item.glowMaterial.color.setHex(TYPES[item.type].glow ?? TYPES[item.type].pillar);
      item.label.material = material.label; item.group.position.set(pick.node.x, pick.node.y + 1, pick.node.z);
      spawned++;
      placed.push({ weapon: TYPES[item.type].name, position: [pick.node.x, pick.node.y, pick.node.z], danger: pick.danger });
    }
    // The runner starts with empty hands (knife only): one handgun crate where the waiting zombies are thinnest, near the
    // middle of the drop so any landing can reach it. No handgun crate, no unarmed start (the run keeps its gun).
    const hg = START_ARMED || window.skyGuidedMode || window.skySkills?.has?.('startGun') /* 12/20 スキル「ハンドガンで開始」 */ ? null : openingHandgun(zombies, placed);
    if (hg) {
      const item = items.find(i => !i.node);
      if (item) {
        item.node = hg.node; item.type = HG_TYPE; item.age = FALL_SECONDS; setLook(item);
        item.group.position.set(hg.node.x, hg.node.y + 1, hg.node.z); spawned++;
        placed.push({ weapon: 'HG', position: [hg.node.x, hg.node.y, hg.node.z], danger: hg.danger });
        unarmed = true; U.gunOn = false; Et.trigger = 0;
      }
    }
    return placed;
  }
  function setLook(item) {
    const material = materials[item.type];
    item.band.material = item.ring.material = item.beam.material = material.color;
    item.pillarMaterial.color.setHex(TYPES[item.type].pillar); item.glowMaterial.color.setHex(TYPES[item.type].glow ?? TYPES[item.type].pillar);
    item.label.material = material.label;
  }
  const HANDGUN = Object.freeze({ radius: 16, minZombie: 6, apart: 12, reach: 34 });
  function openingHandgun(zombies, placed) {
    const center = window.skyParaglider?.CONFIG?.center || { x: 0, z: 0 };
    let best = null;
    for (const n of candidates) {
      if (Math.hypot(n.x - center.x, n.z - center.z) > HANDGUN.reach) continue;
      if (placed.some(p => Math.hypot(p.position[0] - n.x, p.position[2] - n.z) < HANDGUN.apart)) continue;
      let danger = 0, closest = Infinity;
      for (const e of zombies) {
        const d = Math.hypot(e.x - n.x, e.z - n.z) + Math.abs(e.y - n.y) * 1.5;
        closest = Math.min(closest, d);
        if (d < HANDGUN.radius) danger += 1 - d / HANDGUN.radius;
      }
      if (closest < HANDGUN.minZombie) continue;
      if (!best || danger < best.danger - 1e-9 || Math.abs(danger - best.danger) <= 1e-9 && n.id < best.node.id) best = { node: n, danger: +danger.toFixed(3) };
    }
    return best;
  }
  function collect(item) {
    const type = TYPES[item.type], profile = sky.WP[type.index];
    const stack = type.index === 13 && (U.weapon | 0) === 13 && U.gunOn && !unarmed;
    const rounds = type.index === 13 ? srAmmo(Et.ammo, stack, profile.mag, window.skySniper?.SNIPER?.cap ?? 8) : profile.mag;
    unarmed = false; ranDry = false; spentFor = 0; U.gunOn = true; sky.equipWeapon(type.index);
    Object.assign(Et, { mag: Math.max(profile.mag, rounds), reloadLen: profile.rl, ammo: rounds,
      reserve: U.reserveAmmo >= 99 ? 99 : profile.res + (type.index !== 13 && window.skySkills?.has?.('ammo') ? profile.mag : 0) /* 12/20 スキル「予備の弾 +1マガジン」（SR は予備なしのまま） */, reloadT: 0, autoReload: 0, fireCD: .18, held: false, trigger: 0 });
    item.node = null; item.group.visible = false; collected++;
    game.stats.weaponPickups = collected;
    const reserve=U.reserveAmmo>=99?'∞':Et.reserve;
    const message=`${type.name}を装備 · 装填${Et.ammo}発／予備${reserve}発`;
    sky.Tt.mark?.();
    if(window.skyPlayerClarity)window.skyPlayerClarity.supplyNotice(message+' · 次の足場へ逃げよう');
    else sky.rn(message);
  }
  // The spent gun leaves the hand once the last shot has played out; a scope view or a barrel blast finishes first.
  function dropSpent(dt) {
    if (!DRY_DROP.on || window.skyGuidedMode) return;
    if (ranDry) { if (U.gunOn && (U.weapon | 0) !== 12 && !window.skyBlastBarrels?.sequence) U.gunOn = false; return; }
    const busy = (window.skySniper?.state || 'off') !== 'off' || window.skyBlastBarrels?.sequence;
    if (!U.gunOn || busy || !gunSpent(U, Et)) { spentFor = 0; return; }
    if ((spentFor += dt) < DRY_DROP.after) return;
    ranDry = true; unarmed = true; U.gunOn = false; Et.trigger = 0; Et.held = false;
  }
  function step(dt) {
    if(window.skyPracticeMode)return;
    if (sky.modeRef() !== 'play' || z.over || z.mission) return;
    dropSpent(dt);
    // While the paraglider opening holds the run (not landed yet), the drop clock and crate lifetimes wait too.
    const held = !!window.skyParaglider?.holding?.();
    if (!held) elapsed += dt;
    const to = c.pos.toArray(), from = previous && Math.hypot(...to.map((v, k) => v - previous[k])) < 4 ? previous : to;
    for (const item of items) {
      if (!item.node) continue;
      if (!held) item.age += dt;
      if (item.age + 1e-6 >= ITEM_SECONDS) { item.node = null; continue; }
      if (item.age < FALL_SECONDS || window.skyJumpGun?.presenting || ['ledge', 'ladder', 'swing'].includes(c.state)) continue;
      const point = [item.node.x, item.node.y + 1, item.node.z];
      const a = from.map((v, k) => v + (k === 1 ? .9 : 0)), b = to.map((v, k) => v + (k === 1 ? .9 : 0));
      if (segmentDistance(point, a, b) >= .9) continue;
      const dx = point[0] - b[0], dy = point[1] - b[1], dz = point[2] - b[2], distance = Math.hypot(dx, dy, dz);
      // Nearby items on another floor or behind a wall cannot be taken.
      if (distance > .01 && sky.raycast(b[0], b[1], b[2], dx / distance, dy / distance, dz / distance, distance)) continue;
      collect(item);
    }
    // The first supply after the landing comes with the plane: it passes over the runner and is overhead as the crate drops
    // (it starts 1.8 s early). Over the runner, not the crate: the crate's spot is chosen at the drop (with the game's random
    // numbers) and is often behind the camera. Look and sound only; the drop time and spot are unchanged.
    if (!announced && !held && next - elapsed <= 1.8) { announced = true; try { window.skyParaglider?.flyover?.(c.pos.x, c.pos.y, c.pos.z, 1.8); } catch { /* look only */ } }
    if (elapsed + 1e-6 >= next) { next += WEAPON_DROP_INTERVAL; spawn(); }
    previous = to;
  }
  function frame() {
    const playing = !window.skyPracticeMode && sky.modeRef() === 'play' && !z.over && !z.mission;
    root.visible = playing;
    const active = items.filter(i => i.node);
    if (stripes && items.some(i => i.striped)) stripes.offset.y = 1 - elapsed * .8 % 1;   // the bands climb (about 1 m/s)
    for (const item of items) {
      item.group.visible = !!item.node;
      if (!item.node) continue;
      const fall = Math.max(0, 1 - (item.age / FALL_SECONDS) ** 2);
      item.body.position.y = fall * item.node.weaponDropHeight + Math.sin(elapsed * 2.4) * .06;
      item.body.rotation.y = elapsed * .6; item.ring.position.y = -.93;
      item.beam.visible = item.age < FALL_SECONDS || Math.sin(elapsed * 2) > -.6;
      // Pillar: fades in while the crate falls, pulses slowly, and thins out when the player is close (the crate itself is then visible).
      const near = Math.min(1, Math.max(PILLAR_NEAR_FADE, (Math.hypot(item.node.x - c.pos.x, item.node.z - c.pos.z) - PILLAR_NEAR) / (PILLAR_FAR - PILLAR_NEAR)));
      const look = TYPES[item.type], [speed, depth] = look.pulse || [1.6, .18], wide = look.wide || 1;
      if (item.pillar.scale.x !== wide) item.pillar.scale.set(wide, 1, wide);
      // Only an SR crate (or a pillar that was SR and is now another weapon) touches its material: the others stay exactly as before.
      if (look.stripes && stripeTexture()) { if (!item.striped) { item.striped = true; item.pillarMaterial.map = stripes; item.pillarMaterial.needsUpdate = true; } item.pillarMaterial.color.setHex(0xffffff); }
      else if (item.striped) { item.striped = false; item.pillarMaterial.map = null; item.pillarMaterial.needsUpdate = true; }
      // 12/22: from the plane and the glider only the handgun's pillar is full (everyone starts unarmed); the others are thin lines without a glow until the landing.
      const calm = !OPENING_HUD && item.type !== HG_TYPE && window.skyParaglider?.holding?.() ? .35 : 1;
      const strength = calm * near * (1 - depth + depth * Math.sin(elapsed * speed + item.type)) * Math.min(1, item.age / FALL_SECONDS);
      const lift = window.skyWorld?.pillar; // town-worlds.js：白い港町では光の柱が薄く見えるので濃くする
      item.pillarMaterial.opacity = Math.min(1, (look.coreOpacity ?? PILLAR_OPACITY) * (lift?.[0] ?? 1)) * strength; item.glowMaterial.opacity = calm < 1 ? 0 : (look.glowOpacity ?? PILLAR_GLOW_OPACITY) * (lift?.[1] ?? 1) * strength;
    }
    // The crates (beam, ring) stay; the text guidance ("○の箱 ○m · 触れて武器・弾を補充") is no longer shown.
    // Written only when it changes (12/04): it used to flip false -> true every frame, which re-styled the HUD each frame.
    if (!status.hidden) status.hidden = true;
    document.body.dataset.skyWeaponDrops = JSON.stringify({ interval: WEAPON_DROP_INTERVAL, limit: WEAPON_DROP_LIMIT,
      elapsed: +elapsed.toFixed(2), next: +next.toFixed(2), spawned, collected, candidates: candidates.length, weapon: U.weapon | 0,
      items: active.map(i => ({ weapon: TYPES[i.type].name, position: [i.node.x, i.node.y, i.node.z], age: +i.age.toFixed(2), falling: i.age < FALL_SECONDS })) });
  }
  // Landed, collectable crates (for the ammo direction pin in edge-pins.js).
  const crates = () => items.filter(i => i.node && i.age >= FALL_SECONDS).map(i => ({ x: i.node.x, y: i.node.y + 1, z: i.node.z, weapon: TYPES[i.type].name }));
  // 12/29 (home-warm.js 6): the banded pillar of an SR crate, for the home screen to draw once. Its picture is made on first use (see stripeTexture), which made
  // its shader the only one of the crates built in the middle of a run. The caller lends its own random numbers, so the game's order stays as it is.
  const sample = () => { const map = stripeTexture(); return map && new T.Mesh(pillarGeometry, new T.Basic({ color: 0xffffff, map, transparent: true, opacity: 1, depthWrite: false, fog: false })); };
  // candidateIds: for bench/home-warm-browser.cjs (the landing memo must not change the choice of supply spots).
  return { reset, placePickups, seedOpening, unarmed: () => unarmed, ranDry: () => ranDry, lastDrop: () => lastDrop, spawnNow: spawn, step, frame, crates, warm, sample, candidateIds: () => candidates.map(n => n.id) };
}
