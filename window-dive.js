// 窓破りダイブ（旧市街、2026-11-11）。北西の角から、中央ブロック西面の窓へ跳び込む。
//   * 北西の階段の上（4.2 m）から東へ踏み切り台を張り出す。台の端から窓（西の壁、高さ 4〜7.2 m・幅 1.8 m）まで 3.6 m。
//   * 走って端で跳ぶ → ガラスを突き破る → 屋内の北の通路（4 m）に着地し、そのまま東へ15 m走り抜けられる。
//     足りなければ窓の下の縁につかまる。横にそれると壁に当たって路地（0 m）へ落ちる（ダメージなし、追手との差を失う）。
//   * 動きは通常の物理だけ（加速も自動操作もない）。ガラスは見た目と音だけで、当たり判定はない。1試合に1回割れる。
//   * 西→中央へ高所のまま戻る3本目の道（櫓、南西の窓に続く）。ゾンビは跳ばないので、階段で回り込む。
//   * 台は路地（0 m）から4.2 m。下からは登れない。
// 座標は x 東・y 上・z 南。
(() => {
  const WINDOW = { minX: -14, maxX: -13, minZ: -12.9, maxZ: -11.1, minY: 4, maxY: 7.2 };
  const PAD = { minX: -20.6, maxX: -17.6, minZ: -12.9, maxZ: -11.1, y: 4.2, thick: .3 };
  const PANE = { x: -14.04, minZ: WINDOW.minZ, maxZ: WINDOW.maxZ, minY: WINDOW.minY, maxY: WINDOW.maxY };
  const TINT = { pad: 0x8ea4bd, frame: 0xf0c53c };
  // 台の端で、速さ v で跳んだとき、窓の面（x = -14）での足と頭の高さ。early は端より手前で踏み切った距離。
  function entry(v = 6, jumpVel = 7.2, gravity = 20, early = 0, height = 1.75) {
    const t = (WINDOW.minX - PAD.maxX + early) / v, feet = PAD.y + jumpVel * t - .5 * gravity * t * t;
    return { seconds: t, feet, head: feet + height, sill: WINDOW.minY, lintel: WINDOW.maxY };
  }
  function build({ ne, jn }) {
    const tunnel = window.skyTowerTunnel;
    if (!tunnel) return null;
    // 窓: 西の外壁（塊）を、窓の形だけ抜く。上の 0.8 m（屋根の下）と左右の壁は残る。
    const cut = tunnel.cut(jn, WINDOW, b => b.type === 'mono' && !b.hidden && !b.tunnel && b.minX <= -13.99 && b.maxX <= -12.99 && b.maxZ <= -1);
    // 抜いた下の壁の天面（4.0 m）は塊なので、歩ける床を1枚張る（屋内の床と同じ高さ）。
    const sill = ne(WINDOW.minX, 3.8, WINDOW.minZ, WINDOW.maxX, 4, WINDOW.maxZ, 'slab'); sill.windowDive = 'sill';
    const pad = ne(PAD.minX, PAD.y - PAD.thick, PAD.minZ, PAD.maxX, PAD.y, PAD.maxZ, 'beam');
    pad.tint = TINT.pad; pad.windowDive = 'pad';
    for (const z of [WINDOW.minZ - .12, WINDOW.maxZ]) { // 窓枠の目印（窓の外側。開口は狭めない）
      const post = ne(-14.12, WINDOW.minY, z, -14, WINDOW.maxY, z + .12, 'beam'); post.tint = TINT.frame; post.windowDive = 'frame';
    }
    return { cut, pad };
  }
  window.SKY_WINDOW_DIVE = { WINDOW, PAD, PANE };
  window.skyWindowDive = { entry };
  window.buildWindowDive = build;

  addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || !window.skyOldTownSwingCourse || window.skyPracticeMode) return;
    const { c, U } = game, stats = window.__game.stats;
    const { Box, Mesh, Group, Basic } = game.Geom;
    const group = new Group(); group.name = 'Window dive';
    const orange = new Basic({ color: 0xffa21f });
    const glassMat = new Basic({ color: 0xa9dcff, transparent: true, opacity: .34, depthWrite: false });
    const w = PANE.maxZ - PANE.minZ, h = PANE.maxY - PANE.minY, zc = (PANE.minZ + PANE.maxZ) / 2, yc = (PANE.minY + PANE.maxY) / 2;
    const pane = new Mesh(new Box(.04, h, w), glassMat); pane.position.set(PANE.x, yc, zc); group.add(pane);
    // ガラスだと分かるように、斜めの白い筋を2本。
    const streakMat = new Basic({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false });
    const streaks = [[.25, -.3], [-.2, .25]].map(([dy, dz]) => { const m = new Mesh(new Box(.045, 1.1, .07), streakMat); m.position.set(PANE.x, yc + dy, zc + dz); m.rotation.x = .6; group.add(m); return m; });
    // 台の上の印: 両脇の線と、東（窓）へ向かう矢印、端の踏み切り線。
    const mark = (wx, dz, x, z) => { const m = new Mesh(new Box(wx, .03, dz), orange); m.position.set(x, PAD.y + .02, z); group.add(m); return m; };
    mark(PAD.maxX - PAD.minX, .08, (PAD.minX + PAD.maxX) / 2, PAD.minZ + .1); mark(PAD.maxX - PAD.minX, .08, (PAD.minX + PAD.maxX) / 2, PAD.maxZ - .1);
    mark(.14, PAD.maxZ - PAD.minZ, PAD.maxX - .1, zc);
    for (const x of [-20, -19.1, -18.2]) for (const side of [-1, 1]) { const s = mark(.6, .09, x, zc + side * .2); s.rotation.y = side * .62; }
    // 破片（使い回し）。
    // 2026-11-24: 18 thick blocks -> 40 thin pointed shards in two tones (some catch the light), and jagged glass left in the frame.
    const { BufferGeometry, Float32Attribute } = game.Geom;
    const shardMat = new Basic({ color: 0xcfeaff, transparent: true, opacity: .72, depthWrite: false, side: 2 }), glintMat = new Basic({ color: 0xffffff, transparent: true, opacity: .95, depthWrite: false, side: 2 });
    const triangle = (a, b, c2) => { const g = new BufferGeometry(); g.setAttribute('position', new Float32Attribute(new Float32Array([0, -a, -b, 0, a, -b * .3, 0, -a * .2, c2]), 3)); return g; };
    const shapes = [triangle(.07, .05, .16), triangle(.11, .07, .24), triangle(.05, .09, .12), triangle(.14, .05, .30)];
    const shards = Array.from({ length: 40 }, (_, i) => { const m = new Mesh(shapes[i % 4], i % 3 === 0 ? glintMat : shardMat); m.visible = false; m.frustumCulled = false; group.add(m); return { m, v: [0, 0, 0], spin: 0 }; });
    // What stays in the frame after the break: teeth of glass along the four edges (one mesh).
    const teeth = (() => { const at = [];
      const across = (y, z, dy, dz, wide) => at.push(0, y, z - wide, 0, y, z + wide, 0, y + dy, z + dz);     // on the top and bottom edges
      const along = (y, z, dz, dy, wide) => at.push(0, y - wide, z, 0, y + wide, z, 0, y + dy, z + dz);      // on the two side edges
      for (let k = 0; k < 9; k++) { const u = (k + .5) / 9, zz = PANE.minZ + u * w, yy = PANE.minY + u * h, len = .12 + .2 * ((k * 5) % 4) / 3, lean = .05 * (k % 3 - 1);
        across(PANE.maxY, zz, -len, lean, .08); across(PANE.minY, zz, len * .7, lean, .07); along(yy, PANE.minZ, len * .8, lean, .08); along(yy, PANE.maxZ, -len * .8, lean, .08); }
      const g = new BufferGeometry(); g.setAttribute('position', new Float32Attribute(new Float32Array(at), 3)); const m = new Mesh(g, shardMat); m.position.x = PANE.x; m.visible = false; m.frustumCulled = false; group.add(m); return m; })();
    game.ue.add(group);

    let broken = false, flying = 0, prevX = null, lastT = 0, diveT = 0;
    const playing = () => game.modeRef() === 'play' && !game.z.over;
    function restore() { broken = false; flying = 0; diveT = 0; pane.visible = true; teeth.visible = false; for (const s of streaks) s.visible = true; for (const s of shards) s.m.visible = false; }
    function smash(dir, y, z, speed, dive) {
      broken = true; flying = 1.3; pane.visible = false; teeth.visible = true; for (const s of streaks) s.visible = false;
      shards.forEach((s, i) => {
        // From around the body outward: the nearest pieces go with the runner, the outer ones burst sideways.
        const a = i * 2.399, r = .12 + .85 * ((i * 5) % 9) / 8;
        s.m.position.set(PANE.x, Math.min(PANE.maxY - .05, Math.max(PANE.minY + .05, y + .9 + Math.sin(a) * r)), Math.min(PANE.maxZ - .05, Math.max(PANE.minZ + .05, z + Math.cos(a) * r * .8)));
        s.v = [dir * (1.2 + speed * (.3 + .75 * ((i * 3) % 7) / 6)), .6 + 3.2 * ((i * 7) % 8) / 7 + Math.sin(a) * 1.2, Math.cos(a) * (1.2 + 2.6 * ((i * 11) % 5) / 4)];
        s.spin = 5 + i % 7 * 3; s.m.rotation.set(a, a * 1.7, a * .6); s.m.scale.setScalar(.8 + ((i * 13) % 6) / 5 * 1.1); s.m.visible = true;
      });
      game.Mn?.(.22, 5200, 1.1, .3, 'highpass'); game.Mn?.(.12, 2300, 3, .12, 'bandpass'); // 合成の割れる音
      c.shake = Math.max(c.shake || 0, dive ? .3 : .12);
      stats.windowBreaks = (stats.windowBreaks || 0) + 1;
      if (dive) stats.windowDives = (stats.windowDives || 0) + 1;
    }
    function step(dt) {
      if (game.z.t < lastT - .5 || (broken && !playing() && game.modeRef() !== 'pause')) restore(); // 試合のやり直し
      lastT = game.z.t;
      if (flying > 0) {
        flying -= dt;
        for (const s of shards) { if (!s.m.visible) continue; s.v[1] -= U.gravity * dt; s.m.position.x += s.v[0] * dt; s.m.position.y += s.v[1] * dt; s.m.position.z += s.v[2] * dt; s.m.rotation.x += s.spin * dt; s.m.rotation.z += s.spin * .7 * dt; if (flying <= 0 || s.m.position.y < 3.9) s.m.visible = false; }
      }
      const p = c.pos;
      // The dive pose (human-view.js, drawn only): from the jump at the pane until just after going through it.
      const toward = playing() && !broken && !c.onGround && c.vel.x > 3 && p.x > PANE.x - 3.4 && p.x < PANE.x + .2 && p.z > PANE.minZ - .2 && p.z < PANE.maxZ + .2 && p.y > PANE.minY - 1.3 && p.y < PANE.maxY;
      diveT = toward ? .3 : c.onGround || !playing() ? 0 : Math.max(0, diveT - dt);
      if (playing() && !broken && prevX !== null && (prevX - PANE.x) * (p.x - PANE.x) < 0 && Math.abs(p.x - prevX) < 1.5 &&
          p.z > PANE.minZ - .1 && p.z < PANE.maxZ + .1 && p.y > PANE.minY - .5 && p.y < PANE.maxY) {
        // 飛び込み = 外から、空中で入った。
        const dive = p.x > prevX && !c.onGround;
        smash(p.x > prevX ? 1 : -1, p.y, p.z, Math.hypot(c.vel.x, c.vel.z), dive);
        if (dive && POSE) { passed = 1; window.skyLandingRoll?.arm?.(.8); }
      }
      prevX = p.x;
      return false;
    }
    // 12/13 姿勢の見直し（本人「窓ガラスの抜け穴のモーションが不自然」。?ventPose=0 で前の腕を前へ伸ばした飛び込み）：
    //   前は踏み切った直後から着地まで、体を水平に寝かせた飛び込みのまま → 足で着地。踏み切りはふつうのジャンプで、
    //   窓の 0.42 s 手前から体を丸めて肩から窓へ入り（腕で頭を守る）、着地で前転して勢いを流す。見た目だけ（位置・速さは同じ）。
    const POSE = !/[?&]ventPose=0(&|$)/.test(location.search);
    let passed = 0;
    function pose() {
      if (!POSE || !playing() || c.onGround || c.state !== 'normal') { if (c.onGround) passed = 0; return null; }
      const p = c.pos, after = broken && passed > 0 && p.x > PANE.x - .1;
      if (!after && !(diveT > 0 && !broken && c.vel.x > 3)) return null;
      const smooth = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
      const tuck = after ? 1 : smooth((.42 - (PANE.x - p.x) / Math.max(1, c.vel.x)) / .26);
      if (tuck < .04) return null;
      return { clip: 'tuck', tuck: .55 + .4 * tuck, pitch: .2 + .45 * tuck, drop: .15 * tuck, yaw: Math.atan2(c.vel.x, c.vel.z) };
    }
    Object.assign(window.skyWindowDive, { step, restore, pose, broken: () => broken, diving: () => POSE ? !!pose() : diveT > 0, group });
  });
})();
