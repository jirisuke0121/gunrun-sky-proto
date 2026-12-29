// Each building stays closed to enemies until the human enters it this round.
// Use the map's interior volumes; walking on a roof does not count as entry.
window.createSkyIndoorAccess = function (volumes) {
  const rooms = volumes.map((bounds, id) => ({ ...bounds, id, entered: false }));
  const edgeRooms = new WeakMap();
  let revision = 0;
  // Open-air pits cut into a roof (the central roof trenches) lie inside a building's
  // box but are not indoors: enemies may drop in and climb out, and standing in one
  // does not count as entering the building. Each pit is { minX, maxX, minZ, maxZ, minY }.
  // 12/29: the questions below are asked for every room on every line a chaser tries, so they build nothing (no arrays, no strings).
  const inPit = p => {
    const list = window.SKY_OPEN_PITS; if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (p.x > t.minX - .01 && p.x < t.maxX + .01 && p.z > t.minZ - .01 && p.z < t.maxZ + .01 && p.y >= t.minY - .01) return true;
    }
    return false;
  };
  const boxed = (p, b, inset = 0) => p.x > b.minX + inset && p.x < b.maxX - inset &&
    p.z > b.minZ + inset && p.z < b.maxZ - inset && p.y >= b.minY && p.y < b.maxY - .05;
  const inside = (p, b, inset = 0) => boxed(p, b, inset) && !inPit(p);
  let first = 0, last = 1;
  function narrow(from, to, min, max) {   // one axis of the move: keeps [first, last], the part of it inside min..max; false = never inside
    const delta = to - from;
    if (Math.abs(delta) < 1e-9) return !(from <= min || from >= max);
    const a = (min - from) / delta, c = (max - from) / delta;
    first = Math.max(first, Math.min(a, c)); last = Math.min(last, Math.max(a, c));
    return !(first >= last);
  }
  function intersects(from, to, b, radius = 0) {
    const inset = b.entryInset || 0; first = 0; last = 1;
    if (!narrow(from.x, to.x, b.minX + inset - radius, b.maxX - inset + radius) || !narrow(from.y, to.y, b.minY, b.maxY - .05) ||
        !narrow(from.z, to.z, b.minZ + inset - radius, b.maxZ - inset + radius)) return false;
    // A move that starts or ends in a pit, with both ends in the open air, stays outdoors
    // even though the straight line between a pit floor and the roof passes through the box.
    return !((inPit(from) || inPit(to)) && !inside(from, b) && !inside(to, b));
  }
  function observe(point) {
    for (const room of rooms) if (!room.entered && inside(point, room, room.entryInset || 0)) {
      room.entered = true; revision++;
    }
  }
  const allows = point => { for (let i = 0; i < rooms.length; i++) if (!rooms[i].entered && inside(point, rooms[i], rooms[i].entryInset || 0)) return false; return true; };
  const allowsMove = (from, to, radius = 0) => { for (let i = 0; i < rooms.length; i++) if (!rooms[i].entered && intersects(from, to, rooms[i], radius)) return false; return true; };
  const OUTDOORS = [];
  function crossedBy(edge, nav) {
    let crossed = edgeRooms.get(edge);
    if (!crossed) {
      crossed = rooms.filter(room => intersects(nav.nodes[edge.from], nav.nodes[edge.to], room));
      edgeRooms.set(edge, crossed.length ? crossed : OUTDOORS);
    }
    return crossed;
  }
  function edgeAllowed(edge, nav) {
    const crossed = crossedBy(edge, nav);
    for (let i = 0; i < crossed.length; i++) if (!crossed[i].entered) return false;
    return true;
  }
  // 12/29: the ids of the edges that pass through a building. Entering one changes the answer above for these edges only, so whoever
  // keeps the price of every edge (the path search, the leap prices, the squeeze forecast) forgets these and not all of them.
  let through = null, throughOf = null, throughSize = 0;
  function roomEdges(nav) {
    if (throughOf === nav.E && throughSize === nav.E.length) return through;
    const ids = []; for (let i = 0; i < nav.E.length; i++) if (crossedBy(nav.E[i], nav).length) ids.push(i);
    through = Int32Array.from(ids); throughOf = nav.E; throughSize = nav.E.length;
    return through;
  }
  // The buildings that reach into this rectangle (the live entries, to read `entered` from).
  const roomsNear = (minX, maxX, minZ, maxZ) => rooms.filter(b => maxX > b.minX && minX < b.maxX && maxZ > b.minZ && minZ < b.maxZ);
  // 12/29: asks a question as if these rooms (ids) had been entered already, and puts them back: whoever keeps answers can work out the one it will
  // need when the runner walks in (zombie-routing.js). The revision does not move, because nothing has changed for the others.
  function asIfEntered(ids, ask) {
    const was = rooms.map(room => room.entered);
    try { for (const id of ids) rooms[id].entered = true; return ask(); } finally { rooms.forEach((room, i) => { room.entered = was[i]; }); }
  }
  function doorAllowed(bounds) {
    return rooms.every(room => room.entered || !(bounds.maxX > room.minX && bounds.minX < room.maxX &&
      bounds.maxZ > room.minZ && bounds.minZ < room.maxZ && bounds.minY < room.maxY && bounds.maxY > room.minY));
  }
  function updateZombie(enemy, dt) {
    const { x, y, z } = enemy.pos;
    enemy.update(dt);
    if (enemy.dead || enemy.remove || allowsMove({ x, y, z }, enemy.pos)) return;
    // Walking or settling onto the top face of a closed building, where the true floor lies inside its box (the open entry pit
    // of the tower slide: the floor is 0.1 m below the box's top). Reverting the whole step pinned the enemy a hair above the
    // floor with onGround=false and vel=0 for the rest of the round: it never picked a route again, so a chase could never
    // reach the human (bench/pursuit-audit region-0:-1:3-1). Keep the level part of the step and stand on the boundary.
    // Only a plain walker: an action (leap, drop, ladder) or a spawn rise/fall still gets cleared below.
    if (!enemy.act && !enemy.fall && !enemy.rise && enemy.pos.y < y && allowsMove({ x, y, z }, { x: enemy.pos.x, y, z: enemy.pos.z })) {
      enemy.pos.set(enemy.pos.x, y, enemy.pos.z); enemy.vel.y = 0; enemy.onGround = true;
      return;
    }
    enemy.pos.set(x, y, z); enemy.vel.set(0, 0, 0);
    enemy.act = enemy.fall = enemy.rise = null;
    enemy.edge = -1; enemy.navT = 0;
    // The facade's entry buffer may stop forward movement while a human is
    // already within clear melee reach. Blocking a step must not erase every
    // attack wind-up and turn that doorway into a permanent safe spot.
    if (!enemy.touching?.(1.3)) enemy.atkT = 0;
    enemy.anim(0);
  }
  return {
    observe, allows, allowsMove, edgeAllowed, roomEdges, roomsNear, asIfEntered, doorAllowed, updateZombie,
    reset(point) { for (const room of rooms) room.entered = false; revision++; if (point) observe(point); },
    snapshot() { return rooms.map(room => ({ ...room })); },
    get revision() { return revision; },
  };
};
