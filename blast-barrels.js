// One-use escape tools shared by both maps and practice. The game calls pickShot
// from its existing hitscan path, so walls and enemies keep their normal order.
(() => {
  window.addEventListener('load', () => {
    const game = window.__skyInternals;
    const barrels = window.SKY_CANYON_BLAST_BARRELS;
    if (!game || !Array.isArray(barrels)) return;
    const stats = window.__game.stats;
    const BLAST_RADIUS = 5.2;
    const BLAST_CORE = BLAST_RADIUS / 2;

    const { Standard, Basic, Box, Torus, Sphere, Mesh, Group, Vector3 } = game.Geom;
    const red = new Standard({ color: 0xb52d1d, emissive: 0x541000,
                               emissiveIntensity: 0.4, roughness: 0.55, metalness: 0.28 });
    const yellow = new Standard({ color: 0xffc943, emissive: 0x6b3900,
                                  emissiveIntensity: 0.25, roughness: 0.5 });
    const capRed = new Standard({ color: 0xa42b1d, emissive: 0x43120c,
                                  emissiveIntensity: 0.18, roughness: 0.56, metalness: 0.28 });
    const stepSteel = new Standard({ color: 0x53616a, roughness: 0.68, metalness: 0.3 });
    const hazardBlack = new Standard({ color: 0x15110d, roughness: 0.6, metalness: 0.2 });
    const { Cylinder, Sprite, SpriteMaterial, CanvasTexture } = game.Geom;
    // A cylinder in this map is always a blast barrel (the decorative barrels are
    // crates now). Hazard stripes and a floating red badge make it readable from afar.
    const badgeTexture = (() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const g = canvas.getContext('2d');
      g.fillStyle = '#e63b2e'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
      g.lineWidth = 8; g.strokeStyle = '#fff4d6'; g.stroke();
      // A pictogram (explosion burst), not a character: the badge reads the same in every language.
      g.fillStyle = '#fff4d6'; g.beginPath();
      for (let i = 0; i < 20; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 10, radius = i % 2 ? 22 : 43;
        g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(angle) * radius, 64 + Math.sin(angle) * radius);
      }
      g.closePath(); g.fill();
      g.fillStyle = '#e63b2e'; g.beginPath(); g.arc(64, 64, 11, 0, Math.PI * 2); g.fill();
      return new CanvasTexture(canvas);
    })();
    const badgeMaterial = new SpriteMaterial({ map: badgeTexture, transparent: true });
    const stripeGeometry = new Cylinder(0.375, 0.375, 0.045, 14);
    for (const barrel of barrels) {
      barrel.active = true;
      barrel.block.mesh?.children.forEach((part, index) => {
        if (part.isMesh) part.material = index === 0 ? red : yellow;
      });
      if (barrel.cap.mesh) barrel.cap.mesh.material = capRed;
      if (barrel.block.mesh) {
        const height = barrel.block.maxY - barrel.block.minY;
        for (const at of [0.25, 0.75]) for (const side of [-1, 1]) {
          const stripe = new Mesh(stripeGeometry, hazardBlack);
          stripe.position.y = height * at + side * 0.085;
          barrel.block.mesh.add(stripe);
        }
      }
      barrel.badge = new Sprite(badgeMaterial);
      barrel.badge.scale.set(0.95, 0.95, 1);
      barrel.badge.position.set(barrel.x, (barrel.y || 0) + 2.05, barrel.z);
      game.ue.add(barrel.badge);
      if (barrel.step?.mesh) barrel.step.mesh.material = stepSteel;
    }

    const targetMaterial = new Basic({ color: 0xff3b2e, transparent: true,
                                       opacity: 0.7, depthWrite: false });
    const targetGeometry = new Torus(0.78, 0.07, 6, 32);
    for (const barrel of barrels) {
      const target = new Mesh(targetGeometry, targetMaterial);
      target.rotation.x = Math.PI / 2;
      target.position.set(barrel.x, (barrel.y || 0) + 1.145, barrel.z);
      game.ue.add(target);
      barrel.target = target;
    }
    // Auto blast jump: like the hook, a barrel inside reach gets an on-screen
    // mark. One tap (or B) makes the player leap into the barrel, the barrel goes
    // off, and the blast throws the player toward the barrel's landing roof.
    const AUTO_RANGE = 9;
    const isTouch = () => document.documentElement.classList.contains('touch');
    const markHost = document.getElementById('hookMark');
    const mark = document.createElement('div');
    mark.id = 'blastMark';
    Object.assign(mark.style, { position: 'absolute', width: '48px', height: '48px',
      margin: '-24px', boxSizing: 'border-box', border: '3px solid #fff4d6',
      borderRadius: '50%', background: 'rgba(230,59,46,.94)',
      boxShadow: '0 0 14px #e63b2ecc', color: '#fff4d6', font: 'bold 11px sans-serif',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      opacity: '0', pointerEvents: 'none', transition: 'opacity .12s', zIndex: '21' });
    mark.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<path fill="#fff4d6" d="M12 2c.5 3.2-1.3 4.6-3 6.6C7.3 10.5 6 12.3 6 14.8 6 18.2 8.7 21 12 21s6-2.800 6-6.200c0-2.200-1-3.800-2.200-5.200-.4 1.400-1.200 2.200-2.200 2.600C14.500 8.800 13.800 5 12 2z"/></svg>' +
      '<span style="margin-top:-2px;line-height:1"></span>';
    const markLabel = mark.querySelector('span');
    (markHost?.parentElement || document.body).appendChild(mark);
    const hint = document.createElement('div'); hint.id = 'blastHint';
    Object.assign(hint.style, { position: 'fixed', left: '50%', top: '118px',
      transform: 'translateX(-50%)', zIndex: '21', pointerEvents: 'none',
      padding: '4px 10px', borderRadius: '8px', background: 'rgba(24,20,14,.6)',
      color: '#ffe4a1', font: 'bold 14px sans-serif', textAlign: 'center',
      whiteSpace: 'nowrap', display: 'none' });
    document.body.appendChild(hint);
    const projected = new Vector3();
    let autoBlast = null;

    function assistTarget() {
      const player = game.c;
      if (autoBlast || game.modeRef() !== 'play' || game.z.over || player.state === 'hook') return null;
      if (!KNIFE_ON && window.skyWeaponDrops?.unarmed?.()) return null;
      game.Se.updateMatrixWorld();
      const ex = player.pos.x, ey = player.pos.y + (player.eye || 1.6), ez = player.pos.z;
      let best = null;
      for (const barrel of barrels) {
        if (!barrel.active) continue;
        const ax = barrel.x, ay = barrel.y + 1.2, az = barrel.z;
        const dx = ax - ex, dy = ay - ey, dz = az - ez;
        const distance = Math.hypot(dx, dy, dz);
        if (distance > AUTO_RANGE) continue;
        projected.set(ax, ay, az).project(game.Se);
        if (projected.z < -1 || projected.z > 1 ||
            Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) continue;
        // A wall between the player and the barrel hides the mark; the barrel's
        // own cap (0.7 m) is excluded from the ray.
        if (distance > 1.2 && game.raycast(ex, ey, ez, dx / distance, dy / distance,
                                           dz / distance, distance - 0.9)) continue;
        if (!best || distance < best.distance) {
          best = { barrel, distance,
                   sx: (projected.x + 1) / 2 * window.__VW(),
                   sy: (1 - projected.y) / 2 * window.__VH() };
        }
      }
      if (!best) return null;
      // The hook mark and this one never compete: the nearer of the two wins.
      if (markHost?.classList.contains('on') && !markHost.classList.contains('cd')) {
        const anchor = game.us?.[Number(markHost.dataset.anchor)];
        if (anchor && Math.hypot(anchor[0] - ex, anchor[1] - ey, anchor[2] - ez) < best.distance) return null;
      }
      return best;
    }

    const updateGuide = () => {
      for (const barrel of barrels) {
        barrel.target.visible = barrel.active;
        if (barrel.badge) barrel.badge.visible = barrel.active;
      }
      targetMaterial.opacity = 0.62 + 0.18 * Math.sin(performance.now() / 260);
      const assist = assistTarget();
      if (assist) {
        mark.style.left = assist.sx + 'px';
        mark.style.top = assist.sy + 'px';
        markLabel.textContent = isTouch() ? '爆破' : 'Q';
        mark.style.opacity = '1';
        hint.textContent = isTouch() ? 'ドラム缶をタップで爆破ジャンプ！' :
          'ドラム缶をクリック／Qキーで爆破ジャンプ！';
        // 2026-12-25: one line at a time. The first run's coach (entry-flow.js) stands in the same place, and the guided course says it in its own words.
        // 12/31: also behind the first-run card and the control nudges (走って逃げろ・行き止まり), which are drawn over it.
        hint.style.display = window.skyEntry?.coach?.text || window.skyGuidedMode || window.skyFirstRunGuide?.visible || window.skyControlNudge?.now || window.skyControlNudge?.turning ? 'none' : 'block';
      } else {
        mark.style.opacity = '0';
        hint.style.display = 'none';
      }
      requestAnimationFrame(updateGuide);
    };
    requestAnimationFrame(updateGuide);

    let worldRaycast = game.raycast;
    const shotBlock = (origin, direction, maxDistance, raycast) => {
      worldRaycast = raycast;
      const hit = raycast(origin.x, origin.y, origin.z,
                          direction.x, direction.y, direction.z, maxDistance);
      if (!hit) return null;
      const barrel = barrels.find(item => item.active &&
        (item.block === hit.b || item.cap === hit.b));
      return barrel ? { barrel, t: hit.t } : null;
    };

    function pickShot(origin, direction, weapon, raycast) {
      if (!weapon.cone) return shotBlock(origin, direction, weapon.range, raycast);
      let nearest = null;
      for (const barrel of barrels) {
        if (!barrel.active) continue;
        const toward = new Vector3(barrel.x - origin.x, barrel.y + 0.56 - origin.y,
                                   barrel.z - origin.z);
        const distance = toward.length();
        if (distance > weapon.range + 0.3 || distance < 0.1) continue;
        toward.multiplyScalar(1 / distance);
        if (toward.dot(direction) < Math.cos(weapon.cone)) continue;
        const hit = shotBlock(origin, toward, distance + 0.5, raycast);
        if (hit?.barrel === barrel && (!nearest || hit.t < nearest.t)) nearest = hit;
      }
      return nearest;
    }

    function aimedAt(camera, raycast) {
      const direction = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      return !!shotBlock(window.skyCamRoom?.start(camera, direction, true) || camera.position, direction, 90, raycast);
    }

    function blastVisible(barrel, x, y, z) {
      if (!worldRaycast) return true;
      const dx = x - barrel.x, dy = y - barrel.y - 0.65, dz = z - barrel.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance < 0.25) return true;
      return !worldRaycast(barrel.x, barrel.y + 0.65, barrel.z,
                           dx / distance, dy / distance, dz / distance,
                           distance - 0.2);
    }

    let launchedAt = -1;
    let thrown = null;   // 12/28: the horizontal speed of the throw. Held until the landing (see step)
    function flash(barrel, feedback, shake = 1) {
      const root = new Group();
      root.position.set(barrel.x, barrel.y + 0.65, barrel.z);
      game.ue.add(root);
      const materials = [
        new Basic({ color: 0xfff3bd, transparent: true, opacity: 1, depthWrite: false }),
        new Basic({ color: 0xff711b, transparent: true, opacity: 0.62, depthWrite: false }),
        new Basic({ color: 0xff8a35, transparent: true, opacity: 0.85, depthWrite: false }),
        new Basic({ color: 0x453d40, transparent: true, opacity: 0.5, depthWrite: false }),   // smoke (2026-11-24: darker and longer; it was a faint grey)
        new Basic({ color: 0xffe9a6, transparent: true, opacity: 1, depthWrite: false, blending: 2 }),   // sparks: bright streaks
        new Basic({ color: 0xa42b1d, transparent: true, opacity: 1, depthWrite: false }),
        new Basic({ color: 0xffc943, transparent: true, opacity: 1, depthWrite: false }),
      ];
      // 2026-11-24: the fire was one flat orange in six-sided balls, the smoke the same balls in grey. Now: a yellow
      // heart inside orange lobes with a dark red rim (round), sparks that streak, and the soft sprite smoke and
      // flame of unity-explosion-fx.js on top. Drawn only: the blast's force, radius and timing are unchanged.
      const coreGeo = new Sphere(1, 18, 12);
      const flameGeo = new Sphere(1, 14, 9);
      const smokeGeo = new Sphere(1, 7, 5);
      const ringGeo = new Torus(1, 0.022, 6, 40);
      const sparkGeo = new Box(0.045, 0.045, 0.85);
      const debrisGeo = new Box(0.28, 0.1, 0.35);
      const core = new Mesh(coreGeo, materials[0]);
      const fire = new Mesh(coreGeo, materials[1]);
      const ring = new Mesh(ringGeo, materials[2]);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.56;
      root.add(fire, core, ring);
      const flames = [], smoke = [], sparks = [], debris = [];
      const heart = new Basic({ color: 0xffd955, transparent: true, opacity: 1, depthWrite: false });
      const rim = new Basic({ color: 0xc23a18, transparent: true, opacity: 0.9, depthWrite: false });
      materials.push(heart, rim);
      for (let i = 0; i < 12; i++) {
        const a = i * 2.39996, layer = i % 3;          // 0 = yellow heart (close in), 1 = orange, 2 = dark red (furthest out)
        const tongue = new Mesh(flameGeo, layer === 0 ? heart : layer === 1 ? materials[1] : rim);
        tongue.renderOrder = 3 - layer; root.add(tongue);
        flames.push({ mesh: tongue, x: Math.cos(a), z: Math.sin(a), lift: i % 4, layer });
      }
      window.__skyBlastLook?.([barrel.x, barrel.y + 0.2, barrel.z], BLAST_RADIUS, 1.0, shake);
      for (let i = 0; i < 0; i++) {       // the old ball smoke is replaced by the sprite smoke above
        const a = i * 2.39996;
        const puff = new Mesh(smokeGeo, materials[3]);
        root.add(puff);
        smoke.push({ mesh: puff, x: Math.cos(a), z: Math.sin(a), size: 0.38 + i % 3 * 0.12 });
      }
      for (let i = 0; i < 14; i++) {
        const a = i * 2.39996;
        const shard = new Mesh(sparkGeo, materials[4]);
        shard.rotation.set(i * 0.8, a, i * 1.7);
        root.add(shard);
        sparks.push({ mesh: shard, x: Math.cos(a), z: Math.sin(a), lift: 0.7 + i % 4 * 0.2 });
      }
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI * 0.75;
        const fragment = new Mesh(debrisGeo, materials[i % 3 ? 5 : 6]);
        root.add(fragment);
        debris.push({ mesh: fragment, x: Math.cos(a), z: Math.sin(a),
                      lift: 1.4 + i % 3 * 0.5 });
      }
      const screen = feedback > 0 ? document.createElement('div') : null;
      if (screen) {
        Object.assign(screen.style, { position: 'fixed', inset: '0', zIndex: '19',
          pointerEvents: 'none',
          background: 'radial-gradient(ellipse, transparent 35%, #ffd090 100%)',
          opacity: '0' });
        document.body.appendChild(screen);
      }
      const start = performance.now();
      const tick = now => {
        const seconds = Math.max(0, (now - start) / 1000);
        const hit = Math.min(1, seconds / 0.12);
        core.scale.setScalar(0.4 + 1.25 * hit);
        materials[0].opacity = Math.max(0, 1 - seconds / 0.24);
        fire.scale.setScalar(0.3 + Math.min(1, seconds / 0.22) * 1.2);
        materials[1].opacity = Math.max(0, 0.95 * Math.min(1, 1.6 * (1 - seconds / 0.56)));
        const wave = Math.min(1, seconds / 0.24);
        ring.scale.setScalar(0.45 + (BLAST_RADIUS - 0.45) * (1 - (1 - wave) ** 2));
        materials[2].opacity = 0.85 * Math.max(0, 1 - seconds / 0.36);
        materials[3].opacity = Math.max(0, 0.5 * Math.min(1, seconds / 0.12) * (1 - seconds / 1.4));
        materials[4].opacity = Math.max(0, 1 - seconds / 0.6);
        heart.opacity = Math.max(0, Math.min(1, 1.8 * (1 - seconds / 0.36)));
        rim.opacity = Math.max(0, 0.9 * Math.min(1, 1.5 * (1 - seconds / 0.62)));
        materials[5].opacity = materials[6].opacity = Math.max(0, 1 - seconds / 0.95);
        for (const tongue of flames) {
          const reach = (0.25 + tongue.layer * 0.22) * (1 - Math.exp(-seconds * 9)) * 2.6 + seconds * 1.2;   // bursts out, then drifts
          const grow = (1 - Math.exp(-seconds * 11)) * (1.25 - tongue.layer * 0.22) + seconds * 0.5;
          tongue.mesh.position.set(tongue.x * reach, 0.2 + tongue.lift * 0.22 + seconds * (2.2 + tongue.layer * 0.5), tongue.z * reach);
          tongue.mesh.scale.set(0.25 + grow * 0.8, 0.3 + grow, 0.25 + grow * 0.8);
        }
        for (const puff of smoke) {
          const out = 2.6 * (1 - Math.exp(-seconds * 2.6));          // fast at first, then it hangs
          puff.mesh.position.set(puff.x * out, 0.2 + seconds * (1.4 + puff.size * 1.4), puff.z * out);
          puff.mesh.scale.setScalar(puff.size * 1.25 + seconds * 1.0);
        }
        for (const spark of sparks) {
          const spread = 0.35 + seconds * (8 + spark.lift);
          const before = spark.mesh.position.clone();
          spark.mesh.position.set(spark.x * spread,
                                  spark.lift * seconds * 6 - 8 * seconds * seconds,
                                  spark.z * spread);
          // Each spark lies along its own path, and shortens as it dies.
          if (seconds > 0.01) spark.mesh.lookAt(root.position.x + spark.mesh.position.x * 2 - before.x, root.position.y + spark.mesh.position.y * 2 - before.y, root.position.z + spark.mesh.position.z * 2 - before.z);
          spark.mesh.scale.z = Math.max(0.15, 1 - seconds / 0.6);
        }
        for (const part of debris) {
          part.mesh.position.set(part.x * seconds * 3.5,
                                 part.lift * seconds * 2.5 - 4.5 * seconds * seconds,
                                 part.z * seconds * 3.5);
          part.mesh.rotation.x += 0.13;
          part.mesh.rotation.y += 0.09;
        }
        if (screen) { const v = 0.15 * feedback * Math.max(0, 1 - seconds / 0.16); if (window.skyVeil) window.skyVeil(screen, v, 0.01); else screen.style.opacity = String(v); }   // screen-veil.js
        if (seconds < 1.45) requestAnimationFrame(tick);
        else {
          game.ue.remove(root);
          screen?.remove();
          for (const geometry of [coreGeo, flameGeo, smokeGeo, ringGeo, sparkGeo,
                                 debrisGeo]) geometry.dispose();
          for (const material of materials) material.dispose();
        }
      };
      tick(start);
    }

    const blastRate = 44100;
    let blastSamples = null, blastSound = null;
    function prepareBlastSound() {
      if (blastSamples) return;
      const rate = blastRate;
      const length = Math.ceil(rate * 1.05);
      const data = new Float32Array(length);
      let seed = 73129, low = 0, previous = 0, phase = 0;
      let crackEnv = 1, rumbleEnv = 1, bassEnv = 1, pitchEnv = 1;
      const crackStep = Math.exp(-54 / rate);
      const rumbleStep = Math.exp(-5.8 / rate);
      const bassStep = Math.exp(-7 / rate);
      const pitchStep = Math.exp(-5 / rate);
      const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 0x80000000) - 1;
      for (let i = 0; i < length; i++) {
        const noise = random();
        low += (noise - low) * 0.035;
        const crack = (noise - previous) * crackEnv * 0.58;
        const rumble = low * rumbleEnv * 1.75;
        phase += 2 * Math.PI * (55 + 120 * pitchEnv) / rate;
        const bass = (Math.sin(phase) + 0.33 * Math.sin(2 * phase)) * bassEnv * 0.45;
        const seconds = i / rate;
        const metalTime = Math.max(0, seconds - 0.025);
        const metal = (Math.sin(2 * Math.PI * 1640 * metalTime) +
          0.55 * Math.sin(2 * Math.PI * 2670 * metalTime)) * Math.exp(-23 * metalTime) * 0.13;
        const fade = Math.min(1, i / 24, (length - 1 - i) / (rate * 0.06));
        data[i] = Math.tanh((crack + rumble + bass + metal) * 1.35) * 0.82 * fade;
        previous = noise;
        crackEnv *= crackStep;
        rumbleEnv *= rumbleStep;
        bassEnv *= bassStep;
        pitchEnv *= pitchStep;
      }
      blastSamples = data;
    }
    if (window.requestIdleCallback) window.requestIdleCallback(prepareBlastSound, { timeout: 1000 });
    else setTimeout(prepareBlastSound, 0);

    function playBlastSound(distance, visible, barrel) {
      if (window.skyImpact?.blast(distance, visible, barrel.x, barrel.z)) return;   // the recording (impact-sfx.js); below: the synthesized fallback
      const volume = Math.max(0, 1 - distance / 32) ** 2;
      if (volume === 0) return;
      const { ctx, master } = game.Ut;
      if (!ctx || !master) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!blastSamples) prepareBlastSound();
      if (!blastSound) {
        blastSound = ctx.createBuffer(1, blastSamples.length, blastRate);
        blastSound.copyToChannel(blastSamples, 0);
      }
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      source.buffer = blastSound;
      filter.type = 'lowpass';
      filter.frequency.value = visible ? 6200 - distance * 145 : 700;
      gain.gain.value = volume * (visible ? 0.78 : 0.38);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
      source.start();
    }

    function detonate(barrel, options = {}) {
      if (!barrel?.active) return false;
      const player = game.c;
      const topShot = options.auto || (player.onGround && Math.abs(player.pos.y - barrel.y - 1.12) < 0.16 &&
        Math.abs(player.pos.x - barrel.x) < 0.82 &&
        Math.abs(player.pos.z - barrel.z) < 0.82);
      barrel.active = false;
      barrel.block.off = true;
      if (barrel.block.mesh) barrel.block.mesh.visible = false;
      barrel.cap.off = true;
      if (barrel.cap.mesh) barrel.cap.mesh.visible = false;
      barrel.target.visible = false;
      barrel.badge.visible = false;
      const dx = player.pos.x - barrel.x;
      const dz = player.pos.z - barrel.z;
      const distance = Math.hypot(dx, player.pos.y + 0.8 - barrel.y - 0.56, dz);
      const playerVisible = topShot || blastVisible(barrel, player.pos.x, player.pos.y + 1.0, player.pos.z);
      const feedback = Math.max(0, 1 - distance / 11) * (playerVisible ? 1 : 0.18);
      player.shake = Math.max(player.shake || 0, feedback * (topShot ? 0.39 : 0.32));
      playBlastSound(distance, playerVisible, barrel);
      stats.blasts = (stats.blasts || 0) + 1;
      flash(barrel, feedback, playerVisible ? 1 : 0.18);   // the look shakes the view too: behind a wall it is as weak as the blast itself

      // Local clearing only: enemies elsewhere continue the chase.
      let hitEnemy = false;
      for (const zombie of game.Jt) {
        if (zombie.dead || zombie.remove || zombie.spawnT > 0) continue;
        const dx = zombie.pos.x - barrel.x;
        const dz = zombie.pos.z - barrel.z;
        const distance = Math.hypot(dx, zombie.pos.y - barrel.y, dz);
        if (distance > BLAST_RADIUS || !blastVisible(barrel, zombie.pos.x,
                                            zombie.pos.y + 0.9, zombie.pos.z)) continue;
        const horizontal = Math.hypot(dx, dz) || 1;
        const core = distance < BLAST_CORE;
        const damage = core ? (zombie.boss || zombie.stalker ? 4 : zombie.hp) : 2;
        const strength = 1 - distance / BLAST_RADIUS;
        zombie.hurt(damage, dx / horizontal, dz / horizontal,
                    core ? 1.25 : 1, 3 + 7 * strength);
        if (!zombie.boss && !zombie.stalker) {
          zombie.vel.y = Math.max(zombie.vel.y, 2.2 + 2.3 * strength);
        }
        hitEnemy = true;
      }

      if (options.auto && barrel.land) {
        // The blast throws the player along an arc that ends on this barrel's
        // landing roof. The arc is solved from where the player actually is.
        if (player.state === 'ledge' || player.state === 'ladder' ||
            player.state === 'slide') player.state = 'normal';
        player.ledge = null;
        player.ladder = null;
        player.onGround = false;
        player.coyote = 0;
        player.airT = 0;
        const launch = blastArc(player.pos, barrel.land);
        player.vel.set(launch.x, launch.y, launch.z);
        launchedAt = game.z.t;
        thrown = STEER ? null : [launch.x, launch.z];
        stats.blastLaunches = (stats.blastLaunches || 0) + 1;
        game.rn(STEER ? '爆破ジャンプ！ 空中で進路を調整' : '爆破ジャンプ');
      } else if (distance <= 4.6 && playerVisible) {
        const horizontal = Math.hypot(dx, dz) || 1;
        if (player.state === 'ledge' || player.state === 'ladder' ||
            player.state === 'slide') player.state = 'normal';
        player.ledge = null;
        player.ladder = null;
        player.onGround = false;
        player.coyote = 0;
        player.airT = 0;
        player.vel.y = Math.max(player.vel.y, distance <= 3.4 ? 14.4 : 11.4);
        // A directional impulse makes the blast's source readable in movement.
        const shove = 2.2 * Math.max(0.45, 1 - distance / 5.5);
        player.vel.x += dx / horizontal * shove;
        player.vel.z += dz / horizontal * shove;
        stats.blastLaunches = (stats.blastLaunches || 0) + 1;
        game.rn(topShot ? '爆破ジャンプ！ 空中で進路を調整' :
          '爆風で上昇！ 空中で進路を調整');
      } else game.rn(hitEnemy ? 'ドラム缶爆発！ 近くの敵を吹き飛ばした' : 'ドラム缶爆発！');
      return true;
    }

    // Launch velocity that lands on `land` = [x, roofTopY, z], peaking about 1 m
    // above the roof so the player arrives on the way down, never into a wall.
    function blastArc(from, land) {
      const gravity = Math.abs(game.U?.gravity ?? 20);
      const rise = land[1] - from.y;
      const up = Math.min(17.5, Math.max(11, Math.sqrt(2 * gravity * Math.max(0.5, rise + 1.1))));
      const time = (up + Math.sqrt(Math.max(up * up - 2 * gravity * rise, 0))) / gravity;
      const dx = land[0] - from.x, dz = land[2] - from.z;
      return { x: dx / time, y: up, z: dz / time };
    }

    // ---- Blast-jump sequence (about 1.3 s, controls locked, third-person) ----
    // run to the barrel -> hop onto it -> look down and aim at it -> shoot ->
    // blast -> big jump to the landing roof. Everything uses the normal player
    // physics and the existing run / jump / shoot animations; only the input,
    // the heading and the view pitch are driven here.
    // 12/28 (docs/FIRST_NIGHT_2026-12-28.md ch. 10): the throw always ends on the barrel's roof. Holding forward pushed the runner off the arc
    // (from the south: 14 m down into the gap north of the bridge). `?blastSteer=1` steers in the air as before.
    const STEER = /[?&]blastSteer=1(?:&|$)/.test(location.search);
    const SEQ = { run: 11, hopFrom: 2.1, aim: 0.14, afterShot: 0.1, timeout: 3 };
    const KNIFE_ON = !/[?&]blastKnife=0(?:&|$)/.test(location.search);
    const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    let fovKick = 0, postPitch = null;
    const cameraView = () => window.skyFollowCamera?.view ?? game.c;
    function setPitch(value) { game.c.pitch = value; cameraView().pitch = value; }
    function getPitch() { return cameraView().pitch; }

    function startAuto(barrel) {
      const player = game.c;
      if (autoBlast || !barrel?.active || game.z.over || player.state === 'hook') return false;
      // 12/11: with no gun in hand (the handgun is a pickup since 12/10) the runner stabs the lid with the knife
      // instead of shooting it. Same phases and the same 0.24 s on top of the barrel (?blastKnife=0: no blast jump unarmed).
      const knife = !!window.skyWeaponDrops?.unarmed?.();
      if (knife && !KNIFE_ON) return false;
      if (player.state === 'ledge' || player.state === 'ladder' ||
          player.state === 'slide') player.state = 'normal';
      player.ledge = null;
      player.ladder = null;
      const topY = barrel.y + 1.12;
      const flat = Math.hypot(barrel.x - player.pos.x, barrel.z - player.pos.z);
      const level = player.onGround && Math.abs(player.pos.y - barrel.y) < 0.6;
      const onTop = player.onGround && Math.abs(player.pos.y - topY) < 0.25 && flat < 0.9;
      autoBlast = { barrel, topY, t: 0, phaseT: 0, fired: false, pitch0: getPitch(), knife,
                    gunWas: game.U.gunOn, phase: onTop ? 'aim' : level ? 'run' : 'fly' };
      if (!knife) game.U.gunOn = true; // The gun must be drawn for the shot.
      stats.blastKnife = (stats.blastKnife || 0) + (knife ? 1 : 0);
      postPitch = null;
      stats.blastAssists = (stats.blastAssists || 0) + 1;
      return true;
    }

    function endAuto(restoreGun = true) {
      if (!autoBlast) return;
      if (restoreGun && !autoBlast.knife) game.U.gunOn = autoBlast.gunWas;
      postPitch = autoBlast.fired ? { t: 0, pitch: autoBlast.pitch0 } : null;
      autoBlast = null;
    }

    function enter(phase) { autoBlast.phase = phase; autoBlast.phaseT = 0; }

    // Called from the player update every frame.
    function step(dt) {
      const player = game.c;
      if (fovKick > 0.01) fovKick *= Math.exp(-dt * 4.5); else fovKick = 0;
      if (postPitch) {
        postPitch.t += dt;
        setPitch(getPitch() + (postPitch.pitch - getPitch()) * (1 - Math.exp(-dt * 9)));
        if (postPitch.t > 0.5) postPitch = null;
      }
      if (thrown) {
        if (window.skyBlastBarrels.flightAge() < 0 || window.skyBite?.locked) thrown = null;
        else { player.vel.x = thrown[0]; player.vel.z = thrown[1]; }
      }
      if (!autoBlast) return;
      const a = autoBlast, { barrel, topY } = a;
      a.t += dt; a.phaseT += dt;
      if (!barrel.active || game.modeRef() !== 'play' || game.z.over ||
          player.state === 'hook' || a.t > SEQ.timeout) { endAuto(); return; }
      player.jumpBuf = 0; player.hookPressed = false; // Controls are locked.
      const dx = barrel.x - player.pos.x, dz = barrel.z - player.pos.z;
      const flat = Math.hypot(dx, dz);
      // Heading: face the barrel (the follow camera tracks this heading).
      if (flat > 0.35 && a.phase !== 'aim') {
        const want = Math.atan2(-dx, -dz);
        player.yaw += angleDiff(want, player.yaw) * (1 - Math.exp(-dt * 20));
      }
      const gravity = Math.abs(game.U?.gravity ?? 20);
      if (a.phase === 'run') {
        player.state = 'normal';
        if (flat <= SEQ.hopFrom) {
          // Hop: peak 0.35 m over the barrel top, land on it.
          const rise = topY - player.pos.y, up = Math.sqrt(2 * gravity * (rise + 0.35));
          player.vel.y = up; player.onGround = false; player.coyote = 0; player.airT = 0;
          game.Tt?.jump?.();
          enter('hop');
        } else {
          player.vel.x = dx / flat * SEQ.run;
          player.vel.z = dz / flat * SEQ.run;
          // Blocked by a prop or wall: leap straight to the barrel instead of grinding on it.
          a.stuckT = (a.lastFlat !== undefined && a.lastFlat - flat < SEQ.run * dt * 0.25) ? (a.stuckT || 0) + dt : 0;
          a.lastFlat = flat;
          if (a.stuckT > 0.2) enter('fly');
        }
      } else if (a.phase === 'hop') {
        const vy = player.vel.y, rise = topY - player.pos.y;
        const disc = vy * vy - 2 * gravity * rise;
        const remain = disc > 0 ? (vy + Math.sqrt(disc)) / gravity : 0;
        if (remain > 0.03) {
          const speed = Math.min(9, flat / remain);
          player.vel.x = dx / (flat || 1) * speed; player.vel.z = dz / (flat || 1) * speed;
        } else { player.vel.x = player.vel.z = 0; }
        if ((player.onGround && Math.abs(player.pos.y - topY) < 0.3 && flat < 1.0) ||
            a.phaseT > 0.9) enter('aim');
      } else if (a.phase === 'fly') {
        // Airborne or on another level: carried straight to the barrel top.
        player.state = 'normal'; player.onGround = false; player.coyote = 0;
        const dy = topY + 0.25 - player.pos.y;
        const distance = Math.hypot(dx, dy, dz) || 1;
        const speed = Math.min(15, Math.max(7, distance / 0.25));
        player.vel.set(dx / distance * speed, dy / distance * speed, dz / distance * speed);
        if (flat < 0.9 && player.pos.y > topY - 0.3) enter('aim');
        else if (a.phaseT > 1.1) endAuto(); // Could not get there: give control back.
      }
      if (a.phase === 'aim') {
        // Stand on the barrel, look straight down at it and aim the gun there.
        player.state = 'normal';
        player.vel.x = player.vel.z = 0;
        player.vel.y = player.pos.y > topY + 0.05 ? -3 : 0;
        player.pos.x += dx * Math.min(1, dt * 18); player.pos.z += dz * Math.min(1, dt * 18);
        const cam = game.Se.position, look = Math.atan2(topY - cam.y,
          Math.hypot(barrel.x - cam.x, barrel.z - cam.z));
        const wanted = Math.max(-1.3, Math.min(-0.35, look));
        setPitch(getPitch() + (wanted - getPitch()) * (1 - Math.exp(-dt * 16)));
        if (a.knife && !a.swished) { a.swished = true; game.Tt?.swish?.(); }
        if (!a.fired && a.phaseT >= SEQ.aim) {
          a.fired = true; a.firedAt = a.phaseT;
          if (a.knife) {
            const lid = knifeLid(a);
            game.Tt?.kick?.();
            stabSparks(lid.x, lid.y, lid.z);
            game.c.shake = Math.max(game.c.shake || 0, 0.35);
          } else {
            window.skyHumanView?.noteShot?.();
            game.Tt?.hg?.();
          }
        }
        if (a.fired && a.phaseT >= a.firedAt + SEQ.afterShot) {
          fovKick = 6;
          endAuto();           // restores the gun setting and eases the view back
          detonate(barrel, { auto: true });
        }
      }
    }

    // ---- Knife stab (unarmed blast jump, 12/11) ----
    // In the air on the way up to the lid the knife is raised overhead in a reverse grip; on the barrel the body
    // drops into the landing crouch and the hand drives the blade into the lid in front of the toes (SEQ.aim = 0.14 s),
    // sparks fly, and 0.1 s later the barrel goes off, exactly when the shot would have. Drawn by human-view.js.
    function knifeLid(a) {
      const yaw = game.c.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      return { x: a.barrel.x + fx * 0.36 + rx * 0.12, y: a.topY + 0.02, z: a.barrel.z + fz * 0.36 + rz * 0.12, fx, fz, rx, rz };
    }
    const knifeHand = { hand: [0, 0, 0], blade: [0, -1, 0], weight: 0, lean: 0, crouch: 0, stage: '' };
    function knifePose() {
      const a = autoBlast;
      if (!a?.knife || game.modeRef() !== 'play') return null;
      const player = game.c, lid = knifeLid(a);
      const ease = x => x * x * (3 - 2 * x);
      // Raised: above the right shoulder, the blade pointing forward and down at where it will go in.
      const up = [player.pos.x + lid.rx * 0.2 + lid.fx * 0.12, player.pos.y + 1.5, player.pos.z + lid.rz * 0.2 + lid.fz * 0.12];
      if (a.phase === 'run') {
        // The last steps before the hop: the hand comes up.
        const lift = Math.max(0, Math.min(1, 1 - (Math.hypot(a.barrel.x - player.pos.x, a.barrel.z - player.pos.z) - SEQ.hopFrom) / 2.5));
        if (lift <= 0) return null;
        Object.assign(knifeHand, { weight: ease(lift) * 0.85, lean: 0, crouch: 0, stage: 'raise' });
        knifeHand.hand = up; knifeHand.blade = [lid.fx * 0.55, -0.83, lid.fz * 0.55];
        return knifeHand;
      }
      if (a.phase !== 'aim') {
        Object.assign(knifeHand, { weight: 1, lean: 0, crouch: 0, stage: 'raise' });
        knifeHand.hand = up; knifeHand.blade = [lid.fx * 0.55, -0.83, lid.fz * 0.55];
        return knifeHand;
      }
      const p = ease(Math.max(0, Math.min(1, a.phaseT / SEQ.aim)));
      const down = [lid.x, lid.y + 0.27, lid.z];          // the fist; the 0.3 m blade below it goes into the lid
      knifeHand.hand = [up[0] + (down[0] - up[0]) * p, up[1] + (down[1] - up[1]) * p, up[2] + (down[2] - up[2]) * p];
      const bx = lid.fx * 0.55 * (1 - p) + lid.fx * 0.12 * p, bz = lid.fz * 0.55 * (1 - p) + lid.fz * 0.12 * p;
      const by = -0.83 * (1 - p) - 0.99 * p, n = Math.hypot(bx, by, bz) || 1;
      knifeHand.blade = [bx / n, by / n, bz / n];
      Object.assign(knifeHand, { weight: 1, lean: 0.15 * p, crouch: p, stage: a.fired ? 'stuck' : 'stab' });
      return knifeHand;
    }
    const sparkMat = new Basic({ color: 0xffe9a6, transparent: true, opacity: 1, depthWrite: false, blending: 2 });
    const sparkGeoSmall = new Box(0.02, 0.02, 0.32);
    function stabSparks(x, y, z) {
      const root = new Group(); root.position.set(x, y, z); game.ue.add(root);
      const bits = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39996, m = new Mesh(sparkGeoSmall, sparkMat);
        const v = new Vector3(Math.cos(a) * 0.9, 0.55 + (i % 3) * 0.35, Math.sin(a) * 0.9).normalize();
        m.lookAt(v); root.add(m); bits.push({ m, v });
      }
      const start = performance.now();
      const tick = now => {
        const t = (now - start) / 1000;
        if (t > 0.22) { game.ue.remove(root); return; }
        sparkMat.opacity = Math.max(0, 1 - t / 0.22);
        for (const b of bits) { b.m.position.copy(b.v).multiplyScalar(0.05 + t * 4.2); b.m.scale.set(1, 1, 0.5 + t * 3); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    function reset() {
      if (autoBlast && !autoBlast.knife) game.U.gunOn = autoBlast.gunWas;
      autoBlast = null;
      thrown = null;
      fovKick = 0;
      postPitch = null;
      for (const barrel of barrels) {
        barrel.active = true;
        barrel.block.off = false;
        if (barrel.block.mesh) barrel.block.mesh.visible = true;
        barrel.cap.off = false;
        if (barrel.cap.mesh) barrel.cap.mesh.visible = true;
        barrel.target.visible = true;
        barrel.badge.visible = true;
      }
      stats.blasts = 0;
      stats.blastLaunches = 0;
      stats.blastAssists = 0;
    }

    // The first world collider under the touched pixel must be an active
    // barrel. This keeps walls and the low step from becoming remote triggers.
    function tapAt(clientX, clientY, touch = false) {
      if (game.modeRef() !== 'play' || game.z.over || window.skyBite?.locked) return false;
      const canvas = document.getElementById('c');
      // The canvas input handlers pass logical pixels (already unscaled).
      const width = window.__VW(), height = window.__VH();
      const bounds = { left: 0, top: 0, right: width, bottom: height, width, height };
      if (clientX < bounds.left || clientX > bounds.right ||
          clientY < bounds.top || clientY > bounds.bottom) return false;
      const assist = assistTarget();
      if (assist) {
        const radius = touch ? Math.min(128, Math.max(104,
          Math.min(window.__VW(), window.__VH()) * 0.26)) : 70;
        if (Math.hypot(assist.sx - clientX, assist.sy - clientY) <= radius) {
          return startAuto(assist.barrel);
        }
      }
      if (window.skyWeaponDrops?.unarmed?.()) return false; // no gun: the barrel cannot be shot from where you stand
      game.Se.updateMatrixWorld();
      const samples = touch ? [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]] : [[0, 0]];
      for (const [offsetX, offsetY] of samples) {
        const x = clientX + offsetX, y = clientY + offsetY;
        if (x < bounds.left || x > bounds.right ||
            y < bounds.top || y > bounds.bottom) continue;
        const point = new Vector3(
          (x - bounds.left) / bounds.width * 2 - 1,
          1 - (y - bounds.top) / bounds.height * 2,
          0.5
        ).unproject(game.Se);
        const direction = point.sub(game.Se.position).normalize();
        const from = window.skyCamRoom?.start(game.Se, direction, true) || game.Se.position;   // 壁の向こうに居るカメラ（camera-room.js）では、描いていない壁を飛ばす
        const hit = (game.raycast || worldRaycast)(from.x, from.y, from.z, direction.x, direction.y, direction.z, 200);
        const barrel = barrels.find(item => item.active &&
          (item.block === hit?.b || item.cap === hit?.b));
        if (barrel) return detonate(barrel);
      }
      return false;
    }

    document.getElementById('c').addEventListener('mousedown', event => {
      if (event.button !== 0 || !tapAt(window.__CX(event), window.__CY(event))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);

    document.addEventListener('keydown', event => {
      if (event.code !== 'KeyB' || event.repeat || event.ctrlKey || event.metaKey || window.skyBite?.locked ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || '')) return;
      const assist = assistTarget();
      if (assist) startAuto(assist.barrel);
    });

    // 12/29 (home-warm.js 6): the only kind of thing in a blast that nothing else in the town shares: the bright sparks.
    const sample = () => new Mesh(sparkGeoSmall, sparkMat);
    window.skyBlastBarrels = { barrels, pickShot, aimedAt, detonate, reset, tapAt, sample,
                               // Seconds since a blast threw the runner, while still in the air (-1 otherwise): the thrown pose (human-view.js).
                               flightAge() { const p = game.c; if (launchedAt < 0) return -1; const age = game.z.t - launchedAt; if (age < 0 || age > 2.5 || p.state !== 'normal' || (p.onGround && age > 0.2)) { launchedAt = -1; return -1; } return age; },
                               step, assistTarget, startAuto, blastArc, knifePose, fov: value => value + fovKick,
                               get sequence() { return autoBlast; } };
  });
})();
