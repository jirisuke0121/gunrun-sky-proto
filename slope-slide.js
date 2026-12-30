// Downhill movement uses the same collision solver as running and flat slides.
export function slopeAt(player, solids) {
  if (!player.onGround) return null;
  let support = null, lane = null;
  for (const b of solids) {
    if (b.off || b.solid === false || player.pos.x + player.r <= b.minX ||
      player.pos.x - player.r >= b.maxX || player.pos.z + player.r <= b.minZ ||
      player.pos.z - player.r >= b.maxZ || b.maxY > player.pos.y + .03 ||
      b.maxY < player.pos.y - .45) continue;
    // 12/26 滝口のある坂：体の端が隣の石段・鳥居に掛かっていても、まんなかが坂の上なら坂とみなす（端に寄ると滑りが切れて、飛び出せなかった）。
    if (b.slideSlope?.lip && player.pos.x >= b.minX && player.pos.x <= b.maxX && player.pos.z >= b.minZ && player.pos.z <= b.maxZ && (!lane || b.maxY > lane.maxY)) lane = b;
    if (!support || b.maxY > support.maxY) support = b;
    // 12/22 棟の上（同じ高さの面が両側にある）では、進んでいる方の斜面を選ぶ。
    else if (b.maxY === support.maxY && b.slideSlope && support.slideSlope && player.vel &&
      player.vel.x * b.slideSlope.dx + player.vel.z * b.slideSlope.dz > player.vel.x * support.slideSlope.dx + player.vel.z * support.slideSlope.dz) support = b;
  }
  const slope = (lane || support)?.slideSlope;
  return slope && slope.grade >= .12 ? slope : null;
}

export function downhillVelocity(vx, vz, slope, gravity, dt, inputX = 0, inputZ = 0, magnitude = 0) {
  const acceleration = gravity * slope.grade / (1 + slope.grade ** 2);
  vx += slope.dx * acceleration * dt;
  vz += slope.dz * acceleration * dt;
  const speed = Math.hypot(vx, vz);
  const turn = magnitude > 0 ? Math.min(.08, dt * 1.4) : 0;
  let x = vx + inputX * speed * turn, z = vz + inputZ * speed * turn;
  // Allow lateral adjustment, but never turn a gravity slide uphill.
  const along = x * slope.dx + z * slope.dz;
  if (along < speed * .35) { x += slope.dx * (speed * .35 - along); z += slope.dz * (speed * .35 - along); }
  const length = Math.hypot(x, z) || 1, next = Math.min(15, Math.max(4.2, speed - .7 * dt));
  return { x: x / length * next, z: z / length * next };
}

export function createSlopeSlide(game, button = document.getElementById('tSlide')) {
  const { c, U } = game;
  let active = false, lip = null, held = null, off = 0, flew = false, lastLip = null;
  const current = () => slopeAt(c, game.jn);
  const canStart = () => game.modeRef() === 'play' && !game.z.over &&
    c.state === 'normal' && (c.slideCD <= 0 || flew) && !!current();   // flew：滝口から飛んだ後の次の坂は、スライディングの待ち（2 秒）なしで滑れる＝続けてつなげる
  function prepare() {
    window.skyRoofBowl?.step(active); // 12/22 屋根から滑って追手をなぎ倒す（roof-bowl.js、?roofs=1）
    if (game.modeRef() !== 'play' || game.z.over) { active = false; if (game.z.over) flew = false; return; }
    if (c.state !== 'slide') { active = false; lip = null; }
    // 12/26 滝口（slope.lip）：先が切れた坂は、滑り切った所で自分から飛び出す。手前で押したジャンプも、そこまで待つ。
    if (active && lip && c.jumpBuf > 0 && Math.hypot(lip.at[0] - c.pos.x, lip.at[1] - c.pos.z) < 4) c.jumpBuf = 0;
    if (active && c.jumpBuf > 0 && window.skyTownLine?.zone()) { window.skyTownLine.want = true; c.jumpBuf = 0; }   // 12/27 つながる道：筒の手前で押したジャンプは、滑りを切らずに「大飛び」として覚える
    if (!c.crouchPressed || !canStart() || c.jumpBuf > 0 || c.hookPressed) return;
    const slope = current(), speed = Math.max(4.2, Math.hypot(c.vel.x, c.vel.z));
    c.vel.x = slope.dx * speed; c.vel.z = slope.dz * speed;
    game.startSlide();
    c.vel.x = slope.dx * speed; c.vel.z = slope.dz * speed;
    c.slideBuf = 0; c.crouchPressed = false;
    window.skyLandingRoll?.cancel(); active = true; flew = false;
  }
  function move(dt, x, z, magnitude) {
    let slope = current();
    if (active && lip) {
      const left = slope => (lip.at[0] - c.pos.x) * slope.dx + (lip.at[1] - c.pos.z) * slope.dz;
      if (c.hookPressed) { c.slideT = .55; active = false; return false; }
      if (left(held) < .35) {   // 滝口：速さを残したまま、上へ跳ね出す
        active = false; c.vel.y = lip.up; lastLip = lip; lip = null; c.state = 'normal'; c.h = 1.75; c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.edgeJump = true; c.slideBuf = 0; c.slideCD = .35; flew = true; game.Tt?.jump?.();
        return true;
      }
      // 隣の石段・鳥居の上から坂へ落ちる間も、滑りを切らない
      off = slope ? 0 : off + dt;
      if (!slope && off < .3) slope = held;
    }
    if (!slope || c.jumpBuf > 0 || c.hookPressed) {
      if (active) c.slideT = .55; // Short coast on the exit, with retained momentum.
      active = false; return false;
    }
    const along = c.vel.x * slope.dx + c.vel.z * slope.dz;
    if (!active && along <= .5) return false;
    if (!active) off = 0;
    active = true; lip = slope.lip || null; held = slope;
    const velocity = downhillVelocity(c.vel.x, c.vel.z, slope, U.gravity, dt, lip ? 0 : x, lip ? 0 : z, lip ? 0 : magnitude);
    c.vel.x = velocity.x; c.vel.z = velocity.z;
    const rail = lip || slope.end && { at: slope.end };   // end：先の切れていない坂でも、まんなかへ寄せる（12/27 長い滑り台 → 塔の筒、12/27 から既定、?line=0 で前）
    if (rail) {   // 浅い樋：まんなかの線へ寄せる（端に寄ったまま飛ぶと、棒の端・屋根の端へ流れる）
      const nx = -slope.dz, nz = slope.dx, side = (c.pos.x - rail.at[0]) * nx + (c.pos.z - rail.at[1]) * nz, now = c.vel.x * nx + c.vel.z * nz, want = Math.max(-2.5, Math.min(2.5, -side * 5)), add = Math.max(-20 * dt, Math.min(20 * dt, want - now));
      c.vel.x += nx * add; c.vel.z += nz * add;
    }
    c.slideT = 0; c.h = .9;
    return true;
  }
  function frame() {
    if (!button) return;
    const playing = game.modeRef() === 'play' && !game.z.over;
    const ready = canStart();
    // 12/04: written only when a value changes (the same value written each frame re-checked the HUD's styles; same result).
    if (button.hidden !== !playing) button.hidden = !playing;
    if (button.disabled !== !ready) button.disabled = !ready;
    button.classList.toggle('slope-ready', ready);
    button.classList.toggle('slope-active', active && c.state === 'slide');
    // 12/24: the button's text belongs to the page's HUD (setHudText "tSlide", later in the same frame, so it is what was shown).
    // This file wrote its own words here too: the two swapped the text on every frame, a new layout each time.
    const label = ready ? '斜面を滑り降りる' : '下り斜面で使用できます';
    if (button.skyAriaLabel !== label) { button.skyAriaLabel = label; button.setAttribute('aria-label', label); }
  }
  return { prepare, move, frame, canStart, here: current, get lip() { return active && c.state === 'slide' ? lip : null; }, get active() { return active && c.state === 'slide'; }, get slope() { return held; }, get lastLip() { return lastLip; } };
}

if (typeof window !== 'undefined' && window.__skyInternals) {
  window.skySlopeSlide = createSlopeSlide(window.__skyInternals);
}
