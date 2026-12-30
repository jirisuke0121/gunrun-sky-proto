// Recovery after a stalled chase, at any elevation. Surfaces never enter the shared path graph.
export function createZombieClimb(game, runtime, flashbang) {
  const { ri, c: realPlayer, z: run, Jt: zombies, jn: solids, Geom: { Vector3 } } = game;
  const config = Object.freeze({ wait: 4, speed: 0.8, retry: 1.5, scanGap: 0.12, scanMs: 2, candidatesPerFrame: 12,
    planRadius: 40, planCandidates: 192, planGain: .75, planInterval: 1.5 });
  const stats = { scans: 0, started: 0, finished: 0, interrupted: 0, candidates: 0, maxScanMs: 0, navDrops: 0, faster: 0, lineHits: 0, lineMisses: 0, targetBuilds: 0 };
  const tracks = new WeakMap(), rigs = new WeakMap(), dropProbes = new WeakMap();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const point = (x, y, z) => ({ x, y, z });
  const distanceToTop = (p, b) => Math.hypot(p.x - clamp(p.x, b.minX, b.maxX), p.z - clamp(p.z, b.minZ, b.maxZ));
  const faces = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];
  const overlap = (a, b) => a.minX <= b.maxX + .01 && a.maxX >= b.minX - .01 && a.minZ <= b.maxZ + .01 && a.maxZ >= b.minZ - .01;
  const columns = new Map();
  // Index solid faces once, including low ledges and long walls. A real landing
  // and a supported approach decide usability, rather than a height threshold.
  // Boundary rocks, moving doors and props are not chase-recovery surfaces.
  for (const b of solids) {
    if (b.canyonTier === 'wall' || !['slab', 'mono', 'beam'].includes(b.type) || b.maxY <= b.minY) continue;
    const caps = [...new Set(runtime.near(b.minX - 0.01, b.minZ - 0.01, b.maxX + 0.01, b.maxZ + 0.01))]
      .filter(cap => !cap.off && cap.type !== 'mono' && cap.type !== 'door' && cap.type !== 'prop' &&
        cap.maxY >= b.minY && cap.minY <= b.maxY + 0.05 && overlap(b, cap));
    if (!caps.includes(b)) caps.push(b);
    if (caps.length) columns.set(b, caps);
  }
  let nextScan = 0, scan = null, pumpedAt = -Infinity;
  let targetTime = -Infinity, targetTop = null;
  const targetKey = [];
  // `${a}` === `${b}` for numbers: equal values (0 and -0 alike) or both NaN.
  const same = (a, b) => a === b || (a !== a && b !== b);
  const targetFor = enemy => window.skyZombieSearch ? window.skyZombieSearch.recoveryTarget(enemy) : realPlayer;
  const fieldFor = enemy => window.skyZombieSearch ? window.skyZombieSearch.recoveryField(enemy) : runtime.FIELD;
  const walkSpeed = enemy => enemy.stalker ? game.U?.stalkerSpeed || 5 :
    window.skyChallenge?.speed?.(enemy.speedMul || 1, game.U?.zombieSpeed || 6) || 6;
  function walkingETA(enemy) {
    const node = runtime.nodeAt(enemy.pos.x, enemy.pos.y, enemy.pos.z);
    return wallTarget(enemy) || node < 0 ? Infinity : (fieldFor(enemy)?.[node] ?? Infinity) / walkSpeed(enemy) +
      (window.skyZombieRouting?.queueDelay?.(enemy) || 0);
  }
  const approachNodes = new Map();
  let approachGoal = null;

  // One axis of a sweep: narrows [enter, leave], the part of the line that is inside the slab lo..hi. false = never inside.
  // 12/29: plain numbers, no arrays. This runs for every box beside every line a chaser tries, and the little arrays it used to
  // build were a third of all the garbage of a frame (170 of 535 KB); clearing garbage is what stops a phone for a moment.
  let enter = 0, leave = 1;
  function narrow(origin, end, lo, hi, strict) {
    const delta = end - origin;
    if (Math.abs(delta) < 1e-9) return !(strict ? origin <= lo || origin >= hi : origin < lo || origin > hi);
    const t0 = (lo - origin) / delta, t1 = (hi - origin) / delta;
    enter = Math.max(enter, Math.min(t0, t1));
    leave = Math.min(leave, Math.max(t0, t1));
    return !(strict ? enter >= leave : enter > leave);
  }
  const from = [], upto = [];   // the stretches of the line with a floor under them (clearLineRaw)
  // A navigationTargets rebuild asks the same body sweeps over and over (about 13x
  // in a replay of a player standing off-graph at the old-town west edge, 150-250ms
  // per rebuild). A sweep depends only on its arguments, the boxes' off flags, the
  // box list and which rooms are entered, so within a rebuild its answer is reused
  // and re-checked against that state. Exact comparison of every input, no hashing
  // shortcuts: a slot that does not match is simply recomputed.
  const LINE_SLOTS = 1 << 16, lineScratch = new Float64Array(8), lineWords = new Uint32Array(lineScratch.buffer);
  let lineKeys = null, lineValue = null, lineState = '', lineMemoOn = false, lineMemoAllowed = true;
  function lineMemoSync() {
    let off = '';
    for (let i = 0; i < solids.length; i++) if (solids[i].off) off += i + ',';
    const state = (runtime.INDOOR_ACCESS?.revision | 0) + ':' + solids.length + ':' + off;
    if (!lineKeys) { lineKeys = new Float64Array(LINE_SLOTS * 8); lineValue = new Uint8Array(LINE_SLOTS); }
    if (state !== lineState) { lineValue.fill(0); lineState = state; }
  }
  function clearLine(enemy, a, b, grounded = false) {
    if (!lineMemoOn) return clearLineRaw(enemy, a, b, grounded);
    const k = lineScratch;
    k[0] = a.x; k[1] = a.y; k[2] = a.z; k[3] = b.x; k[4] = b.y; k[5] = b.z; k[6] = enemy.r; k[7] = enemy.h + (enemy.passRail ? 1000 : 0);
    let hash = grounded ? 0x2545f491 : 0x1b873593;
    for (let i = 0; i < 16; i++) hash = Math.imul(hash ^ lineWords[i], 0x9e3779b1) ^ (hash >>> 15);
    const slot = hash & (LINE_SLOTS - 1), base = slot * 8, stored = lineValue[slot];
    if (stored !== 0 && ((stored - 1) & 2 ? grounded : !grounded) && lineKeys[base] === k[0] && lineKeys[base + 1] === k[1] &&
        lineKeys[base + 2] === k[2] && lineKeys[base + 3] === k[3] && lineKeys[base + 4] === k[4] &&
        lineKeys[base + 5] === k[5] && lineKeys[base + 6] === k[6] && lineKeys[base + 7] === k[7]) {
      stats.lineHits++; return ((stored - 1) & 1) === 1;
    }
    stats.lineMisses++;
    const result = clearLineRaw(enemy, a, b, grounded);
    for (let i = 0; i < 8; i++) lineKeys[base + i] = k[i];
    lineValue[slot] = 1 + (grounded ? 2 : 0) + (result ? 1 : 0);
    return result;
  }
  function clearLineRaw(enemy, a, b, grounded = false) {
    if (runtime.INDOOR_ACCESS?.allowsMove && !runtime.INDOOR_ACCESS.allowsMove(a, b)) return false;
    // Exact body sweeps and floor-coverage intervals, instead of samples every
    // 18cm. Cost depends on nearby geometry, not on the height of the wall.
    const r = enemy.r, h = enemy.h, list = runtime.near(Math.min(a.x, b.x) - r, Math.min(a.z, b.z) - r,
      Math.max(a.x, b.x) + r, Math.max(a.z, b.z) + r); let count = 0;
    for (let i = 0; i < list.length; i++) {
      const box = list[i]; if (box.off) continue;
      if (enemy.passRail && box.type === 'rail') continue;   // 12/10 塔の登り：高欄を越える弧（zombie-hang.js の over）は高欄の当たり（架木の上の見えない 0.4 m）を通ってよい
      enter = 0; leave = 1;
      if (narrow(a.x, b.x, box.minX - r, box.maxX + r, true) && narrow(a.y + 0.012, b.y + 0.012, box.minY - h, box.maxY, true) &&
          narrow(a.z, b.z, box.minZ - r, box.maxZ + r, true)) return false;
      if (grounded) {
        // Match the actual capsule/AABB motor: a grounded actor may have
        // its centre beyond a lip while part of its feet still overlaps it.
        enter = 0; leave = 1;
        if (narrow(a.x, b.x, box.minX - r + .0001, box.maxX + r - .0001, false) && narrow(a.z, b.z, box.minZ - r + .0001, box.maxZ + r - .0001, false) &&
            narrow(a.y, b.y, box.maxY - 0.1, box.maxY + 0.35, false)) {
          let k = count++; for (; k > 0 && from[k - 1] > enter; k--) { from[k] = from[k - 1]; upto[k] = upto[k - 1]; }   // kept in order of where they start
          from[k] = enter; upto[k] = leave;
        }
      }
    }
    if (grounded) {
      let covered = 0;
      for (let i = 0; i < count; i++) {
        if (from[i] > covered + 1e-7) return false;
        covered = Math.max(covered, upto[i]);
        if (covered >= 1) return true;
      }
      return false;
    }
    return true;
  }
  function facePoint(b, n, enemy, inset = false, pad = enemy.r + 0.09) {
    const along = Math.min(pad, (n.x ? b.maxZ - b.minZ : b.maxX - b.minX) / 2);
    // Like the player's collision solver, a narrow cap can support the feet
    // while the body overhangs it. Keep the centre on the real cap and let
    // the full body sweep decide clearance instead of requiring a .78m top.
    const inward = Math.min(pad, (n.x ? b.maxX - b.minX : b.maxZ - b.minZ) / 2);
    const normalPad = inset ? inward : pad;
    return point(n.x ? (n.x > 0 ? b.maxX : b.minX) + n.x * normalPad * (inset ? -1 : 1) :
      clamp(enemy.pos.x, b.minX + along, b.maxX - along), enemy.pos.y,
      n.z ? (n.z > 0 ? b.maxZ : b.minZ) + n.z * normalPad * (inset ? -1 : 1) :
      clamp(enemy.pos.z, b.minZ + along, b.maxZ - along));
  }
  function sourceCost(enemy, field) {
    const source = runtime.nodeAt(enemy.pos.x, enemy.pos.y + 0.1, enemy.pos.z);
    return source >= 0 ? (field?.[source] ?? Infinity) : Infinity;
  }
  function landingNode(p, enemy) {
    const node = runtime.nodeAt(p.x, p.y + 0.1, p.z);
    return node >= 0 && Math.abs(runtime.NAV.nodes[node].y - p.y) < 0.35 && Number.isFinite(fieldFor(enemy)?.[node]) ? node : -1;
  }
  function supportingWall(body) {
    if (!body.onGround) return null;
    const { x, y, z } = body.pos;
    const radius = body.r || 0;
    let best = null, gap = radius;
    for (const cap of runtime.near(x - radius, z - radius, x + radius, z + radius)) {
      if (cap.off || !columns.has(cap) || Math.abs(y - cap.maxY) >= 0.12) continue;
      const distance = distanceToTop(body.pos, cap);
      if (distance <= gap) { best = cap; gap = distance; }
    }
    return best;
  }
  function topPath(enemy, cap, from, player = targetFor(enemy)) {
    if (!player?.onGround || Math.abs(player.pos.y - cap.maxY) > 0.12) return false;
    const goal = point(player.pos.x, cap.maxY + 0.003, player.pos.z);
    if (clearLine(enemy, from, goal, true)) return true;
    // A grounded player's body can overlap a lip even when its center is over
    // air. Route to the solid edge within attack reach of that player.
    const gap = distanceToTop(player.pos, cap);
    if (gap <= 0 || gap > (player.r || 0)) return false;
    goal.x = clamp(goal.x, cap.minX, cap.maxX);
    goal.z = clamp(goal.z, cap.minZ, cap.maxZ);
    return clearLine(enemy, from, goal, true);
  }
  function wallTarget(enemy) {
    const player = targetFor(enemy);
    if (!player) return null;
    // Same cache key as before (player position, ground contact, lost/stalker/dropper), compared field by field:
    // building the key string was a third of a navigationTargets rebuild (2026-12-04, docs/TEMPLE_PERF_2026-12-04.md).
    const k = targetKey, p = player.pos, now = game.ceRef();
    if (now === targetTime && same(k[0], p.x) && same(k[1], p.y) && same(k[2], p.z) && k[3] === player.onGround &&
        k[4] === enemy.lost && k[5] === !!enemy.stalker && k[6] === !!enemy.dropper) return targetTop;
    targetTime = now; targetTop = null;
    k[0] = p.x; k[1] = p.y; k[2] = p.z; k[3] = player.onGround; k[4] = enemy.lost; k[5] = !!enemy.stalker; k[6] = !!enemy.dropper;
    if (player.onGround && landingNode(player.pos, enemy) < 0) {
      targetTop = supportingWall(player);
    }
    return targetTop;
  }
  function approachPoints(enemy, column, start) {
    if (clearLine(enemy, enemy.pos, start, true)) return [start];
    const pad = enemy.r + 0.09; let best = null, bestLength = Infinity;
    // A straight approach to another face can cut through the pillar. Try its
    // four outside corners locally; no path-field rebuild or global search.
    for (const x of [column.minX - pad, column.maxX + pad]) for (const z of [column.minZ - pad, column.maxZ + pad]) {
      const corner = point(x, enemy.pos.y, z), length = distance(enemy.pos, corner) + distance(corner, start);
      if (length < bestLength && clearLine(enemy, enemy.pos, corner, true) && clearLine(enemy, corner, start, true)) {
        best = [corner, start]; bestLength = length;
      }
    }
    return best;
  }
  function approachOccupied(enemy, from, to) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const lengthSq = dx * dx + dz * dz;
    if (lengthSq < 1e-6) return false;
    return zombies.some(other => {
      if (other === enemy || other.dead || other.remove || !other.onGround ||
          other.pos.y >= from.y + enemy.h || other.pos.y + other.h <= from.y) return false;
      const ox = other.pos.x - from.x, oz = other.pos.z - from.z;
      const t = clamp((ox * dx + oz * dz) / lengthSq, 0, 1);
      const gap = Math.hypot(ox - dx * t, oz - dz * t);
      // Allow bodies that already overlap to move apart. Prevent a follower
      // from reserving the face while the body ahead of it still has to move.
      return gap + 0.01 < Math.min(Math.hypot(ox, oz), enemy.r + other.r + 0.03);
    });
  }
  function makeRoute(enemy, column, cap, normal, along, terrainOnly = false) {
    return makeRouteAtPad(enemy, column, cap, normal, along, terrainOnly, false) ||
      makeRouteAtPad(enemy, column, cap, normal, along, terrainOnly, true) ||
      makeRouteAtPad(enemy, column, cap, normal, along, terrainOnly, false, true) ||
      makeRouteAtPad(enemy, column, cap, normal, along, terrainOnly, true, true);
  }
  // An isolated/decorative top must not become a new dead end. FIELD is usable
  // only when it targets this enemy's observed/remembered floor.
  function topBarred(enemy, field, finish, player, node = landingNode(finish, enemy)) {
    return wallTarget(enemy) && !window.skyZombieDescent?.hasNavigationTarget?.(player) || node < 0 ||
      (field?.[node] ?? Infinity) >= sourceCost(enemy, field) - 0.5;
  }
  // The feet a route may start from, in the order they are tried: pressed to the wall, a step back, and both on the lip of the cap.
  const feet = [[false, false], [true, false], [false, true], [true, true]];
  function makeRouteAtPad(enemy, column, cap, normal, along, terrainOnly, standOff, lip = false) {
    const player = targetFor(enemy), field = fieldFor(enemy);
    if (!player) return null;
    // An enemy already pressed against the face can climb from there. Making
    // it first step backwards into the crowd can deadlock the entire queue.
    const side = normal.x || normal.z, axis = normal.x ? 'X' : 'Z';
    const gap = ((normal.x ? enemy.pos.x : enemy.pos.z) - column[(side > 0 ? 'max' : 'min') + axis]) * side;
    const pad = standOff ? enemy.r + .09 : clamp(gap, enemy.r + 0.00005, enemy.r + 0.09);
    const start = facePoint(column, normal, enemy, false, pad), outside = facePoint(cap, normal, enemy, false, pad);
    const finish = facePoint(cap, normal, enemy, true, pad); finish.y = cap.maxY + 0.003;
    // A roof's centre lane can be occupied by another solid/low ceiling while
    // its lip remains standable. Keep real foot contact and sweep the body.
    if (lip) {
      if (normal.x) finish.x = (normal.x > 0 ? cap.maxX : cap.minX) - normal.x * .01;
      else finish.z = (normal.z > 0 ? cap.maxZ : cap.minZ) - normal.z * .01;
      if (normal.x) start.z = clamp(along, column.minZ + .01, column.maxZ - .01);
      else start.x = clamp(along, column.minX + .01, column.maxX - .01);
    }
    // Keep a narrow support's tangent coordinate when traversing its overhang.
    if (normal.x) outside.z = finish.z = along;
    else outside.x = finish.x = along;
    const top = cap.maxY;
    // A positive rise describes an ascent; there is no minimum useful climb or
    // maximum height, nor any requirement for the player to be above us.
    if (top <= enemy.pos.y + 0.02) return null;
    const standing = { r: enemy.r, h: enemy.stalker ? 2.4 : 1.8 };
    // Order of the checks (2026-12-04, docs/TEMPLE_PERF_2026-12-04.md): every
    // check below only returns null or passes and changes nothing else (the
    // sweeps' memo and counters aside), so the answer does not depend on their
    // order; the order is only chosen for speed.
    // A support that ends under a deck needs room to hang below it. Without it
    // nothing else can make this a route: checked first, it is the cheapest.
    const overhang = Math.hypot(outside.x - start.x, outside.z - start.z);
    const underY = cap.minY - Math.max(standing.h, 2.05) - 0.05;
    if (overhang > 0.06 && underY < enemy.pos.y) return null;
    // The landing and the top path to the player. A pursuer's own search
    // (findRoute) asks this first, as before: it rejects most faces cheaply.
    // The shared approach search (navigationTargets, terrainOnly) asks it
    // last: there the terrain sweeps are the same lines every rebuild (memo
    // hits) and the top path, which changes whenever the player moves, is
    // only swept for faces that can be climbed at all.
    let node = -1, directTop = false;
    const topRejects = () => {
      node = landingNode(finish, enemy);
      directTop = topPath(standing, cap, finish, player);
      return !directTop && topBarred(enemy, field, finish, player, node);
    };
    if (!terrainOnly && topRejects()) return null;
    const approach = approachPoints(enemy, column, start);
    if (!approach) return null;
    const segments = approach.map(to => ({ kind: 'approach', to, normal, surface: column }));
    if (overhang > 0.06) {
      // A support ends under a deck: climb to its underside, traverse hand over
      // hand to the lip, then climb around it. Never pass through the deck.
      segments.push({ kind: 'column', to: point(start.x, underY, start.z), normal, surface: column });
      segments.push({ kind: 'hang', to: point(outside.x, underY, outside.z), normal, surface: cap });
    }
    segments.push({ kind: 'column', to: point(outside.x, top + 0.003, outside.z), normal, surface: cap });
    segments.push({ kind: 'mantle', to: finish, normal, surface: cap });
    let from = enemy.pos, length = 0, seconds = 0;
    for (const segment of segments) {
      if (!clearLine(segment.kind === 'approach' ? enemy : standing, from, segment.to)) return null;
      if (!terrainOnly && segment.kind === 'approach' && approachOccupied(enemy, from, segment.to)) return null;
      const travel = distance(from, segment.to);
      length += travel; seconds += travel / (segment.kind === 'approach' ? 1.6 : segment.kind === 'mantle' ? .65 : config.speed);
      from = segment.to;
    }
    // Do not allow two bodies to occupy the same narrow climb lane.
    if (!terrainOnly && zombies.some(other => other !== enemy && other.act?.kind === 'pillar' &&
        (other.act.column === column && other.act.normal === normal ||
         other.act.cap === cap && distance(other.act.segments.at(-1).to, finish) < enemy.r + other.r + 0.15))) return null;
    if (terrainOnly === 'terrain') return { finish, seconds };   // waysUp: the half that does not depend on the player
    if (terrainOnly && topRejects()) return null;
    return { kind: 'pillar', column, cap, normal, node, directTop, segments, index: 0,
      from: point(enemy.pos.x, enemy.pos.y, enemy.pos.z), t: 0, travel: 0, originY: enemy.pos.y,
      goal: point(player.pos.x, player.pos.y, player.pos.z),
      score: seconds + (directTop ? distance(finish, player.pos) : (field?.[node] ?? Infinity)) / walkSpeed(enemy), length, segmentTravel: 0 };
  }
  function* findRoute(enemy, opportunity = false) {
    stats.scans++;
    const player = targetFor(enemy);
    if (!player) return null;
    // A stalled pursuer may walk to a farther face. Approach paths still need
    // continuous floor and clearance: this never bridges an empty gap in air.
    const candidates = [...columns.keys()].filter(column => !column.off &&
      column.minY <= enemy.pos.y + (enemy.stalker ? 2.4 : 1.8) && column.maxY > enemy.pos.y + 0.02 &&
      (!opportunity || distanceToTop(enemy.pos, column) <= config.planRadius))
      .sort((a, b) => distanceToTop(enemy.pos, a) - distanceToTop(enemy.pos, b));
    let best = null, queued = null, checked = 0;
    const limit = opportunity ? walkingETA(enemy) - config.planGain : Infinity;
    for (const column of candidates) {
      const caps = columns.get(column);
      for (const cap of caps) for (const normal of faces) {
        if (cap.off) continue;
        const pad = enemy.r + 0.09, axis = normal.x ? 'Z' : 'X', start = facePoint(column, normal, enemy);
        const inset = Math.min(pad, (cap['max' + axis] - cap['min' + axis]) / 2);
        const base = normal.x ? start.z : start.x;
        const exits = [...new Set([base, normal.x ? player.pos.z : player.pos.x,
          (cap['min' + axis] + cap['max' + axis]) / 2, ...caps.flatMap(other => [other['min' + axis] - pad, other['max' + axis] + pad])]
          .map(v => clamp(v, cap['min' + axis] + inset, cap['max' + axis] - inset)))]
          .sort((a, b) => Math.abs(a - base) - Math.abs(b - base));
        exits.push(clamp(normal.x ? player.pos.z : player.pos.x, cap['min' + axis] + .01, cap['max' + axis] - .01));
        for (const along of exits) {
          stats.candidates++;
          const route = makeRoute(enemy, column, cap, normal, along);
          if (route && route.score < limit && (!best || route.score < best.score)) {
            best = route; best.opportunity = opportunity;
          } else if (!route) {
            // A body occupying an otherwise valid approach is a queue, not
            // missing terrain. Bound this scan too, so one blocked follower
            // cannot monopolize the shared search and starve the leaders.
            const waiting = makeRoute(enemy, column, cap, normal, along, true);
            if (waiting && waiting.score < limit && (!queued || waiting.score < queued.score)) {
              queued = waiting; queued.opportunity = opportunity;
            }
          }
          if (++checked >= config.planCandidates && (opportunity || best || queued)) return best || queued;
          yield;
        }
      }
    }
    return best || queued;
  }
  // The nodes a pursuer could climb this cap from, and the column (the wall or post under it) of each. With them, what their answers can depend on
  // (`boxes`, `rooms`: everything within the 1.5 m of a node, the body and a margin) and the answers worked out so far (`known`).
  function spotsFor(cap) {
    let candidates = approachNodes.get(cap); if (candidates) return candidates;
    candidates = []; let { minX, maxX, minZ, maxZ } = cap;
    // The floor slab may hang above a real wall/column. Search from that
    // support's foot, rather than requiring a NAV node beside the slab's
    // underside (which can be several metres above all reachable floors).
    for (const [column, caps] of columns) if (caps.includes(cap)) {
      minX = Math.min(minX, column.minX); maxX = Math.max(maxX, column.maxX); minZ = Math.min(minZ, column.minZ); maxZ = Math.max(maxZ, column.maxZ);
      // makeRouteAtPad rejects a face whose column sticks out past the cap
      // (more than 6 cm) when the 1.8 m body below cannot hang under the cap.
      // If that holds for all four faces, the node can never yield a route:
      // leave it out. On the temple map every ground node was a candidate for
      // every box standing on the ground (about 11,000 per box, 0.1-0.27 s
      // per rebuild on an iPhone). docs/TEMPLE_PERF_2026-12-04.md
      const flush = faces.some(f => Math.abs(f.x ? (f.x > 0 ? cap.maxX - column.maxX : cap.minX - column.minX)
        : (f.z > 0 ? cap.maxZ - column.maxZ : cap.minZ - column.minZ)) <= 0.061);
      const underY = cap.minY - Math.max(1.8, 2.05) - 0.05;
      for (const n of runtime.NAV.nodes) if (n.y < cap.maxY - .35 &&
        n.y + 1.8 >= column.minY && distanceToTop(n, column) <= 1.5 &&
        (flush || !(underY < n.y + 0.003))) candidates.push({ n, column });
    }
    minX -= 2.4; maxX += 2.4; minZ -= 2.4; maxZ += 2.4;
    candidates.boxes = [...new Set(runtime.near(minX, minZ, maxX, maxZ))];
    candidates.rooms = runtime.INDOOR_ACCESS?.roomsNear?.(minX, maxX, minZ, maxZ) || null;
    candidates.known = new Map();
    approachNodes.set(cap, candidates);
    return candidates;
  }
  function groundState(spots) {
    let state = solids.length + ':'; const { boxes, rooms } = spots;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].off) state += i + ',';
    if (rooms) for (let i = 0; i < rooms.length; i++) state += rooms[i].entered ? 'e' : 'c'; else state += runtime.INDOOR_ACCESS?.revision | 0;
    return state;
  }
  // 12/29: whether a body at such a node can get up each face, from which foot and in how many seconds, depends on the boxes and the rooms beside
  // it only, not on where the runner is on top. That part was swept again every half metre the runner moved on a fence, a crate or a beam (about
  // 10,000 sweeps, 28-54 ms in one frame of an iPhone). It is kept, and what is left is the walk along the top.
  // The answer of one node: for each face, the feet that work, in the order makeRoute tries them. null = no way up.
  function waysUp(n, body, column, cap) {
    let ways = null;
    for (const normal of faces) {
      const along = normal.x ? n.z : n.x; let tries = null;
      for (const [standOff, lip] of feet) { const way = makeRouteAtPad(body, column, cap, normal, along, 'terrain', standOff, lip); if (way) (tries ||= []).push(way); }
      if (tries) (ways ||= []).push(tries);
    }
    return ways;
  }
  const bodyAt = n => ({ pos: point(n.x, n.y + 0.003, n.z), r: 0.3, h: 1.8, onGround: true });
  const NOBODY = [];
  function climbable(cap) {
    const spots = spotsFor(cap), state = groundState(spots); let list = spots.known.get(state);
    if (list) return list;
    if (!spots.length || !targetFor(bodyAt(spots[0].n))) return NOBODY;
    list = []; for (const { n, column } of spots) { const ways = waysUp(n, bodyAt(n), column, cap); if (ways) list.push({ n, ways }); }
    keep(spots, state, list); return list;
  }
  function keep(spots, state, list) { if (spots.known.size > 5) spots.known.clear(); spots.known.set(state, list); }
  // The same ahead of time (home-warm.js), budgetMs at a time: every top as it is now, and then the ones beside a building as they will be once the
  // runner has walked in. true = done. A top that was not reached is worked out when it is needed.
  // 2026-12-30 (docs/PAGE_MEMORY_2026-12-30.md): the whole town (it was the 45 m around the middle: the west terraces stopped an iPhone for 30-54 ms),
  // and during a run as well: `near` (the runner) takes the closest top first and looks at the clock after every node.
  let todo = null, job = null, half = null;
  function warm(budgetMs = 3, near = null) {
    if (!lineMemoAllowed) return true;
    const begin = performance.now(), access = runtime.INDOOR_ACCESS, far = b => Math.hypot(b.minX + b.maxX, b.minZ + b.maxZ) / 2;
    if (!todo) { const tops = [...columns.keys()].sort((a, b) => far(a) - far(b)); todo = [...tops.map(cap => ({ cap, open: false })), ...tops.map(cap => ({ cap, open: true }))]; }
    if (!todo.length && !job) return true;
    lineMemoSync(); const real = lineState, late = () => performance.now() - begin >= budgetMs;
    const pick = () => {
      if (!near) return todo.shift();
      let best = 0, least = Infinity;
      for (let i = 0; i < todo.length; i++) { const { cap, open } = todo[i], d = distanceToTop(near, cap) + Math.abs(near.y - cap.maxY) + (open ? 25 : 0); if (d < least) { least = d; best = i; } }
      return todo.splice(best, 1)[0];
    };
    try {
      while (job ||= pick()) {
        const { cap, open } = job, spots = spotsFor(cap);
        const closed = open && access?.asIfEntered && spots.rooms ? spots.rooms.filter(room => !room.entered).map(room => room.id) : [];
        if (open && !closed.length) { job = null; if (late()) return !todo.length; continue; }
        const ask = work => open ? access.asIfEntered(closed, work) : work(), state = ask(() => groundState(spots));
        if (spots.known.has(state)) { job = null; if (late()) return !todo.length; continue; }
        if (half?.cap !== cap || half.state !== state) half = { cap, state, at: 0, list: [] };
        // The remembered sweeps belong to the rooms as they really are: asked as if one were open, they are kept apart (at home), or not kept (in a run, whose own sweeps are in there).
        lineMemoOn = !(open && near);
        const key = open ? real + ' as if entered ' + closed.join() : real; if (lineMemoOn && lineState !== key) { lineValue.fill(0); lineState = key; }
        const done = ask(() => {
          while (half.at < spots.length) {
            const { n, column } = spots[half.at++], ways = waysUp(n, bodyAt(n), column, cap); if (ways) half.list.push({ n, ways });
            if ((near || (half.at & 7) === 0) && late()) return half.at >= spots.length;
          }
          return true;
        });
        if (!done) return false;
        keep(spots, state, half.list); half = job = null;
        if (late()) return !todo.length;
      }
    } finally { lineMemoOn = false; }
    return true;
  }
  function fromNode(body, cap, ways) {
    const player = targetFor(body); if (!player || !ways.length) return Infinity;
    const field = fieldFor(body), standing = { r: body.r, h: 1.8 }; let best = Infinity;
    for (const tries of ways) for (const way of tries) {
      const directTop = topPath(standing, cap, way.finish, player);
      if (directTop) best = Math.min(best, (way.seconds + distance(way.finish, player.pos) / walkSpeed(body)) * 6);
      else if (topBarred(body, field, way.finish, player)) continue;
      break;
    }
    return best;
  }
  function navigationTargets() {
    // A mono roof has no NAV node. Falling back to the player's old node
    // sends pursuers away before the stall detector can ever find its wall.
    // Use ordinary, supported nodes at climbable faces as temporary goals;
    // the wall itself remains outside the shared navigation graph.
    if (run.mission || !realPlayer.onGround) return null;
    const node = runtime.nodeAt(realPlayer.pos.x, realPlayer.pos.y + 0.1, realPlayer.pos.z);
    const standingNode = node >= 0 && Math.abs(runtime.NAV.nodes[node].y - realPlayer.pos.y) < 0.35 ? node : -1;
    const cap = supportingWall(realPlayer);
    if (!cap) return null;
    if (standingNode >= 0 && !(approachGoal?.cap === cap && approachGoal.standing === standingNode &&
        distance(approachGoal.pos, realPlayer.pos) < .5)) {
      // Ordinary connected floors keep the original field. Only recover an
      // apparently valid target node when a real pursuer cannot reach it.
      if (runtime.FIELD[standingNode] !== 0 || !zombies.some(e => {
        if (e.dead || e.remove || e.stalker || !e.onGround) return false;
        const id = runtime.nodeAt(e.pos.x, e.pos.y, e.pos.z);
        return id >= 0 && !Number.isFinite(runtime.FIELD[id]);
      })) return null;
    }
    if (approachGoal?.cap === cap && game.ceRef() < approachGoal.until &&
        distance(approachGoal.pos, realPlayer.pos) < 0.5) return approachGoal.ids.length ? approachGoal.ids : null;
    const ids = [], costs = {};
    const offer = (n, best) => {
      if (!Number.isFinite(best)) return;
      if (costs[n.id] === undefined) ids.push(n.id);
      costs[n.id] = Math.min(costs[n.id] ?? Infinity, Math.round(best * 100) / 100);
    };
    stats.targetBuilds++;
    if (lineMemoAllowed) { lineMemoSync(); lineMemoOn = true; }
    try {
      // This only establishes terrain clearance. Occupied climb lanes are
      // queued later, rather than invalidating the entire approach field.
      if (lineMemoAllowed) for (const { n, ways } of climbable(cap)) offer(n, fromNode(bodyAt(n), cap, ways));
      else for (const { n, column } of spotsFor(cap)) {
        const body = bodyAt(n); let best = Infinity;
        for (const normal of faces) {
          const route = makeRoute(body, column, cap, normal, normal.x ? n.z : n.x, true);
          if (route?.directTop) best = Math.min(best, route.score * 6);
        }
        offer(n, best);
      }
    } finally { lineMemoOn = false; }
    // A NAV node on a roof can itself be isolated. Keep that true goal at zero
    // and add checked climb departures with their remaining travel cost, so
    // a normal walk never loses to a misleading zero-cost wall-foot goal.
    if (standingNode >= 0) {
      if (!ids.length) return null;
      ids.push(standingNode); costs[standingNode] = 0;
    }
    Object.defineProperty(ids, 'costs', { value: costs });
    approachGoal = { cap, standing: standingNode, pos: point(realPlayer.pos.x, realPlayer.pos.y, realPlayer.pos.z), ids, set: new Set(ids), until: game.ceRef() + config.retry };
    return ids.length ? ids : null;
  }
  function pursuing(enemy) {
    return runtime.mode === 'play' && !run.over && !run.mission && !enemy.dead && !enemy.remove &&
      zombies.includes(enemy) &&
      !enemy.rise && !enemy.fall && !enemy.guard && !!targetFor(enemy) && enemy.spawnT <= 0 &&
      enemy.stun <= 0 && !flashbang.blinded(enemy) && run.t - enemy.lastHitT > 1;
  }
  function eligible(enemy) { return pursuing(enemy) && !enemy.act && enemy.onGround && targetFor(enemy)?.onGround; }
  function startNavigationDrop(enemy) {
    // Ordinary drop links previously waited for a wall collision. At an open
    // edge there is no wall: nearest-node updates can turn the enemy back to
    // the approach node forever. Commit at the authored link's departure,
    // using the existing drop animation and a swept, supported trajectory.
    if (!eligible(enemy) || enemy.h < 1 || typeof enemy.startAct !== 'function') return false;
    const edge = runtime.NAV.E[enemy.edge];
    if (!edge || edge.kind !== 2 || edge.jamT > game.ceRef()) return false;
    const from = runtime.NAV.nodes[edge.from], to = runtime.NAV.nodes[edge.to];
    if (!from || !to || Math.hypot(enemy.pos.x - from.x, enemy.pos.z - from.z) > .9 ||
        Math.abs(enemy.pos.y - from.y) > .35 || to.y >= enemy.pos.y - .1) return false;
    const finish = point(to.x, to.y + .002, to.z);
    if (!runtime.near(to.x, to.z, to.x, to.z).some(b => !b.off &&
        Math.abs(b.maxY - to.y) < .1 && to.x >= b.minX && to.x <= b.maxX && to.z >= b.minZ && to.z <= b.maxZ)) return false;
    const now = game.ceRef(), probe = dropProbes.get(enemy);
    if (probe?.edge === edge && now < probe.next && distance(enemy.pos, probe.origin) < .2) return false;
    dropProbes.set(enemy, { edge, next: now + config.scanGap, origin: point(enemy.pos.x, enemy.pos.y, enemy.pos.z) });
    let previous = point(enemy.pos.x, enemy.pos.y, enemy.pos.z);
    const origin = previous;
    for (let i = 1; i <= 24; i++) {
      const t = i / 24, across = smooth(Math.min(1, t * 1.6));
      const next = point(origin.x + (finish.x - origin.x) * across,
        origin.y + (finish.y - origin.y) * t * t + .4 * Math.sin(Math.PI * Math.min(1, t * 1.6)),
        origin.z + (finish.z - origin.z) * across);
      if (!clearLine(enemy, previous, next)) {
        // NAV links use thinner probes than a zombie's body. Do not retry
        // an obstructed descent forever: let the ordinary field route around
        // it, using the same temporary jam mechanism as blocked walking.
        runtime.jamNavigationEdge?.(enemy.edge, now + 20);
        enemy.edge = -1; enemy.navT = 0;
        return false;
      }
      previous = next;
    }
    enemy.startAct(finish.x, finish.y, finish.z, .35 + Math.max(0, enemy.pos.y - to.y) * .06);
    enemy.act.kind = 'drop'; enemy.onGround = false;
    if (scan?.enemy === enemy) scan = null;
    stats.navDrops++;
    return true;
  }
  function startRoute(enemy, route) {
    // The body can have moved while the incremental search was running.
    const first = route.segments[0].to;
    if (!eligible(enemy) || !clearLine(enemy, enemy.pos, first, true) || approachOccupied(enemy, enemy.pos, first)) return;
    route.from = point(enemy.pos.x, enemy.pos.y, enemy.pos.z);
    enemy.act = route; enemy.vel.set(0, 0, 0); enemy.atkT = 0; enemy.reach = enemy.bash = false;
    const track = tracks.get(enemy); track.wait = 0; track.active = route; track.landing = null;
    stats.started++;
    if (route.opportunity) stats.faster++;
  }
  function pumpScan() {
    const now = game.ceRef();
    if (!scan || pumpedAt === now) return;
    pumpedAt = now;
    const { enemy, goal } = scan;
    const player = targetFor(enemy);
    if (!player || !pursuing(enemy) || enemy.act || Math.abs(enemy.pos.y - scan.sourceY) > .35 ||
        Math.hypot(player.pos.x - goal.x, player.pos.z - goal.z) > 2.5 ||
        (player.onGround && Math.abs(player.pos.y - goal.y) > 0.4)) { scan = null; return; }
    if (!enemy.onGround || !player.onGround) return;
    // One search shared by all pursuers; bounded work per simulation frame.
    const begin = performance.now();
    for (let i = 0; i < config.candidatesPerFrame; i++) {
      const result = scan.iterator.next();
      if (result.done) {
        const track = tracks.get(enemy); if (track) track.probe = now + config.retry;
        scan = null;
        if (result.value) {
          // The ordinary motor keeps moving while this incremental scan runs.
          // Rebuild the chosen approach from its current position, including a
          // pressed wall/lip, instead of repeatedly discarding a stale start.
          const route = result.value, finish = route.segments.at(-1).to;
          const fresh = makeRoute(enemy, route.column, route.cap, route.normal, route.normal.x ? finish.z : finish.x);
          if (fresh && (!route.opportunity || fresh.score + config.planGain < walkingETA(enemy))) {
            fresh.opportunity = route.opportunity; startRoute(enemy, fresh);
          }
        }
        break;
      }
      if (performance.now() - begin >= config.scanMs) break;
    }
    stats.maxScanMs = Math.max(stats.maxScanMs, performance.now() - begin);
  }
  function watch(enemy, dt) {
    let track = tracks.get(enemy);
    if (!track) { track = { wait: 0, probe: 0, best: Infinity, field: Infinity, x: 0, z: 0 }; tracks.set(enemy, track); }
    const player = targetFor(enemy);
    if (!player || !pursuing(enemy)) { track.wait = 0; track.best = track.field = Infinity; return; }
    // A brief jump or ordinary climb does not erase the stall history.
    if (!player.onGround || enemy.act || !enemy.onGround) return;
    const d = Math.hypot(player.pos.x - enemy.pos.x, player.pos.z - enemy.pos.z, (player.pos.y - enemy.pos.y) * 1.3);
    const field = !wallTarget(enemy) && enemy.node >= 0 ? (fieldFor(enemy)?.[enemy.node] ?? Infinity) : Infinity;
    if (Math.hypot(player.pos.x - track.x, player.pos.z - track.z) > 2.5) {
      track.wait = 0; track.best = d; track.field = field;
      track.x = player.pos.x; track.z = player.pos.z;
    } else if (d < track.best - 0.6 || field < track.field - 0.8) {
      // Keep independent best values. Alternating between a closer position
      // and a cheaper path node must not reset both baselines on every lap.
      track.wait = 0; track.best = Math.min(track.best, d); track.field = Math.min(track.field, field);
    }
    track.wait += dt;
    const now = game.ceRef();
    const stalled = track.wait >= config.wait;
    if ((!stalled && now < (track.planAt || 0)) || now < track.probe || now < nextScan || scan) return;
    track.planAt = now + config.planInterval;
    track.probe = now + config.retry + Math.random() * 0.2;
    nextScan = now + config.scanGap;
    // Do not climb unrelated walls because another zombie is blocking a clear
    // walking route, or because an enemy is already in melee range.
    if ((Math.abs(player.pos.y - enemy.pos.y) < 1.25 && d < 1.5) || clearLine(enemy, enemy.pos, player.pos, true)) return;
    scan = { enemy, sourceY: enemy.pos.y, goal: point(player.pos.x, player.pos.y, player.pos.z), iterator: findRoute(enemy, !stalled) };
  }
  function interrupt(enemy) {
    if (enemy.act?.kind !== 'pillar') return;
    enemy.act = null; enemy.onGround = false; enemy.navT = 0; enemy.vel.set(0, 0, 0);
    const track = tracks.get(enemy); if (track) { track.active = null; track.wait = 0; track.best = track.field = Infinity; }
    stats.interrupted++;
  }
  function climb(enemy, dt) {
    const a = enemy.act, s = a.segments[a.index], player = targetFor(enemy);
    if (!player || enemy.dead || enemy.stun > 0 || flashbang.blinded(enemy) || a.column.off || a.cap.off ||
        (player.onGround && Math.abs(player.pos.y - a.goal.y) > 0.4) ||
        Math.hypot(player.pos.x - a.goal.x, player.pos.z - a.goal.z) > 8) {
      interrupt(enemy); return false;
    }
    // A low wall opening can leave a stalled pursuer crawling underneath it.
    // Approach at its current height, then stand only on the checked outer face.
    if (s.kind !== 'approach') enemy.h = enemy.stalker ? 2.4 : 1.8;
    const length = distance(a.from, s.to), speed = s.kind === 'approach' ? 1.6 : s.kind === 'mantle' ? 0.65 : config.speed;
    const t = Math.min(1, a.t + dt * speed / Math.max(0.001, length)), next = point(a.from.x + (s.to.x - a.from.x) * t,
      a.from.y + (s.to.y - a.from.y) * t, a.from.z + (s.to.z - a.from.z) * t);
    if (!clearLine(enemy, enemy.pos, next, s.kind === 'approach')) { interrupt(enemy); return false; }
    // Special motion must respect other bodies too. Queue on the face instead
    // of merging into another climber or an enemy standing at the landing.
    const penetration = (p, other) => Math.max(0, enemy.r + other.r + 0.03 - Math.hypot(p.x - other.pos.x, p.z - other.pos.z)) *
      Math.max(0, Math.min(p.y + enemy.h, other.pos.y + other.h) - Math.max(p.y, other.pos.y));
    if (zombies.some(other => other !== enemy && !other.dead && !other.remove &&
        penetration(next, other) > penetration(enemy.pos, other) + 1e-6)) {
      a.blockedFor = (a.blockedFor || 0) + dt;
      if (a.blockedFor > 3) { interrupt(enemy); return false; }
      enemy.vel.set(0, 0, 0); enemy.anim(dt); return true;
    }
    a.blockedFor = 0; a.t = t;
    const moved = distance(enemy.pos, next);
    a.travel += moved; a.segmentTravel += moved;
    enemy.pos.set(next.x, next.y, next.z);
    enemy.vel.set(s.kind === 'approach' ? (s.to.x - a.from.x) / Math.max(0.001, length) * speed : 0, 0,
      s.kind === 'approach' ? (s.to.z - a.from.z) / Math.max(0.001, length) * speed : 0);
    enemy.onGround = false; enemy.atkT = 0; enemy.reach = enemy.bash = false;
    enemy.yaw = s.kind === 'approach' ? Math.atan2(a.from.x - s.to.x, a.from.z - s.to.z) : Math.atan2(s.normal.x, s.normal.z);
    enemy.anim(dt);
    if (a.t >= 1) {
      if (++a.index >= a.segments.length) {
        enemy.act = null; enemy.onGround = true; enemy.node = a.node; enemy.edge = -1;
        enemy.navT = 0; enemy.stuckT = enemy.guardT = enemy.sideT = 0;
        const track = tracks.get(enemy);
        if (track) {
          track.active = null;
          track.best = track.field = Infinity; track.wait = 0;
          track.landing = a.directTop ? { cap: a.cap, probe: 0, clear: false, x: Infinity, z: Infinity } : null;
        }
        stats.finished++;
      } else { a.from = next; a.t = 0; a.segmentTravel = 0; }
    }
    return true;
  }

  // Pose the existing rigs directly, including the Unity standard/evolved rig.
  // Save/restore every override so mixer throttling and interrupted climbs cannot
  // accumulate rotations or leave the next walking/death/flash pose distorted.
  function rigFor(enemy) {
    let rig = rigs.get(enemy.m); if (rig) return rig;
    const m = enemy.m, bones = {}, rest = new Map();
    (m.src?.scene || m.root).traverse(b => { if (b.isBone) rest.set(b.name, { q: b.quaternion.clone(), p: b.position.clone() }); });
    const boneKey = name => name.replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    m.root.traverse(b => { if (b.isBone) bones[boneKey(b.name)] = b; });
    const pick = (...names) => names.map(n => bones[boneKey(n)]).find(Boolean);
    const limbs = [
      [pick('Base HumanLArmUpperarm', 'LeftArm', 'upperarm_l'), pick('Base HumanLArmForearm', 'LeftForeArm', 'lowerarm_l'), pick('Base HumanLArmPalm', 'LeftHand', 'hand_l'), -1, true],
      [pick('Base HumanRArmUpperarm', 'RightArm', 'upperarm_r'), pick('Base HumanRArmForearm', 'RightForeArm', 'lowerarm_r'), pick('Base HumanRArmPalm', 'RightHand', 'hand_r'), 1, true],
      [pick('Base HumanLLegThigh', 'LeftUpLeg', 'thigh_l'), pick('Base HumanLLegCalf', 'LeftLeg', 'calf_l'), pick('Base HumanLLegFoot', 'LeftFoot', 'foot_l'), -1, false],
      [pick('Base HumanRThigh', 'RightUpLeg', 'thigh_r'), pick('Base HumanRCalf', 'RightLeg', 'calf_r'), pick('Base HumanRFoot', 'RightFoot', 'foot_r'), 1, false],
    ];
    const entries = Object.values(bones).map(b => ({ b, rest: rest.get(b.name) || { q: b.quaternion.clone(), p: b.position.clone() }, q: b.quaternion.clone(), p: b.position.clone() }));
    rig = { entries, limbs: limbs.filter(l => l[0] && l[1] && l[2]), active: false,
      a: new Vector3(), b: new Vector3(), end: new Vector3(), dir: new Vector3(), bend: new Vector3(), elbow: new Vector3(), target: new Vector3(),
      current: new Vector3(), desired: new Vector3(), q: m.root.quaternion.clone(), worldQ: m.root.quaternion.clone(), parentQ: m.root.quaternion.clone() };
    rigs.set(m, rig); return rig;
  }
  function restore(enemy) {
    const rig = rigs.get(enemy.m); if (!rig?.active) return;
    for (const e of rig.entries) { e.b.quaternion.copy(e.q); e.b.position.copy(e.p); }
    rig.active = false;
  }
  function aim(rig, bone, child, target) {
    bone.getWorldPosition(rig.a); child.getWorldPosition(rig.b);
    rig.current.copy(rig.b).sub(rig.a).normalize(); rig.desired.copy(target).sub(rig.a).normalize();
    rig.q.setFromUnitVectors(rig.current, rig.desired);
    bone.getWorldQuaternion(rig.worldQ); bone.parent.getWorldQuaternion(rig.parentQ);
    bone.quaternion.copy(rig.parentQ.invert().multiply(rig.worldQ.premultiply(rig.q)));
    bone.updateWorldMatrix(false, true);
  }
  function limbIK(rig, upper, lower, end, target, normal, side) {
    upper.getWorldPosition(rig.a); lower.getWorldPosition(rig.b); end.getWorldPosition(rig.end);
    const l1 = rig.a.distanceTo(rig.b), l2 = rig.b.distanceTo(rig.end);
    rig.dir.copy(target).sub(rig.a);
    const d = clamp(rig.dir.length(), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.001);
    rig.dir.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    rig.bend.set(normal.x + normal.z * side * 0.3, 0.05, normal.z - normal.x * side * 0.3);
    rig.bend.addScaledVector(rig.dir, -rig.bend.dot(rig.dir)).normalize();
    rig.elbow.copy(rig.a).addScaledVector(rig.dir, along).addScaledVector(rig.bend, off);
    aim(rig, upper, lower, rig.elbow); aim(rig, lower, end, target);
  }
  function pose(enemy) {
    const a = enemy.act, s = a?.kind === 'pillar' && a.segments[a.index];
    if (!s || s.kind === 'approach') return;
    const m = enemy.m;
    if (!m.sk) {
      let fallback = rigs.get(m);
      if (!fallback) {
        fallback = { active: false, entries: [m.armL.arm, m.armR.arm, m.armL.fore, m.armR.fore, m.legL.leg, m.legR.leg, m.legL.shin, m.legR.shin]
          .map(b => ({ b, q: b.quaternion.clone(), p: b.position.clone() })) }; rigs.set(m, fallback);
      }
      for (const e of fallback.entries) { e.q.copy(e.b.quaternion); e.p.copy(e.b.position); }
      fallback.active = true;
      const wave = Math.sin(a.travel / 0.38 * Math.PI * 2);
      m.armL.arm.rotation.x = 2.5 + wave * 0.3; m.armR.arm.rotation.x = 2.5 - wave * 0.3;
      m.armL.fore.rotation.x = m.armR.fore.rotation.x = -0.7;
      m.legL.leg.rotation.x = 0.65 - wave * 0.3; m.legR.leg.rotation.x = 0.65 + wave * 0.3;
      m.legL.shin.rotation.x = m.legR.shin.rotation.x = -1.1;
      return;
    }
    const rig = rigFor(enemy), n = s.normal;
    if (rig.limbs.length < 4) return;
    for (const e of rig.entries) {
      e.q.copy(e.b.quaternion); e.p.copy(e.b.position);
      e.b.quaternion.copy(e.rest.q); e.b.position.copy(e.rest.p);
    }
    rig.active = true; m.root.updateMatrixWorld(true);
    for (const [upper, lower, end, side, hand] of rig.limbs) {
      const phase = (side > 0 ? 0.5 : 0) + (hand ? 0 : 0.5);
      const stride = 0.46, motion = s.kind === 'hang' ? a.segmentTravel : enemy.pos.y - a.originY;
      const cycle = motion / stride + phase;
      const fraction = cycle - Math.floor(cycle), reach = smooth((fraction - 0.65) / 0.35);
      const surface = enemy.r + 0.07 - Math.sin(reach * Math.PI) * 0.08;
      rig.target.set(enemy.pos.x - n.x * surface + n.z * side * (hand ? 0.2 : 0.13),
        a.originY + (hand ? 1.85 : 0.4) + stride * (Math.floor(cycle) - phase + reach),
        enemy.pos.z - n.z * surface - n.x * side * (hand ? 0.2 : 0.13));
      if (s.kind === 'hang') {
        if (hand) {
          const len = distance(a.from, s.to), grip = stride * (Math.floor(cycle) - phase + reach) - motion;
          rig.target.x += (s.to.x - a.from.x) / Math.max(0.001, len) * grip;
          rig.target.z += (s.to.z - a.from.z) / Math.max(0.001, len) * grip;
        }
        rig.target.y = hand ? s.surface.minY - 0.015 : enemy.pos.y + 0.25 + reach * 0.2;
        if (!hand) { rig.target.x += n.x * 0.22; rig.target.z += n.z * 0.22; }
      } else {
        rig.target.y = Math.min(rig.target.y, a.cap.maxY + (hand ? 0.02 : -0.04));
      }
      limbIK(rig, upper, lower, end, rig.target, n, side);
    }
    if (s.kind === 'mantle') for (const e of rig.entries) e.b.quaternion.slerp(e.q, smooth(a.t));
    m.root.updateMatrixWorld(true);
  }

  // 取っ手を伝う追手（zombie-hang.js、12/08）：手足の行き先を外から渡して、柱登りと同じ IK で曲げる。
  // target(side, hand, out) が false を返した手足は、ふつうの動き（anim）のまま。
  function limbPose(enemy, target, normal) {
    const m = enemy.m;
    if (!m.sk) {
      let fallback = rigs.get(m);
      if (!fallback) {
        fallback = { active: false, entries: [m.armL.arm, m.armR.arm, m.armL.fore, m.armR.fore, m.legL.leg, m.legR.leg, m.legL.shin, m.legR.shin]
          .map(b => ({ b, q: b.quaternion.clone(), p: b.position.clone() })) }; rigs.set(m, fallback);
      }
      for (const e of fallback.entries) { e.q.copy(e.b.quaternion); e.p.copy(e.b.position); }
      fallback.active = true;
      m.armL.arm.rotation.x = m.armR.arm.rotation.x = 2.8; m.armL.fore.rotation.x = m.armR.fore.rotation.x = -0.3;
      m.legL.leg.rotation.x = m.legR.leg.rotation.x = 0.35; m.legL.shin.rotation.x = m.legR.shin.rotation.x = -0.6;
      return;
    }
    const rig = rigFor(enemy);
    if (rig.limbs.length < 4) return;
    for (const e of rig.entries) {
      e.q.copy(e.b.quaternion); e.p.copy(e.b.position);
      e.b.quaternion.copy(e.rest.q); e.b.position.copy(e.rest.p);
    }
    rig.active = true; m.root.updateMatrixWorld(true);
    for (const [upper, lower, end, side, hand] of rig.limbs) if (target(side, hand, rig.target)) limbIK(rig, upper, lower, end, rig.target, normal, side);
    m.root.updateMatrixWorld(true);
  }
  const originalUpdate = ri.prototype.update, originalAnim = ri.prototype.anim;
  ri.prototype.update = function updateWithPillarClimb(dt) {
    window.skyZombieRouting?.beforeStep(this, dt);
    if (window.skyZombieSearch?.deferSpawn(this)) { this.anim(0); return; }
    window.skyZombieSearch?.observe(this, dt);
    if (window.skyZombieLadders?.step(this, dt)) return;
    if (window.skyZombieDescent?.step(this, dt)) {
      // A queued descent owns this recovery. Do not resume an older climb
      // scan when the queue briefly replans its landing lane.
      if (scan?.enemy === this) scan = null;
      const track = tracks.get(this);
      if (track) { track.wait = 0; track.best = track.field = Infinity; }
      return;
    }
    if (window.skyZombieDescent?.isPlanning?.(this)) {
      if (scan?.enemy === this) scan = null;
      originalUpdate.call(this, dt); return;
    }
    // Visible decoys own navigation; never recover toward the real player.
    if (window.skyDecoy?.targetFor(this)) {
      if (this.act?.kind === 'pillar') interrupt(this);
      const tracked = tracks.get(this); if (tracked) { tracked.wait = 0; tracked.landing = null; }
      if (scan?.enemy === this) scan = null;
      return originalUpdate.call(this, dt);
    }
    if (startNavigationDrop(this)) return originalUpdate.call(this, dt);
    pumpScan();
    const track = tracks.get(this);
    if (track?.active && this.act !== track.active) { track.active = null; track.wait = 0; stats.interrupted++; }
    if (this.act?.kind === 'pillar' && climb(this, dt)) return;
    const player = targetFor(this), target = wallTarget(this);
    if (target && eligible(this)) {
      navigationTargets();
      const departure = runtime.nodeAt(this.pos.x, this.pos.y + 0.1, this.pos.z);
      if (approachGoal?.cap === target && approachGoal.set.has(departure) &&
          Math.abs(runtime.NAV.nodes[departure].y - this.pos.y) < 0.35 && clearLine(this, this.pos, this.pos, true)) {
        // At the supported departure, wait for the existing four-second
        // recovery rather than walking diagonally off the adjacent catwalk.
        this.vel.set(0, 0, 0); this.edge = -1; this.navT = 0;
        this.anim(dt); watch(this, dt); return;
      }
    }
    if (target && !window.skyZombieDescent?.hasNavigationTarget?.(player) && eligible(this) && distanceToTop(this.pos, target) <= this.r + 0.3) {
      // At the wall's foot, use the usual direct chase/collision behavior
      // rather than follow a stale field back away from the wall.
      this.edge = -1; this.navT = Math.max(this.navT, dt + 0.25);
    }
    const landing = track?.landing;
    if (landing) {
      if (!player || this.dead || this.remove || this.act || this.stun > 0 || flashbang.blinded(this) ||
          landing.cap.off || !this.onGround || !player.onGround ||
          Math.abs(this.pos.y - landing.cap.maxY) > 0.12 || Math.abs(player.pos.y - landing.cap.maxY) > 0.12) track.landing = null;
      else {
        // Keep the original walking, collision and attack behavior on a wall
        // top. Do not snap its navigation to a nearby, lower catwalk. Recheck
        // the short local path at most four times a second while stationary.
        const now = game.ceRef();
        if (now >= landing.probe || Math.hypot(player.pos.x - landing.x, player.pos.z - landing.z) > 0.5) {
          landing.probe = now + 0.25; landing.x = player.pos.x; landing.z = player.pos.z;
          landing.clear = topPath(this, landing.cap, this.pos);
        }
        if (landing.clear) { this.edge = -1; this.navT = Math.max(this.navT, dt + 0.25); }
      }
    }
    // A newly active pursuer has no source node yet. Pick its first edge
    // before moving; the random repick delay can otherwise walk it off a lip.
    if (this.node < 0 && eligible(this)) this.navT = 0;
    originalUpdate.call(this, dt); watch(this, dt);
  };
  ri.prototype.anim = function animatePillarClimb(dt) {
    restore(this);
    const action = this.act, approaching = action?.kind === 'pillar' && action.segments[action.index]?.kind === 'approach';
    if (approaching) this.act = null;
    originalAnim.call(this, dt);
    if (approaching) this.act = action;
    if (!this.dead && this.stun <= 0 && !flashbang.blinded(this)) pose(this);
  };
  return { config, stats, navigationTargets, clearLine, limbPose, warm, setLineMemo(on) { lineMemoAllowed = !!on; }, get columns() { return columns.size; },
    state(enemy) { const t = tracks.get(enemy); return { wait: t?.wait || 0, climbing: enemy.act?.kind === 'pillar', stage: enemy.act?.segments?.[enemy.act.index]?.kind || null, searching: scan?.enemy === enemy }; } };
}
