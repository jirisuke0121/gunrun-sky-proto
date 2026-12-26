// Dog model (2026-12-06): the night script's dogs (night-events.js, Hard and above) get their own body.
//
// Until now a dog was the ordinary zombie drawn small and brown (zombie-types.js `dog`). This gives it a low-poly
// four-legged body: assets/zombie-dog.glb.gz, built by tools/dog/build_dog.py from the owner's ChatGPT sheets
// (four-view drawing for the shape, fur sheet for the texture). One skinned mesh with a rigid bone per part (body,
// neck, head, jaw, tail ×3, legs ×12) plus an ink hull on the same skin: 2 draws per dog.
//
// What it changes
//   look      the zombie keeps its own body object (zombie.m: the game, the climb rig, the character look and the
//             LOD code still find what they expect); the human mesh under it is hidden and the dog is hung under the
//             same root, behind a wrapper whose traverse stops at itself, so nothing that walks the body touches it.
//   motion    the page calls animate() instead of the human clip for a dog: gallop / trot / stand, bite, leap,
//             climb, fall, stun and death, all from the zombie's own state (pos, vel, act, atkT, stun, dead).
//   hits      a dog is long and low, not a 1.86 m column: hit() gives the page's ray test a body box and a head box
//             in the dog's own frame. Aim, blast and pellet centres use .5 m instead of 1.1 m (index.html).
//   rules     none. Speed, health, budget and routing are zombie-types.js / night-events.js as before.
//
// If the model is not loaded yet (or the browser cannot unpack gzip) the dog stays the old small brown zombie.
//   ?dogModel=0   off (the stand-in), for comparison
(() => {
  const query = new URLSearchParams(location.search);
  const URL_GZ = './assets/zombie-dog.glb.gz?v=20261214-dog-v2';
  const SCALE = 1.1;            // the sheet is a .62 m-shouldered dog; next to ~2 m zombies a little more reads better
  const stats = { loaded: false, failed: '', attached: 0, hits: 0, heads: 0 };
  let template = null, loading = null;

  const off = query.get('dogModel') === '0';
  const touch = () => document.documentElement.classList.contains('touch');
  const outlineQuery = query.get('charOutline');
  const outlineOn = () => outlineQuery === '1' || (outlineQuery !== '0' && !touch());   // the zombies' own rule (character-look.js)

  function load() {
    if (off || template || loading) return loading;
    if (typeof T2 === 'undefined' || !T2.GLTFLoader || typeof window.skyGunzip !== 'function') { stats.failed = 'unsupported'; return null; }
    loading = fetch(URL_GZ)
      .then(r => { if (!r.ok) throw new Error('http ' + r.status); return window.skyGunzip(r); })
      .then(buffer => new Promise((ok, fail) => new T2.GLTFLoader().parse(buffer, '', ok, fail)))
      .then(gltf => {
        const sky = window.__skyInternals;
        gltf.scene.traverse(node => {
          if (!node.isMesh) return;
          if (node.name === 'DogInk') {
            // flat ink drawn from the back faces of the pushed-out copy: the line around the silhouette
            node.material = new sky.Geom.Basic({ color: 0x2b2220, side: 1 });
            node.castShadow = false; node.receiveShadow = false; node.userData.dogInk = true;
          } else {
            const m = node.material;
            // the zombies are lit partly by their own texture (index.html: emissiveMap = map, .3)
            if (m.map) { m.emissive?.set?.(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = .3; }
            m.flatShading = true; m.needsUpdate = true;
            node.castShadow = true;
          }
          node.frustumCulled = false;
        });
        template = gltf.scene; stats.loaded = true;
        return template;
      })
      .catch(error => { stats.failed = String(error && error.message || error); loading = null; return null; });
    return loading;
  }

  const ready = () => !!template;

  // Called by zombie-types.js dressDog() as the body is created. true: the dog body is in use.
  function attach(zombie) {
    if (!template || !zombie?.m?.root) return false;
    const sky = window.__skyInternals, root = zombie.m.root;
    for (const child of root.children) child.visible = false;     // the human mesh (and anything hung on it)
    const wrapper = new sky.Geom.Group(), body = T2.clone(template);
    wrapper.name = 'Dog body'; wrapper.add(body);
    wrapper.traverse = function (callback) { callback(this); };  // tints, LOD, hulls and shadows walk the root: not into the dog
    root.add(wrapper);
    const bones = {};
    body.traverse(node => { if (node.name.startsWith('dog_')) bones[node.name.slice(4)] = node; if (node.userData?.dogInk) node.visible = outlineOn(); });
    zombie.dogBody = { wrapper, body, bones, ph: Math.random() * 6.28, t: Math.random() * 10, pose: {}, deadL: 0 };
    stats.attached++;
    return true;
  }

  // ---- motion --------------------------------------------------------------------------------------------------
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const KEYS = ['bodyX', 'bodyZ', 'bodyY', 'neckX', 'neckY', 'headX', 'headZ', 'jawX', 't1X', 't1Y', 't2X', 't3X',
    'fuR', 'flR', 'fpR', 'fuL', 'flL', 'fpL', 'huR', 'hlR', 'hpR', 'huL', 'hlL', 'hpL', 'drop'];
  function animate(z, dt, spd) {
    const d = z.dogBody; if (!d) return;
    const b = d.bones, root = z.m.root, s = root.scale;
    d.wrapper.scale.set(SCALE / (s.x || 1), SCALE / (s.y || 1), SCALE / (s.z || 1));
    // 飛びつき（12/15、dog-pounce.js）：宙の高さは包みだけ上げる（エンジンの位置は床のまま）。
    // 前へ出すのは噛みつきの溜め（stumble-pose.js の dogWindup）が描くときだけ（z だけ書く）。
    const lift = window.skyDogPounce?.height(z, dt) || 0; d.air = lift;
    d.back = z.skyPounce?.back || 0;   // 12/15 夜 2：見た目の犬は人へ等速で近づく（エンジンの位置より後ろ。包みの +Z＝犬の後ろ）
    d.wrapper.position.set(0, lift / (s.y || 1), d.back / (s.z || 1));
    if (z.skyLeap?.spin) { const a = z.skyLeap.spin, c = .5; d.wrapper.rotation.x = a; d.wrapper.position.y += (c - c * Math.cos(a)) / (s.y || 1); d.wrapper.position.z -= c * Math.sin(a) / (s.z || 1); d.spun = true; } else if (d.spun) { d.wrapper.rotation.x = 0; d.spun = false; }   // 胸を前から蹴られるので、鼻先が上がる向きへ回る
    d.t += dt;
    const t = d.t, act = z.act, climbing = !!(act && act.segments), air = !z.onGround && !act && !z.dead;
    const run = clamp((spd - 1.5) / 3.5, 0, 1), move = clamp(spd / 1.5, 0, 1);
    d.ph += dt * (3 + spd * 1.55);
    const ph = d.ph, P = {};
    for (const k of KEYS) P[k] = 0;
    // standing: breath, a slow wag, the jaw just open (fangs show)
    P.jawX = -.14; P.t1X = -.1; P.t1Y = Math.sin(t * 7) * .22 * (1 - move); P.bodyY = Math.sin(t * 2.2) * .004;
    // gait: a trot that turns into a rotary gallop (front pair close together, hind pair half a stride later)
    if (move > 0) {
      const amp = .32 + .5 * run, legs = [['R', 0], ['L', .55 + .45 * (1 - run) * 1.2]];
      for (const [side, lag] of legs) {
        const f = ph + lag, h = ph + Math.PI + lag * (run ? .6 : 1);
        P['fu' + side] = Math.sin(f) * amp * move;
        P['fl' + side] = -Math.max(0, Math.cos(f)) * (.5 + .7 * run) * move;
        P['fp' + side] = -Math.max(0, Math.cos(f - .5)) * .5 * move;
        P['hu' + side] = Math.sin(h) * amp * .95 * move;
        P['hl' + side] = Math.max(0, Math.cos(h)) * (.45 + .6 * run) * move;
        P['hp' + side] = -Math.max(0, Math.cos(h + .4)) * .55 * move;
      }
      P.bodyX = Math.sin(ph + .7) * .09 * run;                       // the back rocks once a stride at a gallop
      P.bodyY += Math.abs(Math.sin(ph)) * (.012 + .03 * run) * move;
      P.neckX = -.28 * run - P.bodyX * .7;                           // head low and level when it runs
      P.headX = .12 * run;
      P.t1X = -.1 - .3 * run; P.t1Y += Math.sin(ph) * .12 * move; P.t2X = .05 * run;
    }
    // the bite: lunge, head down, jaw snapping
    const big = z.dead ? null : z.skyLeap;   // 12/26 大跳び（big-leap.js）：沈む → 体を伸ばして跳ぶ → 蹴られて回る
    const leap = big ? null : window.skyDogPounce?.pose ? window.skyDogPounce.pose(z) : null;   // 合わせた後も宙を進む間は跳びの姿勢のまま（12/15 夜）
    if (leap != null) {
      // 飛びつき：踏み切りで鼻先を上げ、前脚を前へ・後ろ脚を後ろへ伸ばして宙を渡り、落ちながら鼻先を下げて口を開ける
      P.bodyX = .25 * (1 - 2 * leap); P.neckX = -.1 - .2 * leap; P.headX = -.1 * leap; P.jawX = -.2 - .5 * leap;
      P.fuR = P.fuL = .9 + .2 * leap; P.flR = P.flL = -.25; P.fpR = P.fpL = 0;
      P.huR = P.huL = -.9 + .3 * leap; P.hlR = P.hlL = .3; P.hpR = P.hpL = -.3; P.t1X = -.45; P.t1Y = 0;
    } else if (z.atkT > 0 && !z.dead) {
      P.bodyX = -.14; P.neckX = -.15; P.headX = -.1; P.jawX = -.15 - .45 * Math.abs(Math.sin(t * 15));
      P.fuR = P.fuL = .25; P.huR = P.huL = -.2;
    } else if (z.reach || z.bash) {
      P.jawX = -.2 - .3 * Math.abs(Math.sin(t * 11)); P.neckX = .1;
    }
    if (climbing) {
      // up a wall: body tipped nose-up, the front paws clawing in turn, the hind legs pushing
      const c = Math.sin(t * 11);
      P.bodyX = 1.05; P.neckX = -.35; P.headX = -.2; P.bodyY = .06;
      P.fuR = 1.2 + c * .45; P.fuL = 1.2 - c * .45; P.flR = -.6 - c * .3; P.flL = -.6 + c * .3;
      P.huR = -.25 + c * .3; P.huL = -.25 - c * .3; P.hlR = P.hlL = .5;
      P.t1X = .3; P.t1Y = 0;
    } else if (big) {
      if (big.phase === 'crouch' && big.run > 1) { const c = Math.min(1, big.p * 2.2); P.drop = .08 * c; P.neckX += .18 * c; P.jawX = -.55 * c; P.t1X = .2; }   // 走りながら低く構える
      else { for (const k of KEYS) P[k] = 0; P.jawX = -.55; P.t1X = -.4; }
      if (big.phase === 'crouch' && big.run > 1) { /* 上のまま */ } else if (big.phase === 'crouch') {   // 沈む：前を低く、後ろ脚をたたんで溜める。体が細かく震える
        const c = Math.min(1, big.p * 2.2), sh = Math.sin(t * 46) * .02 * c; P.drop = .15 * c; P.bodyX = -.12 * c; P.neckX = .22 * c; P.headX = -.2 * c + sh; P.bodyZ = sh; P.fuR = P.fuL = .5 * c; P.flR = P.flL = -.85 * c; P.huR = P.huL = .45 * c; P.hlR = P.hlL = .75 * c; P.hpR = P.hpL = -.6 * c; P.jawX = -.25 - .3 * c; P.t1X = .25;
      } else if (big.phase === 'flung') {   // 蹴られた：首が先にのけぞり、体が折れ、脚は力なく振られる
        const a = big.age || 0, w = Math.max(0, 1 - a / .22), f = Math.min(1, a / .10), sw = Math.sin(a * 17) * Math.max(.25, 1 - a), sd = big.side || 1; P.neckX = mix(-.12, .75, f) * (.45 + .55 * w); P.headX = .55 * f * (.4 + .6 * w); P.neckY = .5 * sd * f; P.jawX = -.5; P.bodyX = -.28 * f; P.bodyZ = .22 * sd * f;
        P.fuR = mix(1.15, .15, f) + .5 * sw; P.fuL = mix(1.0, -.1, f) - .45 * sw; P.flR = P.flL = -.8 * f; P.fpR = P.fpL = -.4 * f; P.huR = mix(-.65, .1, f) - .5 * sw; P.huL = mix(-.5, .3, f) + .45 * sw; P.hlR = P.hlL = .75 * f; P.hpR = P.hpL = -.3; P.t1X = .5 * sw;
        if (big.slam > 0) { const q = Math.max(0, 1 - big.slam / .22); P.fuR = mix(P.fuR, 1.5, q); P.fuL = mix(P.fuL, 1.2, q); P.huR = mix(P.huR, -1.0, q); P.huL = mix(P.huL, -.7, q); P.neckX = mix(P.neckX, -.5, q); P.bodyX -= .2 * q; }   // 壁に背中から当たって、脚が投げ出される
        const l = big.roll || 0; if (l) { const D = { bodyX: 0, bodyZ: 1.45, drop: .33, fuR: .35, fuL: .2, huR: -.3, huL: -.15, flR: -.1, flL: -.1, hlR: 0, hlL: 0, hpR: 0, hpL: 0, fpR: 0, fpL: 0, neckX: -.25, neckY: 0, headX: 0, jawX: -.45, t1X: .25 }; for (const k in D) P[k] = mix(P[k] || 0, D[k], l); } }   // 横倒しで落ちる（倒れた形と同じ）
      else {   // 宙：後ろ脚で蹴り出して伸びる → 前脚を前へ伸ばし、後ろ脚を腹の下へ引き付ける → 口を開けて噛みにいく
        const s = big.p, g = (a, b) => { const t = Math.max(0, Math.min(1, (s - a) / (b - a))); return t * t * (3 - 2 * t); }, reach = g(.05, .45), tuck = g(.35, .85), bite = g(.6, 1), j = Math.sin(t * 23) * .05;
        P.bodyX = mix(.34, -.20, g(0, 1)); P.neckX = mix(.10, -.26, bite) + j * .4; P.headX = mix(-.10, .16, bite); P.jawX = mix(-.20, -.80, bite); P.fuR = mix(-.10, 1.25, reach) + j; P.fuL = mix(.10, 1.05, reach) - j; P.flR = P.flL = mix(-1.0, -.12, reach); P.fpR = P.fpL = mix(-.4, .15, reach);
        P.huR = mix(-1.25, .30, tuck); P.huL = mix(-1.05, .45, tuck); P.hlR = P.hlL = mix(.10, .85, tuck); P.hpR = P.hpL = mix(.1, -.55, tuck); P.t1X = -.45 + j * 2; }
    } else if (act) {
      // a leap between footholds: stretched out front and back
      const up = clamp((z.vel?.y || 0) / 6, -1, 1);
      P.bodyX = .25 * up; P.fuR = P.fuL = .95; P.flR = P.flL = -.2; P.huR = P.huL = -.85; P.hlR = P.hlL = .35; P.hpR = P.hpL = -.3;
      P.neckX = -.1; P.t1X = -.45;
    } else if (air || z.fall || (d.air > .05 && leap == null)) {
      P.fuR = .55; P.fuL = .35; P.flR = P.flL = -.4; P.huR = -.45; P.huL = -.6; P.hlR = P.hlL = .5; P.t1X = -.5; P.jawX = -.35;
    }
    if (z.stun > 0 && !z.dead && !z.biteCrowd && leap == null && !big) {
      P.bodyZ = Math.sin(t * 18) * .18; P.neckY = Math.sin(t * 13) * .4; P.jawX = -.4;
    }
    if (z.h < 1 && !z.dead) { P.drop = .16; P.fuR = P.fuL = P.huR = P.huL = 0; P.flR = P.flL = -.8; P.hlR = P.hlL = .8; }
    // death: over onto its side, legs stiff, jaw slack
    if (z.dead) {
      if (z.dogDown) d.deadL = 1;   // もう横倒しになっている（立ち直してから倒れない）
      d.deadL = Math.min(1, d.deadL + dt * 4);
      const l = d.deadL;
      for (const k of KEYS) P[k] = 0;
      P.bodyZ = 1.45 * l; P.drop = .33 * l; P.fuR = .35; P.fuL = .2; P.huR = -.3; P.huL = -.15; P.flR = P.flL = -.1;
      P.neckX = -.25 * l; P.jawX = -.45; P.t1X = .25;
    } else d.deadL = 0;
    // ease toward the pose (fast enough to keep the gait, slow enough to blend between states)
    const k = 1 - Math.exp(-dt * (z.dead ? 10 : 22)), Q = d.pose;
    for (const key of KEYS) Q[key] = (Q[key] ?? P[key]) + (P[key] - (Q[key] ?? P[key])) * k;
    b.body.rotation.set(Q.bodyX, 0, Q.bodyZ); b.body.position.y = .47 + Q.bodyY - Q.drop;
    b.neck.rotation.set(Q.neckX, Q.neckY, 0); b.head.rotation.set(Q.headX, 0, Q.headZ); b.jaw.rotation.x = Q.jawX;
    b.tail1.rotation.set(Q.t1X, Q.t1Y, 0); b.tail2.rotation.set(Q.t2X, Q.t1Y * .6, 0); b.tail3.rotation.set(Q.t3X, Q.t1Y * .5, 0);
    for (const side of ['R', 'L']) {
      b['fu' + side].rotation.x = Q['fu' + side]; b['fl' + side].rotation.x = Q['fl' + side]; b['fp' + side].rotation.x = Q['fp' + side];
      b['hu' + side].rotation.x = Q['hu' + side]; b['hl' + side].rotation.x = Q['hl' + side]; b['hp' + side].rotation.x = Q['hp' + side];
    }
  }

  // ---- hits ----------------------------------------------------------------------------------------------------
  // The page's ray test against a dog: boxes in the dog's own frame (nose toward -Z), the ray turned into it.
  // box(ox,oy,oz, dx,dy,dz, minX,minY,minZ, maxX,maxY,maxZ, maxT) -> distance or -1 (index.html's Oa).
  function hit(z, origin, dir, maxT, box) {
    const k = SCALE, c = Math.cos(z.yaw), sn = Math.sin(z.yaw);
    const rx = origin.x - z.pos.x, ry = origin.y - z.pos.y - (z.dogBody?.air || 0), rz = origin.z - z.pos.z;   // 飛びつきの宙の高さも当たりに
    const ox = rx * c - rz * sn, oz = rx * sn + rz * c - (z.dogBody?.back || 0), dx = dir.x * c - dir.z * sn, dz = dir.x * sn + dir.z * c;
    if (z.dead) return null;
    let best = null;
    const head = box(ox, ry, oz, dx, dir.y, dz, -.095 * k, .6 * k, -.66 * k, .095 * k, .96 * k, -.3 * k, maxT);
    if (head >= 0 && head < maxT) best = { t: head, head: true };
    const lim = best ? best.t : maxT;
    const torso = box(ox, ry, oz, dx, dir.y, dz, -.13 * k, 0, -.34 * k, .13 * k, .66 * k, .38 * k, lim);
    if (torso >= 0 && torso < lim) best = { t: torso, head: false };
    if (best) { stats.hits++; if (best.head) stats.heads++; }
    return best;
  }

  // Fetch the model when the page is idle (85 KB): it must be ready before the first dog stage (0:45 on Hard).
  const start = () => (window.requestIdleCallback ? requestIdleCallback(() => load(), { timeout: 4000 }) : setTimeout(load, 1500));
  if (!off) { if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true }); }

  window.skyDogModel = { load, ready, attach, animate, hit, stats, SCALE, aimHeight: .5, template: () => template };   // template: home-warm.js draws it once at home (12/19)
})();
