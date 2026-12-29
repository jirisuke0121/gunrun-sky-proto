// Ground movement follows ledges; intentional airborne travel is free.
(() => {
  const game = window.__skyInternals;
  const { c } = game;
  let last = null, below = .45;   // below：これより低い床は奈落と同じに見る。低い段へ押し続けて降りる間だけ 1.1（corner-slip.js の stepOff、12/28）
  const eligible = () => c.vel.y <= 0 && (c.state === 'normal' || c.state === 'slide');

  // 縁の死角（12/29、docs/TRAP_SPOTS_2026-12-29.md 2 章）：床を見る幅は体より 6 cm せまい（縁の手前で止めるため）。跳んで縁ぎりぎりに降りた・
  // 追手に押されたなどで、体（半径 0.32 m）は縁に載っているのにその幅では床が無い所に立つと、内側へ倒しても 1 コマでは床に届かず、毎コマ速さが 0 に戻って
  // どの向きへも動けなかった。実プレイ 160 本のうち 92 本で起きていて、1 秒より長く固まったのが 46 回。ここでは体の幅いっぱいで見る。?edgeHold=0 で前。
  const HOLD = !/[?&]edgeHold=0(&|$)/.test(typeof location === 'object' && location ? String(location.search || '') : '');
  // 段を走り降りていて足が浮いた間（12/30、設計書 12-3）：跳んだのではないので、縁の手前で落とすのを続ける。前は、宙に出たとたんに縁の処理が止まり、外へ向いた速さが残ったまま
  // 奈落へ落ちた（坂の橋の付け根を DASH の速さで斜めに走ると、重なった 2 段を 1 コマでまたいで浮く）。foot＝縁を見る高さ（床の上では足の高さ、浮いている間は足の下の床）。
  const FLOAT = { sec: .5, drop: 1.25 };
  let foot = 0, trod = null, float = 0;
  function under() {
    const { x, y, z } = c.pos, r = c.r - .001; let top = -Infinity;
    for (const b of game.near(x - r, z - r, x + r, z + r)) if (!b.off && b.solid !== false && b.maxY <= y + .02 && b.maxY > top && x - r < b.maxX && x + r > b.minX && z - r < b.maxZ && z + r > b.minZ) top = b.maxY;
    return y - top;
  }
  function floating(dt) {
    if (!HOLD || !(dt > 0)) return false;
    const p = c.pos;
    if (c.onGround) { float = 0; trod = c.state === 'normal' ? { x: p.x, y: p.y, z: p.z } : null; return false; }
    // 1 つ前のコマは床の上・動いたのは 1 コマ分だけ・上向きの速さが無い・決めた所へ跳ぶ途中でもない＝歩いて浮いた
    if (trod) { float = c.vel.y <= 0 && Math.hypot(p.x - trod.x, p.z - trod.z) < .4 && Math.abs(p.y - trod.y) < .5 ? FLOAT.sec : 0; trod = null; } else float = Math.max(0, float - dt);
    if (!(float > 0)) return false;
    if (c.vel.y > 0 || c.state !== 'normal' || window.skyGapAuto?.flying) { float = 0; return false; }
    const deep = under(); if (!(deep < FLOAT.drop)) { float = 0; return false; }
    foot = p.y - deep; return true;
  }
  function footing(r) {
    const { x, z } = c.pos, y = foot;
    for (const floor of game.near(x - r, z - r, x + r, z + r)) if (!floor.off && floor.solid !== false && floor.maxY >= game.fallY && floor.maxY >= y - .45 && floor.maxY <= y + .42 &&
      x - r < floor.maxX && x + r > floor.minX && z - r < floor.maxZ && z + r > floor.minZ) return true;
    return false;
  }
  const TIGHT = .06;
  // そこへ 1 歩で動いて、壁に押し戻されないか（本編の当たり Dn と同じ決まり：0.42 m までの段は、その上に体が入れば上がる）
  function open(dx, dz) {
    const x = c.pos.x + dx, z = c.pos.z + dz, r = c.r; let y = c.pos.y;
    for (const b of game.near(x - r, z - r, x + r, z + r)) {
      if (b.off || b.solid === false || !(x - r < b.maxX && x + r > b.minX && z - r < b.maxZ && z + r > b.minZ && y < b.maxY && y + c.h > b.minY)) continue;
      if (b.maxY - y <= .42 && game.oe(x, b.maxY + 1e-4, z, r, c.h)) { y = b.maxY + 1e-4; continue; }
      return false;
    }
    return true;
  }
  function reach() {
    const tight = Math.max(0, c.r - TIGHT);
    if (!HOLD || footing(tight)) return tight;
    return footing(c.r - .0005) ? c.r - .0005 : c.r;   // 縁から外へは出さない（体が載っている幅より先は床と見ない）。最後のは、載っているのが 0.5 mm だけのとき
  }
  // 壁に当たって止まるまで何 m 進めるか（1 つの軸だけ。塞がれていなければ Infinity）
  function room(x, z) {
    const long = Math.abs(x) + Math.abs(z), n = Math.ceil(long / .3); let free = 0;
    for (let i = 1; i <= n; i++) {
      if (open(x * i / n, z * i / n)) { free = i / n; continue; }
      let end = i / n; for (let j = 0; j < 8; j++) { const m = (free + end) / 2; if (open(x * m, z * m)) free = m; else end = m; }
      return free * long;
    }
    return Infinity;
  }

  function field(dx, dz) {
    const radius = reach();
    // 幅いっぱいで見ている間は、壁の下にある床を「続き」と数えない：体は壁で止まり、縁の外へ流れる分だけが残って落ちる（橋の南の縁 × 東の戸口の柱で見つけた）。
    const wide = radius > c.r - TIGHT + 1e-6, mx = wide && dx ? room(dx, 0) : Infinity, mz = wide && dz ? room(0, dz) : Infinity;
    const stop = (v, most) => v < -most ? -most : v > most ? most : v;
    const floors = game.near(Math.min(c.pos.x, c.pos.x + dx) - radius - .2,
      Math.min(c.pos.z, c.pos.z + dz) - radius - .2,
      Math.max(c.pos.x, c.pos.x + dx) + radius + .2,
      Math.max(c.pos.z, c.pos.z + dz) + radius + .2)
      .filter(floor => !floor.off && floor.solid !== false && floor.maxY >= game.fallY);
    const contains = (floor, px, pz) => { const x = c.pos.x + stop(px - c.pos.x, mx), z = c.pos.z + stop(pz - c.pos.z, mz);
      return x - radius < floor.maxX && x + radius > floor.minX && z - radius < floor.maxZ && z + radius > floor.minZ; };
    // Follow contiguous stair/ramp steps at the collision solver's reach.
    // A floor several metres below cannot support the next footstep.
    function surface(x, z, height) {
      let top = -Infinity;
      for (const floor of floors) {
        if (floor.maxY >= height - below && floor.maxY <= height + .42 &&
          floor.maxY > top && contains(floor, x, z)) top = floor.maxY;
      }
      return top;
    }
    let boundaryHeight = foot;
    function sweep(x, z) {
      if (floors.some(floor => floor.maxY >= foot - below && floor.maxY <= foot + .42 &&
        contains(floor, c.pos.x, c.pos.z) && contains(floor, c.pos.x + x, c.pos.z + z))) return 1;
      const samples = Math.max(1, Math.ceil(Math.hypot(x, z) / .08));
      let safe = 0, height = foot;
      for (let i = 1; i <= samples; i++) {
        const next = i / samples;
        const top = surface(c.pos.x + x * next, c.pos.z + z * next, height);
        if (Number.isFinite(top)) { safe = next; height = top; continue; }
        let end = next;
        for (let j = 0; j < 8; j++) {
          const middle = (safe + end) / 2;
          const level = surface(c.pos.x + x * middle, c.pos.z + z * middle, height);
          if (Number.isFinite(level)) { safe = middle; height = level; }
          else end = middle;
        }
        boundaryHeight = height;
        // 間の段が、見る間隔（8 cm）より短く顔を出しただけ：その段から続いているなら、縁ではない（12/29。細い坂の橋の板の先を、奈落と読んで止まった）
        if (HOLD) { const on = surface(c.pos.x + x * next, c.pos.z + z * next, height); if (Number.isFinite(on)) { safe = next; height = on; continue; } }
        return safe;
      }
      return 1;
    }
    function normal(x, z) {
      const px = c.pos.x + x, pz = c.pos.z + z, probe = .14;
      const supported = (x, z) => Number.isFinite(surface(x, z, boundaryHeight));
      const nx = Number(supported(px + probe, pz)) - Number(supported(px - probe, pz));
      const nz = Number(supported(px, pz + probe)) - Number(supported(px, pz - probe));
      const length = Math.hypot(nx, nz);
      return length ? { x: nx / length, z: nz / length } : null;
    }
    // 縁の向き（12/29 の 2 回め、設計書 12-3）。床の縁はどれも x か z に平行なので、斜めの縁は無い。まわりを探って出す前の向き（normal）は、床の角で斜めになり、
    // 縁に沿う速さまで落として止める・角へ向けて倒している人を逆の向きへ走らせる、の両方が起きていた。片方の向きだけで見て、先に縁に着く方を縁の向きにする。
    // 両方とも続いている（L 字の床の内側の角・戸口の脇）なら、大きく動いている方を通す。
    // まわりを探って向きが出ない（どちらの側にも床がある）所は、段の継ぎ目で、縁ではない：前と同じく、縁として扱わない。
    function side(x, z, safe) {
      const around = normal(x * safe, z * safe); if (!HOLD || !around) return around;
      const height = boundaryHeight, sx = x ? sweep(x, 0) : 1, sz = z ? sweep(0, z) : 1; boundaryHeight = height;
      const across = sx < 1 || sz < 1 ? sx < sz : Math.abs(x) < Math.abs(z);
      return across ? { x: -Math.sign(x), z: 0 } : { x: 0, z: -Math.sign(z) };
    }
    const clear = (x, z) => {
      const top = surface(c.pos.x + x, c.pos.z + z, foot);
      return game.oe(c.pos.x + x, Math.max(c.pos.y, top) + .03, c.pos.z + z, c.r, c.h - .04);
    };
    return { sweep, side, clear };
  }

  function steer(dt, inputX, inputZ, magnitude, speedLimit, incomingSpeed) {
    last = null;
    if (c.onGround && dt > 0) window.skyGapAuto?.wish(inputX, inputZ, magnitude, speedLimit, dt);
    if (dt > 0) below = window.skyCornerSlip?.stepOff?.(dt, inputX, inputZ, magnitude, speedLimit) ? 1.1 : .45;
    foot = c.pos.y;
    if (!floating(dt) && !c.onGround || !eligible() || !(dt > 0)) return;
    // A gap jump is lined up (flow-feel.js, trial): keep the run-up speed to the edge.
    if (window.skyFlow?.armed || window.skyFlowVault?.braceless) return;   // braceless：広い隙間の決め技を押した後、縁の手前まで走る間（flow-vault.js、12/26）
    if (window.skySlopeSlide?.lip) return;   // 滝口・滑り板の先（slope-slide.js、12/26）：勢いのまま飛び出す坂では、縁の手前で落とさない
    const speed = Math.hypot(c.vel.x, c.vel.z);
    if (speed < .1) return;
    const look = Math.max(.65, Math.min(3.2, speed * .30 + c.r));
    const dx = c.vel.x / speed * look, dz = c.vel.z / speed * look;
    const floor = field(dx, dz), safe = floor.sweep(dx, dz);
    if (safe === 1) return;
    const normal = floor.side(dx, dz, safe);
    if (!normal) return;
    const outward = -(c.vel.x * normal.x + c.vel.z * normal.z);
    if (outward <= 0) return;
    const clearance = look * safe * outward / speed;
    // Cap only the component pointing into the void, before reaching the edge.
    // With a tangent, turn that speed along the ledge instead of losing it.
    const cap = Math.sqrt(2 * 18 * Math.max(0, clearance - .10 - outward * dt));
    if (outward <= cap) return;
    const tx = c.vel.x + normal.x * outward, tz = c.vel.z + normal.z * outward;
    const tangent = Math.hypot(tx, tz);
    let vx = tx - normal.x * cap, vz = tz - normal.z * cap;
    const against = HOLD && magnitude > 0 && tx * inputX + tz * inputZ < 0;   // 縁に沿う向きが、倒している向きと逆：速さを保つと、外へ倒している分まで逆向きの速さに変わって走り続ける
    if (tangent >= Math.max(.35, speed * .12) && !against) {
      // Ground acceleration would otherwise brake along-edge motion while the
      // held input still points diagonally outward. Retain the prior speed up
      // to the requested pace, while allowing release, reversal and slowing.
      const keepingPace = magnitude > 0 && speedLimit > 0 &&
        (c.vel.x * inputX + c.vel.z * inputZ) / speed > .1 && !window.skyLandingRoll?.active;
      const pace = keepingPace ? Math.max(speed, Math.min(incomingSpeed, speedLimit)) : speed;
      const along = Math.sqrt(Math.max(0, pace * pace - cap * cap));
      const x = tx / tangent * along - normal.x * cap;
      const z = tz / tangent * along - normal.z * cap;
      if (floor.clear(x * dt, z * dt)) { vx = x; vz = z; }
    }
    c.vel.x = vx; c.vel.z = vz;
    last = { kind: 'steer', before: speed, after: Math.hypot(vx, vz), clearance, normal };
  }

  function guardMove(dx, dz) {
    // The collision path also covers the first landing frame and long frames.
    if (!eligible() || (!dx && !dz) || window.skySlopeSlide?.lip) return null;
    foot = c.pos.y;
    const floor = field(dx, dz), safe = floor.sweep(dx, dz);
    if (safe === 1) return null;
    const length = Math.hypot(dx, dz), normal = floor.side(dx, dz, safe);
    const speed = Math.hypot(c.vel.x, c.vel.z), dt = speed > .001 ? length / speed : 0;
    if (normal && dt > 0) {
      const out = dx * normal.x + dz * normal.z;
      const tx = dx - normal.x * out, tz = dz - normal.z * out;
      const tangent = Math.hypot(tx, tz);
      if (tangent > length * .12) {
        const x = tx / tangent * length, z = tz / tangent * length;
        if (floor.sweep(x, z) === 1 && floor.clear(x, z)) {
          c.vel.x = x / dt; c.vel.z = z / dt;
          last = { kind: 'slide', before: speed, after: speed };
          return { x, z };
        }
      }
    }
    c.vel.x *= safe; c.vel.z *= safe;
    last = { kind: 'limit', before: speed, after: Math.hypot(c.vel.x, c.vel.z) };
    return { x: dx * safe, z: dz * safe };
  }

  // ---- Landing assist: a jump does not sail over the roof it was meant for ----
  // A running jump covers 4.3 m or more, and most roof-to-roof gaps here are 1-2 m wide with a
  // landing 1-2 m deep. Pressed close to the lip (the natural timing) such a jump clears the gap,
  // flies over the landing and drops to the next level down. While the jump is in the air, if its
  // arc passes over a roof near take-off height and would come down clearly below it, the forward
  // speed is cut just enough to come down on that roof. Jumps that already land at roof level,
  // steered jumps and launches (pads, blasts, dash) are left alone. `?landAssist=0` turns it off.
  const landingAssist = !!(game.U && game.oe) && !/[?&]landAssist=0(&|$)/.test(typeof location === 'object' && location ? String(location.search || '') : '');
  const LEVEL_DOWN = 1.5, LEVEL_UP = .5, LOWER = 1.2, INSET = .3, HORIZON = 1.6, STEP = 1 / 45;
  let air = null, trims = 0;
  function arc(ux, uz, speed) {
    const U = game.U, reach = speed * HORIZON + 1, x0 = c.pos.x, y0 = c.pos.y, z0 = c.pos.z, vy = c.vel.y;
    const floors = game.near(Math.min(x0, x0 + ux * reach) - 1, Math.min(z0, z0 + uz * reach) - 1,
      Math.max(x0, x0 + ux * reach) + 1, Math.max(z0, z0 + uz * reach) + 1)
      .filter(floor => !floor.off && floor.solid !== false && floor.type !== 'mono');
    const under = (x, z) => floor => x > floor.minX && x < floor.maxX && z > floor.minZ && z < floor.maxZ;
    const low = air.y - LEVEL_DOWN, high = air.y + LEVEL_UP;
    let before = y0, gap = air.gap, roof = null, landing = null;
    for (let t = 0; t <= HORIZON; t += STEP) {
      const x = x0 + ux * speed * t, z = z0 + uz * speed * t, y = y0 + vy * t - .5 * U.gravity * t * t, here = floors.filter(under(x, z));
      const hit = t > 0 && here.filter(floor => floor.maxY <= before + .05 && floor.maxY >= y - .05).sort((a, b) => b.maxY - a.maxY)[0];
      if (hit) { landing = hit; break; }
      if (t > 0 && !game.oe(x, y + .05, z, c.r, c.h - .1)) return null;      // a wall or an overhang: not a plain jump
      const level = here.filter(floor => floor.maxY >= low && floor.maxY <= high && floor.maxY <= y + .05).sort((a, b) => b.maxY - a.maxY)[0];
      if (t === 0) { if (!level) air.gap = gap = true; }                       // the take-off roof is behind us from here on
      if (!roof) { if (!level) gap = true; else if (gap) roof = { top: level.maxY, enter: speed * t, leave: speed * t }; }
      else if (!roof.closed) { if (level && Math.abs(level.maxY - roof.top) < .45) roof.leave = speed * t; else roof.closed = true; }
      before = y;
    }
    if (!roof || (landing && landing.maxY > roof.top - LOWER)) return null;   // nothing passed over, or it comes down at roof level anyway
    const depth = roof.leave - roof.enter, target = depth > INSET * 2 ? roof.leave - INSET : (roof.enter + roof.leave) / 2;
    return { top: roof.top, x: x0 + ux * target, z: z0 + uz * target };
  }
  function airborne(inputX, inputZ, magnitude, speedLimit, dt) {
    if (window.skyWindowDive?.aim?.(inputX, inputZ, magnitude, speedLimit, dt)) { air = null; return; }   // 窓の前の台から跳んだら、窓へ寄せる（window-dive.js）
    if (window.skyJumpGun?.steerFlight?.(inputX, inputZ, magnitude, speedLimit, dt)) { air = null; return; } // ジャンプ弾：町の外へ落ちない（12/23、jump-gun.js の keepInTown）
    if (window.skyGapAuto?.air(inputX, inputZ, magnitude)) { air = null; return; }   // 走るだけの跳び（gap-auto.js）：決めた所へ着くまで
    if (window.skyWallCatch?.air(inputX, inputZ, magnitude, dt)) { air = null; return; }   // 落ちるだけの跳びで、すぐ横に走れる壁があれば寄せる（wall-catch.js）
    if (!landingAssist) return;
    if (c.swingFlight?.free) { air = null; return; }   // 12/27 大車輪で飛ぶ先が決まっている棒（town-line.js）
    if (c.onGround || c.state !== 'normal' || !c.edgeJump) { air = null; return; }
    if (!air) air = { y: c.lastGround.y, gap: false, plan: null, trimmed: false };
    const speed = Math.hypot(c.vel.x, c.vel.z), U = game.U;
    if (speed < .3) return;
    const ux = c.vel.x / speed, uz = c.vel.z / speed;
    if (magnitude > 0 && inputX * ux + inputZ * uz < .5) { air.plan = null; return; }   // steering away: the player is aiming elsewhere
    if (!air.plan) {
      if (speed < 1.5 || speed > U.sprintSpeed + 1.6 || c.vel.y > U.jumpVel + .2) return; // launches (pads, blasts, dash) are left alone
      air.plan = arc(ux, uz, speed);
      if (!air.plan) return;
    }
    // Hold the speed that brings the feet down on the chosen spot of that roof.
    const plan = air.plan, ahead = (plan.x - c.pos.x) * ux + (plan.z - c.pos.z) * uz, root = c.vel.y * c.vel.y + 2 * U.gravity * (c.pos.y - plan.top);
    if (ahead <= .02 || root < 0) { air.plan = null; return; }
    const time = (c.vel.y + Math.sqrt(root)) / U.gravity, wanted = time > .02 ? ahead / time : 0;
    if (!(wanted < speed - .02)) return;
    const next = Math.max(.4, wanted);
    c.vel.x = ux * next; c.vel.z = uz * next;
    if (!air.trimmed) { air.trimmed = true; trims++; }
    last = { kind: 'landing', before: speed, after: next, top: plan.top };
  }
  const groundSteer = steer;
  function steerAll(dt, inputX, inputZ, magnitude, speedLimit, incomingSpeed) {
    groundSteer(dt, inputX, inputZ, magnitude, speedLimit, incomingSpeed);
    if (dt > 0) airborne(inputX, inputZ, magnitude, speedLimit, dt);
  }

  window.skyEdgeAssist = { steer: steerAll, guardMove, get last() { return last; }, get landingTrims() { return trims; }, landingAssist };
})();
