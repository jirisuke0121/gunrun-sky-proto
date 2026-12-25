import { buildHeldWeapon } from './human-aim.js?v=20261226-kick-look2';
import { DETAIL_ACTORS, EXTRA_ACTORS, ENEMY_CLIPS, MODEL_DOG, TOWN_MODELS, sampleEnemies } from './replay-detail.js?v=20261220-replay-x-v1';
const LOOPING = /^(idle|unarmedIdle|ladder|walk|run|parkourRun|parkourDash)/;
const wrap = n => Math.atan2(Math.sin(n), Math.cos(n));

export function createReplayScene(game, avatar) {
  const { Geom, ue } = game, fallback = [...avatar.children];
  const root = new Geom.Group(); root.name = 'Recorded combat'; root.visible = false; ue.add(root);
  let human = null, held = null, weaponIndex = -1;
  const weaponNames = ['Sky HG', 'Sky SG', 'Sky SMG', 'Sky MG', 'Sky Unity HG', 'Sky Easy Shotgun', 'Sky Easy M4', 'Sky Easy Rail Gun', 'Sky Easy Beam Gun', 'Sky Easy Cluster Launcher', 'Sky Easy Rocket Launcher', 'Sky Easy M79', 'Sky Jump Gun', 'Sky SR'];
  const gripOffset = new Geom.Vector3();
  const enemies = [], bodyStats = { posed: 0, approx: 0 };
  let modelSource = null, modelOf = new Map();
  const tracerGeometry = new Geom.BufferGeometry(), positions = new Float32Array(6);
  tracerGeometry.setAttribute('position', new Geom.Float32Attribute(positions, 3));
  const tracer = new Geom.Line(tracerGeometry, new Geom.Basic({ color: 0xffd27a, transparent: true, opacity: .85, depthWrite: false }));
  tracer.frustumCulled = false; tracer.visible = false; root.add(tracer);
  // 12/20: 見た目の鍵 = 見た目の番号 × 2 ＋ 大物。detail.x の無い記録は行の 0／1（Unity・進化）だけ。
  function dropActor(slot) {
    const actor = enemies[slot]; if (!actor) return;
    actor.mixer?.stopAllAction(); actor.mixer?.uncacheRoot(actor.inner); actor.materials.forEach(m => m.dispose()); actor.root.removeFromParent(); enemies[slot] = null;
  }
  function dogActor(slot, key) {
    const template = window.skyDogModel?.template?.();
    if (!template || !window.T2?.clone) return null;
    const container = new Geom.Group(); container.name = 'Recorded dog'; root.add(container);
    const fake = { m: { root: container }, onGround: true, h: 1.2, stun: 0, dead: false, atkT: 0, vel: { y: 0 } };
    if (!window.skyDogModel.attach(fake)) { container.removeFromParent(); return null; }
    const actor = { root: container, inner: null, mixer: null, source: null, kind: key, materials: [], dog: fake, last: null };
    enemies[slot] = actor; return actor;
  }
  function enemyAt(slot, key) {
    let actor = enemies[slot];
    if (actor?.kind === key) return actor;
    if (actor) dropActor(slot);
    const code = key >> 1, boss = key & 1;
    if (code === MODEL_DOG) return dogActor(slot, key);
    const sources = game.zombieModels?.() || [];
    const town = code >= 2 && code < 2 + TOWN_MODELS.length ? sources.find(e => e.kind === 'existing' && String(e.url || '').includes(TOWN_MODELS[code - 2])) : null;
    const source = town || sources.find(e => e.kind === (code === 1 ? 'unity-evolved' : 'unity-standard')) || sources[0];
    if (!source || !window.T2?.clone) return null;
    const container = new Geom.Group(), inner = T2.clone(source.scene), materials = [];
    container.name = 'Recorded zombie';
    if (source.kind === 'existing') inner.scale.multiplyScalar(1.13);   // 町の人のモデルは約 1.5 m（ゲームと同じ倍率）
    inner.rotation.y = Math.PI; container.add(inner); root.add(container);
    inner.traverse(node => {
      if (!node.isMesh) return;
      node.castShadow = node.receiveShadow = false;
      const ownMaterial = original => {
        const material = original.clone(); materials.push(material);
        // Match the live model's ambient fill without mutating its materials.
        if (material.emissive && material.map) { material.emissive.setHex(0xffffff); material.emissiveMap = material.map; material.emissiveIntensity = .3; }
        // 大物はゲームと同じ赤みの色（boss-zombie.js の tint）
        // 12/25 からの大物は進化ゾンビの暗い体（character-look.js の dressBig。前の記録は code が別なので、前の赤のまま）
        if (boss && code === 1 && material.color) material.color.setRGB(.42, .45, .5);
        else if (boss && material.color) { material.color.r = Math.min(1, material.color.r * 1.25); material.color.g *= .62; material.color.b *= .55; }
        if (boss && material.emissive?.setRGB && !material.map) material.emissive.setRGB(.16, .015, .01);
        return material;
      };
      node.material = Array.isArray(node.material) ? node.material.map(ownMaterial) : ownMaterial(node.material);
      if (node.isSkinnedMesh && source.lo) node.geometry = source.lo;
    });
    actor = { root: container, inner, mixer: new T2.AnimationMixer(inner), source, kind: key, materials, clip: null, action: null };
    enemies[slot] = actor; return actor;
  }
  // 12/20: 記録した体（detail.x.body）の time の姿勢。名前が同じなら位置を補間（くり返す動きは前へ回る向きに）、向き・傾きも補間。
  function bodyAt(body, time) {
    const rows = body?.rows;
    if (!rows?.length || time < rows[0][0] - .15 || time > rows.at(-1)[0] + .3) return null;
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid][0] <= time) lo = mid; else hi = mid; }
    const a = rows[lo], b = rows[hi], f = b[0] > a[0] ? Math.max(0, Math.min(1, (time - a[0]) / (b[0] - a[0]))) : 0;
    const name = body.names[a[1]], same = a[1] === b[1] && b[0] - a[0] < .5;
    let phase = a[2] / 1000;
    if (same) { let d = b[2] / 1000 - phase; if (LOOPING.test(name) && d < 0) d += 1; phase = (phase + d * f) % 1; }
    const at = i => (a[i] ?? 0) + wrapIf(i, (b[i] ?? 0) - (a[i] ?? 0)) * f;
    return { name, phase, ry: at(3) / 1000, rx: at(4) / 1000, rz: at(5) / 1000, dy: at(6) / 100, dx: (a[7] ?? 0) / 100, dz: (a[8] ?? 0) / 100 };
  }
  const wrapIf = (i, d) => i >= 3 && i <= 5 ? wrap(d / 1000) * 1000 : d;
  function update(ghost, time, pose, first) {
    root.visible = true;
    const shots = ghost.detail?.shots || [];
    let lo = 0, hi = shots.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (shots[mid][0] <= time) lo = mid + 1; else hi = mid; }
    const shot = shots[lo - 1], firing = !!shot && time - shot[0] < .24;
    let hand = null;
    if (!human) {
      human = window.skyHumanView?.createReplayAvatar?.() || null;
      if (human) { human.root.name = 'Recorded human'; avatar.add(human.root); }
    }
    fallback.forEach(child => { child.visible = !human; });
    if (human) {
      human.root.visible = !first;
      human.root.position.set(0, 0, 0); human.root.rotation.set(0, Math.PI, 0);
      avatar.scale.set(1, 1, 1);
      // The original recording stores locomotion states, not the original rig.
      // State-based animation is deliberately an approximation, even for v1.
      const later = game.sampleReplay(ghost.samples, Math.min(time + .05, ghost.samples.at(-1)[0]));
      const moving = Math.hypot(later[1] - pose[1], later[3] - pose[3]) > .005;
      const b = bodyAt(ghost.detail?.x?.body, time);
      const posed = b && human.pose ? human.pose(b.name, b.phase) : false;
      if (posed) {
        // 体の向き・傾きは記録のまま（親＝avatar はカメラの向き pose[4] で回っているので、その分を引く）
        const a = pose[4], ca = Math.cos(a), sa = Math.sin(a);
        human.root.rotation.set(b.rx, b.ry - a, b.rz, 'YXZ');
        human.root.position.set(b.dx * ca - b.dz * sa, b.dy, b.dx * sa + b.dz * ca);
        hand = posed === true ? null : posed;
        bodyStats.posed++;
      } else { hand = human.animate(time, moving, firing ? 10 : pose[6]); bodyStats.approx++; }
    }
    const weapon = shot?.[1] ?? shots[0]?.[1];
    if (weapon !== undefined && weapon !== weaponIndex) {
      held?.root.removeFromParent(); held = null; weaponIndex = weapon;
      const prototype = (weapon < 4 ? game.tl : game.fo).getObjectByName(weaponNames[weapon]);
      if (prototype) { held = buildHeldWeapon(prototype, weapon, Geom); root.add(held.root); }
    }
    if (held) {
      held.root.visible = !!hand && weapon !== undefined && !first && ![4, 5, 6, 9].includes(pose[6]);
      if (held.root.visible) {
        const yaw = firing ? Math.atan2(-(shot[5] - shot[2]), -(shot[7] - shot[4])) : pose[4];
        const pitch = firing ? Math.atan2(shot[6] - shot[3], Math.hypot(shot[5] - shot[2], shot[7] - shot[4])) : -.3;
        held.root.rotation.set(pitch, yaw, 0, 'YXZ');
        gripOffset.set(...held.grip).applyQuaternion(held.root.quaternion);
        held.root.position.copy(hand).sub(gripOffset);
      }
    }
    const x = ghost.detail?.x;
    if (x !== modelSource) { modelSource = x; modelOf = new Map((x?.models || []).map(r => [r[0], r[1] * 2 + r[2]])); }
    const rows = sampleEnemies(ghost.detail?.frames, time).concat(x?.far ? sampleEnemies(x.far, time) : []);
    for (let i = 0; i < DETAIL_ACTORS + EXTRA_ACTORS; i++) {
      const row = rows[i];
      if (!row) { if (enemies[i]) enemies[i].root.visible = false; continue; }
      const actor = enemyAt(i, modelOf.get(row[0]) ?? row[5] * 2); if (!actor) continue;
      actor.root.visible = true; actor.root.position.set(row[1] / 100, row[2] / 100, row[3] / 100);
      actor.root.rotation.y = row[4] / 1000; actor.root.scale.setScalar(row[6] / 1000);
      if (actor.dog) {
        // 犬：dog-model.js の動き（歩幅は記録の位置の差から）。倒れた・噛みつきは記録の動きの名前から。
        const d = actor.dog, prev = actor.last, dt = prev ? Math.max(0, Math.min(.1, time - prev.t)) : 0;
        const spd = prev && dt > 0 ? Math.hypot(row[1] - prev.x, row[3] - prev.z) / 100 / dt : 0;
        actor.last = { t: time, x: row[1], z: row[3] };
        d.dead = ENEMY_CLIPS[row[7]] === 'Dead'; d.atkT = ENEMY_CLIPS[row[7]] === 'Attack' ? .1 : 0; d.pos = actor.root.position; d.yaw = actor.root.rotation.y;
        try { window.skyDogModel.animate(d, dt, Math.min(9, spd)); } catch {}
        continue;
      }
      const clip = actor.source.clips[ENEMY_CLIPS[row[7]]] || actor.source.clips.Walking;
      if (actor.clip !== clip) {
        actor.mixer.stopAllAction(); actor.clip = clip; actor.action = clip ? actor.mixer.clipAction(clip).setLoop(T2.LoopOnce, 1).play() : null;
        if (actor.action) actor.action.clampWhenFinished = true;
      }
      if (actor.action) { actor.action.enabled = true; actor.action.paused = false; actor.action.time = Math.min(Math.max(0, clip.duration - .00001), row[8] / 1000); actor.mixer.update(0); }
    }
    tracer.visible = !!shot && time - shot[0] < .07;
    if (tracer.visible) { for (let i = 0; i < 6; i++) positions[i] = shot[i + 2] / 100; tracerGeometry.attributes.position.needsUpdate = true; }
  }
  function hide() {
    root.visible=false;
    human?.dispose?.();human=null;
    held?.root.removeFromParent();held=null;weaponIndex=-1;
    for(let i=0;i<enemies.length;i++)dropActor(i);
    enemies.length=0;modelSource=null;bodyStats.posed=bodyStats.approx=0;
    fallback.forEach(child=>{child.visible=true});
  }
  return { update, hide, get stats() { return { human: !!human, actors: root.visible ? enemies.filter(e => e?.root.visible).length : 0, allocatedActors: enemies.filter(Boolean).length,
    kinds: enemies.filter(e => e?.root.visible).map(e => e.kind), body: { ...bodyStats } }; } };
}
