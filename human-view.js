// Local Unity human trial for the old town and canyon maps.
import { dodgePosesAllowed } from './human-dodge.js?v=20261230-tricks-v2';
import { addParkourRun, dequantizeMorphs, sampleClip, strideAdvance, runningBlend, jumpPhase, ledgeAnchor, wallRunFrame, WALLRUN_STRIDE, RUN_STRIDE, DASH_STRIDE, LANDING_SECONDS, releaseAccent } from './human-running.js?v=20261231-run-v3';
import { GRIP_SLIP_SECONDS } from './swing-fatigue.js?v=20261031-grip-v1';
import { createLandingRoll, rollTuck, rollTurn } from './landing-roll.js?v=20261227-long3';
import { buildHeldWeapon, createHumanAim } from './human-aim.js?v=20261231-run-v3';
import { flipPose } from './swing-flip.js?v=20261030-frontflip-cue-v2';
import { createHumanOcclusion } from './human-occlusion.js?v=20261108-opaque-v1';
import { mantleStyle, handHeights, startPhase, clipPhase } from './mantle-style.js?v=20261205-mantle-v1';
import { createAirTrick } from './air-trick.js?v=20261206-air-trick-v3';
const sky = window.__skyInternals;
const { c, Se: camera, ue: world, fo, tl, Geom, mr, ls } = sky;
const { Group, Vector3 } = Geom;
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
const visualSmooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hipOffset = new Vector3();
const aimInverse = camera.matrixWorld.clone();
const morphBindings = new WeakMap();
let morphBindingBuilds = 0;
const landingRoll = window.skyLandingRoll = createLandingRoll(sky);
// 2026-12-13: off by default (本人「ジャンプする時に無駄に横回転する」): the second jump press in the air is also the parry, the next hang
// and the wall jump, so the spin came out unasked and hid the landing. `?airTrick=1` turns it back on.
const airTrick = window.skyAirTrick = createAirTrick(sky, { enabled: /[?&]airTrick=1(&|$)/.test(globalThis.location?.search || '') });
const choiceButtons = [...document.querySelectorAll('#humanSel button')];
const status = document.getElementById('humanStatus');
const loader = new T2.GLTFLoader();
let asset = null, holder = null, model = null, motion = null, grip = null, morphMeshes = [], worldWeapon = null, worldWeaponIndex = -1, view = 'first';
let loading = null, activeClip = '', clipTime = 0, jumpTime = 0, landTime = 0, wasGrounded = true, shotTime = 1, lastAmmo = null, slidePose = 0;
let occludedHuman=null;
let gripPoint = new Vector3(), muzzleFlash = null;
let pitchLeftover = 0; const gripLeftover = new Vector3();   // よじ登りの境目で、銃を持つ手の点が残している分
let capturedHold = 0, gaitPhase = 0, runPose = 0, gripPitch = 0, bodyYawOffset = 0, turnBank = 0;
// 12/20: リプレイの記録へ渡す、今の体の動き（使っている姿勢の名前と、その中の位置 0〜1）。ghost-replay.js が 10 回／秒読む。
let replayClip = '', replayPhase = 0;
let swingLean = 0;
let combatTurn = 0, combatTarget = null;
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
function canAimBehind() {
  return choice === 'unity' && view === 'third' && !!aimRig && !!holder?.visible && !c.doorAction &&
    !landingRoll.active && !airTrick.active && !window.skyZombieVault?.active && !c.swingFlight && !c.swingFall && (c.state === 'normal' || c.state === 'slide');
}
// 12/28（本人「走っててもゾンビの方に向いてしまう。射撃する時だけ向いてればいいのに」）：狙いへ構えるのは、引き金を引いている間と
//   撃った直後 AIM_HOLD 秒だけ。それ以外は銃を持っていても、素手と同じく走っている向きを向く。見た目だけ（弾・照準は同じ）。?aimPose=old で前。
//   自動射撃（検査・測定の道具、?manualFire=0）は、撃つ前に構え終わるのを待つので前のまま。docs/SNAG_PASS_2026-12-28.md
const aimPoseOld = /[?&]aimPose=old(?:&|$)/.test(typeof location === 'undefined' ? '' : location.search), AIM_HOLD = .42;
function wantsAim() { return aimPoseOld || !!sky.U.autoFire || !!sky.Et.held || sky.Et.trigger > 0 || shotTime < AIM_HOLD; }
function updateCombatTurn(dt, third, preparingShot = false) {
  if (third && sky.modeRef() === 'pause') return;
  if (motionPosition && c.pos.distanceTo(motionPosition) > Math.max(2, Math.hypot(c.vel.x, c.vel.z) * dt * 3)) {
    combatTurn = 0;
    if (!preparingShot) shotTarget = null;
  }
  combatTarget = third && wantsAim() && !window.skyLineMoves?.steady && !window.skyWallKicks?.active && !window.skyAscent?.active && sky.U.gunOn && sky.U.aimAuto && !sky.wpc().jumpGun &&
    sky.Et.reloadT <= 0 && sky.Et.ammo > 0 && canAimBehind() &&
    !window.skyBlastBarrels?.aimedAt(camera, sky.raycast) ? sky.aimTarget?.() : null;
  const target = combatTarget ? new Vector3(combatTarget.pos.x, combatTarget.pos.y + (combatTarget.dog ? .5 : 1.1), combatTarget.pos.z)
    : shotTarget && shotTime < .28 && third && canAimBehind() ? shotTarget : null;
  let desired = combatTurn + wrapAngle(-combatTurn);
  if (target) {
    const bodyBase = c.yaw + Math.PI + bodyYawOffset + 1.25 * slidePose;
    const angle = wrapAngle(Math.atan2(target.x - c.pos.x, target.z - c.pos.z) - bodyBase);
    const error = wrapAngle(angle - combatTurn);
    // Turn the pelvis only as far as needed for a comfortable chest twist.
    // Measuring from its current pose keeps the same shoulder across +/-pi.
    desired = Math.abs(angle) < .88 ? combatTurn + wrapAngle(-combatTurn)
      : combatTurn + error - Math.max(-.88, Math.min(.88, error));
  }
  if (!third || !canAimBehind()) combatTurn = 0;
  else if (shotTime === 0 && target) combatTurn = desired;
  else combatTurn += (desired - combatTurn) * (1 - Math.exp(-dt * (target ? 13 : 9)));
  combatTurn = wrapAngle(combatTurn);
  document.body.dataset.skyHumanCombatTurn = combatTurn.toFixed(4);
}
let motionPosition = null, lastTravelYaw = null;
let closeFollowView = false;
let wallFrame = null, wallPhase = 0;
let parkourRunEnabled = true;
// 記録した人の走り（12/31、human-run-capture.js、試作）：?runCapture=1 のときだけ。
const runCapture = /[?&]runCapture=1(?:&|$)/.test(typeof location === 'undefined' ? '' : location.search);
// 素手の間の姿勢（12/10）：銃を構えた idle・歩きをやめる。?unarmedPose=0 で前。
const unarmedPoseOn = !/[?&]unarmedPose=0(?:&|$)/.test(typeof location === 'undefined' ? '' : location.search);
let contactFrame = null, trackedLedge = null, handAnchor = null, bodyMirrored = false;
// よじ登りの見た目（mantle-style.js）：高さで「跳び上がり」と「引き上げ」に分け、手が縁に来る所から始める。
let mantleLedge = null, mantleKind = 'pull', mantleStart = 0;
const setData = (key, value) => { const d = document.body.dataset; if (value === '') { if (key in d) delete d[key]; } else if (d[key] !== value) d[key] = value; };
let aimRig = null, heldWeapon = null, aimBlend = 0, shotTarget = null;
const contactOffset = new Vector3(), contactWorld = new Vector3();
// Hook and zipline (2026-11-24): the runner holds the rope / the trolley instead of floating beside it in the jump pose.
//   hold.kind  'hook' | 'zip' | 'rope' (the swing ropes) | 'ladder' (hand over hand on the rungs) |
//              'dive' (through the window) | 'blast' (thrown by a barrel): body only, no hand goals |
//              'glide' (the opening paraglider: sitting in the harness, a riser in each hand, gun away) | null      hold.blend  eased 0..1 for the body's turn, lean and drop
//   Left hand = rope hand, right hand = gun hand (both hands grip when the gun is put away). Drawn only: position,
//   speed, the camera and the hit box are not touched. `?gripPose=0` turns it off (the old jump pose and camera rope).
const viewQuery = (() => { try { return new URLSearchParams(location.search); } catch { return { get: () => null }; } })();
const gripPoseOn = viewQuery.get('gripPose') !== '0';
const mantleStyleOn = viewQuery.get('mantleStyle') !== '0';
const climbView = viewQuery.get('climbView') !== '0';   // よじ登り・縁つかみ・乗り越えの間の体の絵とカメラ（12/29、docs/TRAP_SPOTS_2026-12-29.md の 4-2。0 で前）
const hold = { kind: null, last: null, blend: 0, yaw: 0, pitch: 0, roll: 0, drop: 0, age: 0, sign: 1, swing: 0, target: new Vector3(), hand: new Vector3(), handValid: false };
const gripLocal = new Vector3(), gripRoot = new Vector3(), gripDir = new Vector3(), gripLeft = new Vector3(), gripRight = new Vector3(), gripThrow = new Vector3(), gripTug = new Vector3(0, .3, 1);
let hookRope = null, cameraRope = null;
const holdsOn = () => !!hold.kind && hold.kind !== 'dive' && hold.kind !== 'blast';
// 抜け穴を通る姿勢（12/13）：窓破り（window-dive.js の pose）と寺の風抜き（temple-world.js の skyKodoVent.pose）が
//   { clip: 'swing0'（腕を前へ伸ばした飛び込み）| 'tuck'（丸まる）, tuck, pitch, drop, yaw } を返す。毎コマ update の頭で読む。
//   見た目だけ（位置・カメラ・当たりは動かさない）。?ventPose=0 で前の姿勢（各ファイルが null を返す）。
let throughNow = null;     // the hands have something to hold
const rungs = { left: null, right: null };     // where each hand is on the ladder (world height), hand over hand
// Body feel (2026-11-24, moved here from character-look.js so that the gun and the hand contacts follow it):
// stretch at take-off, lean in the air, squash on landing, breathing and a slow weight shift while standing.
const bodyFeelOn = viewQuery.get('bodyFeel') !== '0' && !reducedMotion;
const feel = { base: 0, ground: true, vy: 0, kick: 0, kickAge: 9, lean: 0, idle: 0, time: 0, out: [1, 0, 0] };
// The conventional first-person body is kept only as a load-failure fallback.
let choice = 'unity';
// 一人称視点は設定の「おまけ」（first-person-option.js）。人物モデルは三人称のまま読み込み、視点だけを切り替える。
// 一人称で遊んだランは、ランキング・プレイ記録に送らない（firstPersonRun。次のラン開始で戻る）。
const FIRST_PERSON_KEY = 'gunrun-first-person-v1';
let firstPerson = false, firstPersonRun = false;
try { firstPerson = localStorage.getItem(FIRST_PERSON_KEY) === '1'; } catch {}
// 入門コース（skyGuidedMode）は三人称の操作説明なので、設定にかかわらず三人称のまま。固定カメラ（?cameraTrial=fixed）も、
// 見下ろしの固定の向きと「画面の向きへ倒す」操作が組なので三人称のまま。人物を読み込めなかったときの代替表示は一人称。
const desiredView = () => choice === 'unity' ? (firstPerson && !window.skyGuidedMode && !(window.skyFixedCamera && window.skyFollowCamera?.mode === 'after') ? 'first' : 'third') : 'first';
view = desiredView();

function readBounds(object) {
  object.updateMatrixWorld(true);
  const low = new Vector3(Infinity, Infinity, Infinity), high = new Vector3(-Infinity, -Infinity, -Infinity);
  let meshes = [];
  object.traverse(node => { if (node.isMesh && node.name.includes('Body_mesh')) meshes.push(node); });
  if (!meshes.length) object.traverse(node => { if (node.isMesh) meshes.push(node); });
  for (const mesh of meshes) {
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const p = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      low.min(p); high.max(p);
    }
  }
  return { low, high };
}

// 層の上限を読む WebGL2。ゲームの描画のものがあればそれ、無ければ小さな使い捨て。
function dodgeGl() {
  try { const gl = window.__game?.debug?.renderer?.getContext?.(); if (gl && gl.MAX_ARRAY_TEXTURE_LAYERS) return gl; } catch {}
  try { return document.createElement('canvas').getContext('webgl2'); } catch { return null; }
}
// 12/25：ページが先に頼んである（boot-cover.js の late）。取り直しのとき（init あり）は、もう一度取りに行く。
const take = (url, init) => (!init && window.skyBoot?.take?.(url)) || fetch(url, init);
async function readAnimatedHuman(init) {
  const [response, details] = await Promise.all([
    take('./assets/human-gunrun-animated.glb.gz?v=20261114-morph-int16-v1', init),
    take('./assets/human-gunrun-animated.json?v=20261025-slide-pose-v5', init).then(r => { if (!r.ok) throw new Error('motion metadata'); return r.json(); })
  ]);
  if (!response.ok) throw new Error('animated human GLB');
  const bytes = await window.skyGunzip(response);   // gz-unpack.js：DecompressionStream が無い・配信側が展開済みでも読める
  window.skyAssetGate?.open();   // 12/25 zombie-base.js：ここから、開始に要らない道具と音を取りに行く
  const gltf = await new Promise((resolve, reject) => loader.parse(bytes, './assets/', resolve, reject));
  return { gltf, details };
}
function loadHuman() {
  if (asset || loading) return loading || Promise.resolve(asset);
  status.textContent = 'Unity人間とアニメーションを読み込み中…';
  loading = readAnimatedHuman().catch(error => {
    console.warn('Animated human unavailable; retrying once without cache', error);
    // 12/20：前はここで動かない予備の人間（assets/human-gunrun.glb、468 KB）に落ちていた。容量のため pool/ へ移し、
    // 同じ動く人間をもう 1 回（キャッシュを使わずに）取りに行く。2 回とも失敗したら、これまでどおり「人物を読み込めませんでした」。
    return readAnimatedHuman({ cache: 'reload' });
  })
    .then(({ gltf, details }) => {
      asset = gltf; gltf.parser = null;   // 読み終えた元のファイル（約 4 MB）をつかんだままにしない（12/30、docs/PAGE_MEMORY_2026-12-30.md）
      motion = details;
      holder = new Group();
      holder.name = 'Unity challenge human';
      model = gltf.scene;
      dequantizeMorphs(model, Geom.Float32Attribute);
      const corrected = model;
      const { low, high } = readBounds(corrected);
      const height = high.y - low.y;
      if (!(height > 0.001 && height < 10)) throw new Error('human bounds');
      corrected.position.set(-(low.x + high.x) / 2, -low.y, -(low.z + high.z) / 2);
      holder.scale.setScalar(1.78 / height);
      holder.add(corrected);
      world.add(holder);
      model.traverse(node => { if (node.isMesh) { node.castShadow = true; node.frustumCulled = false; } });
      // 自動のかわしの決めポーズ：端末の上限を見て足すかを決める（human-dodge.js。足せない端末は今の回転だけの動き）。
      const dodgeLayers = dodgePosesAllowed(dodgeGl(), typeof location === 'undefined' ? '' : location.search);
      document.body.dataset.skyHumanDodgePoses = dodgeLayers.on ? 'on' : 'off:' + dodgeLayers.reason;
      if (motion) document.body.dataset.skyHumanRunStyle = addParkourRun(model, motion, Geom.Float32Attribute, { dodge: dodgeLayers.on, capture: runCapture }) ? 'parkour' : 'existing';
      if (motion) aimRig = createHumanAim(model, motion, Geom);
      morphMeshes = [];
      model.traverse(node => { if (node.isMesh && node.morphTargetDictionary) morphMeshes.push(node); });
      const outlineSources=[];model.traverse(node=>{if(node.isMesh)outlineSources.push(node)});
      occludedHuman?.dispose();occludedHuman=createHumanOcclusion(Geom,world,outlineSources,document);
      grip = model.getObjectByName('GunRunRightHandGrip');
      if (motion) gripPoint.set(...motion.grips.idle[0]);
      holder.visible = false;
      document.body.dataset.skyHumanLoaded = 'true';
      document.body.dataset.skyHumanHeight = height.toFixed(3);
      document.body.dataset.skyHumanAnimated = motion && morphMeshes.length ? 'true' : 'fallback';
      if (motion && !morphMeshes.length) throw new Error('human morph targets missing');
      sync();
      return asset;
    }).catch(error => {
      loading = null;
      asset = null;
      status.textContent = 'Unity人間モデルを読み込めませんでした。従来表示を使います。';
      console.error('Unity human load failed', error);
      choice = 'existing'; view = 'first'; sync();
      return null;
    });
  return loading;
}

function sync() {
  choiceButtons.forEach(button => button.classList.toggle('on', button.dataset.human === choice));
  document.body.dataset.skyHumanTrial = choice;
  document.body.dataset.skyHumanView = choice === 'unity' && asset ? view : 'first';
  if (status && asset && choice === 'unity') status.textContent = `${view === 'third' ? '三人称' : '一人称'}で表示中${motion ? '（Unityアニメーション）' : '（静止モデル）'}`;
  if (status && choice === 'existing') status.textContent = '';
}
function select(next) {
  choice = next;
  view = desiredView();
  try { sessionStorage.setItem('gunrun-human-trial', next); } catch {}
  sync();
  if (next === 'unity') loadHuman();
}
choiceButtons.forEach(button => button.addEventListener('click', () => select(button.dataset.human)));
document.getElementById('bStart')?.addEventListener('click', event => {
  if (choice === 'unity' && !asset) {
    event.preventDefault();
    event.stopImmediatePropagation();
    status.textContent = 'Unity人間モデルを読み込み中です。少し待ってから開始してください。';
  }
}, true);
// Rescue is key 3 (free-hook.js; it was V); the old V view toggle flipped the camera to first person on every Rescue press.

const pivot = new Vector3(), wanted = new Vector3(), delta = new Vector3(), probe = new Vector3(), forward = new Vector3(), right = new Vector3();
const tiltF = new Vector3(), ORBIT_AXIS = new Vector3(0, 1, 0);
const NEAR = camera.near; camera.userData.skyNear = NEAR; let cutNear = 0;   // 描き始める近さ：元の値と、壁の向こうに居る間だけ替えた値（camera-room.js）
const cutPlace = new Vector3(), beyondDir = new Vector3(), aimChest = new Vector3(), clearNear = () => { if (!cutNear) return; if (camera.near === cutNear) { camera.near = NEAR; camera.updateProjectionMatrix(); } cutNear = 0; cutWalls?.hide(); };
const cutAt = n => { clearNear(); if (n > NEAR + .05) { cutNear = camera.near = n; camera.updateProjectionMatrix(); cutPlace.copy(camera.position); cutWalls?.draw(camera, sky.near, aimChest.set(c.pos.x, c.pos.y + .95, c.pos.z)); } };   // 別の処理が置いたカメラでも、手前 n m を描かない（次のコマの始めに戻る。clear-scene.js）
{ const before = world.onBeforeRender; world.onBeforeRender = function (r, sc, cam, target) { if (cutNear && cam === camera && camera.position.distanceToSquared(cutPlace) > .36) clearNear(); before?.call(this, r, sc, cam, target); }; }   // 覗く・夜明けの場面など、別の処理がカメラを動かしたコマでは元の近さで描く
const cutWalls = window.skyCamRoom?.walls(Geom, world) || null;   // 描き始める所が家の中に入った分：家の内側を暗く描く（向こうの空・床が、行ける所に見えないように）
let thinPass = .35, thinWas = false;   // 細い物を通してよい残りの秒数・前のコマで通したか（camera-room.js）
const TILTS = [.35, .6, .85, 1.1, 1.3]; // かわしの間、後ろが詰まったときに下へ向ける角度の候補（rad）
const aimAt = new Vector3(), SHOW_LOW = .45; let showAim = 0, showNear = 1;   // 12/26 その 2：人の体の真ん中を、画面の下から約 1/4 より下へ外さない・体が隠れるときに寄る割合
let showLift = 0, showReach = -1, showCut = false; // かわしの間、詰まったカメラを下へ向けている角度（rad）と、カメラの引きの長さ（m）
// 寺の塔の登り（view: 'keep' の取っ手だけ。12/10 夜 2）：斜めに入って後ろが詰まったとき、カメラを下へ向けて上から見る角度の候補（rad）と、今の角度・引きの長さ
const KEEP_TILTS = [.2, .35, .5, .7, .9, 1.1];
let keepLift = 0, keepReach = -1;
const weaponNames = ['Sky HG','Sky SG','Sky SMG','Sky MG','Sky Unity HG','Sky Easy Shotgun','Sky Easy M4','Sky Easy Rail Gun','Sky Easy Beam Gun','Sky Easy Cluster Launcher','Sky Easy Rocket Launcher','Sky Easy M79','Sky Jump Gun','Sky SR'];
const blendedGrip = new Vector3();
let previousWeapon = -1;
function updateMotion(dt, speed) {
  if (!motion || !morphMeshes.length) return;
  const ammo = sky.Et.ammo;
  const weapon = sky.U.weapon | 0;
  const reload = sky.Et.reloadT || 0;
  if (weapon !== previousWeapon) { previousWeapon = weapon; lastAmmo = ammo; }
  if (lastAmmo !== null && ammo < lastAmmo && reload <= 0) shotTime = 0;
  lastAmmo = ammo;
  shotTime += dt;
  const grounded = !!c.onGround;
  if (grounded) {
    if (!wasGrounded && jumpTime > .16 && c.state === 'normal') landTime = LANDING_SECONDS;
    jumpTime = 0;
    landTime = Math.max(0, landTime - dt);
  } else {
    jumpTime += dt;
    landTime = 0;
  }
  wasGrounded = grounded;
  if (c.state !== 'normal' || c.doorAction) landTime = 0;
  forward.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
  right.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
  const front = c.vel.x * forward.x + c.vel.z * forward.z;
  const rolling = landingRoll.active;
  const normalGround = grounded && c.state === 'normal' && !rolling;
  const distance = motionPosition ? Math.hypot(c.pos.x - motionPosition.x, c.pos.z - motionPosition.z) : 0;
  const teleported = distance > Math.max(1.5, speed * dt * 3);
  if (!motionPosition) motionPosition = new Vector3();
  const climbed = window.skyLineMoves?.active?.id === 'wall' || window.skyWallKicks?.active?.id === 'wall' ? Math.hypot(distance, c.pos.y - motionPosition.y) * 1.15 : distance;   // 壁を斜めに駆け上がる技：登る分も歩数に数える
  motionPosition.copy(c.pos);
  if (teleported) { gaitPhase = 0; runPose = 0; bodyYawOffset = 0; turnBank = 0; lastTravelYaw = null; }
  wallFrame = c.state === 'wallrun' && parkourRunEnabled ? wallRunFrame(c.wallN, c.vel, c.yaw) : null;
  if (wallFrame) {
    if (activeClip !== 'wallrun' || teleported) wallPhase = 0;
    else wallPhase = strideAdvance(wallPhase, climbed, WALLRUN_STRIDE);
  }
  const firing = !!sky.U.gunOn && (reload > 0 || shotTime < .28 || !!combatTarget);
  // 素手（12/10）：idle・walk・横／後ろ走りの元のクリップは「銃を構えた」姿勢（Weapons_Up）なので、
  // 銃を持たない間は、どの向き・速さでも腕を振る走りの姿勢（parkourRun）にし、体は進む向きへ向ける。
  const unarmedLook = !sky.U.gunOn && unarmedPoseOn && !!motion.clips.parkourRun;
  const travelLook = !!sky.U.gunOn && !wantsAim() && !!motion.clips.parkourRun;   // 銃を下げて走る：体は進む向き
  const runTarget = parkourRunEnabled && normalGround && !firing && motion.clips.parkourRun
    ? unarmedLook ? (speed > .2 ? 1 : 0) : travelLook || front > speed * .6 ? runningBlend(speed, sky.U.walkSpeed, sky.U.sprintSpeed) : 0 : 0;
  runPose += (runTarget - runPose) * (1 - Math.exp(-dt * (firing ? 30 : 16)));
  const dashStrength = !runCapture && runTarget > 0 && motion.clips.parkourDash ? Math.max(0, Math.min(1, window.skyDash?.boost || 0)) : 0;
  if (normalGround && !teleported && speed > .2) gaitPhase = strideAdvance(gaitPhase, distance, speed < sky.U.walkSpeed + .15 ? 1.8 : (window.skyRush?.stride || RUN_STRIDE) * (1 + (DASH_STRIDE / RUN_STRIDE - 1) * dashStrength));
  if (normalGround && speed > .5) {
    const yaw = Math.atan2(c.vel.x, c.vel.z);
    const angle = yaw - (c.yaw + Math.PI);
    const turnLimit = unarmedLook || travelLook ? Math.PI : 1.05;
    const offset = Math.max(-turnLimit, Math.min(turnLimit, Math.atan2(Math.sin(angle), Math.cos(angle)))) * (travelLook ? 1 : runPose);
    const gap = offset - bodyYawOffset;
    bodyYawOffset += Math.atan2(Math.sin(gap), Math.cos(gap)) * (1 - Math.exp(-dt * 14));
    bodyYawOffset = Math.atan2(Math.sin(bodyYawOffset), Math.cos(bodyYawOffset));
    const change = lastTravelYaw === null ? 0 : Math.atan2(Math.sin(yaw - lastTravelYaw), Math.cos(yaw - lastTravelYaw));
    const most = window.skyRush?.bank || .20;   // 12/23 曲がりの内側へ体を倒す量（rush-feel.js。?rush=0 で前の 0.20）
    const bank = Math.max(-most, Math.min(most, -change / Math.max(.001, dt) * (window.skyRush?.bankGain || .075))) * runPose;
    turnBank += (bank - turnBank) * (1 - Math.exp(-dt * 12));
    lastTravelYaw = yaw;
  } else {
    bodyYawOffset *= Math.exp(-dt * 18); turnBank *= Math.exp(-dt * 18); lastTravelYaw = null;
  }
  if (wallFrame) {
    const angle = wallFrame.yaw - c.yaw - Math.PI;
    bodyYawOffset = Math.atan2(Math.sin(angle), Math.cos(angle));
    turnBank = 0; runPose = 0;
  }
  // 素手で立つ姿勢：ジャンプの最初のコマ（腕を下ろした立ち）。銃を構える idle の代わり。
  if (unarmedPoseOn && !motion.clips.unarmedIdle && motion.clips.jump && motion.grips.jump) {
    const idle = motion.clips.idle, frame = motion.clips.jump.frames[0];
    motion.clips.unarmedIdle = { frames: [frame, frame], times: [0, idle.duration], duration: idle.duration, source: 'jump frame 0 (unarmed stand)' };
    motion.grips.unarmedIdle = [motion.grips.jump[0], motion.grips.jump[0]];
  }
  const unarmedIdleOn = !sky.U.gunOn && unarmedPoseOn && !!motion.clips.unarmedIdle;
  let next = 'idle';
  const walking = speed < (sky.U.walkSpeed + sky.U.sprintSpeed) / 2;
  const poseYaw = c.yaw + combatTurn + (travelLook ? bodyYawOffset : 0);
  const poseFront = -c.vel.x * Math.sin(poseYaw) - c.vel.z * Math.cos(poseYaw);
  const poseSide = c.vel.x * Math.cos(poseYaw) - c.vel.z * Math.sin(poseYaw);
  const pace = walking ? 'walk' : 'run';
  const groundClip = speed <= .2 ? 'idle' : Math.abs(poseSide) > Math.abs(poseFront) * .8
    ? `${pace}${poseSide > 0 ? 'Right' : 'Left'}` : `${pace}${poseFront < -.1 ? 'Back' : 'Forward'}`;
  // 壁の取っ手にぶら下がる・伝う・跳び移る（ledge-hang.js）
  const hangPose = window.skyLedgeHang?.active?.() ? window.skyLedgeHang.pose() : null;
  if (rolling && motion.clips.parkourRoll) next = 'roll';
  else if (throughNow) next = 'dive';
  else if (c.state === 'swing' && c.swing?.slipAge!==undefined && motion.clips.parkourGripSlip) next = 'gripSlip';
  else if (c.swingFall && !grounded && c.state==='normal' && motion.clips.parkourGripSlip) next = 'swingFall';
  else if (c.state === 'swing' && c.swing && motion.clips.parkourSwing) next = 'swing';
  else if (c.swingFlight && !grounded && c.state === 'normal') next = 'swingFlight';
  else if (c.state === 'ladder') next = 'ladder';
  else if (c.state === 'slide') next = 'slide';
  else if (wallFrame) next = 'wallrun';
  else if (c.state === 'ledge' && c.ledge && parkourRunEnabled && motion.clips.parkourMantle) next = c.ledge.kind === 'vault' ? 'vault' : c.ledge.kind === 'catch' ? 'catch' : 'mantle';
  else if (gripPoseOn && c.state === 'normal' && hangPose) next = 'hang';
  else if (gripPoseOn && c.state === 'hook' && c.hook) next = 'hook';
  else if (gripPoseOn && c.state === 'zip' && c.zip) next = 'zip';
  else if (gripPoseOn && c.state === 'normal' && !grounded && ropeRide()) next = 'rope';
  else if (gripPoseOn && c.state === 'normal' && !grounded && window.skyWindowDive?.diving?.()) next = 'dive';
  else if (gripPoseOn && c.state === 'normal' && !grounded && hold.kind === 'blast') next = 'blast';
  else if (gripPoseOn && c.state === 'normal' && !grounded && hold.kind === 'glide') next = 'glide';
  else if (!grounded || c.state === 'ledge') next = 'jump';
  else if (landTime > 0 && parkourRunEnabled && motion.clips.parkourLand) next = 'landing';
  else if (speed > .2) next = groundClip;
  else if (reload > 0) next = 'reload';
  else if (shotTime < .24) next = 'shoot';
  // 素手の爆破ジャンプ（12/11、blast-barrels.js の knifePose）：缶の上で突き立てる間は着地の沈みの形で膝を曲げる。
  const knifeStab = window.skyBlastBarrels?.knifePose?.() || null;
  const knifeCrouch = knifeStab && knifeStab.stage !== 'raise' && motion.clips.parkourRoll ? knifeStab.crouch : -1;
  if (knifeCrouch >= 0) next = 'knifeCrouch';
  // Air trick (air-trick.js): a second jump press mid-jump spins the body only. Read after the game step,
  // so presses that a wall jump, zip line or hook already used never reach it.
  // Zombie vault (zombie-vault.js): the stomp's launch, shown as a vault over the zombie (a cartwheel when timed to its attack).
  const airJump = next === 'jump' && c.state === 'normal' && !c.swingFlight && !c.swingFall;
  // 乗り越えの技（flow-vault.js）は、宙（state 'ledge'）と、着いた後の前転の間。
  const leap = window.skyBigLeap?.pose?.() || window.skyFlowVault?.pose?.() || window.skyStrike?.pose?.() || flingPose() || null;   // 12/25 素手の一撃（strike.js、?strike=1）も同じ口
  const vault = leap || (window.skyZombieVault?.step(dt, airJump) ? window.skyZombieVault.pose() : null);
  airTrick.step(dt, airJump && !vault);
  const trick = vault ? null : airTrick.pose();
  if (vault) { next = vault.kind === 'spin' || vault.kind === 'hop' ? 'jump' : 'zvault'; if (!vault.running) { runPose = 0; bodyYawOffset = 0; turnBank = 0; } }   // running：走りながらの一撃（走りの向き・傾きは続けておき、終わったらそのまま走りへ戻る）
  else if (trick) { next = 'trick'; runPose = 0; bodyYawOffset = 0; turnBank = 0; }
  if (next === 'jump' && gripPoseOn && window.skyHookShow?.toss() && parkourRunEnabled && motion.clips.parkourJump) next = 'toss';   // 12/26 フックの離れ際（hook-show.js）
  if (next !== activeClip) {
    activeClip = next;
    // Changing speed or direction must not restart the same foot at phase zero.
    if (!(next.startsWith('walk') || next.startsWith('run'))) clipTime = 0;
    if (next === 'jump') document.body.dataset.skyHumanJumpSeen = 'true';
    if (next === 'slide') document.body.dataset.skyHumanSlideSeen = 'true';
    if (next === 'ladder') document.body.dataset.skyHumanLadderSeen = 'true';
  }
  if (next === 'mantle') {
    if (mantleLedge !== c.ledge) {
      mantleLedge = c.ledge;
      const rise = c.ledge.ty - c.ledge.sy;
      mantleKind = mantleStyle(c.ledge, rise, mantleStyleOn && !!motion.clips.parkourVault);
      const clip = mantleKind === 'hop' ? 'parkourVault' : 'parkourMantle', scale = holder?.scale.y || .77, base = model?.position.y || 0;
      mantleStart = mantleStyleOn && motion.hands[clip] ? startPhase(handHeights(motion.hands[clip], y => (y + base) * scale), rise) : 0;
    }
  } else if (next === 'catch' && climbView && motion.hands.parkourCatch) {   // 縁つかみは、縁とほぼ同じ高さから始まる。腕を伸ばしてぶら下がる形から始めると、体の絵が 2 m 下へ飛んで戻っていた → 手が腰の高さにある、押し上げる所から始める
    if (mantleLedge !== c.ledge) { mantleLedge = c.ledge; const scale = holder?.scale.y || .77, base = model?.position.y || 0; mantleKind = 'pull'; mantleStart = startPhase(handHeights(motion.hands.parkourCatch, y => (y + base) * scale), c.ledge.ty - c.ledge.sy, .6); }
  } else { mantleLedge = null; mantleKind = 'pull'; mantleStart = 0; }
  const special = next === 'mantle' && mantleKind === 'hop' ? 'parkourVault' : next === 'wallrun' ? (wallFrame.side < 0 ? 'parkourWallLeft' : 'parkourWallRight')
    : { roll: 'parkourRoll', knifeCrouch: 'parkourRoll', landing: 'parkourLand', vault: 'parkourVault', mantle: 'parkourMantle', catch: 'parkourCatch', hang: 'parkourCatch', jump: 'parkourJump', hook: window.skyHookShow && motion.clips.parkourSwing ? 'parkourSwing' : 'parkourJump', toss: 'parkourJump', zip: 'parkourJump', glide: 'parkourJump', rope: 'parkourSwing', dive: 'parkourSwing', blast: 'parkourSwing', swing: 'parkourSwing', gripSlip:'parkourGripSlip',swingFall:'parkourGripSlip',swingFlight: 'parkourSwingFlight' }[next];
  const flipping = next === 'swingFlight' && c.swingFlight.perfect && c.swingFlight.flipDuration > 0;
  // 自動のかわしの技（決めポーズの層がある端末）は技ごとのクリップ（human-dodge.js の DODGE_MOVES）。無ければ今までの乗り越えの姿勢。
  const moveClip = next === 'zvault' && vault?.moveClip && motion.clips[vault.moveClip] ? vault.moveClip : null;
  // 12/06 夜：STEP 3 で `moveClip || ... || flipping || next === 'trick' ? 'parkourRoll' : ...` と書き、三項の条件が全体に
  // かかって、技の決めポーズ・ゾンビ越えがどれも前転（parkourRoll）になっていた。括弧で元の優先順に戻す。
  let selected = moveClip || (next === 'zvault' ? (motion.clips.parkourVault ? 'parkourVault' : 'jump')
    : (flipping || next === 'trick') ? 'parkourRoll'
    : (next === 'roll' || next === 'knifeCrouch' || next === 'swing' || next==='gripSlip'||next==='swingFall'||next === 'swingFlight' || parkourRunEnabled) && motion.clips[special] ? special : next);
  if (next === 'dive' && throughNow?.clip === 'tuck' && motion.clips.parkourRoll) selected = 'parkourRoll';
  if (selected === 'idle' && unarmedIdleOn) selected = 'unarmedIdle';
  if ((next === 'hook' || next === 'zip' || next === 'glide' || next === 'rope' || next === 'dive' || next === 'blast' || next === 'hang' || next === 'toss') && !motion.clips[selected]) selected = 'jump';
  const ledgeAction = next === 'swing' || next==='gripSlip'||next === 'vault' || next === 'mantle' || next === 'catch';
  if (next === 'hook' || next === 'zip' || next === 'glide' || next === 'rope' || next === 'dive' || next === 'blast' || next === 'hang' || next === 'toss') { runPose = 0; bodyYawOffset = 0; turnBank = 0; }
  if (rolling) { runPose = 0; bodyYawOffset = 0; turnBank = 0; landTime = 0; }
  // A supported grip has its own contact frame. Ground-turn banking would
  // rotate the two wrists away from a level bar even with a correct midpoint.
  if (ledgeAction) { runPose = 0; bodyYawOffset = 0; turnBank = 0; }
  const info = motion.clips[selected];
  if (!info) return;
  // (12/06 夜：この行が下の else if の並びの途中にあり、値が変わったコマだけ綱・よじ登りなどの clipTime が飛ばされていた)
  if (document.body.dataset.skyHumanDodgeClip !== (moveClip || '')) document.body.dataset.skyHumanDodgeClip = moveClip || '';
  if (next === 'roll') clipTime = info.duration * rollTuck(landingRoll.phase);
  else if (next === 'landing') clipTime = LANDING_SECONDS - landTime;
  else if (next === 'knifeCrouch') clipTime = info.duration * KNIFE_SQUAT * knifeCrouch;
  else if (next === 'swing') { const G = c.swing.bar?.giant && !c.swing.spun ? c.swing.angle : 0, k = Math.max(0, Math.min(1, (c.swing.angle + 1.15) / 2.3)); clipTime = info.duration * (G > 1.15 ? 1 - visualSmooth(1.15, 1.9, G) : k); }   // 大車輪：頭の上を通る間は体をまっすぐ伸ばす
  else if (next==='gripSlip'||next==='swingFall')clipTime=info.duration*Math.min(1,(c.swing?.slipAge??c.swingFall?.age??0)/GRIP_SLIP_SECONDS);
  else if (next === 'trick') clipTime = info.duration * trick.tuck;
  else if (next === 'zvault') clipTime = info.duration * (moveClip ? vault.movePhase : vault.clip);
  else if (next === 'swingFlight') clipTime = info.duration * (flipping ? flipPose(c.swingFlight.age, c.swingFlight.flipDuration).tuck : Math.min(1,c.swingFlight.age/.42));
  else if (next === 'mantle' || next === 'catch' && climbView) clipTime = info.duration * clipPhase(c.ledge.t, mantleStart);
  else if (next === 'vault' || next === 'catch') clipTime = info.duration * Math.max(0, Math.min(1, c.ledge.t));
  // ぶら下がり：つかみの最初のコマ（腕を上げて脚はまっすぐ）。足が壁に着くと膝を引き寄せ（踏ん張り）、
  // 壁へ倒し続けると引き上げの入り（登る前の溜め）へ。跳び移りの間は脚をたたみ、着く前に伸ばす。
  else if (next === 'hang') clipTime = info.duration * hangClipPhase(hangPose);
  else if (next === 'reload') {
    const total = Math.max(.1, sky.wpc().rl || 1.5);
    clipTime = info.duration * Math.max(0, Math.min(1, 1 - reload / total));
  } else if (next === 'shoot') clipTime = info.duration * (.40 + .48 * Math.min(1, shotTime / .24));
  // Pulled by the hook: legs trailing, one knee bent. Under the trolley: knees drawn up.
  else if (next === 'hook') clipTime = info.duration * (selected === 'parkourSwing' ? window.skyHookShow.legs(window.skyHookShow.state.u) : selected === 'parkourJump' ? .66 : .5);
  else if (next === 'toss') { const t = window.skyHookShow.toss().t; clipTime = info.duration * (.42 + (jumpPhase(c.vel.y, sky.U.jumpVel, 0) - .42) * t * t); }   // 膝をたたんだ所から、ふつうの跳びの形へ
  else if (next === 'zip') clipTime = info.duration * (selected === 'parkourJump' ? .43 : .45);
  // In the harness: seated, knees drawn up (the jump clip's tucked frame, as under the trolley).
  else if (next === 'glide') clipTime = info.duration * (selected === 'parkourJump' ? .43 : .45);
  // The bar-swing clip: legs gather at the bottom and drive out ahead on the way up.
  else if (next === 'blast') clipTime = selected === 'parkourSwing' ? info.duration * .88 : info.duration * .3;
  else if (next === 'dive') clipTime = selected === 'parkourRoll' ? info.duration * Math.max(0, Math.min(1, throughNow?.tuck ?? .6)) : selected === 'parkourSwing' ? 0 : info.duration * .3;
  else if (next === 'rope') clipTime = info.duration * (selected === 'parkourSwing' ? Math.max(0, Math.min(1, (hold.swing + 1.15) / 2.3)) : .45);
  else if (next === 'jump') {
    if (selected === 'parkourJump') clipTime = info.duration * jumpPhase(c.vel.y, sky.U.jumpVel, grounded ? landTime : 0);
    else {
    // The Unity clip is 1.7s, while a normal game jump lasts about 0.7s.
    // Reach the airborne poses before landing and show its final frames on touchdown.
    const flight = Math.max(.45, Math.min(1.4, 2 * sky.U.jumpVel / sky.U.gravity));
    const riseAndFall = Math.min(.86, jumpTime / flight * .86);
    const descent = c.vel.y < 0 ? .43 + .43 * Math.min(1, -c.vel.y / Math.max(1, sky.U.jumpVel)) : 0;
    clipTime = info.duration * (grounded ? .86 + .14 * (1 - landTime / .14) : Math.max(riseAndFall, descent));
    }
  } else if (next === 'wallrun') clipTime = wallPhase * info.duration;
  else if (next === 'slide') clipTime = Math.min(info.duration * .99, (c.slideT || 0) * info.duration / 1.2);
  else if (next === 'ladder') clipTime += c.vel.y * dt * info.duration / 1.5;
  else if (next.startsWith('walk') || next.startsWith('run')) clipTime = gaitPhase * info.duration;
  else {
    const baseSpeed = next.startsWith('walk') ? sky.U.walkSpeed : next.startsWith('run') ? sky.U.sprintSpeed : 1;
    clipTime += dt * (next === 'idle' ? 1 : Math.max(.6, Math.min(1.5, speed / baseSpeed)));
  }
  const looping = next === 'ladder' || next === 'idle' || next.startsWith('walk') || next.startsWith('run');
  const time = looping ? ((clipTime % info.duration) + info.duration) % info.duration : Math.min(info.duration, clipTime);
  replayClip = selected; replayPhase = info.duration > 0 ? Math.max(0, Math.min(1, time / info.duration)) : 0;
  let hi = info.times.findIndex(t => t >= time);
  if (hi < 0) hi = info.times.length - 1;
  const lo = Math.max(0, hi - 1);
  const span = info.times[hi] - info.times[lo];
  const fraction = span > .0001 ? (time - info.times[lo]) / span : 0;
  const joined = window.skyFlowSmooth, soft = joined && moveClip && leap && /^(line|fling|ascent)$/.test(leap.kind);   // 決まった技：姿勢の並びの角を丸めて読む
  const targets = soft ? joined.soften(info, time, clipRate(moveClip, time, dt) * joined.R.window) : { [info.frames[lo]]: 1 - fraction };
  if (!soft) targets[info.frames[hi]] = (targets[info.frames[hi]] || 0) + fraction;
  // 12/28 滑っている間の動き（fling-show.js の ride）：1 周ぶんの細かいコマを、なめらかな曲線（周期のある 3 次）でつないで、滑りの形に重ねる
  const rideOn = moveClip && leap?.ride, rideClip = rideOn ? motion.clips[rideOn.clip] : null; let rideGrip = null;
  if (rideClip) {
    const F = rideClip.frames, n = F.length, at = rideOn.u * n, i = Math.floor(at), t = at - i, t2 = t * t, t3 = t2 * t, k = rideOn.k, G = motion.grips[rideOn.clip]; rideGrip = [0, 0, 0];
    for (const name of Object.keys(targets)) targets[name] *= 1 - k;
    [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2].forEach((w, j) => { const q = (i + j - 1 + n) % n; targets[F[q]] = (targets[F[q]] || 0) + w * k; for (let a = 0; a < 3; a++) rideGrip[a] += G[q][a] * w; });
  }
  const gripFatigue=next==='swing'&&motion.clips.parkourGripSlip?Math.min(.72,(c.swing.fatigue||0)*.72):0;
  if(gripFatigue){for(const name of Object.keys(targets))targets[name]*=1-gripFatigue;targets[motion.clips.parkourGripSlip.frames[0]]=gripFatigue;}
  const recovery = next === 'landing' ? visualSmooth(.25, 1, 1 - landTime / LANDING_SECONDS) : 1;
  let recoveryGrip = null;
  if (next === 'landing') {
    const landClip = groundClip === 'idle' && unarmedIdleOn ? 'unarmedIdle' : groundClip;
    const ground = motion.clips[landClip], sample = sampleClip(ground, groundClip === 'idle' ? 0 : gaitPhase);
    for (const name of Object.keys(targets)) targets[name] *= 1 - recovery;
    for (const [i, w] of [[sample.lo, 1 - sample.fraction], [sample.hi, sample.fraction]]) {
      const name = ground.frames[i]; targets[name] = (targets[name] || 0) + w * recovery;
    }
    const a = motion.grips[landClip][sample.lo], b = motion.grips[landClip][sample.hi];
    recoveryGrip = a.map((v, k) => v + (b[k] - v) * sample.fraction);
  }
  const runWeight = vault?.running ? 0 : runPose * recovery;
  const runSamples = [];
  if (runWeight > .0001 && motion.clips.parkourRun) {
    for (const name of Object.keys(targets)) targets[name] *= 1 - runWeight;
    for (const [name, weight] of [['parkourRun', 1 - dashStrength], ['parkourDash', dashStrength]]) {
      if (weight <= 0) continue;
      const run = motion.clips[name], sample = sampleClip(run, gaitPhase);
      runSamples.push({ name, weight, ...sample });
      for (const [index, fraction] of [[sample.lo, 1 - sample.fraction], [sample.hi, sample.fraction]]) {
        const frame = run.frames[index]; targets[frame] = (targets[frame] || 0) + fraction * weight * runWeight;
      }
    }
  }
  // Bite/shove: cross-fade into the grab -> shove -> stagger poses while a zombie has hold of the player.
  const bitePose = window.skyBite?.poseTargets?.();
  if (bitePose) {
    for (const name of Object.keys(targets)) targets[name] *= 1 - bitePose.weight;
    for (const [name, value] of Object.entries(bitePose.targets)) targets[name] = (targets[name] || 0) + value * bitePose.weight;
  }
  const snap = landingRoll.takeSnap();
  // The clip is already interpolated. Filtering a planted foot again delays
  // it behind the player's travel and makes the sole slide across the floor.
  const plantedRun = dashStrength > .001 && runWeight > .99 && !(leapOut > .02);
  const ease = 1 - Math.exp(-dt * (bitePose ? 40 : leap ? leap.quick ?? 30 : leapOut > .02 ? 18 - 9 * leapOut : 18));
  capturedHold = runCapture && runWeight > .99 && !bitePose && !leap && !(leapOut > .02) ? Math.min(1, capturedHold + dt / .16) : 0;   // 記録した走り：走りになってから 0.16 秒で遅れを消す（1 コマで消すと、足が 30 cm 跳んだ）
  const smooth = ledgeAction || rolling || snap || plantedRun ? 1 : ease + (1 - ease) * capturedHold;
  const tied = joined?.blend(dt, next, leap, targets, shownWeights), pose = tied || targets, rate = tied ? 1 : smooth;
  for (const mesh of morphMeshes) {
    const weights = mesh.morphTargetInfluences, names = mesh.morphTargetDictionary;
    // Morph names are fixed for a loaded geometry. Avoid rebuilding hundreds
    // of entry arrays on every animation update; refresh after a rig change.
    let binding = morphBindings.get(mesh);
    if (!binding || binding.dictionary !== names || binding.length !== weights.length) {
      binding = { dictionary: names, length: weights.length, entries: Object.entries(names) };
      morphBindings.set(mesh, binding); morphBindingBuilds++;
    }
    for (let i = 0; i < binding.entries.length; i++) {
      const entry = binding.entries[i], index = entry[1];
      weights[index] += ((pose[entry[0]] || 0) - weights[index]) * rate;
    }
  }
  const a = motion.grips[selected][lo], b = motion.grips[selected][hi];
  blendedGrip.set(a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction, a[2] + (b[2] - a[2]) * fraction);
  if (rideGrip) blendedGrip.lerp(hipOffset.set(...rideGrip), rideOn.k);
  if(gripFatigue)blendedGrip.lerp(hipOffset.set(...motion.grips.parkourGripSlip[0]),gripFatigue);
  if (recoveryGrip) blendedGrip.lerp(hipOffset.set(...recoveryGrip), recovery);
  if (next === 'hook' && selected === 'parkourSwing' && motion.clips.parkourJump) {   // 脚は鉄棒の層を借りるが、銃の手は頭の上ではなく体の前（前と同じ跳びの形の所）に置く
    const s = sampleClip(motion.clips.parkourJump, .66), g = motion.grips.parkourJump; blendedGrip.set(...g[s.lo]).lerp(hipOffset.set(...g[s.hi]), s.fraction); blendedGrip.x += .15; blendedGrip.z -= .13;   // 胸が綱の方へ回る分、銃を体へ寄せる（寄せないと右手が最大 10 cm 届かない）
  }
  let wantedPitch = next === 'wallrun' ? -.65 : 0;
  if (runSamples.length) {
    const carry = [0, 0, 0];
    for (const { name, weight, lo, hi, fraction } of runSamples) {
      const grips = motion.grips[name], pitches = motion.gripPitches[name];
      for (let k = 0; k < 3; k++) carry[k] += (grips[lo][k] + (grips[hi][k] - grips[lo][k]) * fraction) * weight;
      wantedPitch += (pitches[lo] + (pitches[hi] - pitches[lo]) * fraction) * weight * runWeight;
    }
    blendedGrip.x += (carry[0] - blendedGrip.x) * runWeight;
    blendedGrip.y += (carry[1] - blendedGrip.y) * runWeight;
    blendedGrip.z += (carry[2] - blendedGrip.z) * runWeight;
  }
  // 12/29 登り終わってすぐは、銃を持つ手の点も体の絵と同じ速さで移す（先に動かすと、銃だけが手から 0.3 m ほど離れて浮いて見えた）
  const carry = tied ? joined.carry : null;
  if (carry !== null) {
    if (carry === 1) { gripLeftover.copy(gripPoint).sub(blendedGrip); pitchLeftover = gripPitch - wantedPitch; }
    gripPoint.copy(blendedGrip).addScaledVector(gripLeftover, carry); gripPitch = wantedPitch + pitchLeftover * carry;
  } else {
    gripPoint.lerp(blendedGrip, smooth);
    gripPitch += (wantedPitch - gripPitch) * smooth;
  }
  contactFrame = null;
  if (next === 'swing'||next==='gripSlip') {
    const handA = motion.hands[selected][lo], handB = motion.hands[selected][hi];
    const left=handA.left.map((v,k)=>v+(handB.left[k]-v)*fraction);
    const middle = [0,1,2].map(k => ((handA.left[k]+handA.right[k])*(1-fraction)+(handB.left[k]+handB.right[k])*fraction)/2);
    if(gripFatigue)for(let k=0;k<3;k++){const tired=motion.hands.parkourGripSlip[0];middle[k]+=(.5*(tired.left[k]+tired.right[k])-middle[k])*gripFatigue;}
    const oneHand=next==='gripSlip'?visualSmooth(.04,.28,clipTime/info.duration):0;
    for(let k=0;k<3;k++)middle[k]+=(left[k]-middle[k])*oneHand;
    const span=.32*(holder?.scale.y||.77)*oneHand;
    contactFrame = { middle, anchor: {x:c.swing.pivot[0]+c.swing.direction[1]*span,y:c.swing.pivot[1],z:c.swing.pivot[2]-c.swing.direction[0]*span}, weight:1 };
  } else if (ledgeAction) {
    if (trackedLedge !== c.ledge) { trackedLedge = c.ledge; handAnchor = ledgeAnchor(c.ledge, sky.jn); }
    const handA = motion.hands[selected][lo], handB = motion.hands[selected][hi];
    const middle = [0, 1, 2].map(k => ((handA.left[k] + handA.right[k]) * (1 - fraction) + (handB.left[k] + handB.right[k]) * fraction) / 2);
    const phase = Math.max(0, Math.min(1, c.ledge.t)), release = Math.max(0, Math.min(1, (phase - .72) / .22));
    contactFrame = { middle, anchor: handAnchor, weight: 1 - release * release * (3 - 2 * release) };
  } else {
    trackedLedge = null; handAnchor = null;
    // 自動のかわしの接触（12/06 夜、auto-dodge.js の contact）：倒立越えは両手を相手の肩へ、壁キックは右足を壁へ、
    // 足がかりは右足を頭へ。体ごと（最大 0.6 m）ずらして手足を着ける。決めポーズの層がある端末だけ（moveClip）。
    const touch = moveClip && !leap ? window.skyAutoDodge?.contact?.(vault.just, vault.movePhase, vault.style) : null;
    const feet = touch && touch.limb !== 'hands' ? motion.dodgeFeet?.[selected] : null;
    if (touch && touch.limb === 'hands') {
      const handA = motion.hands[selected][lo], handB = motion.hands[selected][hi];
      const middle = [0, 1, 2].map(k => ((handA.left[k] + handA.right[k]) * (1 - fraction) + (handB.left[k] + handB.right[k]) * fraction) / 2);
      contactFrame = { middle, anchor: touch.anchor, weight: touch.weight, cap: .6 };
    } else if (feet && feet[lo] && feet[hi]) {
      const middle = [0, 1, 2].map(k => feet[lo].right[k] * (1 - fraction) + feet[hi].right[k] * fraction);
      contactFrame = { middle, anchor: touch.anchor || null, plane: touch.plane || null, weight: touch.weight, cap: .6 };
    }
  }
  document.body.dataset.skyHumanClip = next;
  setData('skyHumanMantleStyle', next === 'mantle' ? mantleKind : '');
  setData('skyHumanMantleStart', next === 'mantle' ? mantleStart.toFixed(3) : '');
  document.body.dataset.skyHumanAction = selected;
  if (selected === 'parkourJump') document.body.dataset.skyHumanJumpPhase = (clipTime / info.duration).toFixed(3);
  document.body.dataset.skyHumanRunBlend = runPose.toFixed(3);
  document.body.dataset.skyHumanRunClip = runSamples.length ? dashStrength > .001 ? 'parkourDash' : 'parkourRun' : 'existing';
  document.body.dataset.skyHumanDashBlend = (runSamples.length ? runWeight * dashStrength : 0).toFixed(3);
  document.body.dataset.skyHumanGaitPhase = gaitPhase.toFixed(3);
  document.body.dataset.skyHumanWallSide = wallFrame ? String(wallFrame.side) : '';
  document.body.dataset.skyHumanWallPhase = wallPhase.toFixed(3);
  document.body.dataset.skyHumanRollPhase = rolling ? landingRoll.phase.toFixed(3) : '';
  document.body.dataset.skyHumanLandingPhase = next === 'landing' ? (1 - landTime / LANDING_SECONDS).toFixed(3) : '';
}
const aimPoint = new Vector3(), aimOrigin = new Vector3(), aimDirection = new Vector3(), aimHand = new Vector3(), aimSupport = new Vector3(), aimPalm = new Vector3();
const bore = new Vector3(), gunMuzzle = new Vector3(), actualDirection = new Vector3();
const doorTarget = new Vector3(), doorLean = new Vector3();
// 素手の爆破ジャンプのナイフ（12/11）：一人称の手のナイフと同じモデル（assets/knife-meshy-low.glb）を、三人称の右手に持たせる。
// モデルは長さ 1.9（−X が刃先・+X が柄）。原点＝握りで、刃が −Y を向くように置き、握りの向きは刃の向きで決める。
let blastKnife = null, blastKnifeLoading = false;
const knifeDir = new Vector3(), knifeDown = new Vector3(0, -1, 0), knifePalm = new Vector3(), knifeReach = new Vector3();
const KNIFE_SQUAT = +(viewQuery?.get?.('knifeSquat') ?? '') || .6;   // how far into the roll's tuck frame the stab crouches
const KNIFE_DROP = +(viewQuery?.get?.('knifeDrop') ?? '') || .55;   // metres per full tuck
const KNIFE_ARM = Math.hypot(.15, .39, .03) + Math.hypot(.095, .358, .041);   // shoulder→elbow + elbow→hand of human-aim.js (model units)
function blastKnifeModel() {
  if (blastKnife || blastKnifeLoading) return blastKnife;
  blastKnifeLoading = true;
  loader.load('./assets/knife-meshy-low.glb', gltf => {
    const pivot = new Group(), root = gltf.scene;
    pivot.name = 'Blast knife (third person)';
    root.scale.setScalar(.19);                 // 1.9 -> 0.36 m (a little large, to read at chase distance)
    root.rotation.z = Math.PI / 2;             // blade (-X) -> -Y
    root.position.y = -.12;                    // the grip (+0.6 on X) to the pivot
    root.traverse(child => { if (child.isMesh) { child.castShadow = false; child.frustumCulled = false; } });
    pivot.add(root); pivot.visible = false; world.add(pivot);
    blastKnife = pivot;
  }, undefined, () => {});
  return null;
}
function updateKnifePose() {
  const pose = window.skyBlastBarrels?.knifePose?.();
  if (!pose || !aimRig || !holder || !model) return false;
  holder.updateMatrixWorld(true);
  doorTarget.set(pose.hand[0], pose.hand[1], pose.hand[2]);
  model.worldToLocal(doorTarget);
  // The chest turns toward the hand only part way (a full turn folds the body over the lid), and the hand stops at
  // arm's length; the knife is drawn at the hand the arm actually reaches, so it never floats away from the fist.
  aimRig.prepare(doorTarget.toArray(), pose.weight * (.9 - .25 * pose.crouch), pose.weight * pose.lean);
  const roots = aimRig.shoulders();
  knifeReach.set(roots[0][0], roots[0][1], roots[0][2]);
  const span = doorTarget.distanceTo(knifeReach), reach = KNIFE_ARM * .97;
  if (span > reach) doorTarget.sub(knifeReach).multiplyScalar(reach / span).add(knifeReach);
  const left = [roots[1][0] + .04, roots[1][1] - .5, roots[1][2] + .16 + .25 * pose.crouch];
  knifeDir.set(pose.blade[0], pose.blade[1], pose.blade[2]).normalize();
  knifePalm.copy(knifeDir).transformDirection(aimInverse.copy(model.matrixWorld).invert());
  const error = aimRig.apply([doorTarget.toArray(), left], knifePalm.toArray(), pose.weight);
  const knife = blastKnifeModel();
  if (knife) {
    knife.visible = pose.weight > .3;
    knife.position.copy(doorTarget); model.localToWorld(knife.position);
    knife.quaternion.setFromUnitVectors(knifeDown, knifeDir);
  }
  setData('skyHumanAction', 'blastKnife');
  setData('skyHumanBlastKnife', pose.stage);
  document.body.dataset.skyHumanKnifeReachError = ((error || 0) * holder.scale.x).toFixed(4);
  return true;
}
// The two swing ropes (rope-swing.js, rope-stations.js) keep the player in the normal airborne state; ask them.
// Ask the return ropes first: skyRopeSwing.active() also reports them (rope-stations.js wraps it) but has no direction,
// so a north-south rope used to pose the body east-west.
function ropeRide() {
  const hoist = window.skyClearScene?.hang?.(); if (hoist) return hoist; // the clear scene: hanging from the helicopter's rope
  const b = window.skyRopeStations?.active?.() ? window.skyRopeStations.current?.() : null; if (b) return { th: b.th, w: b.w, ex: b.e?.x ?? 1, ez: b.e?.z ?? 0 };
  const a = window.skyRopeSwing?.active?.() ? window.skyRopeSwing.state?.() : null; return a ? { th: a.th, w: a.w, ex: 1, ez: 0 } : null;
}
// Where the rope / the trolley is this frame, and how the body should turn, lean and hang for it.
function updateGripFrame(dt, third) {
  let kind = null; hold.roll = 0;
  if (gripPoseOn && third && sky.modeRef() === 'play') {
    const hp = c.state === 'normal' && window.skyLedgeHang?.active?.() ? window.skyLedgeHang.pose() : null;
    if (throughNow) {
      kind = 'dive'; hold.yaw = throughNow.yaw; hold.pitch = throughNow.pitch; hold.drop = throughNow.drop || 0;
    } else if (hp) {
      // 壁の取っ手（ledge-hang.js）：壁を向き、両手を取っ手の上へ。伝う間は進む側の手が先に出て、もう一方が追う。
      kind = 'hang'; hold.yaw = hp.yaw; hold.drop = 0; hold.hang = hp;
      const settle = reducedMotion ? 0 : .16 * Math.exp(-(hp.age || 0) * 3.2) * Math.sin((hp.age || 0) * 7.5);   // つかんだ直後の振れ
      hold.pitch = hp.kind === 'hop' ? .06 : .05 * (hp.brace || 0) + .10 * Math.min(1, (hp.climb || 0) / .3) + settle;
      hold.target.set(hp.hand.x - hp.n.x * .05, hp.hand.y + .03, hp.hand.z - hp.n.z * .05);
    } else if (c.state === 'hook' && c.hook) {
      kind = 'hook'; hold.target.set(c.hook[0], c.hook[1], c.hook[2]);
      const dx = c.hook[0] - c.pos.x, dy = c.hook[1] - (c.pos.y + 1.3), dz = c.hook[2] - c.pos.z, flat = Math.hypot(dx, dz);
      if (flat > .3) hold.yaw = Math.atan2(dx, dz);
      hold.pitch = Math.max(0, Math.min(1.1, .72 * (Math.PI / 2 - Math.atan2(dy, flat)))); hold.drop = 0;
      const swing = window.skyHookShow?.body(Math.PI / 2 - Math.atan2(dy, flat));   // 12/26 弧に合わせて体を振る（hook-show.js、?hookShow=0 で前の 1 つの形）
      if (swing) { hold.pitch = swing.pitch; hold.roll = swing.roll; if (flat > .3) hold.yaw += swing.turn; }
    } else if (activeClip === 'toss' && window.skyHookShow?.toss()) {
      kind = 'toss'; hold.pitch = window.skyHookShow.toss().pitch; hold.drop = 0; if (Math.hypot(c.vel.x, c.vel.z) > 1) hold.yaw = Math.atan2(c.vel.x, c.vel.z);
    } else if (c.state === 'normal' && ropeRide()) {
      // Hanging from a swing rope: the hands are 1.9 m above the feet (HANDS in rope-swing.js); the body follows the rope's angle.
      kind = 'rope'; const ride = ropeRide();
      if (hold.last !== 'rope' || hold.age === 0) hold.sign = ride.w >= 0 ? 1 : -1;      // faces the way it grabbed on
      hold.yaw = Math.atan2(ride.ex * hold.sign, ride.ez * hold.sign); hold.swing = ride.th * hold.sign;
      hold.pitch = Math.max(-1.2, Math.min(1.2, -hold.swing)); hold.drop = .06;
      hold.target.set(c.pos.x, c.pos.y + 1.9, c.pos.z);
    } else if (c.state === 'ladder' && c.ladder) {
      // Each hand keeps its rung while the body climbs past it, then reaches for the next one (0.7 m apart, the two
      // hands half a step out of phase). The ladder clip (a walk) still moves the legs.
      kind = 'ladder'; const L = c.ladder; hold.yaw = Math.atan2(-L.nx, -L.nz); hold.pitch = 0; hold.drop = 0;
      hold.target.set(c.pos.x - L.nx * .34, c.pos.y, c.pos.z - L.nz * .34);     // the ladder's plane, at the feet's height
      const snap = (offset) => Math.ceil((c.pos.y + 1.22 - offset) / .7) * .7 + offset, ease = 1 - Math.exp(-dt * 20);
      const wantL = snap(0), wantR = snap(.35);
      rungs.left = rungs.left === null ? wantL : rungs.left + (wantL - rungs.left) * ease; rungs.right = rungs.right === null ? wantR : rungs.right + (wantR - rungs.right) * ease;
    } else if (c.state === 'normal' && !c.onGround && (window.skyBlastBarrels?.flightAge?.() ?? -1) >= 0 && window.skyBlastBarrels.flightAge() < .55) {
      // Thrown by a barrel: arms flung up, legs kicked out ahead, body arched back; then the ordinary jump takes over.
      kind = 'blast'; if (Math.hypot(c.vel.x, c.vel.z) > 1) hold.yaw = Math.atan2(c.vel.x, c.vel.z); hold.pitch = -.42; hold.drop = 0;
    } else if (c.state === 'normal' && !c.onGround && window.skyWindowDive?.diving?.()) {
      // Head first through the window: arms out ahead, legs trailing (the bar-swing clip's stretched frame, laid forward).
      kind = 'dive'; if (Math.hypot(c.vel.x, c.vel.z) > 1) hold.yaw = Math.atan2(c.vel.x, c.vel.z); hold.pitch = 1.0; hold.drop = 0;
    } else if (c.state === 'normal' && !c.onGround && window.skyParaglider?.grips?.(c)) {
      // Under the paraglider: facing the way it flies, leaning back in the harness; the hands go to the risers.
      kind = 'glide'; const g = window.skyParaglider.grips(c);
      hold.yaw = g.heading + Math.PI; hold.pitch = -.2; hold.drop = 0;
      hold.target.set((g.left.x + g.right.x) / 2, g.left.y, (g.left.z + g.right.z) / 2);
      hold.gripL = g.left; hold.gripR = g.right;
    } else if (c.state === 'zip' && c.zip) {
      kind = 'zip'; const a = c.zip.a, b = c.zip.b, way = c.zipDir || 1, dx = (b[0] - a[0]) * way, dz = (b[2] - a[2]) * way;
      hold.yaw = Math.atan2(dx, dz); hold.drop = .30;
      // The body swings back as the trolley takes the weight, then settles.
      hold.pitch = -.16 - (reducedMotion ? 0 : .30 * Math.exp(-hold.age * 1.9) * Math.cos(hold.age * 5.2));
      hold.target.set(c.pos.x, c.pos.y + 1.64, c.pos.z);
    }
  }
  hold.age = kind && kind === hold.last ? hold.age + dt : 0;
  hold.kind = kind; if (kind) hold.last = kind; if (kind !== 'hang') hold.hang = null;
  hold.blend += ((kind ? 1 : 0) - hold.blend) * (1 - Math.exp(-dt * (kind ? 16 : 11)));
  if (!kind && hold.blend < .002) { hold.blend = 0; hold.last = null; }
  if (!kind) hold.handValid = false;
  if (kind !== 'ladder') rungs.left = rungs.right = null;
}
// ぶら下がりの姿勢の進み（つかみのクリップの 0〜0.3）。
function hangClipPhase(p) {
  if (!p) return 0;
  if (p.kind === 'hop') return .16 * Math.sin(Math.PI * Math.min(1, p.phase || 0));
  return Math.max(.09 * (p.brace || 0), .24 * Math.min(1, (p.climb || 0) / .3));
}
// 取っ手の上の両手（世界の点 → 体の中の点）。肩幅 0.44 m。伝う間は、進む側の手が一歩先へ伸び（上へ少し浮かせて）、
// もう一方が寄ってくる（gait 1 で 1 歩 0.55 m）。跳び移りの間は、両手を行き先の取っ手へ伸ばす。
const hangL = new Vector3(), hangR = new Vector3();
function hangHands(p, inverse) {
  const tx = p.t ? p.t.x : -p.n.z, tz = p.t ? p.t.z : p.n.x, w = .22;
  let ahead = 0, behind = 0, liftA = 0, liftB = 0;
  if (p.kind !== 'hop' && p.moving) {
    const k = (p.gait || 0) % 1;
    // 前半：先の手が伸びる（浮く）／後半：後ろの手が寄る（浮く）
    if (k < .5) { ahead = .16 * Math.sin(Math.PI * k * 2); liftA = .07 * Math.sin(Math.PI * k * 2); }
    else { behind = .14 * Math.sin(Math.PI * (k - .5) * 2); liftB = .07 * Math.sin(Math.PI * (k - .5) * 2); }
  }
  const m = p.moving || 1, hx = hold.target.x, hy = hold.target.y, hz = hold.target.z;
  const lead = w + ahead, trail = w - behind;   // 進む側（m の向き）と反対側
  hangL.set(hx + tx * m * lead, hy + liftA, hz + tz * m * lead);
  hangR.set(hx - tx * m * trail, hy + liftB, hz - tz * m * trail);
  hangL.applyMatrix4(inverse); hangR.applyMatrix4(inverse);
  // 体の中では +X が左。左右を取り違えない
  if (hangL.x >= hangR.x) { gripLeft.copy(hangL); gripRight.copy(hangR); } else { gripLeft.copy(hangR); gripRight.copy(hangL); }
}
// Hand goals in the model's own space (after the chest has turned): gripLeft, gripRight.
function gripTargets(inverse) {
  const roots = aimRig.shoulders();
  gripLocal.copy(hold.target).applyMatrix4(inverse);
  if (hold.kind === 'hook') {
    gripRoot.set(...roots[1]); gripDir.copy(gripLocal).sub(gripRoot).normalize();
    const whip = window.skyHookShow ? window.skyHookShow.whip() : 1;   // 12/26 投げる：左腕を後ろ上へ引いた所から、綱の向きへ振り出す
    if (whip < 1) gripDir.lerp(gripThrow.set(.35, .62, -.70), 1 - whip).normalize();
    gripLeft.copy(gripRoot).addScaledVector(gripDir, .74);                   // left arm almost straight along the rope
    gripRight.copy(gripLeft).addScaledVector(gripDir, -.2);                   // right hand below it on the same rope
    gripTug.copy(gripDir);
    if (whip < 1) gripRight.lerp(gripThrow.set(roots[0][0] - .12, roots[0][1] - .38, roots[0][2] + .46), 1 - whip);   // 投げる間は、右手を前へ出して釣り合う
  } else if (hold.kind === 'toss') {   // 12/26 離れ際：左手は支点の方から、腰の後ろまで綱を引き下ろす。右手は跳びの形のまま
    const pull = window.skyHookShow.toss(); gripRoot.set(...roots[1]);
    gripDir.copy(gripTug).lerp(gripThrow.set(.42, -.80, -.38), pull.pull).normalize(); gripLeft.copy(gripRoot).addScaledVector(gripDir, .74); gripRight.copy(gripPoint);
  } else if (hold.kind === 'ladder') {
    // Rails 0.17 m either side of the ladder's centre line (the model's own X is its left).
    gripLeft.copy(gripLocal); gripLeft.x += .2; gripRight.copy(gripLocal); gripRight.x -= .2;
    const scale = holder.scale.y || .77; gripLeft.y += (rungs.left - c.pos.y) / scale; gripRight.y += (rungs.right - c.pos.y) / scale;
  } else if (hold.kind === 'glide' && hold.gripL) {
    gripLeft.set(hold.gripL.x, hold.gripL.y, hold.gripL.z).applyMatrix4(inverse);
    gripRight.set(hold.gripR.x, hold.gripR.y, hold.gripR.z).applyMatrix4(inverse);
  } else if (hold.kind === 'hang' && hold.hang) {
    hangHands(hold.hang, inverse);
  } else if (hold.kind === 'rope') {
    gripLeft.copy(gripLocal); gripLeft.x += .03; gripRight.copy(gripLocal); gripRight.x -= .03; gripRight.y -= .2;   // one hand above the other
  } else {
    gripLeft.copy(gripLocal); gripLeft.x += .085; gripRight.copy(gripLocal); gripRight.x -= .085;
  }
  hold.hand.copy(gripLeft); model.localToWorld(hold.hand); hold.handValid = true;
}
const gripWeight = () => hold.kind === 'toss' ? window.skyHookShow.toss()?.arm ?? 0 : 1;   // 離れ際の腕は、終わりにふつうの跳びの腕へ溶ける
// Gun put away (or no gun): both hands hold on.
function updateGripHands() {
  if (!holdsOn() || !aimRig || !holder || !model) return false;
  holder.updateMatrixWorld(true); aimInverse.copy(model.matrixWorld).invert();
  aimRig.prepare(gripLocal.copy(hold.target).applyMatrix4(aimInverse).toArray(), hold.kind === 'hook' ? .5 * hold.blend : 0);
  gripTargets(aimInverse);
  const error = aimRig.apply([gripRight.toArray(), gripLeft.toArray()], hold.kind === 'hook' ? gripDir.toArray() : [0, 1, 0], gripWeight());
  document.body.dataset.skyHumanGripError = ((error || 0) * holder.scale.x).toFixed(4);
  return true;
}
// The hook's rope, from the rope hand to the anchor. The game's own line starts at the camera (it was drawn for
// first person) and is one pixel wide; in third person it is replaced by a thin rope mesh.
function updateHookRope(third) {
  if (!cameraRope) cameraRope = world.children.find(o => o.isLine && o.geometry?.attributes?.position?.count === 2 && o.material?.color?.getHex?.() === 0x2a2724) || null;
  const show = gripPoseOn && third && c.state === 'hook' && !!c.hook && hold.handValid && sky.modeRef() === 'play';
  if (cameraRope?.material) cameraRope.material.visible = !show;
  if (window.skyHookShow && gripPoseOn) {   // 12/26 綱は hook-show.js が描く（投げる → 張る → 引き戻す）
    const loose = !show && third && sky.modeRef() === 'play' && window.skyHookShow.toss();
    const length = window.skyHookShow.draw(show ? hold.hand : loose ? limbWorld()?.lh : null, show || !!loose);
    if (show) document.body.dataset.skyHookRope = JSON.stringify({ from: hold.hand.toArray().map(v => +v.toFixed(2)), length: +(length || 0).toFixed(2) });
    return;
  }
  if (!show) { if (hookRope) hookRope.visible = false; return; }
  if (!hookRope && Geom.Cylinder && Geom.Basic && Geom.Mesh) {
    const shape = new Geom.Cylinder(1, 1, 1, 6, 1, true); shape.translate(0, .5, 0); shape.rotateX(Math.PI / 2);   // along +Z, from the hand
    hookRope = new Geom.Mesh(shape, new Geom.Basic({ color: 0x4a3d33 })); hookRope.name = 'Hook rope'; hookRope.frustumCulled = false; hookRope.castShadow = false;
    world.add(hookRope);
  }
  if (!hookRope) return;
  const length = Math.hypot(c.hook[0] - hold.hand.x, c.hook[1] - hold.hand.y, c.hook[2] - hold.hand.z);
  hookRope.visible = length > .05; hookRope.position.copy(hold.hand); hookRope.lookAt(c.hook[0], c.hook[1], c.hook[2]);
  hookRope.scale.set(.02, .02, length);
  // Twisted strands along the rope (character-look.js draws the small texture); the count follows the length.
  if (!hookRope.material.map && window.skyRopeMap) { hookRope.material.map = window.skyRopeMap(8); hookRope.material.color.setHex(0x8a735e); hookRope.material.needsUpdate = true; }
  if (hookRope.material.map) hookRope.material.map.repeat.set(1, Math.max(2, Math.round(length * 9)));
  hookRope.updateMatrixWorld(true);
  document.body.dataset.skyHookRope = JSON.stringify({ from: hold.hand.toArray().map(v => +v.toFixed(2)), length: +length.toFixed(2) });
}
// Stretch at take-off, lean in the air, squash on landing; breathing and a slow weight shift while standing still.
function updateBodyFeel(dt, third) {
  if (!feel.base) feel.base = holder.scale.y;
  let tall = 1, lean = 0, sway = 0;
  if (bodyFeelOn && third && sky.modeRef() !== 'play') { tall = feel.out[0]; lean = feel.out[1]; sway = feel.out[2]; }   // paused: hold the pose
  else if (bodyFeelOn && third) {
    const plain = c.state === 'normal' && !window.skyFlowVault?.pose?.() && hold.kind !== 'glide' && !c.swingFlight && !c.swingFall && !landingRoll.active && !c.doorAction, ground = !!c.onGround;
    if (plain && ground !== feel.ground) {
      if (!ground && c.vel.y > 2) { feel.kick = .07; feel.kickAge = 0; }
      else if (ground && feel.vy < -3) { feel.kick = -Math.min(.13, .035 + (-feel.vy - 3) * .011); feel.kickAge = 0; }
    }
    feel.ground = ground; feel.vy = c.vel.y; feel.kickAge += dt; feel.time += dt;
    const speed = Math.hypot(c.vel.x, c.vel.z);
    if (plain) tall += feel.kick * Math.exp(-feel.kickAge * 9) * Math.cos(feel.kickAge * 15);
    const want = plain && !ground ? Math.min(1, speed / 7) * (c.vel.y > 0 ? .13 : -.05) : plain ? (window.skyRush?.lean || 0) * runPose : 0;   // 走りの前傾の足し分（12/23、rush-feel.js）
    feel.lean += (want - feel.lean) * (1 - Math.exp(-dt * 9)); lean = feel.lean;
    const still = plain && ground && speed < .25 ? 1 : 0;
    feel.idle += (still - feel.idle) * (1 - Math.exp(-dt * (still ? 2.5 : 12)));
    tall += feel.idle * .007 * Math.sin(feel.time * 2.1);                                   // breathing
    sway = feel.idle * (.020 * Math.sin(feel.time * .83) + .008 * Math.sin(feel.time * 1.9 + 1));   // weight from foot to foot
    lean += feel.idle * .010 * Math.sin(feel.time * 1.27 + .6);
  } else { feel.lean = 0; feel.idle = 0; feel.kickAge = 9; }
  feel.out[0] = tall; feel.out[1] = lean; feel.out[2] = sway;
  const wide = 1 / Math.sqrt(tall);
  holder.scale.set(feel.base * wide, feel.base * tall, feel.base * wide);
  holder.rotation.x += lean; holder.rotation.z += sway;
  document.body.dataset.skyHumanBodyFeel = JSON.stringify({ tall: +tall.toFixed(3), lean: +lean.toFixed(3), sway: +sway.toFixed(3) });
}
function updateDoorPose() {
  const action = c.doorAction;
  if (!action || !aimRig || !holder || !model) return;
  holder.updateMatrixWorld(true);
  doorTarget.set(action.contact.x, action.contact.y, action.contact.z);
  model.worldToLocal(doorTarget);
  const weight = action.weight;
  aimRig.prepare(doorTarget.toArray(), weight * .9, weight * (action.kind === 'close' ? .45 : .12));
  const roots = aimRig.shoulders();
  const left = [roots[1][0], roots[1][1] - .55, roots[1][2] + .12];
  // Reach with the right palm; the other arm lowers while the gun is stowed.
  const error = aimRig.apply([doorTarget.toArray(), left], [0, .12, 1], weight);
  document.body.dataset.skyHumanDoorAction = action.kind;
  document.body.dataset.skyHumanDoorPhase = action.phase.toFixed(3);
  document.body.dataset.skyHumanDoorReachError = ((error || 0) * holder.scale.x).toFixed(4);
  document.body.dataset.skyHumanAction = action.kind === 'open' ? 'doorOpen' : 'doorClose';
}
function previewAim() {
  aimDirection.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const range = sky.wpc().range || 90;
  const lock = wantsAim() && sky.U.aimAuto && !sky.wpc().jumpGun && !window.skyBlastBarrels?.aimedAt(camera, sky.raycast) ? sky.aimTarget?.() : null;
  if (lock) return aimPoint.set(lock.pos.x, lock.pos.y + (lock.dog ? .5 : 1.1), lock.pos.z);
  // Start the look ray level with the player, not at the camera: with the closer, lower chase camera (11/24) a wall
  // beside the camera could be hit first, which put the aim point behind the gun and turned the held gun around.
  // Only the drawn gun uses this point; the game's own shot is unchanged.
  const depth = Math.max(0, (c.pos.x - camera.position.x) * aimDirection.x + (c.pos.y + c.eye - camera.position.y) * aimDirection.y + (c.pos.z - camera.position.z) * aimDirection.z);
  aimOrigin.copy(camera.position).addScaledVector(aimDirection, depth);
  const hit = sky.raycast?.(aimOrigin.x, aimOrigin.y, aimOrigin.z, aimDirection.x, aimDirection.y, aimDirection.z, range);
  // 11/25: during a wall run the player is against the wall, and the ray can hit it at once; a point that close lies
  // behind the muzzle and turned the held gun around (wallrun-permissions check). Look past such a hit.
  return aimPoint.copy(aimOrigin).addScaledVector(aimDirection, hit && hit.t > 1.2 ? hit.t : range);
}
function aimWeaponAt(target) {
  const carryPosition=worldWeapon.position.clone(),carryRotation=worldWeapon.quaternion.clone();
  // updateWorldWeapon already refreshed the holder hierarchy. Reuse its
  // matrices instead of updating ancestors and inverting the same matrix for
  // each shoulder, hand and muzzle conversion.
  aimInverse.copy(model.matrixWorld).invert();
  const localTarget=target.clone().applyMatrix4(aimInverse);
  // The chest turns first; shoulder roots and both hand goals then share it.
  // While holding the rope and not firing, the chest faces the rope instead of the aim point.
  const ropeChest=hold.kind==='hook'&&aimBlend<.5;
  const torso=ropeChest?aimRig.prepare(gripLocal.copy(hold.target).applyMatrix4(aimInverse).toArray(),.5*hold.blend):aimRig.prepare(localTarget.toArray(),aimBlend);
  document.body.dataset.skyHumanTorso=JSON.stringify(torso);
  const roots = aimRig.shoulders().map(p => new Vector3(...p).applyMatrix4(model.matrixWorld));
  const centre = roots[0].clone().add(roots[1]).multiplyScalar(.5);
  aimDirection.copy(target).sub(centre).normalize();
  right.set(-aimDirection.z, 0, aimDirection.x).normalize();
  // Keep both wrists within reach, including the support grip of long weapons.
  aimHand.copy(centre).addScaledVector(right, .075).addScaledVector(aimDirection, .24 - Math.min(.035, (sky.Et.recoil || 0) * .25));
  aimHand.y -= .075;
  // Re-anchor the gun's trigger grip after solving its direction.
  const handGoal=aimHand.clone();
  bore.set(...heldWeapon.grip).applyQuaternion(worldWeapon.quaternion);
  worldWeapon.position.copy(handGoal).sub(bore);
  // Refine orientation and position together without moving the desired hand.
  for(let i=0;i<8;i++){
    aimDirection.copy(target).sub(worldWeapon.position).normalize();
    worldWeapon.rotation.set(Math.atan2(aimDirection.y,Math.hypot(aimDirection.x,aimDirection.z)),Math.atan2(-aimDirection.x,-aimDirection.z),0,'YXZ');
    bore.set(...heldWeapon.grip).applyQuaternion(worldWeapon.quaternion);worldWeapon.position.copy(handGoal).sub(bore);
  }
  if(aimBlend<1){worldWeapon.position.lerpVectors(carryPosition,worldWeapon.position,aimBlend);worldWeapon.quaternion.slerpQuaternions(carryRotation,worldWeapon.quaternion,aimBlend);}
  worldWeapon.updateMatrixWorld(true);
  aimHand.set(...heldWeapon.grip).applyMatrix4(worldWeapon.matrixWorld).applyMatrix4(aimInverse);
  aimSupport.set(...heldWeapon.support).applyMatrix4(worldWeapon.matrixWorld).applyMatrix4(aimInverse);
  aimPalm.set(0,-1,0).applyQuaternion(worldWeapon.quaternion).transformDirection(aimInverse);
  // The left hand leaves the gun for the rope / the trolley; the right hand keeps the gun (carried or aimed).
  if(holdsOn()){gripTargets(aimInverse);aimSupport.copy(gripLeft);}
  const error=aimRig.apply([aimHand.toArray(),aimSupport.toArray()],aimPalm.toArray(),holdsOn()?Math.max(aimBlend,gripWeight()):aimBlend);
  gunMuzzle.copy(heldWeapon.muzzle).applyMatrix4(worldWeapon.matrixWorld);
  actualDirection.set(0,0,-1).applyQuaternion(worldWeapon.quaternion);
  aimDirection.copy(target).sub(gunMuzzle).normalize();
  document.body.dataset.skyHumanAimError=Math.acos(Math.max(-1,Math.min(1,actualDirection.dot(aimDirection)))).toFixed(7);
  document.body.dataset.skyHumanGripError=(error*holder.scale.x).toFixed(4);
  document.body.dataset.skyHumanAimBlend=aimBlend.toFixed(3);
}
function updateWorldWeapon(third, dt = 0) {
  if (blastKnife) blastKnife.visible = false;
  else if (window.skyWeaponDrops?.unarmed?.()) blastKnifeModel();     // ready before the first unarmed blast jump
  if (!window.skyBlastBarrels?.knifePose?.()) setData('skyHumanBlastKnife', '');
  const index = sky.U.weapon | 0;
  const prototype = (index < 4 ? tl : fo).getObjectByName(weaponNames[index]);
  if (index !== worldWeaponIndex || (prototype && worldWeapon?.userData.sourceChildren !== prototype.children.length)) {
    if (worldWeapon) world.remove(worldWeapon);
    worldWeapon = null;
    worldWeaponIndex = index;
    if (prototype) {
      heldWeapon = buildHeldWeapon(prototype, index, Geom);
      worldWeapon = heldWeapon.root;
      world.add(worldWeapon);
    }
  }
  if (!worldWeapon) { if (third && c.doorAction) updateDoorPose(); else if (third && updateKnifePose()) {} else if (!(third && updateGripHands())) aimRig?.reset(); if (muzzleFlash) muzzleFlash.visible = false; updateHookRope(third); return; }
  worldWeapon.visible = third && !!sky.U.gunOn && !bodyMirrored && !c.doorAction && !landingRoll.active && !c.swingFlight && !c.swingFall && c.state !== 'ladder' && c.state !== 'ledge' && c.state !== 'swing' && hold.kind !== 'glide' && !window.skyLedgeHang?.active?.() && !window.skyClearScene?.hoisting?.();
  if (!worldWeapon.visible) { aimBlend=0;if (third && c.doorAction) updateDoorPose(); else if (third && updateKnifePose()) {} else if (!(third && updateGripHands())) aimRig?.reset(); if (muzzleFlash) muzzleFlash.visible = false; updateHookRope(third); return; }
  const aiming=aimRig && sky.Et.reloadT<=0 && (combatTarget || shotTime<.28 || wantsAim() && Math.abs(combatTurn)>.01 || (c.onGround && c.state==='normal' && runPose<.01 && (wantsAim() || Math.hypot(c.vel.x,c.vel.z)<=.2)));
  // A shot must already have a matching pose on its first visible frame.
  aimBlend=shotTime<.28&&aiming?1:aimBlend+((aiming?1:0)-aimBlend)*(1-Math.exp(-dt*18));
  forward.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
  right.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
  if (motion && model && holder) {
    holder.updateMatrixWorld(true);
    worldWeapon.position.copy(gripPoint);
    model.localToWorld(worldWeapon.position);
    worldWeapon.position.addScaledVector(forward, .07);
  } else if (grip) {
    holder.updateMatrixWorld(true);
    grip.getWorldPosition(worldWeapon.position);
    worldWeapon.position.addScaledVector(forward, .07);
  } else worldWeapon.position.set(c.pos.x, c.pos.y + 1.2, c.pos.z).addScaledVector(right, .25).addScaledVector(forward, .2);
  worldWeapon.rotation.set(c.pitch * .45 * (1 - runPose) + gripPitch, c.yaw + bodyYawOffset + combatTurn, turnBank, 'YXZ');
  // Position the normalized trigger at the animated palm in a lowered carry.
  bore.set(...heldWeapon.grip).applyQuaternion(worldWeapon.quaternion);worldWeapon.position.sub(bore);
  if (sky.Et.reloadT > 0) worldWeapon.rotation.z = Math.sin(Math.min(1, sky.Et.reloadT / Math.max(.1, sky.wpc().rl || 1.5)) * Math.PI) * .2;
  if(aimBlend>.0001||(holdsOn()&&aimRig))aimWeaponAt(shotTarget&&shotTime<.12?shotTarget:previewAim());else aimRig?.reset();
  updateHookRope(third);
  // (The loader's own three.js build has no geometry classes, so the flash was never built; it uses the game's now.)
  if (!muzzleFlash && Geom.Sphere && Geom.Basic && Geom.Mesh) {
    muzzleFlash = new Geom.Mesh(new Geom.Sphere(.075, 6, 4), new Geom.Basic({ color: 0xffe2a0, transparent: true, opacity: .9, depthWrite: false, fog: false }));
    muzzleFlash.name = 'Muzzle flash'; muzzleFlash.castShadow = false; world.add(muzzleFlash);
  }
  if (muzzleFlash) {
    muzzleFlash.visible = third && shotTime < .06;
    if (muzzleFlash.visible) { worldWeapon.updateMatrixWorld(true); muzzleFlash.position.copy(heldWeapon.muzzle);worldWeapon.localToWorld(muzzleFlash.position); }
  }
}
// 滑って飛ぶ通し（fling-show.js、寺だけ）。姿勢の層が無い端末では出さない（今までの滑り・宙返りのまま）。
// 今見せている姿勢の重み（名前 → 重み）と、技の進みの速さ（1 秒あたり）
const shownWeights = () => { const mesh = morphMeshes[0], out = {}; if (mesh) for (const [name, i] of Object.entries(mesh.morphTargetDictionary)) if (Math.abs(mesh.morphTargetInfluences[i]) > .002) out[name] = mesh.morphTargetInfluences[i]; return out; };
let ratedClip = '', ratedTime = 0, ratedValue = 0;
const clipRate = (clip, time, dt) => { if (clip !== ratedClip) { ratedClip = clip; ratedValue = 1.2; } else if (dt > 0) ratedValue += (Math.min(6, Math.max(0, time - ratedTime) / dt) - ratedValue) * (1 - Math.exp(-dt * 20)); ratedTime = time; return ratedValue; };
const flingPose = () => { const p = window.skyFlingShow?.pose(); return p && motion?.clips[p.moveClip] ? p : null; };
function update(dt, preparingShot = false) {
  if (window.skyFixedCamera && !window.skyFixedCamera.active) window.skyFixedCamera.restore();
  if (!c.doorAction) {
    delete document.body.dataset.skyHumanDoorAction;
    delete document.body.dataset.skyHumanDoorPhase;
    delete document.body.dataset.skyHumanDoorReachError;
  }
  const third = choice === 'unity' && view === 'third' && !!holder && sky.modeRef() !== 'menu' && sky.modeRef() !== 'replay' && !window.skySettings?.beforeRun;
  throughNow = third && gripPoseOn && sky.modeRef() === 'play' ? (window.skyKodoVent?.pose?.() || window.skyWindowDive?.pose?.() || null) : null;
  if (view !== desiredView()) { view = desiredView(); sync(); }
  if (choice === 'unity' && view === 'first' && sky.modeRef() === 'play') firstPersonRun = true;
  if (!preparingShot) window.skyFlowSmooth?.root(dt);   // 技のつなぎ目をなめらかに（12/28、flow-smooth.js、?flowSmooth=0 で前）
  if (!preparingShot) window.skyFlingShow?.step(sky.modeRef() === 'play' ? dt : 0);
  if (!preparingShot) window.skyHookShow?.step(sky.modeRef() === 'play' ? dt : 0, third && (sky.modeRef() === 'play' || sky.modeRef() === 'pause'));
  updateCombatTurn(dt, third, preparingShot);
  if (holder) {
    holder.visible = third; if (!third) replayClip = '';
    const speed = Math.hypot(c.vel.x, c.vel.z);
    if (third && sky.modeRef() === 'play') updateMotion(dt, speed);
    else if (!third) {
      lastAmmo = sky.Et.ammo; shotTime = 1; jumpTime = 0; landTime = 0; wasGrounded = !!c.onGround;
      motionPosition = null; lastTravelYaw = null; runPose = 0; gaitPhase = 0; gripPitch = 0; bodyYawOffset = 0; turnBank = 0;
      wallFrame = null; wallPhase = 0;
      swingLean = 0;
      contactFrame = null; trackedLedge = null; handAnchor = null; contactOffset.set(0, 0, 0);
      aimRig?.reset();aimBlend=0;shotTarget=null;
    }
    const sliding = third && c.state === 'slide' && !throughNow;
    slidePose += ((sliding ? 1 : 0) - slidePose) * (1 - Math.exp(-dt * (sliding ? 20 : 14)));
    // 素手の爆破ジャンプのしゃがみ（転がりの丸まりのコマ）は足が浮くので、その分だけ体を下げて足を缶の蓋に着ける。
    const knifeSit = third ? window.skyBlastBarrels?.knifePose?.() : null;
    const knifeDrop = knifeSit && knifeSit.stage !== 'raise' ? KNIFE_DROP * KNIFE_SQUAT * knifeSit.crouch : 0;
    holder.position.set(c.pos.x, c.pos.y + (window.skyFlowSmooth?.lift || 0) - .12 * slidePose - knifeDrop, c.pos.z);
    if (capturedHold) holder.position.y -= .12 * Math.cos((gaitPhase - .27) * Math.PI * 2) * Math.sin(turnBank) * capturedHold;   // 記録した走り：曲がりで体を倒すと、着いている足が床へ 5 cm 沈む分を戻す
    const ladderYaw = c.ladder ? Math.atan2(-c.ladder.nx, -c.ladder.nz) : c.yaw + Math.PI;
    const ledgeYaw = c.state === 'ledge' && c.ledge ? Math.atan2(c.ledge.dx, c.ledge.dz) : null;
    const swinging = c.state === 'swing' && c.swing;
    const flight = c.swingFlight||c.swingFall;
    const swingDirection = swinging ? c.swing.direction : flight?.direction;
    const swingYaw = swingDirection ? Math.atan2(swingDirection[0],swingDirection[1]) : null;
    if (sky.modeRef() === 'play') swingLean = swinging ? -c.swing.angle : flight ? -flight.angle*Math.exp(-flight.age*5) : swingLean * Math.exp(-dt * 18);
    const rolling = third && landingRoll.active && !!motion?.rollGround;
    const flip = flight?.perfect && flight.flipDuration > 0 && !c.onGround && c.state === 'normal' ? flipPose(flight.age, flight.flipDuration) : null;
    const leap = third && sky.modeRef() !== 'menu' ? window.skyBigLeap?.pose?.() || window.skyFlowVault?.pose?.() || window.skyStrike?.pose?.() || flingPose() || null : null;
    const vaultPose = leap || (third && !c.onGround && c.state === 'normal' ? window.skyZombieVault?.pose() : null);
    // 蹴り上げ（12/11、zombie-vault.js の kickUpShift）：見た目の体だけ、溜め → 当たる → 飛ぶ の位置へ（当たり・カメラは動かさない）。
    if (vaultPose?.shift) { holder.position.x += vaultPose.shift.x; holder.position.y += vaultPose.shift.y; holder.position.z += vaultPose.shift.z; }
    const trickPose = third && !vaultPose && !c.onGround && c.state === 'normal' ? airTrick.pose() : null;
    const accent = vaultPose ? { pitch: vaultPose.pitch, twist: vaultPose.twist || 0, roll: vaultPose.roll } : trickPose ? { pitch: trickPose.pitch, twist: trickPose.twist } : flip ? { pitch: flip.pitch, twist: 0 } : flight && !c.onGround && c.state === 'normal' ? releaseAccent(flight.age, reducedMotion) : { pitch: 0, twist: 0 };
    holder.rotation.set(rolling ? rollTurn(landingRoll.phase) : c.state === 'ladder' ? .09 : swingLean, rolling ? landingRoll.yaw : c.state === 'ladder' ? ladderYaw : swingYaw ?? ledgeYaw ?? c.yaw + Math.PI + bodyYawOffset + combatTurn + 1.25 * slidePose, ledgeYaw === null ? turnBank : 0, 'YXZ');
    // 自動のかわしの技の間は体を技の向きへ（カメラ・進む向きは動かさない。zombie-vault.js の facing）。
    if (third && sky.modeRef() === 'play') holder.rotation.y += window.skyZombieVault?.facing?.(dt) || 0;
    if (leap) {   // 体は飛ぶ向きへ。曲がりの倒れは入れない。終わり（hold 1 → 0）は、ふつうの走りの向き・傾きへ寄せる
      const h = leap.hold, x = holder.rotation.x, z = holder.rotation.z, y = holder.rotation.y, turn = Math.atan2(Math.sin(leap.yaw - y), Math.cos(leap.yaw - y));
      holder.rotation.set(x * (1 - h), y + turn * h, z * (1 - h), 'YXZ'); leapOut = 1; leapPitch = leap.pitch > Math.PI ? leap.pitch - Math.PI * 2 * Math.max(1, Math.round(leap.pitch / (Math.PI * 2))) : leap.pitch;
    } else if (leapOut > .02 && third && sky.modeRef() !== 'menu') {   // 途中で次の動きへ移ったら、残りの回りをすばやく、前傾はゆっくり戻す（いきなり立ち姿に飛ばさない）
      leapOut *= Math.exp(-dt * 6); if (Math.abs(leapPitch) > .01) { leapPitch *= Math.exp(-dt * (Math.abs(leapPitch) > .35 ? 14 : 4.5)); accent.pitch += leapPitch; } leapLift *= Math.exp(-dt * 14); holder.position.y += leapLift;
    } else leapOut = leapPitch = leapLift = gapOff = 0;
    if(swinging&&c.swing.fatigue){const shake=(Math.sin(c.swing.age*34)*.012+Math.sin(c.swing.age*19)*.006)*c.swing.fatigue*(reducedMotion?.15:1);holder.rotation.z+=shake;}
    updateGripFrame(dt, third);
    if (hold.blend > .001 && hold.last !== 'ladder') {
      // Turn to the rope, lean along it around the hips (not the feet), hang a little lower under the trolley.
      const turn = Math.atan2(Math.sin(hold.yaw - holder.rotation.y), Math.cos(hold.yaw - holder.rotation.y));
      holder.rotation.y += turn * hold.blend;
      const x = holder.rotation.x, yaw = holder.rotation.y, hip = .92;
      hipOffset.set(hip * Math.sin(x) * Math.sin(yaw), hip * Math.cos(x), hip * Math.sin(x) * Math.cos(yaw));
      holder.rotation.x += hold.pitch * hold.blend; holder.rotation.z = holder.rotation.z * (1 - hold.blend) + hold.roll * hold.blend;
      hipOffset.sub(forward.set(0, hip, 0).applyEuler(holder.rotation)); holder.position.add(hipOffset);
      holder.position.y -= hold.drop * hold.blend;
      // ぶら下がり：当たりの体は壁から 0.34 m。見た目の体だけ壁へ 0.16 m 寄せ、腕が取っ手まで届くようにする（位置・当たりは同じ）
      if (hold.hang) { holder.position.x -= hold.hang.n.x * .16 * hold.blend; holder.position.z -= hold.hang.n.z * .16 * hold.blend; }
    }
    updateBodyFeel(dt, third);
    // 技の型の左右（12/08、zombie-vault.js の mirror）：体を左右反転して、踏む足・蹴る足・壁に突く足を逆にする（見た目だけ）。
    bodyMirrored = third && vaultPose?.mirror < 0;
    if (bodyMirrored) holder.scale.x *= -1;
    document.body.dataset.skyHumanGripFatigue=String(c.swing?.fatigue||0);
    document.body.dataset.skyHumanGripSlip=String(c.swing?.slipAge??c.swingFall?.age??'');
    if (accent.pitch || accent.twist || accent.roll) {
      // Rotate around the visual hips, not the feet/collision capsule. Neither
      // the chase camera nor the player's position and heading follows this.
      const x = holder.rotation.x, yaw = holder.rotation.y, hip = .92;
      hipOffset.set(hip * Math.sin(x) * Math.sin(yaw), hip * Math.cos(x), hip * Math.sin(x) * Math.cos(yaw));
      holder.rotation.x += accent.pitch; holder.rotation.y += accent.twist; holder.rotation.z += accent.roll || 0;
      hipOffset.sub(forward.set(0, hip, 0).applyEuler(holder.rotation)); holder.position.add(hipOffset);
    }
    if (third) window.skyFlowSmooth?.turn(holder, sky.modeRef() === 'play' ? dt : 0);
    if (leap?.hip != null) {   // 跳び移りの決め技（gap-trick.js）の宙：腰を放物線の上に置き、床の上では体が床へ入らないようにする
      holder.position.y += leap.hip - (holder.position.y + forward.set(0, .92, 0).applyEuler(holder.rotation).y);
      const low = lowestPoint(); if (low < leap.floor) holder.position.y += leap.floor - low;
      gapOff = Math.max(0, low - leap.floor); if (window.skyFlowSmooth) gapOff = Math.min(gapOff, .3); leapLift = 0; if (!Number.isFinite(gapOff)) gapOff = 0;
    } else if (leap) { if (gapOff) { gapOff *= Math.exp(-dt * 26); if (gapOff < .004) gapOff = 0; } holder.position.y += (leap.low + gapOff - lowestPoint()) * leap.hold; leapLift = leap.air ? 0 : leap.low - c.pos.y; }   // 体のいちばん低い所を、段の角・台の面の上に置く
    else gapOff = 0;   // 飛びの名残を次の技へ持ち越さない（12/28：お寺で、前転から坂を滑り出した数コマ、体の絵が 6 m 浮いていた）
    document.body.dataset.skyHumanReleaseAccent = accent.pitch.toFixed(3);
    document.body.dataset.skyHumanFlipPhase = flip ? flip.phase.toFixed(3) : '';
    document.body.dataset.skyHumanZombieVault = vaultPose ? `${vaultPose.just ? 'just' : 'vault'}:${vaultPose.phase.toFixed(3)}` : '';
    document.body.dataset.skyHumanAirTrick = trickPose ? `${trickPose.kind}:${trickPose.phase.toFixed(3)}` : '';
    if (third && c.doorAction) {
      const action = c.doorAction, base = c.yaw + Math.PI;
      let turn = Math.atan2(Math.sin(action.yaw - base), Math.cos(action.yaw - base));
      if (action.kind === 'open') turn = Math.max(-.5, Math.min(.5, turn));   // 走り抜けながら押す：開いていく戸は体の横（50°）にあるので、体ごと向くと、横を向いたまま走って見えた（12/30）。腕だけを伸ばす
      holder.rotation.y = base + turn * Math.min(1, action.phase / .18) * (1 - Math.max(0, (action.phase - .8) / .2));
      doorLean.set(action.contact.x - c.pos.x, 0, action.contact.z - c.pos.z).normalize().multiplyScalar(.22 * action.weight);
      holder.position.add(doorLean);
    }
    if (rolling && !(window.skyFlowSmooth && leap?.kind === 'fling')) {   // 前転の途中で坂へ滑り出したら、前転の床合わせは足さない（12/28：体が坂へ 0.7 m 沈み、前転の時間が切れたコマで跳ね上がっていた）
      const frame = landingRoll.phase * (motion.rollGround.length - 1), i = Math.floor(frame), fraction = frame - i;
      const a = motion.rollGround[i], b = motion.rollGround[Math.min(i + 1, motion.rollGround.length - 1)];
      holder.position.y += (a.y + (b.y - a.y) * fraction) * holder.scale.y;
      const z = (a.z + (b.z - a.z) * fraction) * holder.scale.z;
      holder.position.x += Math.sin(landingRoll.yaw) * z;
      holder.position.z += Math.cos(landingRoll.yaw) * z;
    }
    if (third && contactFrame) {
      holder.updateMatrixWorld(true);
      contactWorld.set(...contactFrame.middle); model.localToWorld(contactWorld);
      if (contactFrame.plane) {
        // 壁：面の向き（u）だけ合わせる（足の高さ・横はそのまま）。
        const P = contactFrame.plane, gap = (P.x - contactWorld.x) * P.u.x + (P.z - contactWorld.z) * P.u.z;
        contactOffset.set(P.u.x * gap, 0, P.u.z * gap).multiplyScalar(contactFrame.weight);
      } else contactOffset.set(contactFrame.anchor.x - contactWorld.x, contactFrame.anchor.y - contactWorld.y, contactFrame.anchor.z - contactWorld.z).multiplyScalar(contactFrame.weight);
      if (contactFrame.cap && contactOffset.length() > contactFrame.cap) contactOffset.setLength(contactFrame.cap);
    } else if (sky.modeRef() === 'play') contactOffset.multiplyScalar(Math.exp(-dt * 22));
    holder.position.add(contactOffset);
    if (contactFrame) {
      holder.updateMatrixWorld(true); contactWorld.set(...contactFrame.middle); model.localToWorld(contactWorld);
      setData('skyHumanContactLift', contactOffset.y.toFixed(3));
      const P = contactFrame.plane, A = contactFrame.anchor;
      document.body.dataset.skyHumanHandError = (P ? Math.abs((P.x - contactWorld.x) * P.u.x + (P.z - contactWorld.z) * P.u.z)
        : Math.hypot(contactWorld.x - A.x, contactWorld.y - A.y, contactWorld.z - A.z)).toFixed(4);
      setData('skyHumanDodgeContact', contactFrame.cap ? `${contactFrame.weight.toFixed(2)}:${document.body.dataset.skyHumanHandError}` : '');
    } else { delete document.body.dataset.skyHumanHandError; setData('skyHumanContactLift', ''); setData('skyHumanDodgeContact', ''); }
    if (third) window.skyFlowSmooth?.place(holder, sky.modeRef() === 'play' ? dt : 0, lowestPoint, leap && leap.floor != null && leap.air ? leap.floor : c.onGround && !(climbView && c.state === 'ledge') ? c.pos.y + window.skyFlowSmooth.lift : null);
  }
  clearNear();
  if (!third) { occludedHuman?.update(false);updateWorldWeapon(false,dt);window.skyFirstPersonView?.update(dt, false); return; }
  // Match Unity's over-shoulder distance while keeping the player in frame.
  pivot.set(c.pos.x, c.camY === undefined ? c.pos.y + c.eye : c.camY, c.pos.z);
  if (c.state === 'swing') pivot.y=c.pos.y+c.eye;
  const seen = window.skyFixedCamera?.active ? null : window.skyFlowSmooth; seen?.aim(sky.modeRef() === 'play' ? dt : 0, pivot);
  const leaping = !!window.skyFlowVault?.active, glow = window.skyFlowVault?.camera?.(dt), fling = window.skyFixedCamera?.active ? null : window.skyFlingShow?.camera(dt), pack = window.skyFixedCamera?.active ? null : window.skyChasePack?.camera?.(dt);   // 乗り越えの技：カメラは回る体ではなく、当たりの体の高さに付いていく
  if (c.state === 'ledge' && holder && !leaping && !climbView) pivot.y = holder.position.y + Math.min(c.eye, 1.5);
  // 12/10 夜 寺の塔の登り（view: 'keep' の取っ手だけ。ledge-hang.js の pivotCap）：注目点を上の層の床の裏より下に（越える弧で天井に入り、一人称になった）
  { const cap = window.skyLedgeHang?.pivotCap?.(); if (cap != null && pivot.y > cap) pivot.y = cap; }
  if (window.skyFixedCamera?.active) {
    window.skyFixedCamera.camera(camera);
    pivot.set(c.pos.x, c.pos.y + 1.3, c.pos.z);
  }
  forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
  right.set(1, 0, 0).applyQuaternion(camera.quaternion);
  const chase = window.skyFixedCamera?.active ? window.skyFixedCamera.chase : window.skyDash?.camera || { distance: 3.6, shoulder: .62, height: .18 };
  // 自動のかわしの見せ方（12/06 夜、dodge-show.js）：かわしの間だけ、引いて上げ、注目点を相手との間へ。向き（yaw）は変えない。
  // 12/26 回し蹴り（strike.js）の見せ方も同じ形。蹴りから跳びへ移る間は 2 つを足す（どちらも 0 から・0 へなめらかに動くので、跳ばない）。
  const dodgeCam = window.skyFixedCamera?.active ? null : window.skyDodgeShow?.camera?.(forward, dt), kickCam = window.skyFixedCamera?.active ? null : window.skyBigLeap?.camera?.() || window.skyStrike?.camera?.();
  const show = dodgeCam && kickCam ? { k: Math.max(dodgeCam.k, kickCam.k), shift: { x: dodgeCam.shift.x + kickCam.shift.x, y: kickCam.shift.y || 0, z: dodgeCam.shift.z + kickCam.shift.z }, distance: dodgeCam.distance + kickCam.distance, height: dodgeCam.height + kickCam.height, closeMin: Math.min(dodgeCam.closeMin, kickCam.closeMin), side: kickCam.side || 0, cut: kickCam.cut, orbit: (dodgeCam.orbit || 0) + kickCam.orbit } : dodgeCam || kickCam;
  if (fling?.on) { pivot.x += fling.x; pivot.y += fling.y; pivot.z += fling.z; }
  if (show) pivot.add(show.shift); else if (glow) pivot.y += glow.y;   // 乗り越えの技：着いた時に少し沈み、ゆっくり戻る
  // 大きいスローの間の回り込み（12/07 夜、dodge-show.js）：人を中心に、このコマの描画だけカメラを回す（技の間だけ。着地までに 0 に戻る）。
  if (show?.orbit) { camera.rotateOnWorldAxis(ORBIT_AXIS, show.orbit); forward.set(0, 0, -1).applyQuaternion(camera.quaternion); right.set(1, 0, 0).applyQuaternion(camera.quaternion); }
  else if (fling?.orbit) { camera.rotateOnWorldAxis(ORBIT_AXIS, fling.orbit); forward.set(0, 0, -1).applyQuaternion(camera.quaternion); right.set(1, 0, 0).applyQuaternion(camera.quaternion); }   // つながる道の技の回り込み（line-moves.js、?line=1）
  // 疾走感（12/23、rush-feel.js）：カメラが人に遅れて付いていく分のずれと傾き。人の頭から実際に置く所までの空きを今までどおり調べるので、壁には入らない。
  const rush = window.skyFixedCamera?.active ? null : window.skyRush?.frame(dt, c.state === 'ledge' && holder && !leaping && !climbView ? holder.position.y : c.pos.y + (seen?.off().y || 0), forward, right, !!show || !!glow?.on || window.skyLedgeHang?.camHold?.()?.view === 'keep', chase.distance, camera.fov, seen?.off());
  wanted.copy(pivot).addScaledVector(forward, -(chase.distance + (show?.distance || (glow?.distance || 0) + (fling?.distance || 0)))).addScaledVector(right, chase.shoulder + (show ? show.side || 0 : glow?.side || 0));
  if (rush) wanted.add(rush);
  wanted.y += chase.height;
  if (pack && !show) { wanted.addScaledVector(forward, -Math.max(-2.6, pack.total - chase.distance - (fling?.distance || 0)) * pack.k).addScaledVector(right, pack.side); wanted.y += pack.height; }   // 群れに追われている間は、引いて上げて、人のすぐ後ろの追手を画面に入れる（chase-pack.js）
  // The maps expose the same solid-field query used by player movement.
  delta.copy(wanted).sub(pivot);
  let safe = 1;
  const fixedClear = window.skyFixedCamera?.active && window.skyFixedCamera.occlusion(pivot, wanted);
  // 寺の塔の登り（view: 'keep' の取っ手だけ。12/10 夜 2）：斜めに入ると、カメラが横の手すり・下の層の床に当たって一人称になった
  //   （キー：二層め 6/18・三層め 3/18、タッチ：一層め 13/30）。手すり（type: 'rail'。細い棒）はカメラの空きに数えず、
  //   後ろが詰まったら下へ向けて上から見る（向き＝yaw は変えない。傾けるのは描画だけ）。ほかの取っ手・旗なしは前と同じ。
  const keepHold = !show && !window.skyFixedCamera?.active && (window.skyLedgeHang?.camHold?.()?.view === 'keep' || !!window.skyLedgeHang?.keepNear?.());
  const room = !show && !keepHold && !fixedClear && !window.skyFixedCamera?.active && window.skyCamRoom || null;   // カメラの居場所（12/29、camera-room.js。?camRoom=0 で前）：細い物は通す・肩の側と見下ろしで空いている方へ・寄る／離れるをなめらかに
  let blocker = null, sideK = 1, sideAdd = 0, thinSeen = false;
  const freeAt = keepHold ? (x, y, z, r, h) => {
    for (const b of sky.near(x - r, z - r, x + r, z + r)) if (b.type !== 'rail' && x - r < b.maxX && x + r > b.minX && y < b.maxY && y + h > b.minY && z - r < b.maxZ && z + r > b.minZ) return false;
    return true;
  } : (x, y, z, r, h) => {   // 12/27 鉄棒の柱（camThrough。寺の鳥居・幡竿）は数えない：棒の端で振って飛ぶと、横の柱に詰まって 0.2 秒だけ一人称になった
    if (sky.oe(x, y, z, r, h)) return true;
    let hit = null;   // 同じ面に 2 つの箱が並ぶ所では、高い方（低い方を選ぶと「頭より低い物」と見て、目の前まで寄る）
    for (const b of sky.near(x - r, z - r, x + r, z + r)) if (!b.off && !b.camThrough && x - r < b.maxX && x + r > b.minX && y < b.maxY && y + h > b.minY && z - r < b.maxZ && z + r > b.minZ) {
      if (room && thinPass > 0 && room.thin(b)) { thinSeen = true; continue; }
      if (!hit || b.maxY > hit.maxY) hit = b;
    }
    if (hit) { blocker = hit; return false; }
    return true;
  };
  const clearance = () => {
    for (let step = 1; step <= 24; step++) {
      probe.copy(pivot).addScaledVector(delta, step / 24);
      if (!freeAt(probe.x, probe.y - .16, probe.z, .16, .32)) {
        if (!seen?.on() && !room) return Math.max(0, (step - 2) / 24);
        let a = step - 1, b = step; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; probe.copy(pivot).addScaledVector(delta, m / 24); if (freeAt(probe.x, probe.y - .16, probe.z, .16, .32)) a = m; else b = m; }   // 24 段のままだと、壁ぎわを滑る間カメラが 15 cm ずつ前後した（技の間だけ細かく探す）
        return Math.max(0, (a - 1) / 24);
      }
    }
    return 1;
  };
  if (!fixedClear) {
    safe = clearance();
    if (safe < 1 && seen?.shift) {   // なめらかにするためのずれで天井・壁に詰まるなら、ずれを捨てて置き直す
      const room = delta.length() * safe, d = seen.shift; pivot.sub(d); wanted.sub(d); const free = delta.length() * clearance();
      if (free > room + .3 && room < 1.2) { safe = free / delta.length(); seen.drop(); } else { if (free > room + .3) seen.ease(); pivot.add(d); wanted.add(d); }
    }
  }
  // 下へ tilt だけ傾けた向きで、注目点から後ろ上へ置いたときのカメラの位置と空き（0..1）を出す。
  const tiltedView = (cam, tilt, chase, show) => {
    tiltF.copy(forward).applyAxisAngle(right, -tilt);
    wanted.copy(pivot).addScaledVector(tiltF, -(chase.distance + (show?.distance || (glow?.distance || 0) + (fling?.distance || 0)))).addScaledVector(right, chase.shoulder * sideK + sideAdd + (show ? show.side || 0 : glow?.side || 0));
    if (rush) wanted.add(rush);
    wanted.y += chase.height;
    if ((seen?.lean || room) && pack && !show) { wanted.addScaledVector(tiltF, -Math.max(-2.6, pack.total - chase.distance - (fling?.distance || 0)) * pack.k).addScaledVector(right, pack.side); wanted.y += pack.height; }
    delta.copy(wanted).sub(pivot); safe = clearance(); return delta.length();
  };
  // いまの置き方（tiltedView の直後）で、壁の向こうに居てよい長さ（camera-room.js の stay。0＝だめ）と、壁の向こうに居る間だけ描き始める所を壁の手前まで遠ざける処理
  const beyond = () => {
    const rm = window.skyCamRoom, len = delta.length(); if (!rm || !(rm.ROOM.through > 0) || !(safe < 1) || !(len > 1e-3) || !rm.wall(blocker, pivot)) return 0;
    return rm.stay({ from: pivot, dir: beyondDir.copy(delta).multiplyScalar(1 / len), want: len * safe, len, view: tiltF, right, half: camera.fov * Math.PI / 360, aspect: camera.aspect, far: rm.live.far, feet: c.pos, box: blocker, near: sky.near });
  };
  const cutTo = (far, want, len) => {
    const rm = window.skyCamRoom; if (!rm || far - want <= .06 || len < 1e-3 || sky.modeRef() === 'menu' || camera.near > NEAR + 1e-6) return;   // 止めた画面・終わった後（結果の後ろ）も同じ（遊んでいる間だけにすると、その瞬間に画面が壁だけになる）
    beyondDir.copy(delta).multiplyScalar(1 / len); const face = rm.wall(blocker, pivot), back = face ? rm.cutBack({ from: pivot, dir: beyondDir, want, box: blocker, feet: c.pos, view: tiltF, right, near: sky.near }) : Math.max(rm.ROOM.body, want - .14), n = -(far - back) * beyondDir.dot(tiltF);
    if (n > NEAR + .05) { cutNear = camera.near = n; }
  };
  // かわしの間に後ろの壁で詰まったら、カメラを下へ向けて（向き＝yaw はそのまま）壁の上から見下ろす（12/06 夜：
  // 路地の壁キックで、後ろの建物に詰まって一人称になる・真上へ逃がすと体が画面の下へ外れる、の両方を直す）。
  // 傾けるのはこのフレームの描画だけ（次のフレームでゲーム側がカメラの回転を戻すので、照準・視点の値には残らない）。
  if (show?.cut) { showLift = 0; showReach = -1; showNear = 1; showCut = false; window.skyCamRoom?.live.reset(); }   // 切り替えの 1 コマ（big-leap.js）：前の寄り・傾きを引き継がない
  if (show && !fixedClear) {
    let want = 0;
    const room = delta.length() * safe;
    if (room < 2.4) {
      // 見下ろしは合わせて 1.35 rad（約 77°）まで。
      const most = Math.max(0, 1.35 + Math.asin(Math.max(-1, Math.min(1, forward.y))));
      let best = room;
      for (const tilt of TILTS) {
        if (tilt > most) break;
        const got = tiltedView(camera, tilt, chase, show) * safe;
        if (got > best + .3) { best = got; want = tilt; }
        if (got >= 2.2) break;
      }
      tiltedView(camera, 0, chase, show);
    }
    // 上げる分（show.height）は、真上へずらさず、人を中心に下へ回して出す（真上へずらすと人が画面の下へ下がり、スキル欄に重なった）。
    want = Math.max(want, Math.asin(Math.min(.8, (show.height || 0) / Math.max(1, chase.distance + (show.distance || 0)))));
    const step = Math.min(.05, Math.max(0, dt));
    showLift += (want - showLift) * (1 - Math.exp(-(want > showLift ? 12 : 3) * step)); // 戻すときはゆっくり（壁へ吸い込まれて跳ばないように）
    if (showLift > .01) { tiltedView(camera, showLift, chase, show); camera.rotateX(-showLift); }
    // 空きが急に広がっても（壁の上に抜けた等）カメラが跳ばないよう、離れるときだけゆっくり。近づくときはすぐ。
    // 見下ろしている間は 2.8 m まで（遠くの真上から見ると体が画面の 5% ほどになった。撮った路地の壁キック）。
    // 12/26 その 2：頭は見えても体が屋根・壁の縁に隠れるとき（屋根へ跳び乗る所）は、体が見える所まで寄る。
    const seesBody = n => { probe.copy(pivot).addScaledVector(delta, safe * n); const dx = c.pos.x - probe.x, dy = c.pos.y + .6 - probe.y, dz = c.pos.z - probe.z, L = Math.hypot(dx, dy, dz); return L < 1.2 || !sky.raycast(probe.x, probe.y, probe.z, dx / L, dy / L, dz / L, L - .4); };
    let near = 1; if (delta.length() * safe > 1.7 && !seesBody(1)) near = [.85, .7, .55, .42].find(n => delta.length() * safe * n > 1.5 && seesBody(n)) || 1;
    showNear += (near - showNear) * (1 - Math.exp(-(near < showNear ? 16 : 4) * step));
    const len = delta.length(), reach = showNear * Math.min(len * safe, len - (len - Math.min(len, 2.8)) * Math.min(1, Math.max(0, showLift - .25) / .6)); // 0.2 rad ほどの下向き（上）では縮めない
    // 12/29 壁の向こうに居たまま（camera-room.js の stay）かわしが始まったら、見下ろし切るまでその長さのまま傾け、残りは約 0.15 秒で寄る（1 コマで 2 m 跳ばない）
    const from = showReach < 0 ? window.skyCamRoom?.live.far ?? -1 : showReach, wide = from > reach + .3 && (showCut || showReach < 0 && window.skyCamRoom?.live.cut > .06);
    showCut = !!wide;
    if (wide) showReach = want - showLift > .12 ? Math.min(from, len) : reach + Math.max(0, (Math.min(from, len) - reach) * Math.exp(-17 * step) - .25 * step);
    else showReach = showReach < 0 || reach < showReach ? reach : showReach + (reach - showReach) * (1 - Math.exp(-5 * step));
    if (wide) cutTo(showReach, len * safe, len);
    if (len > 1e-4) safe = showReach / len;
  } else { showLift = 0; showReach = -1; showNear = 1; showCut = false; }
  if (keepHold) {
    // 後ろが 2.2 m より詰まったら、下へ向ける角度を探す（合わせて 1.1 rad まで）。上がるときは速く、戻すときはゆっくり。
    let want = 0, best = delta.length() * safe, now = best; const flat = best;
    if (best < 2.2) {
      const most = Math.max(0, 1.1 + Math.asin(Math.max(-1, Math.min(1, forward.y))));
      for (const tilt of KEEP_TILTS) {
        if (tilt > most) break;
        const got = tiltedView(camera, tilt, chase, null) * safe;
        if (got > best + .25) { best = got; want = tilt; }
        if (got >= 2.2) break;
      }
    }
    if (keepLift > .01) now = tiltedView(camera, keepLift, chase, null) * safe;   // 今の傾きでの空き
    tiltedView(camera, 0, chase, null);
    const step = Math.min(.05, Math.max(0, dt));
    // 戻すのはゆっくり。ただし今の傾きのほうが詰まっている（上の層の床の裏へ押し上げている）ときは速く
    // 今の傾きのままでは一人称（0.9 m）の手前まで詰まるときは、待たずにその角度へ（12/10 夜 2 の 2 回め：初層の東の端へ −60° で跳びつくと、
    //   傾きが追いつく前の 0.13 秒＝9 コマ一人称になった。スマホ 60 回中 4 回）
    if (want > keepLift && (keepLift > .01 ? now : flat) < 1.0) keepLift = want;
    else keepLift += (want - keepLift) * (1 - Math.exp(-(want > keepLift || now < best - .25 ? 9 : 2.5) * step));
    if (keepLift > .01) { tiltedView(camera, keepLift, chase, null); camera.rotateX(-keepLift); }
    // 詰まるときはすぐ寄せ、空くときはゆっくり引く（カメラが跳ばないように）
    const len = delta.length(), reach = len * safe;
    keepReach = keepReach < 0 || reach < keepReach ? reach : keepReach + (reach - keepReach) * (1 - Math.exp(-4 * step));
    if (len > 1e-4) safe = keepReach / len;
  } else if (keepLift > .01 && !show && !window.skyFixedCamera?.active) {
    // 登り切った後も、上から見ていた角度はゆっくり戻す（急に水平へ戻して跳ばないように）
    keepLift *= Math.exp(-4 * Math.min(.05, Math.max(0, dt))); keepReach = -1;
    tiltedView(camera, keepLift, chase, null); camera.rotateX(-keepLift);
  } else { keepLift = 0; keepReach = -1; }
  if(window.skyFixedCamera?.active&&window.skyFixedCamera.opaque){
    safe=window.skyFixedCamera.resolveCamera(pivot,wanted,dt);
    delta.copy(wanted).sub(pivot);camera.rotation.set(window.skyFixedCamera.pitch,window.skyFixedCamera.view.yaw,0);
  }
  if (room) {   // 決まった技（つながる道・滑って飛ぶ・登る道）と鉄棒・綱は、その技のカメラのまま。乗り越え・決め技・よじ登り・はしご・フックの間は、ふだんと同じに空いている側を選ぶ（plain・climbView）
    const playDt = sky.modeRef() === 'play' ? dt : 0, lean = seen?.lean || 0, live = room.live, plain = climbView && (leaping || !!glow?.on) && !seen?.on() && !fling?.on, busy = !!seen?.on() || lean > .01 || (!!glow?.on || leaping) && !plain || !!fling?.on || !!pack && pack.k > .05 || !['normal', 'slide', 'wallrun'].includes(c.state) && !(climbView && (c.state === 'ledge' || c.state === 'ladder' || c.state === 'hook'));
    thinPass = Math.min(.35, Math.max(0, thinPass + (thinWas ? -playDt : playDt * 1.5)));   // 細い物が 0.35 秒より長く重なり続けたら（立ち止まった所など）、壁と同じに数えて逃げる
    const got = live.plan(playDt, (side, lift, wide = 0) => { sideK = side; sideAdd = wide; blocker = null; const long = tiltedView(camera, Math.max(lift, lean), chase, null); return safe < 1 ? long * safe : climbView ? Math.max(long, room.ROOM.goal) : long; }, { canLift: !!window.skyFollowCamera?.active, free: !busy, through: beyond });
    const tilt = Math.max(got.lift, lean); sideK = got.side; sideAdd = got.wide; blocker = null; thinSeen = false;
    const len = tiltedView(camera, tilt, chase, null); thinWas = thinSeen; if (tilt > .001) camera.rotateX(-tilt);
    if (len > 1e-4) {
      const want = len * safe; room.block = blocker;
      if (busy && seen && !(live.cut > .06)) { safe = seen.reach(want, playDt) / len; live.sync(len * safe); }
      else {
        const far = live.reach(want, playDt, !busy && safe < 1 ? Math.min(len, Math.max(beyond(), live.held)) : 0);   // 後ろが壁なら、寄らずに壁の向こうに居る
        safe = far / len; cutTo(far, want, len); seen?.sync(far);
      }
    }
  } else {
    window.skyCamRoom?.live.reset(show || keepHold ? delta.length() * safe : -1);
  if (seen?.lean && !show && !fixedClear && !keepHold) { tiltedView(camera, seen.lean, chase, null); camera.rotateX(-seen.lean); }
  if (seen && !show && !fixedClear && !keepHold && delta.length() > 1e-4) safe = seen.reach(delta.length() * safe, sky.modeRef() === 'play' ? dt : 0) / delta.length();   // 技の間：空きが広がるときはゆっくり離れる（詰まる・空くをくり返す壁ぎわで、カメラが前後しない）
  }
  if (cutNear) camera.updateProjectionMatrix();
  camera.position.copy(pivot).addScaledVector(delta, safe);
  // 12/26 その 2：かわしの間は、人の体の真ん中が画面の下へ外れないように、見下ろす角度を足す（後ろの壁・屋根で寄ると、頭の上を通り越して前だけを見ていた）。描画だけ。
  {
    let need = 0;
    if (show && !window.skyFixedCamera?.active) {
      camera.updateMatrixWorld(); aimAt.set(c.pos.x, c.pos.y + .9 + Math.min(0, window.skyZombieVault?.pose?.()?.shift?.y || 0), c.pos.z).applyMatrix4(camera.matrixWorldInverse);
      const low = Math.atan2(-aimAt.y, Math.max(.2, -aimAt.z)), most = Math.atan(SHOW_LOW * Math.tan(camera.fov * Math.PI / 360));
      need = Math.max(0, Math.min(1.1, low - most));
    }
    showAim += (need - showAim) * (1 - Math.exp(-(need > showAim ? 22 : 6) * Math.min(.05, Math.max(0, dt))));
    if (showAim > .002) camera.rotateX(-showAim); else showAim = 0;
  }
  if (pack && !show) camera.rotateX(-pack.tilt * safe); window.skyChasePack?.lens(camera);
  if (rush?.roll) camera.rotateZ(rush.roll * Math.max(0, Math.min(1, (safe - .3) / .4)));   // 壁で寄っているときは傾けない
  camera.updateMatrixWorld(); if (cutNear) { cutPlace.copy(camera.position); cutWalls?.draw(camera, sky.near, aimChest.set(c.pos.x, c.pos.y + .95, c.pos.z)); } else cutWalls?.hide();
  const follow = window.skyFollowCamera?.active;
  // Hide the avatar before it fills the view, with a wider return threshold
  // so a wall edge does not flicker between a full body and first person.
  const distance = delta.length() * safe;
  // かわしの間は 0.9 m まで三人称のまま（dodge-show.js の closeMin）。
  // 真上から見下ろしているときは頭の上 0.6 m まで（体は頭頂と肩しか近くに来ない）。
  const closeMin = show ? (showLift > .6 ? Math.min(.6, show.closeMin) : show.closeMin) : 0;
  // 寺の塔の登りの取っ手（view: 'keep'）は 0.9 m まで三人称のまま（体は手と頭が近いだけ。上から見下ろしている）
  closeFollowView = (!!follow || !!room) && distance < (show ? (closeFollowView ? closeMin + .2 : closeMin) : keepHold ? (closeFollowView ? 1.1 : .9) : room ? (closeFollowView ? room.ROOM.show : room.ROOM.hide) : closeFollowView ? 1.95 : 1.65);
  const close = window.skyAscent?.active || window.skyWallKicks?.active ? distance < .8 /* 塔へ登る道の技（temple-ascent.js）：軒の下でカメラが詰まっても、体は消さない */ : follow || room ? closeFollowView : show ? distance < closeMin : keepHold ? distance < .9 : safe <= .28;
  // Invulnerability blink hides the body and its held weapon together.
  // The held weapon is holstered while the arms are busy pushing a zombie off.
  const blinkOff = !!window.skyBite?.blinkOff, holster = !!window.skyBite?.holster || !!window.skyAscent?.hands || !!window.skySouthLine?.hands;
  updateWorldWeapon(!close && !blinkOff && !holster,dt);
  if (holder) holder.visible = !close && !blinkOff;
  occludedHuman?.update(!!window.skyFixedCamera?.active&&window.skyFixedCamera.opaque&&!close&&!blinkOff&&window.skyFixedCamera.bodyOccluded(camera.position));
  window.skyBite?.body(holder, !close && !blinkOff);
  if (window.skyScarf) window.skyScarf.frame(dt, !close && !blinkOff && !!holder, neckWorld(), (holder?.rotation.y || 0) - 1.25 * slidePose);   // 滑りの間は体の向きを回してあるので、胸の向きへ戻す
  window.skyStrike?.frame?.(dt, !close && !blinkOff && !!holder?.visible, limbWorld);   // 12/25 一撃の手の光・蹴りの筋
  if (worldWeapon && (close || blinkOff || holster)) worldWeapon.visible = false;
  if (ls) ls.root.visible = close && !follow && !!sky.U.showBody;
  for (const arm of mr) arm.root.visible = close && !follow && !!sky.U.showBody;
  document.body.dataset.skyHumanView = close ? 'first-collision' : 'third';
  document.body.dataset.skyHumanCameraClearance = safe.toFixed(2);
  window.skyCameraClearance = safe;
  // A squeezed follow view prioritizes the landing area over body/weapon overlays.
  window.skyFirstPersonView?.update(dt, !close || !!follow);
}
// 体のいちばん低い所の高さ（いまの姿勢・回り。乗り越えの技の間だけ）。頂点は 3 つに 1 つ見る（数 mm の差）。
const lowPoint = new Vector3(); var leapOut = 0, leapPitch = 0, leapLift = 0, gapOff = 0;   // 乗り越えの技の終わりの残り（1 → 0）
function lowestPoint() {
  const mesh = morphMeshes.find(node => node.name.startsWith('Body_mesh')); if (!mesh || !holder) return holder?.position.y ?? 0;
  holder.updateMatrixWorld(true);
  const p = mesh.geometry.attributes.position, morph = mesh.geometry.morphAttributes.position || [], w = mesh.morphTargetInfluences || [], live = [];
  for (let j = 0; j < w.length; j++) if (Math.abs(w[j]) > .004 && morph[j]) live.push([morph[j], w[j]]);
  let low = Infinity;
  for (let i = 0; i < p.count; i += 3) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); for (const [m, k] of live) { x += m.getX(i) * k; y += m.getY(i) * k; z += m.getZ(i) * k; }
    lowPoint.set(x, y, z); low = Math.min(low, mesh.localToWorld(lowPoint).y);
  }
  return low;
}
// 首の後ろの点（いまの姿勢。12/23、runner-scarf.js が布の付け根に使う）：体の頂点 1 つを、効いているモーフの分だけ動かして世界へ。
let neckAt = null; const neckPoint = new Vector3();
function neckWorld() {
  if (!holder || !model) return null;
  if (!neckAt || neckAt.model !== model) {
    const mesh = morphMeshes.find(node => node.name.startsWith('Body_mesh')); if (!mesh) return null;
    const p = mesh.geometry.attributes.position, morph = mesh.geometry.morphAttributes.position; let top = -Infinity, best = Infinity, index = 0;
    const unarmed = morph?.[mesh.morphTargetDictionary?.[motion?.clips.jump?.frames?.[0]]], y = i => p.getY(i) + (unarmed ? unarmed.getY(i) : 0), x = i => p.getX(i) + (unarmed ? unarmed.getX(i) : 0), z = i => p.getZ(i) + (unarmed ? unarmed.getZ(i) : 0);
    for (let i = 0; i < p.count; i++) top = Math.max(top, y(i));
    for (let i = 0; i < p.count; i++) { const d = Math.hypot(x(i), (y(i) - top * .82) * 1.5, z(i) + .16); if (d < best) { best = d; index = i; } }
    neckAt = { model, mesh, index, morph };
  }
  const { mesh, index, morph } = neckAt, p = mesh.geometry.attributes.position; neckPoint.set(p.getX(index), p.getY(index), p.getZ(index));
  const w = mesh.morphTargetInfluences; if (morph && w) for (let j = 0; j < w.length; j++) if (w[j]) { const m = morph[j]; if (m) { neckPoint.x += m.getX(index) * w[j]; neckPoint.y += m.getY(index) * w[j]; neckPoint.z += m.getZ(index) * w[j]; } }
  holder.updateMatrixWorld(true); return mesh.localToWorld(neckPoint);
}
// 手先・足先の点（いまの姿勢。12/25、strike-view.js の光が読む）：体の頂点 4 つを、neckWorld と同じやり方で世界へ。立ち姿（腕を下ろした形）の手首・つま先に一番近い頂点。
let limbAt = null; const limbPoints = { rh: new Vector3(), lh: new Vector3(), rf: new Vector3(), lf: new Vector3() }, LIMB = { rh: [-.545, 1.08, -.03], lh: [.545, 1.08, -.03], rf: [-.25, .06, .14], lf: [.25, .06, .14] };
function limbWorld() {
  if (!holder || !model) return null;
  if (!limbAt || limbAt.model !== model) {
    const mesh = morphMeshes.find(node => node.name.startsWith('Body_mesh')); if (!mesh) return null;
    holder.updateMatrixWorld(true); const p = mesh.geometry.attributes.position, morph = mesh.geometry.morphAttributes.position, unarmed = morph?.[mesh.morphTargetDictionary?.[motion?.clips.jump?.frames?.[0]]], toModel = model.matrixWorld.clone().invert().multiply(mesh.matrixWorld), v = new Vector3(), index = {}, best = {};
    for (const k in LIMB) best[k] = Infinity;
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i) + (unarmed ? unarmed.getX(i) : 0), p.getY(i) + (unarmed ? unarmed.getY(i) : 0), p.getZ(i) + (unarmed ? unarmed.getZ(i) : 0)).applyMatrix4(toModel);
      for (const k in LIMB) { const d = Math.hypot(v.x - LIMB[k][0], v.y - LIMB[k][1], v.z - LIMB[k][2]); if (d < best[k]) { best[k] = d; index[k] = i; } } }
    limbAt = { model, mesh, index, morph, best };
  }
  const { mesh, index, morph } = limbAt, p = mesh.geometry.attributes.position, w = mesh.morphTargetInfluences || []; holder.updateMatrixWorld(true);
  for (const k in LIMB) limbPoints[k].set(p.getX(index[k]), p.getY(index[k]), p.getZ(index[k]));
  if (morph) for (let j = 0; j < w.length; j++) if (w[j]) { const m = morph[j]; if (m) for (const k in LIMB) { const i = index[k], q = limbPoints[k]; q.x += m.getX(i) * w[j]; q.y += m.getY(i) * w[j]; q.z += m.getZ(i) * w[j]; } }
  for (const k in LIMB) mesh.localToWorld(limbPoints[k]);
  limbPoints.best = limbAt.best; return limbPoints;
}
function getMuzzleWorld() {
  if(choice!=='unity'||view!=='third'||!worldWeapon?.visible||!holder?.visible)return null;
  worldWeapon.updateMatrixWorld(true);return worldWeapon.localToWorld(heldWeapon.muzzle.clone());
}
function prepareShot(origin,direction,distance) {
  landingRoll.cancel();
  airTrick.cancel();
  window.skyZombieVault?.cancel();
  landTime = 0;
  // 12/29 カメラが壁の向こうに居る間（camera-room.js）：狙う相手が無い弾は、描いていない壁の手前から先で当たる所へ。
  //   体を描かないコマ（噛まれた後の点滅）でも同じ＝下の return より先に。描き始める所が横の家の中なら（当たりまで 0 m）、人の胸から（前は弾が後ろへ飛んだ）
  if(cutNear&&origin.distanceToSquared(camera.position)<.01){const range=sky.wpc().range||90,ray=p=>sky.raycast(p.x,p.y,p.z,direction.x,direction.y,direction.z,range);let from=window.skyCamRoom.start(camera,direction,true),hit=ray(from);if(hit&&hit.t<.02){from=aimChest.set(c.pos.x,c.pos.y+1.3,c.pos.z);hit=ray(from);}origin.copy(from);distance=hit?hit.t:range;}
  if(choice!=='unity'||view!=='third'||!holder?.visible||!aimRig)return null;
  // Airborne fire remains available: it takes over the hands from the reach
  // animation on this same frame, before the muzzle/ray are calculated.
  c.swingFlight = null; c.swingFall = null;
  // A practice warp/respawn can be noticed during this same update. Keep the
  // in-flight shot's aim point even when the previous movement pose resets.
  const target=origin.clone().addScaledVector(direction,distance);
  // 11/25: against a wall (wall run, the closer camera) the shot's hit can lie level with the runner, behind the gun,
  // which turned the drawn gun around. Only then does the drawn gun look 1.2 m past the runner along the same line;
  // an ordinary hit in front of the gun is untouched, and the shot itself (muzzle to the real hit, below) never changes.
  const past=(c.pos.x-origin.x)*direction.x+(c.pos.y+c.eye-origin.y)*direction.y+(c.pos.z-origin.z)*direction.z;
  shotTarget=distance<past+.6?origin.clone().addScaledVector(direction,past+1.2):target;shotTime=0;update(0,true);
  const muzzle=getMuzzleWorld();if(!muzzle)return null;
  const corrected=target.clone().sub(muzzle).normalize();
  document.body.dataset.skyHumanShot=JSON.stringify({origin:muzzle.toArray(),direction:corrected.toArray(),target:target.toArray(),gripError:+document.body.dataset.skyHumanGripError,aimError:+document.body.dataset.skyHumanAimError});
  return {origin:muzzle,direction:corrected};
}
// A decoy shares immutable geometry with the runner, but owns its pose,
// materials and animation weights. No second model download is needed.
function createDecoyAvatar(color = 0xff68e2) {
  if (!holder || !model) return null;
  const root = holder.clone(true), meshes = [];
  root.name = 'Player hologram twin'; root.visible = true;
  const material = color === null ? null : new Geom.Basic({ color, transparent: true, opacity: .72, depthWrite: false, fog: false, toneMapped: false, blending: 1 });
  root.traverse(node => {
    if (!node.isMesh) return;
    if (material) node.material = material; node.castShadow = node.receiveShadow = false;
    node.frustumCulled = false;
    if (node.morphTargetInfluences) { node.morphTargetInfluences = [...node.morphTargetInfluences]; meshes.push(node); }
  });
  return { root, material,
    // 12/20: 記録した姿勢をそのまま（名前と 0〜1 の位置）。無い名前なら false を返し、呼んだ側は前の近似（animate）へ戻る。
    pose(name, phase) {
      const clip = motion?.clips[name];
      if (!clip) return false;
      const sample = sampleClip(clip, Math.max(0, Math.min(.9999, phase)));
      for (const mesh of meshes) {
        mesh.morphTargetInfluences.fill(0);
        const a = mesh.morphTargetDictionary[clip.frames[sample.lo]], b = mesh.morphTargetDictionary[clip.frames[sample.hi]];
        if (a !== undefined) mesh.morphTargetInfluences[a] += 1 - sample.fraction;
        if (b !== undefined) mesh.morphTargetInfluences[b] += sample.fraction;
      }
      if (color === null && motion?.grips[name]) {
        const a = motion.grips[name][sample.lo], b = motion.grips[name][sample.hi];
        const point = new Vector3(...a.map((v, i) => v + (b[i] - v) * sample.fraction));
        root.updateMatrixWorld(true); return root.children[0].localToWorld(point);
      }
      return true;
    },
    animate(time, moving = true, state = 0) {
      const special = { 1: 'parkourJump', 2: 'slide', 3: 'parkourWallRight', 4: 'parkourVault', 5: 'parkourMantle', 6: 'parkourCatch', 9: 'ladder', 10: 'shoot' }[state];
      const key = motion?.clips[special] ? special : moving ? motion?.clips.parkourRun ? 'parkourRun' : 'runForward' : 'idle';
      const clip = motion?.clips[key];
      if (!clip) return;
      const sample = sampleClip(clip, (time / (clip.duration || .56)) % 1);
      for (const mesh of meshes) {
        mesh.morphTargetInfluences.fill(0);
        const a = mesh.morphTargetDictionary[clip.frames[sample.lo]], b = mesh.morphTargetDictionary[clip.frames[sample.hi]];
        if (a !== undefined) mesh.morphTargetInfluences[a] += 1 - sample.fraction;
        if (b !== undefined) mesh.morphTargetInfluences[b] += sample.fraction;
      }
      if (color === null && motion?.grips[key]) {
        const a = motion.grips[key][sample.lo], b = motion.grips[key][sample.hi];
        const point = new Vector3(...a.map((v, i) => v + (b[i] - v) * sample.fraction));
        root.updateMatrixWorld(true); return root.children[0].localToWorld(point);
      }
    },
    dispose() { root.removeFromParent(); material?.dispose(); }
  };
}
window.skyHumanView = { loadKnife: blastKnifeModel, update, select, cut: cutAt, getMuzzleWorld, prepareShot, createDecoyAvatar,
  // A scripted shot (blast jump): same shoot pose and muzzle flash as a real round.
  noteShot() { shotTime = 0; },
  createReplayAvatar: () => createDecoyAvatar(null),
  // 12/20: リプレイの記録（ghost-replay.js）：姿勢の名前・位置と、見た目の体の向き・傾き・ずれ（当たりの位置から）。三人称で体を描いている間だけ。
  get replayPose() {
    if (!holder || !replayClip) return null;   // 一人称のランは名前を空にする（カメラが近くて体を一瞬隠す間は記録を続ける）
    return { clip: replayClip, phase: replayPhase, rx: holder.rotation.x, ry: holder.rotation.y, rz: holder.rotation.z,
      dx: holder.position.x - c.pos.x, dy: holder.position.y - c.pos.y, dz: holder.position.z - c.pos.z };
  },
  get aimWork() { return aimRig?.work || null; },
  get morphBindingWork() { return { revision: 'dictionary-cache-v1', builds: morphBindingBuilds,
    meshes: morphMeshes.length, entries: morphMeshes.reduce((sum, mesh) => sum + (morphBindings.get(mesh)?.entries.length || 0), 0) }; },
  get canAimBehind() { return canAimBehind() || cutNear > 0 && choice === 'unity' && view === 'third' && !!holder && !!aimRig; },   // カメラが壁の向こうに居る間は、体を描かないコマ（噛まれた後の点滅）でも胸から狙う
  // 狙うときの目の位置（本編の lkT・zd。tools/camera-room-patch.py）：カメラが壁の向こうに居る間は人の胸。カメラからだと、描いていない壁に遮られて、噛まれた直後の点滅・前転の間だけ狙いが合わなかった
  get aimEye() { return cutNear ? aimChest.set(c.pos.x, c.pos.y + 1.3, c.pos.z) : camera.position; },
  autoAimReady(target) {
    // Automatic fire waits for the body to unfold. A deliberate shot can still
    // interrupt through prepareShot immediately, as with other parkour poses.
    if (c.swingFall || c.swingFlight?.perfect && c.swingFlight.age < c.swingFlight.flipDuration) return false;
    if (airTrick.active || window.skyZombieVault?.active || window.skyFlowVault?.pose?.()) return false;
    if (!canAimBehind()) return true;
    const direction = Math.atan2(target.pos.x - c.pos.x, target.pos.z - c.pos.z);
    return holder?.visible && aimBlend > .96 && Math.abs(wrapAngle(direction - holder.rotation.y)) < 1.12;
  },
  get choice() { return choice; }, get view() { return view; },
  get firstPerson() { return firstPerson; },
  setFirstPerson(on) {
    firstPerson = !!on;
    try { localStorage.setItem(FIRST_PERSON_KEY, firstPerson ? '1' : '0'); } catch {}
    view = desiredView();
    sync();
    document.dispatchEvent(new CustomEvent('sky-first-person-change'));
  },
  get firstPersonRun() { return firstPersonRun; },
  resetRun() { firstPersonRun = false; },
  get isFiring() { return shotTime < .28; },
  get runStyle() { return parkourRunEnabled ? 'parkour' : 'existing'; },
  set runStyle(value) { parkourRunEnabled = value !== 'existing'; } };
sync();
if (choice === 'unity') loadHuman();
