// Only connected stair flights bypass automatic vaulting. Walls, isolated
// blocks, airborne ledge grabs and approaches from the side still use jc.
(() => {
  const flights = [], FOOT = !/[?&]stairFoot=0(&|$)/.test((typeof location !== 'undefined' && location.search) || '');
  function tag(steps, id) {
    if (steps.length < 2) return;
    const first = steps[0], last = steps.at(-1);
    const axis = Math.abs(last.minX-first.minX) > Math.abs(last.minZ-first.minZ) ? 'x' : 'z';
    const along = axis === 'x' ? 'X' : 'Z', across = axis === 'x' ? 'Z' : 'X';
    const flight = { id, axis,
      from: Math.min(...steps.map(b=>b['min'+along])), to: Math.max(...steps.map(b=>b['max'+along])),
      left: Math.max(...steps.map(b=>b['min'+across])), right: Math.min(...steps.map(b=>b['max'+across])),
      low: Math.min(...steps.map(b=>b.maxY)), high: Math.max(...steps.map(b=>b.maxY)), steps };
    // Keep editor/audit JSON serializable: the flight points back to its steps.
    for (const step of steps) Object.defineProperty(step, 'walkStair', { value: flight, configurable: true });
    flights.push(flight);
    return flight;
  }
  // Safety net: if walking was promised but the runner has not moved 5 cm for .15 s while still pushing
  // (a corner beside the stairs, a ledge no rule above foresaw), let the vault take over instead of leaving them stuck.
  let since = 0, asked = -9, px = 0, pz = 0;
  function blocked(player) {
    const t = typeof window !== 'undefined' && window.__skyInternals && window.__skyInternals.z ? window.__skyInternals.z.t : NaN;
    if (!(t >= 0)) return false;
    if (t < asked || t-asked > .1 || Math.hypot(player.pos.x-px, player.pos.z-pz) > .05) { since = t; px = player.pos.x; pz = player.pos.z; }
    asked = t;
    return FOOT && t-since > .15;
  }
  const canWalk = (player, dx, dz, block) => walks(player, dx, dz, block) && !blocked(player);
  function walks(player, dx, dz, block) {
    if (!player.onGround || player.vel.y > 0) return false;
    // Sloped roofs (opt-in: flight.roof is set by the map). While the player stands on a
    // slice of one roof, no other slice of that same roof is a vault target: they walk the
    // slope in any direction, like a ramp. Flights without .roof keep the lane rule below.
    const roof = block.walkStair && block.walkStair.roof;
    // flight.base (optional) is the flat eave slab the slices sit on: standing on it counts too.
    const on = b => player.pos.x+player.r > b.minX && player.pos.x-player.r < b.maxX &&
      player.pos.z+player.r > b.minZ && player.pos.z-player.r < b.maxZ &&
      Math.abs(b.maxY-player.pos.y) <= .05;
    if (roof && flights.some(f => f.roof === roof && (f.steps.some(on) || (f.base && on(f.base))))) return true;
    // The player must already be in the flight's lane and facing along it.
    // Do not turn its tall side or its upper landing into an automatic lift.
    // Running at the foot counts as well: the vault looks .82 m ahead and sees the second tread
    // before the body reaches the lane, so steep flights (tread < .45 m) turned into a climb there.
    return flights.some(f => {
      const across = player.pos[f.axis === 'x' ? 'z' : 'x'], go = f.axis === 'x' ? dx : dz;
      const lane = along => along >= f.from-player.r-.05 && along <= f.to+player.r+.05 &&
        f.steps.some(b => along+player.r > b[f.axis === 'x' ? 'minX' : 'minZ'] && along-player.r < b[f.axis === 'x' ? 'maxX' : 'maxZ'] &&
          across+player.r > b[f.axis === 'x' ? 'minZ' : 'minX'] && across-player.r < b[f.axis === 'x' ? 'maxZ' : 'maxX'] &&
          Math.abs(b.maxY-player.pos.y) <= .42);
      // ...but only when the first tread the body will meet is itself a walkable one. At the head of the temple's
      // hill steps a .5 m ledge stands in front of the next low tread: neither walked nor vaulted, the runner stopped dead.
      const meets = () => {
        const s = Math.sign(go), A = f.axis === 'x' ? 'X' : 'Z', B = f.axis === 'x' ? 'Z' : 'X', front = player.pos[f.axis]+s*player.r;
        let near = Infinity, top = -Infinity;
        for (const b of f.steps) {
          if (b.maxY <= player.pos.y+.05 || across+player.r <= b['min'+B] || across-player.r >= b['max'+B]) continue;
          const d = s > 0 ? b['min'+A]-front : front-b['max'+A];
          if (d < -.05 || d > .5 || d > near+.001) continue;
          top = d < near-.001 ? b.maxY : Math.max(top, b.maxY); near = Math.min(near, d);
        }
        return top-player.pos.y <= .42;
      };
      if (!(Math.abs(go) >= .5 && across > f.left+.02 && across < f.right-.02 &&
      player.pos.y >= f.low-.43 && player.pos.y <= f.high+.05 &&
      (lane(player.pos[f.axis]) || FOOT && lane(player.pos[f.axis]+Math.sign(go)*.5) && meets()))) return false;
      if (block.walkStair === f) return true;
      // The final tread may join an ordinary roof/landing, or another flight.
      // Exempt only a physically touching <=42cm continuation at that end.
      const axis=f.axis==='x'?'X':'Z', perpendicular=f.axis==='x'?'Z':'X';
      if (across+player.r<=block['min'+perpendicular] || across-player.r>=block['max'+perpendicular]) return false;
      return f.steps.some(b => (Math.abs(b['min'+axis]-f.from)<.001 || Math.abs(b['max'+axis]-f.to)<.001) &&
        block['min'+axis] <= b['max'+axis]+.02 && block['max'+axis] >= b['min'+axis]-.02 &&
        Math.abs(block.maxY-b.maxY)<=.42);
    });
  }
  window.skyStairWalk = { tag, canWalk, flights };
})();
