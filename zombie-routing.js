// Local shortcuts on the authored graph. Every new flight uses the same
// trajectory for planning and execution, with a swept body and real landing.
export function traversalPoint(a, t) {
  const blend = v => v * v * (3 - 2 * v), mix = (x, y, v) => x + (y - x) * v;
  // fall：下へ跳ぶ隙間の辺（zombie-gaps.js）。高さを t³ で下げる＝跳び上がって縁を越えてから落ちる（まっすぐ下げると踏み切りの段・床の縁に体が当たる）
  if (a.kind === 'leap') return { x: mix(a.sx, a.tx, t), y: mix(a.sy, a.ty, a.fall ? t * t * t : t) + a.arc * Math.sin(Math.PI * t), z: mix(a.sz, a.tz, t) };
  const across = Math.min(1, t / .25), fall = Math.max(0, (t - .25) / .75);
  return { x: mix(a.sx, a.tx, blend(across)), y: a.sy + (a.lift ?? .5) * Math.sin(Math.PI * across * .5) * (1 - fall) + (a.ty - a.sy) * fall * fall,
    z: mix(a.sz, a.tz, blend(across)) };
}

// Leap load (2026-11-02): a zombie's gap jump costs it more than a human's. It takes off
// slowly and, now and then, falls short into the gap (no damage; it must find its way
// back). Hard has neither. `slow` multiplies the flight time; `fail` is the chance per leap.
export const LEAP_LOAD = Object.freeze({
  easy: Object.freeze({ slow: 1.35, fail: .2 }),
  normal: Object.freeze({ slow: 1.25, fail: .12 }),
});
export const leapLoad = () => LEAP_LOAD[window.skyChallenge?.id] || null;

export function createZombieRouting(game, runtime, climb, flashbang) {
  // gapJump・gapDrop：人が跳べる隙間に足した跳びの辺（edge.gap、zombie-gaps.js）だけの上限（点から点の長さ・下る高さ）
  const config = Object.freeze({ jump: 4.3, rise: 1.2, drop: 64, dropAcross: 3.2, lookAhead: 8, flankDetour: 2.5, gapJump: 7.6, gapDrop: 6.2 });
  const leapOK = (edge, across, dy, slack = 0) => edge.gap ? across <= config.gapJump + slack && dy <= config.rise + slack && -dy <= config.gapDrop + slack
    : across <= config.jump + slack && Math.abs(dy) <= config.rise + slack;
  const stats = { checked: 0, shortcuts: 0, boundedFlanks: 0, jumps: 0, drops: 0, blocked: 0, interrupted: 0, maxValidationMs: 0, slowedLeaps: 0, fellShort: 0 };
  const { nodes, E: edges, out } = runtime.NAV;
  const plans = new WeakMap(), direct = new WeakMap();
  // Swept-body validity per edge (2026-11-12). Until now one door opening or closing threw away every
  // result, and the next path search re-swept all ~3,400 leap/drop edges in a single frame (110-210 ms on an
  // iPhone, see docs/HITCHES_2026-11-12.md). A sweep only depends on the boxes under its own footprint and on
  // the rooms that footprint touches, so each edge remembers those and is re-swept only when one of them changes.
  const cache = new WeakMap(), body = { r: .3, h: 1.8 };
  let worldStamp = 0, worldKey = null, nextWorld = -Infinity, worldAt = -Infinity, solidCount = -1, cacheEpoch = 0;
  let roomBoxes = null, roomEntered = [], roomsSeen = -1, offWas = new Uint8Array(0);
  const offBoxes = new Set();   // the boxes switched on or off since the leap prices were last brought up to date (leapCosts)
  const active = () => !game.z.mission;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const standing = { r: .3, h: 1.8 };
  function owns(edge) {
    if (!active() || !edge || (edge.kind !== 6 && edge.kind !== 7)) return false;
    // Preserve the west district's authored long leaps and descents.
    return !window.skyLeapOK?.(edge);
  }
  // 切妻・寄棟（roof-town.js の段）と、寺の滝口のある坂（slideSlope.lip、12/26）の上に着くときは、体の幅の中で一番高い段の上に立つ
  function roofTop(p, r = .3) {
    let top = p.y;
    for (const b of runtime.near(p.x - r, p.z - r, p.x + r, p.z + r)) if ((b.roofTown || b.slideSlope?.lip) && !b.off && b.maxY > top && b.maxY - p.y < .6 &&
      p.x + r > b.minX && p.x - r < b.maxX && p.z + r > b.minZ && p.z - r < b.maxZ) top = b.maxY;
    return top;
  }
  // 坂・階段の点から跳ぶときの足元（edge.lift か、滝口のある坂の点）：体は、幅の中で一番高い段の上に立っている
  const standAt = (p, edge, r = .3) => { let top = p.y; const lip = b => b.slideSlope?.lip;
    if (!edge.lift && !runtime.near(p.x, p.z, p.x, p.z).some(b => lip(b) && !b.off && Math.abs(b.maxY - p.y) < .08)) return top;
    for (const b of runtime.near(p.x - r, p.z - r, p.x + r, p.z + r)) if (!b.off && b.maxY > top && b.maxY - p.y < .42 && p.x + r > b.minX && p.x - r < b.maxX && p.z + r > b.minZ && p.z - r < b.maxZ) top = b.maxY;
    return top; };
  function landing(p, r = .3, slope = .6) {   // slope＝屋根の段を、何 m 下まで足元と認めるか
    return [[0, 0], [r * .5, 0], [-r * .5, 0], [0, r * .5], [0, -r * .5]].every(([x, z]) =>
      runtime.near(p.x + x, p.z + z, p.x + x, p.z + z).some(b => !b.off &&
        (Math.abs(b.maxY - p.y) < .08 || (b.roofTown || b.slideSlope?.lip) && p.y >= b.maxY && p.y - b.maxY < slope) && p.x + x >= b.minX && p.x + x <= b.maxX && p.z + z >= b.minZ && p.z + z <= b.maxZ));
  }
  // 2026-12-21：登り・跳びで着く点が、柱や手すりの角と数 cm 重なっていると、着いた体をエンジンが箱の上へ乗せ、屋根へ飛ぶ
  // （寺の (23, 2.6, -18) は柱と 2 cm 重なり、5.9 m 上へ）。着く点だけを、体が入る所まで 0.2 m 以内でずらす。
  // 屋根の点は動かさない（slope 0）：斜面を足元と認めると、点が下の段の上に浮く。屋根では roofTop が一番高い段に立たせる。
  function clearLandings() {
    if (!window.skyZombieFooting) return 0;
    const arrive = new Set(), skip = new Set(); let moved = 0;
    for (const e of edges) { if (e.kind === 5 || e.door) { skip.add(e.from); skip.add(e.to); } else if (e.kind) arrive.add(e.to); }
    const fits = (x, y, z) => climb.clearLine(standing, { x, y: y + .03, z }, { x, y: y + .03, z });
    for (const id of arrive) {
      const n = nodes[id]; if (skip.has(id) || fits(n.x, n.y, n.z)) continue;
      search: for (const d of [.05, .1, .15, .2]) for (let k = 0; k < 8; k++) {
        const x = n.x + Math.cos(k * Math.PI / 4) * d, z = n.z + Math.sin(k * Math.PI / 4) * d;
        if (fits(x, n.y, z) && landing({ x, y: n.y, z }, .3, 0)) { n.x = x; n.z = z; moved++; break search; }
      }
    }
    return moved;
  }
  stats.landingsMoved = clearLandings();
  function action(from, to, kind, edge) {
    const length = Math.hypot(to.x - from.x, to.z - from.z), floor = roofTop(to), fall = from.y - floor;
    return { kind: kind === 6 ? 'leap' : 'jumpdown', sx: from.x, sy: from.y, sz: from.z,
      tx: to.x, ty: floor + .002, tz: to.z, t: 0, wait: .18,
      dur: kind === 6 ? .3 + length / 12 : .3 + Math.sqrt(2 * Math.max(0, fall) / game.U.gravity),
      arc: 1.3 + Math.max(0, -fall) * .5, fall: !!edge?.gap && kind === 6 && fall > .45, pursuitTraversal: true };
  }
  function sweep(body, a, centreSupport = false) {
    const target = { x: a.tx, y: a.ty, z: a.tz };
    if (!(centreSupport ? climb.clearLine(body, target, target, true) : landing(target, body.r)) || !climb.clearLine(body, target, target)) return false;
    let previous = { x: a.sx, y: a.sy, z: a.sz };
    for (let i = 1; i <= 32; i++) {
      const next = traversalPoint(a, i / 32);
      if (!climb.clearLine(body, previous, next)) return false;
      previous = next;
    }
    return true;
  }
  // At most every 0.25 s (and after the clock steps back): has any box been switched or any room entered?
  function worldSync(now) {
    if (now >= worldAt && now < nextWorld) { worldAt = now; return; }
    worldAt = now; nextWorld = now + .25;
    const solids = game.jn || [], access = runtime.INDOOR_ACCESS;
    let key = (access?.revision | 0) + ':' + solids.length + ':';
    for (let i = 0; i < solids.length; i++) if (solids[i].off) key += i + ',';
    // A box was added or removed: the remembered footprints may miss it, so start over (rare).
    if (solids.length !== solidCount) { solidCount = solids.length; cacheEpoch++; offWas = new Uint8Array(solidCount); offBoxes.clear(); }
    if (key === worldKey) return;
    worldKey = key; worldStamp++; roomsSeen = access?.revision | 0;
    for (let i = 0; i < solids.length; i++) { const off = solids[i].off ? 1 : 0; if (off !== offWas[i]) { offWas[i] = off; offBoxes.add(solids[i]); } }
    if (access?.snapshot) {
      const rooms = access.snapshot();
      if (!roomBoxes) roomBoxes = rooms;
      roomEntered = rooms.map(room => !!room.entered);
    }
  }
  // The boxes and rooms an edge's flight can touch: its footprint, padded by the body and a small margin.
  function footprint(edge) {
    const from = nodes[edge.from], to = nodes[edge.to], pad = body.r + .5;
    const minX = Math.min(from.x, to.x) - pad, maxX = Math.max(from.x, to.x) + pad;
    const minZ = Math.min(from.z, to.z) - pad, maxZ = Math.max(from.z, to.z) + pad;
    // Room rules test the flight's centre line only (no body radius), so use its exact extent: a jump along a
    // roof edge does not depend on the room below it.
    const rise = edge.kind === 6 ? 1.3 + Math.max(0, to.y - from.y) * .5 : .5, slack = .05;
    const lowY = Math.min(from.y, to.y) - slack, highY = Math.max(from.y, to.y) + rise + slack;
    const x0 = Math.min(from.x, to.x) - slack, x1 = Math.max(from.x, to.x) + slack;
    const z0 = Math.min(from.z, to.z) - slack, z1 = Math.max(from.z, to.z) + slack;
    const rooms = [];
    if (roomBoxes) for (let i = 0; i < roomBoxes.length; i++) {
      const b = roomBoxes[i];
      if (x1 > b.minX && x0 < b.maxX && z1 > b.minZ && z0 < b.maxZ && highY >= b.minY && lowY < b.maxY) rooms.push(i);
    }
    return { epoch: cacheEpoch, stamp: -1, sig: null, valid: false, boxes: [...runtime.near(minX, minZ, maxX, maxZ)], rooms,
      cost: 0, costLoad: undefined, costGravity: NaN };
  }
  function signature(entry) {
    let sig = '';
    const boxes = entry.boxes;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].off) sig += i + ',';
    for (const id of entry.rooms) sig += roomEntered[id] ? 'e' : 'c';
    return sig;
  }
  function validate(edge) {
    const begin = performance.now(), from = nodes[edge.from], to = nodes[edge.to];
    let valid = !!from && !!to && (edge.kind === 6 ? leapOK(edge, edge.len, to.y - from.y)
      : edge.len <= config.dropAcross && from.y - to.y > .1 && from.y - to.y <= config.drop);
    // 隙間の辺（edge.gap）は、細い板の縁の点からも跳ぶ（点は網が床の上に置いた物）
    if (valid) valid = (edge.gap || landing(from)) && sweep(standing, action({ ...from, y: standAt(from, edge) + .003 }, to, edge.kind, edge));
    stats.checked++; stats.maxValidationMs = Math.max(stats.maxValidationMs, performance.now() - begin);
    return valid;
  }
  function entryFor(edge) {
    worldSync(game.ceRef());
    let entry = cache.get(edge);
    if (entry && entry.epoch === cacheEpoch && entry.stamp === worldStamp) return entry;
    if (!entry || entry.epoch !== cacheEpoch) { entry = footprint(edge); cache.set(edge, entry); }
    const sig = signature(entry);
    if (sig !== entry.sig) { entry.sig = sig; entry.valid = answerFor(edge, entry, sig); }
    entry.stamp = worldStamp;
    return entry;
  }
  // 12/29: an edge beside a building has one answer while the building is closed and one after the runner has walked in, and the change comes
  // in one frame: 630 flights beside the central building (15-20 ms on a desktop, in the middle of the climb to the east beam). Both answers
  // are kept, and the second one is worked out ahead of time (warm). While worldSync has not noticed the door yet, nothing is kept.
  function answerFor(edge, entry, sig) {
    if (!entry.rooms.length || (runtime.INDOOR_ACCESS?.revision | 0) !== roomsSeen) return validate(edge);
    const known = entry.known ||= new Map(); let valid = known.get(sig);
    if (valid === undefined) { valid = validate(edge); if (known.size > 7) known.clear(); known.set(sig, valid); }
    return valid;
  }
  function answerOpen(edge, entry) {
    const access = runtime.INDOOR_ACCESS; if (!entry.rooms.length || !access?.asIfEntered || (access.revision | 0) !== roomsSeen) return;
    let sig = ''; for (let i = 0; i < entry.boxes.length; i++) if (entry.boxes[i].off) sig += i + ',';
    sig += 'e'.repeat(entry.rooms.length);
    const known = entry.known ||= new Map(); if (!known.has(sig)) known.set(sig, access.asIfEntered(entry.rooms, () => validate(edge)));
  }
  const usable = edge => entryFor(edge).valid;
  // 体の大きさを変えて同じ確かめをする（付きまといは半径 0.42・高さ 2.4 m）。ふつうの体で通る辺だけを、体ごとに 1 回ずつ確かめて覚える
  // （周りの箱が変わったら確かめ直す）。踏み切りの床に体が乗るか（startTraversal と同じ landing）と、体の通り道（sweep）。
  // 12/09、付きまといが体の大きさで断られる跳びを道に選び、縁から歩いて落ちるのを防ぐ（docs/DEAD_ENDS_2026-12-08.md 12 章）。
  const bodyCache = new WeakMap();
  function usableFor(edge, body) {
    if (!owns(edge)) return true;
    const entry = entryFor(edge);
    if (!entry.valid) return false;
    let memo = bodyCache.get(edge);
    if (!memo || memo.sig !== entry.sig || memo.r !== body.r || memo.h !== body.h) {
      const from = nodes[edge.from], to = nodes[edge.to];
      memo = { sig: entry.sig, r: body.r, h: body.h,
        valid: (edge.gap || landing(from, body.r)) && sweep(body, action({ ...from, y: standAt(from, edge) + .003 }, to, edge.kind, edge)) };
      bodyCache.set(edge, memo);
    }
    return memo.valid;
  }
  function edgeCost(edge) {
    if (edge?.kind === 5) return window.skyZombieLadders?.edgeCost(edge) ?? null;
    if (!owns(edge)) return null;
    return leapCost(edge) + (edge.jamT > game.ceRef() ? 80 : 0);
  }
  // The cost of a leap/drop edge of ours, without the "jammed" surcharge (the only part that changes with time alone).
  function leapCost(edge) {
    if (runtime.INDOOR_ACCESS?.edgeAllowed && !runtime.INDOOR_ACCESS.edgeAllowed(edge, runtime.NAV)) return Infinity;
    const entry = entryFor(edge);
    if (!entry.valid) return Infinity;
    // Match movement time in the metre-scaled walking field, including the
    // take-off cue and the existing recovery after a higher drop.
    const load = edge.kind === 6 ? leapLoad() : null, gravity = game.U.gravity;
    if (entry.costLoad !== load || entry.costGravity !== gravity) {
      const a = action(nodes[edge.from], nodes[edge.to], edge.kind, edge);
      // A failed leap costs about ten seconds of climbing back (60 in walking-field units).
      entry.cost = (a.wait + a.dur * (load?.slow || 1) + (edge.kind === 7 ? .55 : 0)) * 6 + (load ? load.fail * (window.skyFord?.(nodes[edge.from], nodes[edge.to]) ? 12 : 60) : 0);   // 寺の遣水は深さ 1.8 m：落ちても約 2 秒で上がれる（12/25）
      entry.costLoad = load; entry.costGravity = gravity;
    }
    return entry.cost;
  }
  // 12/24 (docs/DEVICE_FPS_2026-12-24.md): one path search asks the cost of about 7,700 leap/drop edges (temple 5,500), which was half of
  // its time; on slow PCs a search stops the game for 13-80 ms, several times a second. The answers only change with the boxes and rooms
  // (worldStamp, cacheEpoch, revision), the difficulty (load) and gravity, so the page's search (index.html `so`) keeps them until one of
  // those does. NaN = not asked yet. null = not in use (missions, ?leapMemo=0). The fields are bit-identical (bench/leap-memo-browser.cjs).
  const leapMemo = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('leapMemo') === '0' ? null : new Float64Array(edges.length).fill(NaN);
  // 12/29: a door, a broken window or a building entered used to throw all of them away (25-50 ms on an iPhone, with the walking edges).
  // An answer only depends on the boxes and rooms under the edge's own flight (entryFor), so only the edges beside what changed are asked again.
  let memoWorld = -1, memoEpoch = -1, memoRooms = -1, memoSeen = -1, memoLoad, memoGravity = NaN, besideRooms = null;
  function leapCosts() {
    if (!leapMemo || !active()) return null;
    worldSync(game.ceRef());
    const access = runtime.INDOOR_ACCESS, revision = access?.revision | 0, load = leapLoad(), gravity = game.U.gravity;
    if (memoWorld === worldStamp && memoEpoch === cacheEpoch && memoRooms === revision && memoLoad === load && memoGravity === gravity) return leapMemo;
    if (memoEpoch !== cacheEpoch || memoLoad !== load || memoGravity !== gravity || memoRooms !== revision && !access?.roomEdges) { leapMemo.fill(NaN); besideRooms = null; }
    else {
      if (memoRooms !== revision || memoSeen !== roomsSeen) {   // twice: when it is entered, and when worldSync notices (up to .25 s later; until then entryFor answers with the closed room)
        for (const id of access.roomEdges(runtime.NAV)) leapMemo[id] = NaN;
        if (!besideRooms) { besideRooms = []; for (let id = 0; id < edges.length; id++) if (leapMemo[id] !== leapMemo[id] || leapMemo[id] >= 0 && !(cache.get(edges[id])?.rooms.length === 0)) besideRooms.push(id); }
        for (const id of besideRooms) leapMemo[id] = NaN;
      }
      if (offBoxes.size) for (let id = 0; id < edges.length; id++) if (leapMemo[id] >= 0) {
        const boxes = cache.get(edges[id])?.boxes; let beside = !boxes;
        for (let i = 0; !beside && i < boxes.length; i++) beside = offBoxes.has(boxes[i]);
        if (beside) leapMemo[id] = NaN;
      }
    }
    offBoxes.clear(); memoWorld = worldStamp; memoEpoch = cacheEpoch; memoRooms = revision; memoSeen = roomsSeen; memoLoad = load; memoGravity = gravity;
    return leapMemo;
  }
  function bestEdge(source, field, cost) {
    let best = field[source] + .05, result = -1;
    for (const id of out[source] || []) {
      const edge = edges[id], value = cost(edge) + field[edge.to];
      if (edge.jamT <= game.ceRef() || !edge.jamT) if (value < best) { best = value; result = id; }
    }
    return result;
  }
  function afterPick(enemy, field, cost) {
    if (!active() || enemy.edge < 0) { plans.delete(enemy); return; }
    const base = runtime.FIELD, edge = edges[enemy.edge];
    if (!enemy.stalker && !enemy.dropper && !window.skyDecoy?.targetFor(enemy) && field !== base && Number.isFinite(base[enemy.node]) &&
        cost(edge) + base[edge.to] > base[enemy.node] + config.flankDetour) {
      const best = bestEdge(enemy.node, base, cost);
      if (best >= 0) { enemy.edge = best; field = base; stats.boundedFlanks++; }
    }
    plans.set(enemy, { field, cost, point: null });
  }
  function topUnder(enemy, x, z, limit) {
    const r = enemy.r; let best = null;
    for (const b of runtime.near(x - r, z - r, x + r, z + r)) if (!b.off && b.maxY <= limit && x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ && (best === null || b.maxY > best)) best = b.maxY;
    return best;
  }
  // 段の横腹など、点と点は 1 歩の高さでも、線の上を体が通れない道（旧市街 5,557 本中 50 本・寺 16,242 本中 97 本）。
  const isStep = edge => { const dy = Math.abs(nodes[edge.from].y - nodes[edge.to].y); return edge.kind === 0 && !edge.door && dy >= .05 && dy <= .9; };
  function stepShut(enemy, edge) {
    const a = nodes[edge.from], b = nodes[edge.to];
    const footing = window.skyZombieFooting, len = Math.hypot(b.x - a.x, b.z - a.z) || 1, px = -(b.z - a.z) / len, pz = (b.x - a.x) / len;
    const free = (x, y, z) => climb.clearLine(enemy, { x, y, z }, { x, y, z }), top = (x, z, y) => topUnder(enemy, x, z, y);
    for (const o of [0, .25, -.25, .5, -.5]) {
      const p = { x: a.x + px * o, y: 0, z: a.z + pz * o }, q = { x: b.x + px * o, y: 0, z: b.z + pz * o };
      p.y = top(p.x, p.z, a.y + .45); q.y = top(q.x, q.z, b.y + .45);
      if (p.y !== null && q.y !== null && footing.climbable(p, q, free, top)) return false;
    }
    return true;
  }
  // 12/29: 階段のそばでは 1 回に 200 本ほど確かめる（iPhone で 28 ms、追手が 0.5 秒つかえるたび）。答えは、まわりの箱と建物の開閉・体の大きさだけで決まるので、
  // 体の大きさごとに覚えて（0＝まだ・1＝通れる・2＝通れない）、変わった箱・建物のそばだけ忘れる。
  const stepKnown = new Map(); let stepIds = null, stepOff = null, stepRooms = null, stepRevision = -1;
  function forgetSteps(b, low = -Infinity, high = Infinity) {
    for (const id of stepIds) {
      const a = nodes[edges[id].from], c = nodes[edges[id].to];
      if (Math.max(a.x, c.x) + 1 < b.minX || Math.min(a.x, c.x) - 1 > b.maxX || Math.max(a.z, c.z) + 1 < b.minZ || Math.min(a.z, c.z) - 1 > b.maxZ ||
        Math.min(a.y, c.y) - 1 > high || Math.max(a.y, c.y) + 1 < low) continue;
      for (const known of stepKnown.values()) known[id] = 0;
    }
  }
  function stepSync() {
    const solids = game.jn || [], access = runtime.INDOOR_ACCESS;
    if (!stepIds || stepOff.length !== solids.length) {
      stepIds = []; for (let id = 0; id < edges.length; id++) if (isStep(edges[id])) stepIds.push(id);
      stepKnown.clear(); stepOff = Uint8Array.from(solids, b => b.off ? 1 : 0);
    }
    for (let i = 0; i < solids.length; i++) if (stepOff[i] !== (solids[i].off ? 1 : 0)) { stepOff[i] ^= 1; forgetSteps(solids[i]); }
    if (access && stepRevision !== access.revision) {
      const rooms = access.snapshot?.() || []; if (!stepRooms) stepKnown.clear();
      rooms.forEach((room, i) => { if (stepRooms && stepRooms[i]?.entered !== room.entered) forgetSteps(room, room.minY, room.maxY); });
      stepRooms = rooms; stepRevision = access.revision;
    }
  }
  function stepBlocked(enemy, id) {   // stepSync を先に呼ぶ
    const edge = edges[id]; if (!isStep(edge)) return false;
    if (enemy.r > .5 || enemy.passRail) return stepShut(enemy, edge);
    const kind = enemy.r + ',' + enemy.h; let known = stepKnown.get(kind);
    if (!known) stepKnown.set(kind, known = new Uint8Array(edges.length));
    if (!known[id]) known[id] = stepShut(enemy, edge) ? 2 : 1;
    return known[id] === 2;
  }
  // 止まった道を 20 秒閉じる。隣の「体が通れない段の道」も一緒に閉じる（1 本ずつだと、同じ壁に何度も向かう）。
  function shutAround(enemy, id) {
    const until = game.ceRef() + 20, seen = new Set([edges[id].from, edges[id].to]);
    runtime.jamNavigationEdge?.(id, until); stats.cornersShut = (stats.cornersShut || 0) + 1;
    stepSync(); const spots = [...seen].map(n => nodes[n]);
    for (let n = 0; n < nodes.length; n++) {
      if (!spots.some(s => Math.abs(nodes[n].x - s.x) <= 3 && Math.abs(nodes[n].z - s.z) <= 3 && Math.abs(nodes[n].y - s.y) <= 1.5)) continue;
      for (const e of out[n] || []) if (e !== id && stepBlocked(enemy, e)) { runtime.jamNavigationEdge?.(e, until); stats.stepsShut = (stats.stepsShut || 0) + 1; }
    }
  }
  // 2026-12-21：角に当たって進めない間は、角の先が見える所へ先に回り込む（zombie-footing.js の corner）。
  function waypoint(enemy, edge) {
    const usual = plannedWaypoint(enemy, edge), footing = window.skyZombieFooting;
    if (!footing?.corner || edge.kind !== 0 || edge.door && !edge.door.off || !active() || !plans.get(enemy)) return usual;
    const id = enemy.edge;
    return footing.corner(enemy, usual || nodes[edge.to], game.ceRef(), (a, b) => Math.abs(a.y - b.y) <= .12 ? climb.clearLine(enemy, a, b, true) : footing.climbable(a, b,
      (x, y, z) => climb.clearLine(enemy, { x, y, z }, { x, y, z }), (x, z, y) => topUnder(enemy, x, z, y)), () => {
      shutAround(enemy, id); enemy.navT = 0;
    }) || usual;
  }
  // 2026-12-22：経路の点が無いくぼみで進めない追手は、見える一番近い点へ戻る（zombie-footing.js の wayBack）。
  function wayBack(enemy) {
    if (!active() || enemy.node >= 0 || !enemy.onGround) return null;
    return window.skyZombieFooting?.wayBack?.(enemy, nodes, game.ceRef(), (a, b) => climb.clearLine(enemy, a, b, true)) || null;
  }
  function plannedWaypoint(enemy, edge) {
    if (edge.kind === 5 && window.skyZombieLadders?.enabled()) return window.skyZombieLadders.waypoint(enemy, edge);
    const plan = plans.get(enemy);
    if (!active() || edge.kind !== 0 || !plan) return null;
    if (plan.point) return plan.point;
    let node = nodes[edge.to], best = null;
    for (let i = 0; i < config.lookAhead; i++) {
      if (Math.abs(node.y - enemy.pos.y) > .12 || !climb.clearLine(enemy, enemy.pos, { x: node.x, y: node.y + .003, z: node.z }, true)) break;
      best = node;
      const id = bestEdge(node.id, plan.field, plan.cost), next = edges[id];
      if (!next || next.kind !== 0) break;
      node = nodes[next.to];
    }
    if (best && best.id !== edge.to) { plan.point = best; stats.shortcuts++; return best; }
    return null;
  }
  function directChase(enemy, target) {
    if (!active()) return true;
    const old = direct.get(enemy), now = game.ceRef();
    if (old && now < old.until && distance(old.from, enemy.pos) < .3 && distance(old.target, target) < .3) return old.clear;
    const clear = Math.abs(enemy.pos.y - target.y) < .35 && climb.clearLine(enemy, enemy.pos, target, true);
    direct.set(enemy, { from: { ...enemy.pos }, target: { ...target }, until: now + .12, clear });
    return clear;
  }
  function startTraversal(enemy, edge) {
    const from = nodes[edge.from], to = nodes[edge.to];
    if (!enemy.onGround || enemy.h < 1 || Math.hypot(enemy.pos.x - from.x, enemy.pos.z - from.z) > 1.1 || Math.abs(enemy.pos.y - from.y) > .35) return false;
    const across = Math.hypot(to.x - enemy.pos.x, to.z - enemy.pos.z);
    // 2026-12-25：切妻の棟は平らな幅が狭い（家 #67 は ±0.29 m）。追手は点の 0.3 m ほど手前で行き先を替えるので、足元が「平らでない」と断られ、
    // 斜面を歩いて下り、斜面の点から見た最短（棟へ戻る）で引き返す、を 12/22 からくり返していた。点そのものから跳べる辺は、点のすぐそばなら始める（飛ぶ道は下の sweep が確かめる）。
    const footing = edge.gap || landing(enemy.pos, enemy.r) || Math.hypot(enemy.pos.x - from.x, enemy.pos.z - from.z) < .5 && landing(from, enemy.r);
    if (!footing || (edge.kind === 6 ? (edge.gap ? !leapOK(edge, across, to.y - enemy.pos.y, .4) : across > config.jump + .4 || Math.abs(to.y - enemy.pos.y) > config.rise + .1)
      : across > config.dropAcross + .4 || enemy.pos.y - to.y > config.drop + .35)) return false;
    const a = action(enemy.pos, to, edge.kind, edge);
    if (!sweep(enemy, a)) {
      runtime.jamNavigationEdge?.(enemy.edge, game.ceRef() + 20); enemy.edge = -1; enemy.navT = 0; stats.blocked++; return false;
    }
    if (game.Jt.some(other => other !== enemy && !other.dead && !other.remove &&
        Math.abs(other.pos.y - to.y) < 1.5 && Math.hypot(other.pos.x - to.x, other.pos.z - to.z) < enemy.r + other.r + .1)) return false;
    enemy.act = a; enemy.vel.set(0, 0, 0); enemy.onGround = false; enemy.atkT = 0;
    stats[edge.kind === 6 ? 'jumps' : 'drops']++; return true;
  }
  // Highest surface under a point, if it is a real drop (at least 1.5 m below the lower end).
  function floorBelow(p, limit) {
    let best = null;
    for (const b of runtime.near(p.x, p.z, p.x, p.z)) {
      if (b.off || p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ) continue;
      if (b.maxY <= limit && (best === null || b.maxY > best)) best = b.maxY;
    }
    return best;
  }
  function failLeap(enemy, a) {
    const dx = a.tx - a.sx, dz = a.tz - a.sz, length = Math.hypot(dx, dz) || 1;
    enemy.act = null; enemy.onGround = false; enemy.navT = 0; enemy.edge = -1;
    enemy.vel.set(dx / length * 1.2, -1.5, dz / length * 1.2);
    stats.fellShort++;
  }
  // Applies to every gap jump, including the western district's authored ones. Pounce
  // lunges are attacks, not crossings, and stalkers are special; both are left alone.
  function loadLeap(enemy, a) {
    if (a.loaded) { if (a.failAt && a.t >= a.failAt) failLeap(enemy, a); return; }
    a.loaded = true;
    const load = leapLoad();
    if (!load || !active() || a.pounce || enemy.stalker) return;
    a.dur *= load.slow; a.wait = Math.max(a.wait || 0, .3); stats.slowedLeaps++;
    if (Math.random() >= load.fail) return;
    const at = .5 + Math.random() * .12, point = traversalPoint(a, at);
    // Only a real gap can swallow the jump: there must be ground well below both ends.
    const floor = floorBelow(point, Math.min(a.sy, a.ty) - 1.5);
    if (floor !== null && point.y - floor <= 16) a.failAt = at;
  }
  function beforeStep(enemy, dt) {
    if (enemy.act?.kind === 'leap') loadLeap(enemy, enemy.act);
    const a = enemy.act;
    if (a?.localTraversal) return;
    if (!a?.pursuitTraversal) return;
    const next = traversalPoint(a, Math.min(1, a.t + dt / a.dur));
    if (enemy.dead || enemy.stun > 0 || flashbang.blinded(enemy) || !landing({ x: a.tx, y: a.ty, z: a.tz }, enemy.r) || !climb.clearLine(enemy, enemy.pos, next)) {
      enemy.act = null; enemy.onGround = false; enemy.navT = 0; enemy.vel.set(0, 0, 0); stats.interrupted++;
    }
  }
  function queueDelay(enemy) {
    const plan=plans.get(enemy);let edge=edges[enemy.edge];
    for(let i=0;edge&&i<config.lookAhead;i++){
      if(edge.kind===5)return window.skyZombieLadders?.queueDelay(enemy,edge)||0;
      if(edge.kind!==0||!plan)break;
      edge=edges[bestEdge(edge.to,plan.field,plan.cost)];
    }
    return 0;
  }
  // Spread the first sweep of every leap/drop edge over idle time (the home screen, the first seconds of a run),
  // so the first path search of a run does not do all of them in one frame.
  let warmAt = 0, warmEpoch = -1;
  function warm(budgetMs = 3) {
    if (!active()) return true;
    if (warmEpoch !== cacheEpoch) { warmEpoch = cacheEpoch; warmAt = 0; }
    const begin = performance.now();
    while (warmAt < edges.length) {
      const edge = edges[warmAt++];
      if (edge.kind !== 6 && edge.kind !== 7) continue;
      if (owns(edge)) entryFor(edge);
      if ((warmAt & 15) === 0 && performance.now() - begin >= budgetMs) return false;
    }
    return true;
  }
  // 付きまといの体の跳びの判定もホームで先に済ませる（12/09、docs/DEAD_ENDS_2026-12-08.md 12-5。home-warm.js）。
  let bodyWarmAt = 0, bodyWarmEpoch = -1;
  // 12/29: what a run otherwise asks for in one frame: the flights beside a building once the runner has walked in, then the steps no body can pass
  // (home-warm.js, after everything the start needs). true = done.
  let restAt = 0, restEpoch = -1;
  function warmRest(budgetMs = 3) {
    if (!active()) return true;
    if (restEpoch !== cacheEpoch) { restEpoch = cacheEpoch; restAt = 0; }
    const begin = performance.now(); stepSync();
    while (restAt < edges.length * 2) {
      const id = restAt % edges.length, edge = edges[id], second = restAt++ >= edges.length;
      if (second) { if (isStep(edge)) stepBlocked(standing, id); else continue; }
      else if ((edge.kind === 6 || edge.kind === 7) && owns(edge)) answerOpen(edge, entryFor(edge)); else continue;
      if ((budgetMs < 2 || (restAt & 7) === 0) && performance.now() - begin >= budgetMs) return false;   // 12/30 プレイ中（1 コマ 1 ms 弱）は 1 つごとに時計を見る
    }
    return true;
  }
  function warmBody(body, budgetMs = 3) {
    if (!active()) return true;
    if (bodyWarmEpoch !== cacheEpoch) { bodyWarmEpoch = cacheEpoch; bodyWarmAt = 0; }
    const begin = performance.now();
    while (bodyWarmAt < edges.length) {
      const edge = edges[bodyWarmAt++];
      if (edge && (edge.kind === 6 || edge.kind === 7)) usableFor(edge, body);
      if ((bodyWarmAt & 15) === 0 && performance.now() - begin >= budgetMs) return false;
    }
    return true;
  }
  return { config, stats, owns, edgeCost, leapCost, leapCosts, usableFor, warmBody, validateFresh: validate, stepBlocked(enemy, id) { stepSync(); return stepBlocked(enemy, id); }, stepShut, warm, warmRest, afterPick, waypoint, wayBack, directChase, startTraversal, beforeStep, sweep, queueDelay };
}
