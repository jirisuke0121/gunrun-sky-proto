// 雲の池の近道。西の塀の張り出しを踏み抜き、床板ごと池へ滑り込む。
(() => {
  const temple = window.SKY_TEMPLE;
  const steps = temple.MAP.solids.filter(s => s.stair === 'pond-skimmer-step');
  if (!steps.length) return;
  const preview = new URLSearchParams(location.search).get('pondSkim') === '1';
  const { e: east, n: north } = temple.MAP.origin;
  const start = preview ? temple.startPose([-12.3, 28.1, 3.5], [-7.3, 29.72]) : null;
  const water = () => window.skyTempleDress?.water;
  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const wetAt = .97, half = 1.78;
  const foot = steps[0].e0, last = steps[steps.length-1];
  const lip = temple.MAP.solids.find(s => s.id === 'roof-w-a');
  const roofStair = temple.MAP.solids.find(s => s.id === 'stair-kondo-uw-1');
  const grade = (last.h1 + 1.35) / (last.e1 - foot);
  const incline = Math.atan(grade);
  // At the top the deck's leading edge meets the 90 cm riser of the west gallery.
  const stop = lip.e0 - half*Math.cos(incline);
  const firstContact = foot - half;
  const entrySpeed = 9.43, skimSpeed = 22.3, surgeTime = .18, drag = 1.3;
  const surgeRun = (entrySpeed+skimSpeed)*surgeTime/2;
  const rampSpeed = Math.sqrt(skimSpeed**2 - 2*drag*(firstContact+1.8-surgeRun));
  const rampTime = surgeTime + (skimSpeed-rampSpeed)/drag;
  const braking = (rampSpeed**2 - 15.5**2)/(2*(stop-firstContact));
  let rig, wake, retry, age, phase, riding, entry, releasedAt, launchedAt;
  const surface = () => water()?.level ?? -1.35;

  function reset() {
    phase = 'ready';
    age = 0;
    riding = false;
    entry = null;
    releasedAt = launchedAt = 0;
    wake?.clear();
    if (rig) { rig.board.visible = true; pose(); }
  }

  // Local +x points down the planks. Two rails hinge apart before the deck shears off.
  function init({ Geom: G, ue }) {
    const board = new G.Group();
    board.name = 'Pond gallery deck';
    board.rotation.order = 'YXZ';
    ue.add(board);
    const rails = [], chips = [];
    const cube = new G.Box(1, 1, 1), paints = new Map();
    function wood(parent, color, x, y, z, w, h, d) {
      if (!paints.has(color)) paints.set(color, new G.Standard({ color, roughness: .81 }));
      const m = new G.Mesh(cube, paints.get(color));
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    const red = 0xac3921, dark = 0x452622, gold = 0xf4b456;
    for (let i = 0; i < 7; i++) {
      const z = (i - 3) * .27;
      const plank = wood(board, [0xdb9850,0xc77f42,0xe4aa63][i%3], 0, -.078, z, half * 2 - (i%3)*.045, .156, .26);
      plank.rotation.y = (i%3 - 1) * .002;
      wood(board, 0x9b522d, Math.sin(i*4)*.8, .002, z+.05, .56+(i%4)*.19, .005, .013);
    }
    for (const side of [-1, 1]) {
      const x = side * 1.39;
      wood(board, dark, x, -.155, 0, .22, .16, 1.98);
      wood(board, red, x, .009, 0, .16, .022, 1.93);
      for (const dz of [-1,1]) wood(board, gold, x+dz*.066, .023, 0, .024, .012, 1.92);
      const rail = new G.Group();
      rail.position.z = side * .95;
      board.add(rail);
      rails.push({rail,side});
      for (const dx of [-1.41,1.41]) {
        wood(rail, red, dx,.41,0,.13,.98,.13);
        wood(rail, gold, dx,.85,0,.17,.08,.17);
        wood(rail, dark, dx,.935,0,.14,.1,.14);
      }
      wood(rail, red, 0,.73,0,3.5,.13,.13);
      wood(rail, dark, 0,.81,0,3.56,.045,.16);
      wood(rail, red, 0,.27,0,3.32,.075,.08);
      // Worn forked struts outboard of the sliding surface.
      const strut = wood(ue, 0x783d2d, -5.4-east,.88,north-(30.32+side*1.16),.16,5.08,.19);
      strut.rotation.x = side*.04;
      rails[rails.length-1].strut = strut;
      for (let j = 0; j < 7; j++) {
        const chip = wood(ue, j%2 ? red : 0xffc981,0,0,0,.08+j*.043,.043,.052);
        chips.push({chip,side,j});
      }
    }
    rig = {board,rails,chips,offset:new G.Vector3()};
    pose();
  }

  // A short, filtered wood crack through the game's own master bus.
  function crack(game, strength) {
    const {ctx, master} = game.Ut || {};
    if (!master || ctx?.state !== 'running') return;
    const pcm = ctx.createBuffer(1, Math.floor(.19*ctx.sampleRate), ctx.sampleRate);
    const samples = pcm.getChannelData(0);
    for (let i=0; i<samples.length; i++) {
      const t=i/ctx.sampleRate;
      const pulse = Math.exp(-56*t) + (t>.046 ? .7*Math.exp(-43*(t-.046)) : 0);
      samples[i] = strength*pulse*(Math.random()-.5+.42*Math.sin(1020*t));
    }
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    filter.frequency.value = 2700;
    src.buffer = pcm;
    src.connect(filter); filter.connect(master);
    src.onended = () => { src.disconnect(); filter.disconnect(); };
    src.start();
  }

  function pose() {
    const {board,rails,chips} = rig;
    const t = clamp((age-.16)/(wetAt-.16)), detach = ease((age-.1)/.57);
    const afloat = Math.max(0, age-wetAt);
    // The front touches the lower tread first. The rear follows it out of the water.
    const climb = Math.max(0, afloat-rampTime);
    const run = Math.min(afloat, rampTime);
    const coast = Math.max(0,run-surgeTime);
    const glide = run < surgeTime ? entrySpeed*run + .5*(skimSpeed-entrySpeed)*run*run/surgeTime :
      surgeRun + skimSpeed*coast - .5*drag*coast*coast;
    const up = rampSpeed*climb - .5*braking*climb*climb;
    const advance = Math.min(stop+5.62, 3.82*t*t + glide + up);
    // Once unloaded the wood slips back down the same flight, clear of the runner.
    const back = releasedAt ? age-releasedAt : 0;
    const retreat = ease((back-.29)/1.42);
    rig.e = releasedAt ? stop - (stop-firstContact+1.1)*retreat : -5.62 + advance;
    rig.n = 30.27 + 1.49*ease(advance/6.4);
    rig.yaw = .31*(1-ease(advance/5.8));
    const tilt = -.44*ease((age-.04)/.56)*(1-ease((age-.66)/.31));
    const rise = e => Math.max(0, e-foot)*grade;
    const nose = rise(rig.e+half), tail = rise(rig.e-half);
    const slope = Math.atan2(nose-tail,2*half);
    const grounded = ease((rig.e-firstContact)/1.15);
    rig.height = 3.5+(surface()+.115-3.5)*t*t + .09*Math.sin(afloat*19)*Math.exp(-4*afloat)
      + .5*(nose+tail) + .38*grounded - .9*ease((back-1.5)/.65);
    // The nose jams in the riser. Pivot around it, lifting the tail before sliding back.
    const kick = .53*Math.sin(Math.PI*clamp(back/.26));
    if (kick > 0) {
      rig.e -= half*(Math.cos(incline-kick)-Math.cos(incline));
      rig.height += half*(Math.sin(incline)-Math.sin(incline-kick));
    }
    board.position.set(rig.e-east, rig.height, north-rig.n);
    board.rotation.set(.045*Math.sin(afloat*9)*(1-grounded),rig.yaw,tilt+slope-kick,'YXZ');
    for (const {rail,side,strut} of rails) {
      rail.visible = age < .84;
      rail.rotation.x = side*2.8*detach;
      rail.position.set(-detach*2.4,-detach*1.7,side*(.95+detach*1.65));
      strut.rotation.x = side*(.04+1.49*detach);
      strut.position.y = .88-2.53*detach;
    }
    for (const {chip,side,j} of chips) {
      if (releasedAt) {
        chip.visible = back < .48;
        const out = side*(.4 + j*.45);
        chip.position.set(lip.e0-east-.06-back*(1.2+.5*j),last.h1+.45+back*(2+j*.6-11*back),north-rig.n+out*(.19+back));
        chip.rotation.set(back*13+j,side*back*8,j*back*4);
        continue;
      }
      const f = age-.13-j*.013;
      chip.visible = f >= 0 && f < .93;
      if (!chip.visible) continue;
      chip.position.set(-5.42-east+(j-3)*.27+f*(j*.55-1),3.45+f*(j*.51-11*f),north-30.34+side*(.86+f*(1+j*.3)));
      chip.rotation.set(j+f*7,side*f*5,j*f*3);
    }
  }

  function boardEntry(c, dt) {
    // Test the actual plank footprint, including a small seam with the automatic wall turn.
    if (c.state !== 'normal' && c.state !== 'slide') return null;
    const dx = c.pos.x - rig.board.position.x, dz = c.pos.z - rig.board.position.z;
    const cs = Math.cos(rig.yaw), sn = Math.sin(rig.yaw);
    const along = dx*cs - dz*sn, across = dx*sn + dz*cs;
    if (along < -half-.38 || along > half+.1 || Math.abs(across) > .97) return null;
    // Weight on the planks starts the ride, including a stationary foot or a landing.
    // The small overhang at the seam is for entering from the wall, not walking past it.
    const height = c.pos.y - rig.height;
    const onDeck = along >= -half && Math.abs(across) <= .95;
    const entering = c.onGround && Math.abs(height) <= .12 && (onDeck || c.vel.x > 0);
    const landing = onDeck && !c.onGround && c.vel.y <= 0 && height >= -.07 &&
      height + c.vel.y*dt <= .05;
    if (!entering && !landing) return null;
    return {along,across};
  }

  function hitRiser(game) {
    const {c} = game;
    phase = 'impact';
    releasedAt = age;
    crack(game, 1);
    game.Tt.land(1);
    if (!riding) return;
    riding = false;
    launchedAt = age;
    // Redirect a part of the uphill momentum as the tail snaps up. No jump
    // input, jump boost, destination correction or midair position writes.
    const speed = Math.sqrt(rampSpeed**2 - 2*braking*(stop-firstContact));
    const carry = .98*speed/Math.cos(incline);
    const arc = incline + .385, heading = .337;
    const forward = carry*Math.cos(arc);
    c.vel.set(forward*Math.cos(heading),carry*Math.sin(arc),-forward*Math.sin(heading));
    c.yaw = heading-Math.PI/2;
    c.state = 'normal';
    c.onGround = c.edgeJump = false;
    c.jumpBuf = c.coyote = 0;
    c.slideCD = .35;
    if (game.oe(c.pos.x,c.pos.y,c.pos.z,c.r,1.75)) c.h = 1.75;
    c.shake = .49;
  }

  function step(dt, movement) {
    const game = window.__skyInternals, { c, oe } = game;
    if (!water() || phase === 'spent') return false;
    if (!rig) init(game);
    const busy = window.skyBite?.locked || window.skyAutoDodge?.flying || c.hookPressed;
    if (phase === 'ready') {
      if (busy || !(entry = boardEntry(c,dt))) return false;
      phase = 'break';
      riding = true;
      c.edgeJump = c.onGround = false;
      c.coyote = c.jumpBuf = 0;
      c.shake = Math.max(c.shake || 0,.21);
      crack(game,.66);
    }
    const prev = age;
    age += dt;
    pose();
    if (phase === 'impact' && age-releasedAt >= .29) phase = 'return';
    if (phase === 'impact' || phase === 'return') {
      // A hands-off roll should finish on the tiles. Keep the full run-up to the
      // upper roof when the player is still steering.
      if (launchedAt && c.onGround && movement < .08 && window.skyLandingRoll?.active &&
          c.pos.x+east > 26 && c.pos.x+east < roofStair.e0 && c.pos.y >= 4.3) {
        const brake = Math.exp(-10*dt);
        c.vel.x *= brake;
        c.vel.z *= brake;
      }
      if (age-releasedAt > 2.15) { phase = 'spent'; rig.board.visible = false; }
      return false;
    }
    if (prev < .21 && age >= .21) crack(game,.88);
    if (busy) riding = false;
    if (riding && c.state !== 'slide' && age >= .18) game.startSlide();
    if (prev < wetAt && age >= wetAt) {
      phase = 'skim';
      wake ??= createWake(game);
      window.skyTempleDress.waterSteps?.splashSkim();
      if (riding) c.shake = Math.max(c.shake || 0,.24);
    }
    if (phase === 'skim') {
      wake.emit({pos:rig.board.position,vel:{x:1,z:0}}, prev < wetAt);
      if (rig.e >= firstContact) {
        phase = 'ramp';
        crack(game,.42);
        wake.emit({pos:rig.board.position,vel:{x:1,z:0}}, true);
      }
    }
    const atLip = phase === 'ramp' && rig.board.position.x+east+half*Math.cos(rig.board.rotation.z) >= lip.e0-1e-5;
    if (!riding) {
      if (atLip) hitRiser(game);
      return false;
    }
    c.slideBuf = c.jumpBuf = 0;
    c.crouchPressed = false;
    if (c.state === 'slide') c.slideT += dt;
    // The rider and the raft use the same transform, including the pitch up the stairs.
    const settle = Math.max(0,1-age/.34);
    const leanBack = .8*ease((rig.e-firstContact)/(stop-firstContact));
    const local = rig.offset.set(entry.along*settle-leanBack,0,entry.across*settle);
    local.applyQuaternion(rig.board.quaternion).add(rig.board.position);
    if (!oe(local.x,local.y+.004,local.z,c.r,c.h)) { riding = false; return false; }
    c.vel.subVectors(local,c.pos).multiplyScalar(1/dt);
    c.pos.copy(local);
    c.airT += dt;
    c.yaw += (rig.yaw-Math.PI/2-c.yaw)*Math.min(1,dt*9);
    const pitch = age < wetAt ? -.32 : -.16;
    c.pitch += (pitch-c.pitch)*Math.min(1,dt*7);
    if (atLip) hitRiser(game);
    return true;
  }

  function camera(view) {
    if (!view) return;
    if (launchedAt) {
      const flight = age-launchedAt;
      view.distance += .86*ease(flight/.5)*(1-ease((flight-1.05)/.6));
    }
    if (!riding) return;
    const speedView = ease((age-wetAt+.16)/.37);
    view.distance += .78*speedView;
    view.shoulder -= .84*speedView*ease((rig.e-5)/6);
    const reach = ease(age/.35)*(1-ease((age-.66)/.38));
    view.distance -= .55*reach;
    view.shoulder -= .42*ease(age/.35)*(1-ease((rig.e-7)/2.5));
    view.shoulder -= .56*reach;
    view.height += .16*reach;
  }

  function frame() {
    const { z, modeRef } = window.__skyInternals;
    wake?.frame();
    const playing = modeRef() === 'play' && !z.over;
    if (playing && !rig) init(window.__skyInternals);
    if (!preview) return;
    // Trial only. Restart the full run so cooldowns and the chase also restart.
    if (!retry) {
      retry = document.createElement('button');
      retry.type = 'button';
      const touch = document.documentElement.classList.contains('touch');
      retry.textContent = touch ? '↻' : '↻ T';
      retry.style.cssText = 'position:absolute;top:46%;right:16px;z-index:24;background:#132839de;border:1px solid #d7fffead;color:white;font:24px/1 sans-serif;width:44px;height:44px;border-radius:50%;touch-action:manipulation';
      if (!touch) {
        retry.style.width = '66px';
        retry.style.fontSize = '19px';
        retry.setAttribute('aria-keyshortcuts', 'T');
      }
      retry.setAttribute('aria-label', window.skyI18n?.tr('もう一度逃げる') || 'もう一度逃げる');
      retry.addEventListener('pointerdown', event => event.stopPropagation());
      retry.addEventListener('click', () => window.__game.startGame());
      // Desktop look can lock the pointer to the canvas. Use the practice course retry key.
      window.addEventListener('keydown', event => {
        if (event.code !== 'KeyT' || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
            retry.hidden || modeRef() !== 'play' || z.over) return;
        event.preventDefault();
        retry.click();
      });
      document.getElementById('app').appendChild(retry);
    }
    retry.hidden = !playing || z.t < 1.8;
  }

  // A single translucent mesh. Each droplet keeps its own origin as the runner moves away.
  function createWake({ Geom: G, ue, z }) {
    const count = 208;
    const drops = [];
    const geometry = new G.BufferGeometry();
    const position = new G.Float32Attribute(new Float32Array(count * 9), 3);
    geometry.setAttribute('position', position);
    const mesh = new G.Mesh(geometry, new G.Basic({ color: 0xc4f8ff, transparent: true, opacity: .78, depthWrite: false, side: 2 }));
    mesh.frustumCulled = false;
    mesh.name = 'Pond skim spray';
    ue.add(mesh);
    let index = 0, last = -1;
    function emit(c, burst) {
      if (!burst && z.t - last < .016) return;
      last = z.t;
      const angle = Math.atan2(-c.vel.z, c.vel.x);
      for (let i = 0; i < (burst ? 84 : 15); i++) {
        const id = index++ % count, side = i % 2 ? -1 : 1;
        const seed = (id * .618034) % 1;
        const out = side * (1.8 + 3.3 * seed);
        const forward = burst ? 3 * Math.sin(id * 5) : 6.5;
        drops[id] = { x: c.pos.x + side * .85 * Math.sin(angle), z: c.pos.z + side * .85 * Math.cos(angle), t: z.t,
          vx: forward * Math.cos(angle) + out * Math.sin(angle),
          vz: -forward * Math.sin(angle) + out * Math.cos(angle),
          vy: (burst ? 5.6 : 4.4) * (.35 + (id * .723) % .65) };
      }
      mesh.visible = true;
    }
    function frame() {
      if (!mesh.visible) return;
      let j = 0;
      for (const d of drops) {
        const t = z.t - d.t, h = t * (d.vy - 10 * t);
        if (h < 0) continue;
        const x = d.x + d.vx * t, y = water().level + h + .02, pz = d.z + d.vz * t;
        const r = .047 * (1 - t);
        position.setXYZ(j++, x - r, y, pz - r);
        position.setXYZ(j++, x + r, y, pz + r);
        position.setXYZ(j++, x - d.vx * .023, y - (d.vy - 20 * t) * .023, pz - d.vz * .023);
      }
      geometry.setDrawRange(0, j);
      position.needsUpdate = true;
      mesh.visible = j > 0;
    }
    return { emit, frame, clear() { drops.length = 0; mesh.visible = false; index = 0; last = -1; } };
  }

  window.skyPondSkim = { start, step, reset, frame, camera,
    // Look over the west eave as the floor drops, then level out before the covered crossing.
    get lookDown() {
      if (launchedAt) {
        const t = age-launchedAt;
        return -.44 + .84*ease(t/.81) - .4*ease((t-1.05)/.63);
      }
      if (!riding) return 0;
      return .48*ease((age-.08)/.32)*(1-ease((age-.61)/.35)) - .44*ease((rig.e-6)/6);
    },
    get active() { return riding && phase === 'skim'; },
    get riding() { return riding; },
    get phase() { return phase; } };
})();
