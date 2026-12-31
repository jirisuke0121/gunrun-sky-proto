// Running style for the existing, baked Unity human. No new model download.
// Asset-space metres: +Y up, +Z forward, the right hand is on -X.
import { actionPose, boneMap, solveLimb, landingPose, LANDING_SECONDS } from './human-actions.js?v=20261225-smooth-v5';
export { LANDING_SECONDS, releaseAccent } from './human-actions.js?v=20261225-smooth-v5';
import { landingRollPose, rollTuck, rollTurn, LANDING_ROLL } from './landing-roll.js?v=20261227-long3';
export { createLandingRoll, rollTuck, rollTurn } from './landing-roll.js?v=20261227-long3';
import { wallRunPose, WALLRUN_SAMPLES } from './human-wallrun.js?v=20261225-smooth-v5';
import { DODGE_POSES, DODGE_MOVES, dodgePose } from './human-dodge.js?v=20261230-tricks-v2';
import { capturedRun } from './human-run-capture.js?v=20261231-run-v1';
export { CAPTURE_STRIDE } from './human-run-capture.js?v=20261231-run-v1';
export { wallRunFrame, WALLRUN_STRIDE } from './human-wallrun.js?v=20261225-smooth-v5';
export { jumpPhase, ledgeAnchor } from './human-actions.js?v=20261225-smooth-v5';
export const RUN_STRIDE = 3.36;
export const DASH_STRIDE = 3.8;
export const RUN_SAMPLES = 24;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export function sampleClip(info, phase) {
  const time = clamp(phase, 0, 1) * info.duration;
  let hi = info.times.findIndex(t => t >= time);
  if (hi < 0) hi = info.times.length - 1;
  const lo = Math.max(0, hi - 1), span = info.times[hi] - info.times[lo];
  return { lo, hi, fraction: span > .00001 ? (time - info.times[lo]) / span : 0 };
}

function rotateX(p, pivot, angle) {
  const y = p[1] - pivot[1], z = p[2] - pivot[2], c = Math.cos(angle), s = Math.sin(angle);
  return [p[0], pivot[1] + y * c - z * s, pivot[2] + y * s + z * c];
}
function rotateY(p, pivot, angle) {
  const x = p[0] - pivot[0], z = p[2] - pivot[2], c = Math.cos(angle), s = Math.sin(angle);
  return [pivot[0] + x * c + z * s, p[1], pivot[2] - x * s + z * c];
}

export function armWeight(p) {
  // Classify once in the unarmed jump-start pose, never in a moving frame.
  // The shoulder fade joins the sleeve to the torso without splitting the mesh.
  const shoulder = smoothstep(1.72, 2.02, p[1]);
  return smoothstep(mix(.29, .17, shoulder), mix(.38, .34, shoulder), Math.abs(p[0]))
    * smoothstep(.70, .92, p[1]) * (1 - smoothstep(1.99, 2.08, p[1]));
}

export function swingArm(p, side, phase) {
  const elbow = [side * .43, 1.55, -.105];
  const shoulder = [side * .28, 1.94, -.075];
  const bend = 1 - smoothstep(1.48, 1.67, p[1]);
  const bent = rotateX(p, elbow, -1.42);
  const flexed = [mix(p[0], bent[0], bend), mix(p[1], bent[1], bend), mix(p[2], bent[2], bend)];
  // Opposite arm and leg advance together. Keep the elbows bent on the return.
  return rotateX(flexed, shoulder, -.10 + side * .78 * Math.cos(phase * TAU));
}

export function leanTorso(p, phase, weight = smoothstep(1.06, 1.64, p[1])) {
  const hip = [0, 1.28, -.045];
  let q = rotateY(p, hip, .085 * Math.sin(phase * TAU));
  q = rotateX(q, hip, .42);
  return [mix(p[0], q[0] + 0, weight), mix(p[1], q[1] + .025 * Math.cos(phase * TAU * 2), weight), mix(p[2], q[2] + 0, weight)];
}

export function runningVertex(run, unarmed, phase, arm = armWeight(unarmed)) {
  const upper = smoothstep(1.22, 1.64, unarmed[1]);
  const swung = swingArm(unarmed, unarmed[0] < 0 ? -1 : 1, phase);
  const p = [mix(mix(run[0], unarmed[0], upper), swung[0], arm), mix(mix(run[1], unarmed[1], upper), swung[1], arm), mix(mix(run[2], unarmed[2], upper), swung[2], arm)];
  return leanTorso(p, phase);
}

// The planted foot travels backwards by the same distance as the root moves
// forwards. Recovery has separate heel-up, knee-drive and touchdown poses.
const SPRINT_CONTACT = .22;
function sprintFoot(phase, stride) {
  const t = ((phase % 1) + 1) % 1;
  if (t <= SPRINT_CONTACT) {
    const toeOff = smoothstep(.15, SPRINT_CONTACT, t), pitch = .5 * toeOff;
    return { y: .12 * Math.cos(pitch) + .20 * Math.sin(pitch),
      z: .50 - stride * t + .20 - (-.12 * Math.sin(pitch) + .20 * Math.cos(pitch)), pitch, planted: true };
  }
  const end = .50 - stride * SPRINT_CONTACT;
  const keys = [[SPRINT_CONTACT, .12 * Math.cos(.5) + .20 * Math.sin(.5), end + .20 - (-.12 * Math.sin(.5) + .20 * Math.cos(.5)), .5],
    [.40, .90, -.47, .85], [.64, .80, .43, -.15], [.84, .38, .77, -.3], [1, .12, .50, 0]];
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], span = b[0] - a[0], f = (t - a[0]) / span;
  const tangent = (at, axis) => {
    if (at === 0 || at === keys.length - 1) return axis === 2 ? -stride : 0;
    if (axis === 1 && at === 1) return 0;
    return (keys[at + 1][axis] - keys[at - 1][axis]) / (keys[at + 1][0] - keys[at - 1][0]);
  };
  const curve = axis => (2 * f ** 3 - 3 * f ** 2 + 1) * a[axis]
    + (f ** 3 - 2 * f ** 2 + f) * tangent(i, axis) * span
    + (-2 * f ** 3 + 3 * f ** 2) * b[axis]
    + (f ** 3 - f ** 2) * tangent(i + 1, axis) * span;
  return { y: curve(1), z: curve(2), pitch: curve(3), planted: false };
}

export function sprintPose(phase, stride = DASH_STRIDE / .77) {
  const theta = phase * TAU, hip = [0, 1.23, -.025];
  const support = ((phase % .5) + .5) % .5;
  const pelvisY = support <= SPRINT_CONTACT ? 1.10 + .025 * Math.sin(support / SPRINT_CONTACT * Math.PI)
    : 1.10 + .14 * Math.sin((support - SPRINT_CONTACT) / (.5 - SPRINT_CONTACT) * Math.PI);
  const pelvisZ = -.04, lean = .46;
  const torso = p => {
    let q = rotateX(rotateY(p, hip, .075 * Math.sin(theta)), hip, lean);
    // Counter-rotate above the neck so the runner looks along the route.
    const neck = rotateX([0, 2.00, -.04], hip, lean), head = rotateX(q, neck, -.24);
    const headWeight = smoothstep(1.96, 2.13, p[1]);
    return [mix(q[0], head[0], headWeight), mix(q[1], head[1], headWeight) + pelvisY - hip[1], mix(q[2], head[2], headWeight) + pelvisZ - hip[2]];
  };
  const arms = {}, legs = {}, hands = {}, feet = {};
  for (const side of [-1, 1]) {
    const t = ((phase + (side < 0 ? 0 : .5)) % 1 + 1) % 1;
    const shoulder = [side * .28, 1.94, -.075], elbow = [side * .43, 1.55, -.105];
    const hand = [side * .52495, 1.19165, -.0644];
    // Same-side arm goes back as the foot lands in front of the pelvis.
    const drive = Math.cos(t * TAU), armAngle = .05 + .72 * drive;
    const bend = -1.65 + .20 * drive;
    const upperArm = p => torso(rotateX(p, shoulder, armAngle));
    const lowerArm = p => torso(rotateX(rotateX(p, elbow, bend), shoulder, armAngle));
    const arm = p => {
      const a = upperArm(p), b = lowerArm(p), t = 1 - smoothstep(1.48, 1.67, p[1]);
      return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    };
    arms[side] = arm;
    hands[side < 0 ? 'right' : 'left'] = lowerArm(hand);
    const root = [side * .17, 1.23, -.025], knee = [side * .23, .65, -.09], ankle = [side * .24, .12, -.04];
    const foot = sprintFoot(t, stride), rootTarget = [root[0], pelvisY, pelvisZ];
    const goal = [side * .24, foot.y, foot.z];
    const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const ik = solveLimb(rootTarget, goal, length(knee, root), length(ankle, knee), [0, .2, 1]);
    legs[side] = { upper: boneMap(root, knee, rootTarget, ik.joint), lower: boneMap(knee, ankle, ik.joint, ik.end),
      foot: p => { const q = rotateX(p, ankle, foot.pitch); return [q[0] + ik.end[0] - ankle[0], q[1] + ik.end[1] - ankle[1], q[2] + ik.end[2] - ankle[2]]; } };
    feet[side < 0 ? 'right' : 'left'] = { ...foot, ankle: ik.end };
  }
  const rightDrive = Math.cos(theta), rightBend = -1.65 + .20 * rightDrive;
  return { hands, feet, pitch: clamp(-(rightBend + .05 + .72 * rightDrive + lean + Math.PI / 2), -1.5, .8),
    vertex(p, weight = armWeight(p)) {
      const side = p[0] < 0 ? -1 : 1;
      const legPoint = s => {
        const leg = legs[s], upper = leg.upper(p), lower = leg.lower(p), foot = leg.foot(p), a = 1 - smoothstep(.55, .77, p[1]), b = 1 - smoothstep(.16, .28, p[1]);
        return [mix(mix(upper[0], lower[0], a), foot[0], b), mix(mix(upper[1], lower[1], a), foot[1], b), mix(mix(upper[2], lower[2], a), foot[2], b)];
      };
      let leg = legPoint(side);
      if (Math.abs(p[0]) < .1) {
        const other = legPoint(-side), t = smoothstep(-.1, .1, p[0]);
        leg = leg.map((v, k) => side < 0 ? mix(v, other[k], t) : mix(other[k], v, t));
      }
      const body = torso(p), arm = arms[side](p), t = smoothstep(1.12, 1.42, p[1]);
      return [mix(mix(leg[0], body[0], t), arm[0], weight), mix(mix(leg[1], body[1], t), arm[1], weight), mix(mix(leg[2], body[2], t), arm[2], weight)];
    }
  };
}

export function strideAdvance(phase, distance, stride = RUN_STRIDE) {
  return ((phase + Math.max(0, distance) / stride) % 1 + 1) % 1;
}

// Blend over a speed interval instead of switching posture at one threshold.
export function runningBlend(speed, walkSpeed, sprintSpeed) {
  return smoothstep(walkSpeed + .08, Math.max(walkSpeed + .35, (walkSpeed + sprintSpeed) / 2), speed);
}

function transform(p, m) {
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}
function point(attribute, index) { return [attribute.getX(index), attribute.getY(index), attribute.getZ(index)]; }
function posedPoint(mesh, frameName, index, matrix) {
  const p = point(mesh.geometry.attributes.position, index);
  const target = mesh.geometry.morphAttributes.position?.[mesh.morphTargetDictionary?.[frameName]];
  if (target) {
    const q = point(target, index);
    for (let i = 0; i < 3; i++) p[i] = mesh.geometry.morphTargetsRelative ? p[i] + q[i] : q[i];
  }
  return transform(p, matrix);
}
function frameNormals(positions, indices, baseNormal) {
  const out = new Float32Array(positions.length), base = baseNormal.array, corners = indices?.count || positions.length / 3;
  for (let i = 0; i < corners; i += 3) {
    const a = (indices ? indices.getX(i) : i) * 3, b = (indices ? indices.getX(i + 1) : i + 1) * 3, c = (indices ? indices.getX(i + 2) : i + 2) * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const x1 = positions[b] - ax, y1 = positions[b + 1] - ay, z1 = positions[b + 2] - az, x2 = positions[c] - ax, y2 = positions[c + 1] - ay, z2 = positions[c + 2] - az;
    const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz;
    out[b] += nx; out[b + 1] += ny; out[b + 2] += nz;
    out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
  }
  for (let i = 0; i < out.length; i += 3) {
    const length = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    out[i] = out[i] / length - base[i]; out[i + 1] = out[i + 1] / length - base[i + 1]; out[i + 2] = out[i + 2] / length - base[i + 2];
  }
  return out;
}

// The animated human GLB stores morph deltas as int16 plus a per-target scale
// (mesh.extras.morphScale, see tools/quantize-human-morphs.py) to cut the
// download. Restore Float32 straight after parsing so every consumer below keeps
// reading plain Float32 arrays. Meshes without morphScale (the static fallback
// model) are left alone. Returns how many meshes were restored.
export function dequantizeMorphs(model, Attribute) {
  let restored = 0;
  model.traverse(node => {
    const scales = node.userData?.morphScale, targets = node.geometry?.morphAttributes?.position;
    if (!scales || !targets) return;
    for (let j = 0; j < targets.length; j++) {
      const source = targets[j], scale = scales[j];
      if (!(scale > 0) || source.array instanceof Float32Array) continue;
      const out = new Float32Array(source.count * 3);
      for (let i = 0; i < source.count; i++) {
        out[i * 3] = source.getX(i) * scale;
        out[i * 3 + 1] = source.getY(i) * scale;
        out[i * 3 + 2] = source.getZ(i) * scale;
      }
      targets[j] = new Attribute(out, 3);
    }
    restored++;
  });
  return restored;
}
// options.dodge：自動のかわしの決めポーズ 9 つ（human-dodge.js）を層に足す。足せない端末では false（今の 256 層のまま）。
export function addParkourRun(model, motion, Attribute, options = {}) {
  const meshes = [];
  model.updateMatrixWorld(true);
  model.traverse(node => { if (node.isMesh && node.geometry.attributes.position) meshes.push(node); });
  const body = meshes.find(node => node.name.startsWith('Body_mesh'));
  const source = motion?.clips?.runForward, unarmed = motion?.clips?.jump?.frames?.[0];
  if (!body || !source || !unarmed || body.morphTargetDictionary?.[unarmed] === undefined) return false;
  const inverseModel = model.matrixWorld.clone().invert();
  const matrices = new Map(meshes.map(mesh => [mesh, inverseModel.clone().multiply(mesh.matrixWorld)]));
  const bodyMatrix = matrices.get(body).elements;
  const originalBodyNames = Object.entries(body.morphTargetDictionary).sort((a,b)=>a[1]-b[1]).map(([name])=>name);
  const bodyBase = [], bodyUnarmed = [], bodyFrames = [];
  const count = body.geometry.attributes.position.count;
  for (let i = 0; i < count; i++) {
    bodyBase.push(transform(point(body.geometry.attributes.position, i), bodyMatrix));
    bodyUnarmed.push(posedPoint(body, unarmed, i, bodyMatrix));
  }
  const armWeights = bodyUnarmed.map(p => armWeight(p));   // the same for every pose: once per vertex
  const captured = options.capture ? capturedRun(bodyUnarmed, body.geometry.index.array, RUN_SAMPLES, model.position.y) : null;
  const sourceFrames = source.frames.map(name => Array.from({ length: count }, (_, i) => posedPoint(body, name, i, bodyMatrix)));
  const frames = [], times = [], grips = [], pitches = [];
  for (let frame = 0; frame <= RUN_SAMPLES; frame++) {
    const phase = frame === RUN_SAMPLES ? 0 : frame / RUN_SAMPLES, { lo, hi, fraction } = sampleClip(source, phase);
    frames.push(`parkourRun_${String(frame).padStart(3, '0')}`);
    times.push(frame / RUN_SAMPLES * .56);
    if (captured) { const { pose, vertices, up } = captured[frame % RUN_SAMPLES], hand = pose.hands.right;   // 記録した人の走り（human-run-capture.js）。コマの数・層の数は同じで、形だけが違う
      bodyFrames.push(vertices.map(p => [p[0], p[1] + up, p[2]])); grips.push([hand[0], hand[1] + up, hand[2]]); pitches.push(pose.pitch); continue; }
    const low = sourceFrames[lo], high = sourceFrames[hi];
    bodyFrames.push(bodyUnarmed.map((p, i) => { const a = low[i], b = high[i]; return runningVertex([mix(a[0], b[0], fraction), mix(a[1], b[1], fraction), mix(a[2], b[2], fraction)], p, phase, armWeights[i]); }));
    grips.push(leanTorso(swingArm(motion.grips.jump[0], -1, phase), phase, 1));
    pitches.push(clamp(-(-1.42 - .10 - .78 * Math.cos(phase * TAU) + .42 + Math.PI / 2), -1.35, .6));
  }
  const actionClips = {}, actionGrips = {}, actionHands = {};
  for (const side of [-1, 1]) {
    const kind = side < 0 ? 'parkourWallLeft' : 'parkourWallRight';
    const names = [], seconds = [], rightHands = [], bothHands = [];
    for (let i = 0; i <= WALLRUN_SAMPLES; i++) {
      const pose = wallRunPose(side, i === WALLRUN_SAMPLES ? 0 : i / WALLRUN_SAMPLES);
      const name = `${kind}_${String(i).padStart(3, '0')}`;
      names.push(name); seconds.push(i / WALLRUN_SAMPLES); frames.push(name);
      bodyFrames.push(bodyUnarmed.map((p, i) => pose.vertex(p, armWeights[i])));
      rightHands.push(pose.hands.right); bothHands.push(pose.hands);
    }
    actionClips[kind] = { frames: names, times: seconds, duration: 1, source: 'distance-synchronised wall contact cycle' };
    actionGrips[kind] = rightHands; actionHands[kind] = bothHands;
  }
  for (const kind of ['parkourJump', 'parkourVault', 'parkourMantle', 'parkourCatch', 'parkourSwing', 'parkourSwingFlight', 'parkourGripSlip', 'parkourBite']) {
    const names = [], seconds = [], rightHands = [], bothHands = [];
    const samples=kind==='parkourBite'?2:kind==='parkourGripSlip'?3:kind==='parkourSwingFlight'?4:kind==='parkourSwing'?8:12;
    for (let i = 0; i <= samples; i++) {
      const phase = i / samples, pose = actionPose(kind, phase), name = `${kind}_${String(i).padStart(3, '0')}`;
      names.push(name); seconds.push(phase); frames.push(name);
      bodyFrames.push(bodyUnarmed.map((p, i) => pose.vertex(p, armWeights[i])));
      rightHands.push(pose.hands.right); bothHands.push(pose.hands);
    }
    actionClips[kind] = { frames: names, times: seconds, duration: 1, source: 'reference-inspired two-bone limb poses' };
    actionGrips[kind] = rightHands; actionHands[kind] = bothHands;
  }
  {
    // One landing-compression target, with the neutral endpoints shared.
    const pose = landingPose(.25), name = 'parkourLand_compress';
    frames.push(name); bodyFrames.push(bodyUnarmed.map((p, i) => pose.vertex(p, armWeights[i])));
    actionClips.parkourLand = { frames: [unarmed, name, unarmed], times: [0, .055, LANDING_SECONDS], duration: LANDING_SECONDS, source: 'grounded knee compression and stride recovery' };
    actionGrips.parkourLand = [motion.grips.jump[0], pose.hands.right, motion.grips.jump[0]];
    actionHands.parkourLand = [landingPose(0).hands, pose.hands, landingPose(1).hands];
  }
  {
    const pose = landingRollPose(.5), name = 'parkourRoll_tuck';
    const vertices = bodyUnarmed.map((p, i) => pose.vertex(p, armWeights[i]));
    frames.push(name); bodyFrames.push(vertices);
    actionClips.parkourRoll = { frames: [unarmed, name], times: [0, LANDING_ROLL.duration], duration: LANDING_ROLL.duration, source: 'tucked landing roll with continuous root rotation' };
    actionGrips.parkourRoll = [motion.grips.jump[0], pose.hands.right];
    actionHands.parkourRoll = [pose.hands, pose.hands];
    motion.rollGround = [];
    for (let i = 0; i <= LANDING_ROLL.samples; i++) {
      const phase = i / LANDING_ROLL.samples, tuck = rollTuck(phase), angle = rollTurn(phase), co = Math.cos(angle), si = Math.sin(angle);
      const floor = Math.min(...bodyUnarmed.map((p, j) => {
        const y = mix(p[1], vertices[j][1], tuck) + model.position.y, z = mix(p[2], vertices[j][2], tuck) + model.position.z;
        return y * co - z * si;
      }));
      const hipY = 1.02 + model.position.y, hipZ = .1 + model.position.z;
      motion.rollGround.push({ y: .025 - floor, z: hipZ - (hipY * si + hipZ * co) });
    }
  }
  if (options.dodge) {
    // 1 姿勢 1 層。手の位置は銃の持ち手（grips）と両手（hands）に、実行時の IK・持ち替えのため残す。
    for (const name of DODGE_POSES) {
      const pose = dodgePose(name);
      frames.push(name); bodyFrames.push(bodyUnarmed.map((p, i) => pose.vertex(p, armWeights[i])));
      actionClips[name] = { frames: [name, name], times: [0, 1], duration: 1, source: 'auto-dodge key pose (human-dodge.js)' };
      actionGrips[name] = [pose.hands.right, pose.hands.right]; actionHands[name] = [pose.hands, pose.hands];
    }
    motion.dodgePoses = [...DODGE_POSES];
    // 技ごとの並び（human-dodge.js の DODGE_MOVES）を1本のクリップに。使い回す既存の2姿勢の手の位置も添える。
    const hands = Object.fromEntries(DODGE_POSES.map(name => [name, actionHands[name][0]]));
    // 足の位置（12/06 夜：壁・頭に足を着ける接触。human-view.js の contactFrame）。使い回す2姿勢には無い（null）。
    const feet = Object.fromEntries(DODGE_POSES.map(name => [name, dodgePose(name).feet]));
    motion.dodgeFeet = {};
    hands.parkourRoll_tuck = landingRollPose(.5).hands; hands.parkourLand_compress = landingPose(.25).hands;
    for (const [kind, keys] of Object.entries(DODGE_MOVES)) {
      const name = 'dodgeMove_' + kind;
      actionClips[name] = { frames: keys.map(k => k[1]), times: keys.map(k => k[0]), duration: 1, source: 'auto-dodge move (human-dodge.js DODGE_MOVES)' };
      actionGrips[name] = keys.map(k => hands[k[1]].right); actionHands[name] = keys.map(k => hands[k[1]]);
      motion.dodgeFeet[name] = keys.map(k => feet[k[1]] || null);
    }
  }
  const dashNames = [], dashGrips = [], dashPitches = [];
  for (let i = 0; i <= RUN_SAMPLES; i++) {
    const name = `parkourDash_${String(i).padStart(3, '0')}`;
    const pose = sprintPose(i === RUN_SAMPLES ? 0 : i / RUN_SAMPLES, DASH_STRIDE / (model.parent?.scale.y || .77));
    const vertices = bodyUnarmed.map((p, i) => pose.vertex(p, armWeights[i]));
    const lift = Math.max(0, -Math.min(...vertices.map(p => p[1] + model.position.y)));
    dashNames.push(name); frames.push(name);
    bodyFrames.push(vertices.map(p => [p[0], p[1] + lift, p[2]]));
    dashGrips.push([pose.hands.right[0], pose.hands.right[1] + lift, pose.hands.right[2]]);
    dashPitches.push(pose.pitch);
  }
  // Four cyclic endpoint poses are identical to their first frame. Share
  // them to make room for slipping and biting without exceeding WebGL2's 256 layers.
  // Original exported targets and their indices are never changed.
  const loopAliases=new Map([
    [`parkourRun_${String(RUN_SAMPLES).padStart(3,'0')}`,'parkourRun_000'],
    [`parkourDash_${String(RUN_SAMPLES).padStart(3,'0')}`,'parkourDash_000'],
    ...['parkourWallLeft','parkourWallRight'].map(kind=>[`${kind}_${String(WALLRUN_SAMPLES).padStart(3,'0')}`,`${kind}_000`]),
    // The vault/mantle/catch end poses match the jump's end pose to within 0.6 units (palm direction only):
    // share it. This frees three layers for the bite/shove poses.
    ...['parkourVault','parkourMantle','parkourCatch'].map(kind=>[`${kind}_012`,'parkourJump_012'])
  ]);
  for(const clip of Object.values(actionClips))clip.frames=clip.frames.map(name=>loopAliases.get(name)||name);
  for (const mesh of meshes) {
    const geometry = mesh.geometry, base = geometry.attributes.position, matrix = matrices.get(mesh);
    const inverse = matrix.clone().invert().elements;
    const positions = geometry.morphAttributes.position || [];
    const names = geometry.userData.targetNames || Object.entries(mesh.morphTargetDictionary || {}).sort((a, b) => a[1] - b[1]).map(([name]) => name);
    if (geometry.morphTargetsRelative === false && positions.length) throw new Error('Parkour run requires relative morph targets');
    geometry.morphTargetsRelative = true;
    const zero = new Attribute(new Float32Array(base.count * 3), 3);
    const normals = geometry.morphAttributes.normal || positions.map(() => zero);
    // Static masks/eyes/knee pads follow the same body surface. This also prevents
    // a leaning face from leaving its mask behind. Bind each vertex once at load.
    const bindings = mesh === body ? null : Array.from({ length: base.count }, (_, i) => {
      const p = transform(point(base, i), matrix.elements), nearest = [];
      // Squares first: Math.hypot only for a vertex that could be among the nearest three (the margin covers rounding).
      const p0 = p[0], p1 = p[1], p2 = p[2]; let far = Infinity;
      for (let j = 0; j < count; j++) {
        const q = bodyBase[j], x = p0 - q[0], y = p1 - q[1], z = p2 - q[2];
        if (x * x + y * y + z * z > far) continue;
        const distance = Math.hypot(x, y, z);
        if (nearest.length < 3 || distance < nearest[2].distance) {
          nearest.push({ index: j, distance }); nearest.sort((a, b) => a.distance - b.distance); nearest.length = Math.min(3, nearest.length);
          if (nearest.length === 3) far = nearest[2].distance ** 2 * (1 + 1e-9);
        }
      }
      const total = nearest.reduce((sum, n) => sum + 1 / Math.max(.0001, n.distance ** 2), 0);
      return { p, nearest: nearest.map(n => ({ index: n.index, weight: 1 / Math.max(.0001, n.distance ** 2) / total })) };
    });
    // The export only baked Body/Hood/Backpack. Static mask/eyes/knee pads
    // must also follow the original slide and armed clips, not just new poses.
    const missingOriginal = positions.length ? [] : originalBodyNames;
    const frameNames = [...missingOriginal, ...frames];
    for (let frame = 0; frame < frameNames.length; frame++) {
      if(loopAliases.has(frameNames[frame]))continue;
      const absolute = new Float32Array(base.count * 3), delta = new Float32Array(base.count * 3), rest = base.array;
      const original = frame < missingOriginal.length, posed = original ? null : bodyFrames[mesh === body ? frame : frame - missingOriginal.length];
      for (let i = 0; i < base.count; i++) {
        let p;
        if (mesh === body) p = posed[i];
        else {
          const binding = bindings[i], near = binding.nearest; let x = 0, y = 0, z = 0;
          for (let j = 0; j < near.length; j++) {
            const { index, weight } = near[j], q = original ? posedPoint(body, frameNames[frame], index, bodyMatrix) : posed[index], b = bodyBase[index];
            x += weight * (q[0] - b[0]); y += weight * (q[1] - b[1]); z += weight * (q[2] - b[2]);
          }
          p = [binding.p[0] + x, binding.p[1] + y, binding.p[2] + z];
        }
        const local = transform(p, inverse), at = i * 3;
        absolute[at] = local[0]; absolute[at + 1] = local[1]; absolute[at + 2] = local[2];
        delta[at] = local[0] - rest[at]; delta[at + 1] = local[1] - rest[at + 1]; delta[at + 2] = local[2] - rest[at + 2];
      }
      const target = new Attribute(delta, 3);
      target.name = frameNames[frame];
      positions.push(target);
      normals.push(new Attribute(frameNormals(absolute, geometry.index, geometry.attributes.normal), 3));
      names.push(frameNames[frame]);
    }
    geometry.morphAttributes.position = positions;
    geometry.morphAttributes.normal = normals;
    geometry.userData.targetNames = names;
    mesh.updateMorphTargets();
    // GLTFLoader restores exported names separately from updateMorphTargets.
    mesh.morphTargetDictionary = Object.fromEntries(names.map((name, i) => [name, i]));
  }
  motion.clips.parkourRun = { frames: frames.slice(0, RUN_SAMPLES + 1).map(name=>loopAliases.get(name)||name), times, duration: .56, source: 'procedural reference run over existing Unity run legs' };
  motion.grips.parkourRun = grips;
  motion.gripPitches = { ...motion.gripPitches, parkourRun: pitches };
  motion.clips.parkourDash = { frames: dashNames.map(name=>loopAliases.get(name)||name), times: [...times], duration: .56, source: 'reference sprint: deep lean, arm drive, high knees and folded recovery leg' };
  motion.grips.parkourDash = dashGrips;
  motion.gripPitches.parkourDash = dashPitches;
  Object.assign(motion.clips, actionClips); Object.assign(motion.grips, actionGrips);
  motion.hands = { ...motion.hands, ...actionHands };
  return true;
}
