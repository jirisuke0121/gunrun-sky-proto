import { isPerfectRelease, releaseCueProgress, flipDuration } from './swing-flip.js?v=20261030-frontflip-cue-v2';
import { advanceGrip, GRIP_TURNS, MAX_GRIP_SECONDS, GRIP_LET_GO_SECONDS, GRIP_SLIP_SECONDS } from './swing-fatigue.js?v=20261031-grip-v1';
export { MAX_GRIP_SECONDS } from './swing-fatigue.js?v=20261031-grip-v1';
// Pendulum traversal is a movement state, not a camera-only animation.
export const SWING_LENGTH = 2.15;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function pendulumPoint(bar, direction, angle, length = SWING_LENGTH) {
  return [bar[0] + direction[0] * length * Math.sin(angle), bar[1] - length * Math.cos(angle),
    bar[2] + direction[1] * length * Math.sin(angle)];
}
export function releaseVelocity(direction, angle, omega, jumpVelocity, perfect = false) {
  // Keep the signed tangent velocity. A press adds a fixed jump impulse;
  // neither the next bar nor a desired arrival height influences this launch.
  const horizontal = SWING_LENGTH * omega * Math.cos(angle) + 4 + (perfect ? .6 : 0);
  const vertical = SWING_LENGTH * omega * Math.sin(angle) + jumpVelocity * .28 + (perfect ? .2 : 0);
  return [direction[0] * horizontal, vertical, direction[1] * horizontal];
}
export function isLaunchWindow(angle, omega) {
  return angle >= .55 && angle <= .95 && omega > 1.1;
}
export function createSwing(sky, game, course) {
  if (!course) return { step: () => false, frame() {}, reset() {}, active: null, course };
  const { c, U, z, Geom: T } = sky;
  const bars = course?.bars || [];
  let active = null, cooldown = 0, previous = null, lastBar = '', chain = 0, chainTime = 0, releasedBar = '', recatch = 0;
  let jumpHeld = false, touchHeld = false, jumpPressed = false;
  let gripBudget = null, exhaustedBar = '';
  function press() {
    if (active && sky.modeRef() === 'play' && !z.over) jumpPressed = true;
  }
  const jumpButton = document.getElementById('tJump'), jumpLabel=jumpButton?.textContent;
  addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.repeat || jumpHeld) return;
    jumpHeld = true; press();
  });
  addEventListener('keyup', e => { if (e.code === 'Space') jumpHeld = false; });
  jumpButton?.addEventListener('pointerdown', () => { if (!touchHeld) press(); touchHeld = true; });
  for (const name of ['pointerup','pointercancel','pointerleave']) jumpButton?.addEventListener(name, () => { touchHeld = false; });
  addEventListener('blur', () => { jumpHeld = touchHeld = jumpPressed = false; });
  const group = new T.Group(); group.name = course.oldTown ? course.name : 'West ascent swing bars'; sky.ue.add(group);
  const steel = new T.Standard({ color: 0x243c52, metalness: .65, roughness: .4 });
  const orange = new T.Standard({ color: 0xffaa35, emissive: 0x633509, roughness: .5 });
  const gripCues = new Map();
  function setGripCue(id, ready) {
    for (const [barId, material] of gripCues) {
      const green = barId === id && ready;
      if (material.userData.swingReady === green) continue;
      material.userData.swingReady = green;
      material.color.setHex(green ? 0x7ef0aa : 0xffaa35);
      material.emissive.setHex(green ? 0x24743c : 0x633509);
    }
  }
  function label(text, at, scale = 1) {
    if(window.skyGuidedMode)return;
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#23364deb'; ctx.fillRect(0,0,512,96);
    ctx.strokeStyle = '#ffb647'; ctx.lineWidth = 6; ctx.strokeRect(3,3,506,90);
    ctx.fillStyle = '#fff1cd'; ctx.font = '700 36px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(text,256,62);
    const sprite = new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas),depthWrite:false}));
    sprite.scale.set(3.5*scale,.66*scale,1); sprite.position.set(...at); group.add(sprite);
  }
  for (const b of bars) {
    const gripMaterial = orange.clone(); gripCues.set(b.id, gripMaterial);
    const tube = new T.Mesh(new T.Cylinder(.065, .065, b.width + .3, 8), steel);
    tube.userData.skyStaticBatch = true;
    tube.rotation.z = Math.PI / 2; tube.rotation.y = Math.atan2(b.direction[0], b.direction[1]); tube.position.set(...b.at); group.add(tube);
    for (const offset of [-.35, .35]) {
      const grip = new T.Mesh(new T.Cylinder(.078, .078, .24, 8), gripMaterial);
      grip.userData.swingBar = b.id;
      grip.rotation.copy(tube.rotation); grip.position.set(b.at[0] - b.direction[1] * offset, b.at[1], b.at[2] + b.direction[0] * offset); group.add(grip);
    }
    if (!course.oldTown) label(b.label || (b.id.endsWith('1') ? '1  SWING >' : '2  > UPPER'), [b.at[0],b.at[1]+.45,b.at[2]+2.25], .5);
  }
  for (const {from,to} of course.supports || []) {
    const start=new T.Vector3(...from),end=new T.Vector3(...to),delta=end.clone().sub(start);
    const mount=new T.Mesh(new T.Cylinder(.055,.055,delta.length(),6),steel);
    mount.userData.skyStaticBatch = true;
    mount.position.copy(start).add(end).multiplyScalar(.5);
    mount.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());group.add(mount);
  }
  function arrow(x,y,z,dx,dz) {
    if(window.skyGuidedMode)return;
    const chevron = new T.Group(); chevron.position.set(x,y,z); chevron.rotation.y=Math.atan2(dx,dz)+Math.PI;
    chevron.userData.skyStaticBatch = true;
    for(const side of [-1,1]) {
      const stroke=new T.Mesh(new T.Box(.08,.025,.62),orange);
      stroke.position.set(side*.19,0,0);stroke.rotation.y=side*.72;chevron.add(stroke);
    }
    group.add(chevron);
  }
  if (course && !course.oldTown) {
    label('WALL > JUMP > SWING', [-20.2,9.15,course.wall.at[2]],.85);
    // Both directions on the existing ring see the optional shortcut before
    // reaching its wall. Painted chevrons carry the eye to the take-off pad.
    label('SWING / 8m', [-17.9,6.5,-10.5], .7);
    label('SWING / 8m', [-17.9,7,-2], .7);
    for(const [x,y,z,dir] of course.entryMarkers || []) arrow(x,y,z,0,dir);
    arrow(-16.5,5.225,-6,1,0);
    for(const z of [-7.4,-8.8]) arrow(0,8.025,z,0,-1);
    for(const z of [-4.6,-3.2]) arrow(0,8.025,z,0,1);
    arrow(3.2,8.025,-6.5,-.7,-1);
    arrow(3.2,8.025,-5.5,-.7,1);
    label('<  UPPER  >', [2.8,9.25,-6],.85);
    const pad = new T.Mesh(new T.Torus(.58,.055,5,20),orange);
    pad.userData.skyStaticBatch = true;
    pad.position.set(course.pad[0],course.pad[1]+.035,course.pad[2]); pad.rotation.x=Math.PI/2;group.add(pad);
  }
  for (const sign of course.signs || []) label(sign.text, sign.at, sign.scale);
  for (const mark of course.arrows || []) arrow(...mark.at, ...mark.direction);
  const style = document.createElement('style');
  style.textContent = '#swingHint{position:fixed;top:24%;left:50%;transform:translateX(-50%);padding:9px 14px;border-radius:8px;color:#fff4d6;background:#25354cf2;font:700 14px system-ui;pointer-events:none;z-index:26;text-align:center;min-width:76px;max-width:85vw;box-sizing:border-box}#swingHint:after{content:"";display:block;height:4px;margin-top:6px;background:currentColor;opacity:.8;transform:scaleX(var(--swing-progress,0));transform-origin:left}body[data-sky-swing] #hint{visibility:hidden}#swingHint[hidden],#swingHint:empty{display:none}#swingHint[data-expiring=true]:not([data-ready=true]){border:2px solid #ffd67b;box-shadow:0 0 12px #ffd67b66}#swingHint[data-ready=true]{color:#103424;border:2px solid #d5ffe6;background:#7ef0aa;box-shadow:0 0 18px #7ef0aa99;font-size:16px}#tJump[data-swing-ready=true]{color:#103424!important;border-color:#d5ffe6!important;background:#7ef0aa!important;box-shadow:0 0 0 3px #7ef0aa,0 0 18px #7ef0aa80}';
  document.head.appendChild(style);
  const hint = document.createElement('div'); hint.id = 'swingHint'; hint.hidden = true; document.body.appendChild(hint);
  const gripStatus = document.createElement('div'); gripStatus.id = 'swingGripStatus'; gripStatus.hidden = true;
  gripStatus.innerHTML = '<span>握力</span><i><b></b></i><small></small>';
  gripStatus.setAttribute('role','progressbar');gripStatus.setAttribute('aria-label','鉄棒の握力');
  gripStatus.setAttribute('aria-valuemin','0');gripStatus.setAttribute('aria-valuemax','100');
  const gripFill=gripStatus.querySelector('b'),gripWarning=gripStatus.querySelector('small');
  style.textContent += '#swingGripStatus{position:fixed;top:calc(24% + 62px);left:50%;transform:translateX(-50%);width:154px;display:grid;grid-template-columns:auto 1fr;gap:5px 8px;padding:5px 9px;border-radius:6px;background:#25354ce8;color:#fff4d6;font:600 11px system-ui;pointer-events:none;z-index:26}#swingGripStatus[hidden]{display:none}#swingGripStatus i{height:5px;align-self:center;background:#ffffff40;overflow:hidden;border-radius:3px}#swingGripStatus b{display:block;height:100%;background:#a2e4b4;transform-origin:left}#swingGripStatus small{grid-column:1/-1;color:#ffd58b;text-align:center;font-size:11px}#swingGripStatus[data-tired=true] b{background:#ffb369}';
  document.body.appendChild(gripStatus);
  function updateGripStatus(a) {
    const left=Math.max(0,1-Math.max(a.turns/GRIP_TURNS,a.heldSeconds/MAX_GRIP_SECONDS));
    gripStatus.hidden=false;gripStatus.dataset.tired=String(a.fatigue>.65);
    gripFill.style.transform='scaleX('+left+')';gripStatus.setAttribute('aria-valuenow',String(Math.round(left*100)));
    gripWarning.textContent=a.slipAge!==undefined?'力尽きた…':a.fatigue>.65?'手が滑る… ジャンプ！':'';
  }
  if (bars.length) {
    const rule = document.querySelector('#ovStart .rules .keys');
    if (rule) { const li = document.createElement('li'); li.textContent = (course.instructions || '西の橙色ルート：壁蹴り→小足場→鉄棒2本→中央高台。空中で鉄棒を自動つかみ。体が前へ振れた瞬間にジャンプを押して次へ。鉄棒ごとに押し直す。下入力で手を離す。高台で左右へ曲がる') + ' 緑の合図に合わせてジャンプすると前宙し、少し遠くへ飛べます。成功後は4秒間、移動速度＋8％。'; rule.appendChild(li); }
  }
  function event(type, detail = {}) {
    if (game.RL?.events?.length < 300) game.RL.events.push({ e: type, t: +z.t.toFixed(3), x: c.pos.x, y: c.pos.y, z: c.pos.z, ...detail });
  }
  function reset() {
    if (c.state === 'swing') c.state = 'normal';
    active = null; c.swing = null; c.swingFlight = null; c.swingFall = null; cooldown = 0; previous = null; lastBar = ''; chain = 0; chainTime = 0;
    gripBudget=null;exhaustedBar='';gripStatus.hidden=true;
    releasedBar = ''; recatch = 0;
    hint.hidden = true;
    setGripCue(null, false);
    jumpHeld = touchHeld = jumpPressed = false;
    delete jumpButton?.dataset.swingReady;
    if(jumpButton)jumpButton.textContent=jumpLabel;
  }
  // 離した瞬間の速さ [x, y, z]
  function launchOf(a, perfect, G, drop) {
    const launch = G ? [a.direction[0] * G.out, G.up, a.direction[1] * G.out] : releaseVelocity(a.direction, a.angle, a.omega, U.jumpVel, perfect);
    // calm：棒の向き（direction）へ離したときの速さの上限 [前へ, 上へ]。着く屋根の奥行きが短い棒で、高い所から来ても飛び越えないように（寺の焼け残りの梁）
    const M = !G && !drop && a.bar.calm; if (M && a.direction[0] * a.bar.direction[0] + a.direction[1] * a.bar.direction[1] > 0) { const h = Math.hypot(launch[0], launch[2]), q = h > M[0] ? M[0] / h : 1; launch[0] *= q; launch[2] *= q; launch[1] = Math.min(launch[1], M[1]); }
    return launch;
  }
  // 今、緑で離したら飛ぶ線と、着く床・次の鉄棒があるか（stop-guide.js。動かさない）
  function preview() {
    const a = active; if (!a) return null; const v = launchOf(a, true, null, false), at = c.pos.toArray(), path = [[...at]], dt = 1 / 60, free = (x, y, q) => sky.oe(x, y + .03, q, c.r, 1.75);
    for (let t = dt; t < 1.9; t += dt) { v[1] -= U.gravity * dt; const n = at.map((p, k) => p + v[k] * dt); if (t > .1 && reachBar({ x: n[0], y: n[1], z: n[2] }, { x: v[0], y: v[1], z: v[2] }, at, n, (b, pivot) => b.id !== a.bar.id && !!hang(b, pivot, { x: n[0], y: n[1], z: n[2] }, { x: v[0], y: v[1], z: v[2] }))) return { path: [...path, n], lands: true };
      if (!free(...n)) return { path, lands: v[1] < 0 && free(n[0], at[1], n[2]) }; at.splice(0, 3, ...n); path.push([...n]); }
    return { path, lands: false };
  }
  function detach(drop = false, exhausted = false) {
    const a = active;
    if (!a) return;
    c.edgeJump = !drop;
    c.state = 'normal'; c.swing = null; c.jumpBuf = 0; c.coyote = 0; c.airT = 0; c.catchCD = .25;
    c.hookPressed = false; c.edgeOff = null; cooldown = .08; releasedBar = a.bar.id; recatch = .45;
    gripBudget={bar:a.bar.id,heldSeconds:a.heldSeconds,turns:a.turns,turnSide:a.turnSide};
    c.swingFall=exhausted?{age:a.slipAge,angle:a.angle,direction:[...a.direction],bar:a.bar.id}:null;
    if(exhausted){exhaustedBar=a.bar.id;c.catchCD=.6;game.stats.barExhaustions=(game.stats.barExhaustions||0)+1;}
    const perfect = !drop && isPerfectRelease(a.angle, a.omega, a.bar.launchWindow), G = !drop && a.over && !a.spun && a.bar.giant, launch = launchOf(a, perfect, G, drop);
    c.vel.set(...(exhausted ? [c.vel.x*.3,Math.min(-1,c.vel.y),c.vel.z*.3] : drop ? [a.direction[0] * 2, -1, a.direction[1] * 2] : launch));
    c.swingFlight = drop ? null : { age: 0, angle: a.angle, direction: [...a.direction], perfect, style: G ? 'giant' : a.bar.fly || '', free: !!G?.free,
      flipDuration: perfect ? flipDuration(c.pos.toArray(), launch, U.gravity, sky.oe, bars, a.bar.id, c.r) : 0 };
    if (perfect && U.autoFire && sky.Et) sky.Et.trigger = 0;
    event(exhausted ? 'barExhausted' : drop ? 'barDrop' : 'barJump', { bar: a.bar.id, chain, turns:a.turns, heldSeconds:+a.heldSeconds.toFixed(3), angle: +a.angle.toFixed(3), omega: +a.omega.toFixed(3), perfect });
    if (!drop) { window.skyTelemetryProbe?.jumpAccepted(z.t, 'bar_release'); game.stats.barJumps = (game.stats.barJumps || 0) + 1; sky.Tt.jump?.(); }
    active = null; jumpPressed = false; previous = c.pos.toArray(); hint.hidden = true;gripStatus.hidden=true;
    setGripCue(null, false);
    delete jumpButton?.dataset.swingReady;
    if(jumpButton)jumpButton.textContent=jumpLabel;
  }
  // フックへ移るための手離し。勢いは振りのまま、跳び出しや回転演出は付けない（hookPressed は本体へ渡すので消さない）。
  function handOff() {
    const a = active;
    if (!a) return;
    c.state = 'normal'; c.swing = null; c.jumpBuf = 0; c.coyote = 0; c.airT = 0; c.catchCD = .25; c.edgeOff = null; c.edgeJump = false;
    cooldown = .08; releasedBar = a.bar.id; recatch = .45;
    gripBudget = { bar: a.bar.id, heldSeconds: a.heldSeconds, turns: a.turns, turnSide: a.turnSide };
    c.swingFall = null; c.swingFlight = null;
    event('barHook', { bar: a.bar.id, chain, angle: +a.angle.toFixed(3), omega: +a.omega.toFixed(3) });
    active = null; jumpPressed = false; previous = c.pos.toArray(); hint.hidden = true; gripStatus.hidden = true;
    setGripCue(null, false);
    delete jumpButton?.dataset.swingReady;
    if (jumpButton) jumpButton.textContent = jumpLabel;
  }
  // How a body at pos with velocity vel would hang from the bar, or null when the pull is too long or goes through something. Moves nothing:
  // the catch below and the look-ahead of a wall-run exit (would) ask the same question.
  function hang(bar, nearest, pos, vel) {
    const direction = [...bar.direction];
    const into = vel.x * direction[0] + vel.z * direction[1];
    // Bars can be used backwards as an escape, too.
    if (into < -.5) { direction[0] *= -1; direction[1] *= -1; }
    const along = (pos.x - nearest[0]) * direction[0] + (pos.z - nearest[2]) * direction[1];
    const angle = clamp(Math.atan2(along, bar.at[1] - pos.y), course.oldTown ? -1.25 : -1.05, course.oldTown ? 1.05 : .65);
    const p = pendulumPoint(nearest, direction, angle), at = [pos.x, pos.y, pos.z];
    const correction = Math.hypot(...p.map((v,k)=>v-at[k]));
    if (correction > (course.oldTown ? 1.6 : .85)) return null;
    // A wider hand reach must never pull the body through a wall or roof lip.
    for (let i=1;i<=8;i++) {
      const f=i/8, q=p.map((v,k)=>at[k]+(v-at[k])*f);
      if (!sky.oe(q[0],q[1]+.03,q[2],c.r,1.75)) return null;
    }
    return { direction, into, angle, p };
  }
  function attach(bar, nearest) {
    const h = hang(bar, nearest, c.pos, c.vel); if (!h) return false;
    const { direction, into, angle, p } = h, pivot = [...nearest];
    const tangent = Math.abs(into) * Math.cos(angle) + c.vel.y * Math.sin(angle);
    const omega = clamp(Math.max(tangent,Math.abs(into)*1.05+1.2)/SWING_LENGTH, 2.8, course.oldTown ? 3.8 : 5.4);
    const carried=gripBudget?.bar===bar.id?gripBudget:null;
    active = { bar, pivot, direction, angle, omega, age: 0,heldSeconds:carried?.heldSeconds||0,turns:carried?.turns||0,turnSide:carried?.turnSide||0,fatigue:0 };
    if(gripBudget?.bar!==bar.id){gripBudget=null;exhaustedBar='';}
    c.swingFall=null;
    c.swingFlight = null;
    jumpPressed = false; hint.dataset.ready = 'false'; hint.dataset.expiring = 'false'; hint.style.setProperty('--swing-progress', 0);
    setGripCue(bar.id, false);
    hint.textContent = '';
    chain = chainTime > 0 && lastBar !== bar.id ? chain + 1 : 1; chainTime = 2; lastBar = bar.id;
    c.edgeJump = false;
    c.state = 'swing'; c.swing = active; c.pos.set(...p); c.onGround = false; c.h = 1.75;
    c.coyote = 0; c.jumpBuf = 0; c.hookPressed = false; c.edgeOff = null;
    game.stats.barGrabs = (game.stats.barGrabs || 0) + 1; event('barGrab', { bar: bar.id, chain });
    sky.Tt.vault?.(); return true;
  }
  function transferAimed(bar, vel) {
    if (!bar.alignTransfer || !c.swingFlight) return true;
    const [x, z] = bar.direction;
    const along = Math.abs(vel.x * x + vel.z * z);
    // The northbound branch overlaps the westbound two-bar exit. A sideways
    // flyby should keep its original landing instead of grabbing the branch.
    return along * 2 >= Math.hypot(vel.x, vel.z);
  }
  // The bar a flying body reaches in this step (it moved from `from` to `to` and is now at pos): take(bar, pivot, dropped) does the catch, or only
  // answers whether it would hold; a refusal goes on to the next bar.
  function reachBar(pos, vel, from, to, take) {
    // Dropping onto a bar from above (or coming down past it after a jump) catches it too:
    // no run-up speed and no fall-speed limit. The bar is caught when it reaches the
    // hands, i.e. the feet are 0.9-1.9 m below it, so the pull into the hang is short.
    if (vel.y < -1.2) {
      for (const b of bars) {
        if (b.id===exhaustedBar || b.id===releasedBar && recatch>0 || !transferAimed(b, vel)) continue;
        const side = [-b.direction[1], b.direction[0]];
        const across = (pos.x-b.at[0])*side[0]+(pos.z-b.at[2])*side[1];
        const along = (pos.x-b.at[0])*b.direction[0]+(pos.z-b.at[2])*b.direction[1];
        const below = b.at[1]-pos.y;
        if (below < .9 || below > 1.9 || Math.abs(along) > .9 || Math.abs(across) > b.width/2+.45) continue;
        const margin = course.oldTown ? .3 : .35;
        const offset = clamp(across, -b.width/2+margin, b.width/2-margin);
        const pivot = [b.at[0]+side[0]*offset,b.at[1],b.at[2]+side[1]*offset];
        if (take(b,pivot,true)) return true;
      }
    }
    if (vel.y < (course.oldTown ? -12 : -8) || Math.hypot(vel.x,vel.z) < 1) return false;
    for (const b of bars) {
      if (b.id===exhaustedBar || b.id===releasedBar && recatch>0 || !transferAimed(b, vel)) continue;
      const side = [-b.direction[1], b.direction[0]];
      const across = (pos.x-b.at[0])*side[0]+(pos.z-b.at[2])*side[1];
      const margin = course.oldTown ? .3 : .35;
      const offset = clamp(across, -b.width/2+margin, b.width/2-margin);
      const pivot = [b.at[0]+side[0]*offset,b.at[1],b.at[2]+side[1]*offset];
      // Reach forward during the approach, instead of waiting for the feet to
      // pass directly below the bar. The radial reach is the actual pendulum
      // length. Old-town bars allow a wider hand reach, with the entire
      // body correction checked for walls; the next target never affects it.
      const delta = to.map((v,k)=>v-from[k]), length = delta.reduce((s,v)=>s+v*v,0);
      const t = length ? clamp(delta.reduce((s,v,k)=>s+(pivot[k]-from[k])*v,0)/length,0,1) : 0;
      const distance = Math.hypot(...pivot.map((v,k)=>v-from[k]-t*delta[k]));
      const along = (pos.x-pivot[0])*b.direction[0]+(pos.z-pivot[2])*b.direction[1];
      const into = vel.x*b.direction[0]+vel.z*b.direction[1];
      const angle = Math.atan2(along, pivot[1]-pos.y);
      const lateralReach = course.oldTown ? b.width/2+.45 : .5;
      const sideDistance = course.oldTown ? Math.abs(across) : Math.abs(across-offset);
      const approaching = along*into < 0 || (course.oldTown && Math.abs(along)<.8 && vel.y<0);
      if (pivot[1]-pos.y > (course.oldTown ? .5 : .95) && sideDistance < lateralReach && approaching && Math.abs(angle)<(course.oldTown ? 1.35 : 1.05) && distance < SWING_LENGTH+(course.oldTown ? .85 : .38) && take(b,pivot,false)) return true;
    }
    return false;
  }
  // Would a body flying past x, y, z be caught by a bar (12/29, wall-catch.js: the look-ahead after a wall run)?
  // later: the point is still ahead, so the 0.08 s after a release (nothing is caught yet) does not matter.
  function would(x, y, z, vx, vy, vz, dt = 1 / 60, later = false) {
    if (!bars.length || cooldown && !later) return false; const pos = { x, y, z };
    let near = false; for (const b of bars) if (Math.abs(b.at[1]-y-1.6) < 3 && Math.hypot(b.at[0]-x,b.at[2]-z) < b.width/2+4) { near = true; break; }
    if (!near) return false; const vel = { x: vx, y: vy, z: vz };
    return reachBar(pos, vel, [x-vx*dt, y-vy*dt, z-vz*dt], [x, y, z], (b, pivot) => !!hang(b, pivot, pos, vel));
  }
  function step(dt, input = {}) {
    if (!bars.length) return false;
    if (sky.modeRef() !== 'play' || z.over) { jumpPressed = false; return false; }
    if(c.onGround){gripBudget=null;exhaustedBar='';c.swingFall=null;}
    if(c.swingFall){c.swingFall.age+=dt;if(c.state!=='normal'||c.swingFall.age>=GRIP_SLIP_SECONDS)c.swingFall=null;}
    if (c.swingFlight) {
      c.swingFlight.age += dt;
      if (c.onGround || c.state !== 'normal' || c.swingFlight.age > 1.2) c.swingFlight = null;
    }
    cooldown = Math.max(0, cooldown - dt); recatch = Math.max(0,recatch-dt); if (!active) chainTime = Math.max(0, chainTime - dt);
    if (active && c.state !== 'swing') { active = null; c.swing = null; hint.hidden = true;gripStatus.hidden=true; setGripCue(null, false); }
    if (active) {
      const a = active;
      a.age += dt;
      // Approach buffers and held/repeated inputs never release a grip. Only a
      // fresh press made while attached is consumed, at this exact swing phase.
      c.jumpBuf = 0;
      // 鉄棒につかまったままフック（Q／右クリック／マークをタップ）で移れる。先が有効なときだけ手を離し、本体のフック処理へ渡す。
      if (c.hookPressed) {
        const assist = sky.hookAssist?.(), pick = c.hookPick, target = assist && (pick ? (assist.valid(pick) ? pick : null) : assist.target());
        if (target && !(c.hookCD > 0)) { handOff(); return false; }
        c.hookPressed = false; c.hookPick = null; c.skyHookSource = null;
      }
      if (a.bar.late && a.slipAge === undefined) { if (jumpPressed) a.want = true; jumpPressed = false; if (a.want && a.angle >= a.bar.late && a.omega > .9) { detach(); return true; } }   // 早い押しを覚えておき、前へ振れ切る所で放す（つながる道の荷揚げの棒。連打で、つかんだ瞬間に落ちていた）
      if (a.bar.giant && !a.spun) { if (jumpPressed) a.want = true; jumpPressed = false; if (a.over && a.want && a.angle >= .7) { detach(); return true; } }
      if (a.slipAge===undefined && jumpPressed) { detach(); return true; }
      if (a.slipAge===undefined && !window.skyFirstLap?.riding && (input.fwdIn < -.55 || c.crouchPressed)) { c.crouchPressed = false; detach(true); return true; }
      if(a.slipAge!==undefined){a.slipAge+=dt;jumpPressed=false;c.crouchPressed=false;if(a.slipAge>=GRIP_LET_GO_SECONDS){detach(true,true);return true;}}
      // 12/27 大車輪（bar.giant、寺の幡竿）：入ってきた勢いのまま棒を 1 回転してから放つ。回り切る前に押したジャンプは覚えておき、前へ振れた所で放す。
      const G = a.bar.giant;
      if (G && a.slipAge === undefined && !a.spun) {
        const energy = 2 * U.gravity * SWING_LENGTH + .5 * G.top ** 2;
        a.omega = Math.sqrt(2 * Math.max(.5, energy - U.gravity * SWING_LENGTH * (1 - Math.cos(a.angle)))) / SWING_LENGTH; a.turns = 0; a.heldSeconds = 0;
        if (a.angle > Math.PI) { a.angle -= Math.PI * 2; a.over = true; }
        else if (a.over && a.angle >= .95) { a.spun = true; a.omega = Math.sqrt(2 * U.gravity * SWING_LENGTH * Math.max(0, Math.cos(a.angle) - Math.cos(1.15))) / SWING_LENGTH; }
      }
      // Pump in the direction of motion, below a bounded swing energy. This
      // lets a missed window come round again without an automatic launch.
      const energy = .5 * SWING_LENGTH ** 2 * a.omega ** 2 + U.gravity * SWING_LENGTH * (1 - Math.cos(a.angle));
      const previousOmega=a.omega;
      const pump = !(G && !a.spun) && a.slipAge===undefined && energy < U.gravity * SWING_LENGTH * (1 - Math.cos(1.1))
        ? (input.fwdIn > .1 ? 2.4 : .9) * Math.sign(a.omega || 1) : 0;
      if (!(G && !a.spun)) a.omega += (-U.gravity / SWING_LENGTH * Math.sin(a.angle) + pump - .15 * a.omega) * dt;
      a.angle += a.omega * dt;
      if(a.slipAge===undefined&&advanceGrip(a,dt,previousOmega)){a.slipAge=0;a.fatigue=1;}
      const p = pendulumPoint(a.pivot, a.direction, a.angle);
      if (!sky.oe(p[0], p[1] + .03, p[2], c.r, 1.75)) { detach(true,a.slipAge!==undefined); return true; }
      c.pos.set(...p);
      c.vel.set(a.direction[0] * SWING_LENGTH * Math.cos(a.angle) * a.omega,
        SWING_LENGTH * Math.sin(a.angle) * a.omega, a.direction[1] * SWING_LENGTH * Math.cos(a.angle) * a.omega);
      const launchWindow = a.bar.launchWindow;
      const ready = a.slipAge===undefined && (!G || a.over) && isPerfectRelease(a.angle, a.omega, launchWindow); a.ready = ready; a.cue = releaseCueProgress(a.angle, a.omega, launchWindow);   // ready・cue：緑か・緑までの進み（move-guide.js）
      hint.hidden = a.slipAge!==undefined; hint.dataset.ready = String(ready);
      hint.dataset.expiring = String(a.fatigue>=.65);
      updateGripStatus(a);
      hint.style.setProperty('--swing-progress', a.cue);
      setGripCue(a.bar.id, ready);
      hint.textContent = ready ? '今！' : '';   // 文字の無い間は箱ごと消す（12/31：中身の分からない小さな箱が出ていた。緑までの進みは、鉄棒の色と move-guide.js の輪で見せる）
      if (jumpButton) { jumpButton.dataset.swingReady = String(ready); jumpButton.textContent = jumpLabel; }
      document.body.dataset.skySwing = JSON.stringify({ bar: a.bar.id, angle: a.angle, chain, age: a.age,turns:a.turns,fatigue:a.fatigue,slipAge:a.slipAge });
      previous = c.pos.toArray(); return true;
    }
    const to = c.pos.toArray();
    const from = previous || to;
    previous = c.pos.toArray();
    // かわしの技（auto-dodge.js）の飛ぶ間は鉄棒をつかまない：着地点を決めて飛んでいる（12/10、赤の蹴りの高い弧が鉄棒に取られた）。
    if (window.skyAutoDodge?.flying) return false;
    if (cooldown || c.onGround || c.state !== 'normal') return false;
    return reachBar(c.pos, c.vel, from, to, (b, pivot, dropped) => { if (!attach(b, pivot)) return false; if (dropped) game.stats.barDropCatches = (game.stats.barDropCatches || 0) + 1; return true; });
  }
  function frame() {
    hint.hidden = !active || active.slipAge!==undefined || sky.modeRef() !== 'play' || z.over;
    gripStatus.hidden = !active || sky.modeRef() !== 'play' || z.over;
    if (sky.modeRef() !== 'play' || z.over) {
      setGripCue(null, false);
      jumpHeld = touchHeld = jumpPressed = false;
      c.jumpBuf = 0; delete jumpButton?.dataset.swingReady;
    if(jumpButton)jumpButton.textContent=jumpLabel;
    }
    if (!active) delete document.body.dataset.skySwing;
  }
  function handPose(side) {
    const a=active,fall=c.swingFall;
    if(!a&&!fall)return null;
    const phase=(a?.slipAge??fall?.age??0)/GRIP_SLIP_SECONDS;
    const t=clamp((phase-(side>0?.06:.32))/(side>0?.28:.34),0,1),release=t*t*(3-2*t);
    const tired=a?.fatigue??1;
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const shake=a&&a.slipAge===undefined?Math.sin(a.age*34+side)*.008*tired*(reduced?.15:1):0;
    return {position:[side*(.22+.16*release)+shake,.30-.72*release-.035*tired,-.30-.12*release],
      rotation:[1.5-1.15*release,0,side*.3*release],curl:.95*(1-release)+.08*release};
  }
  return { step, frame, reset, handPose, handOff, would, preview, press() { if (active) jumpPressed = true; } /* 先に押しておいた離し（line-moves.js） */, get active() { return active; }, get course() { return course; }, get cameraSpeed() { return active ? Math.max(6,SWING_LENGTH*Math.abs(active.omega)) : 0; } };
}
