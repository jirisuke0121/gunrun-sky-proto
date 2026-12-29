// 窓破りダイブ（旧市街、2026-11-11）。北西の角から、中央ブロック西面の窓へ跳び込む。
//   * 北西の階段の上（4.2 m）から東へ踏み切り台を張り出す。台の端から窓（西の壁、高さ 4〜7.2 m・幅 1.8 m）まで 3.6 m。
//   * 走って端で跳ぶ → ガラスを突き破る → 屋内の北の通路（4 m）に着地し、そのまま東へ15 m走り抜けられる。
//     足りなければ窓の下の縁につかまる。横にそれると壁に当たって路地（0 m）へ落ちる（ダメージなし、追手との差を失う）。
//   * 台の上で輪が出ている間にジャンプを押すと、決め技で飛び込む（12/29、gap-trick.js の planWindow・flow-vault.js の toWindow、?windowTrick=0 で前＝ふつうのジャンプだけ）。ガラスは見た目と音だけで、当たり判定はない。1試合に1回割れる。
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
    // 破片。12/24：1 つのメッシュ（前は 1 枚ずつ 40 個で、割れると描画命令が 80 増えていた）。床で 1 回跳ねて寝て、数秒残ってから縮んで消える
    //   （前は床に触れた瞬間に消えていた）。先のとがった薄い三角形を 2 色（3 枚に 1 枚は光る）。
    const { BufferGeometry, Float32Attribute } = game.Geom;
    const shardMat = new Basic({ color: 0xcfeaff, transparent: true, opacity: .72, depthWrite: false, side: 2 }); shardMat.forceSinglePass = true;
    const SHARDS = 40, REST = 5, FADE = .6;                // 枚数・床に残る秒・消える秒
    const SHAPES = [[.07, .05, .16], [.11, .07, .24], [.05, .09, .12], [.14, .05, .30]].map(([a, b, d]) => [[-a, -b], [a, -b * .3], [-a * .2, d]]);
    const flyMat = new Basic({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, side: 2 }); flyMat.forceSinglePass = true;
    const shardPos = new Float32Array(SHARDS * 9), shardCol = new Float32Array(SHARDS * 12), shardGeo = new BufferGeometry();
    for (let k = 0; k < SHARDS * 3; k++) shardCol.set((k / 3 | 0) % 3 === 0 ? [.94, .98, 1, .7] : [.55, .78, .95, .46], k * 4);
    shardGeo.setAttribute('position', new Float32Attribute(shardPos, 3)); shardGeo.setAttribute('color', new Float32Attribute(shardCol, 4));
    const shardMesh = new Mesh(shardGeo, flyMat); shardMesh.name = 'Window shards'; shardMesh.visible = false; shardMesh.frustumCulled = false; group.add(shardMesh);
    const shards = Array.from({ length: SHARDS }, () => ({ p: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], spin: 0, size: 1, flat: 0, yaw: 0, floor: null, bounced: false, gone: true }));
    // 三角形の 3 点（立っている向き＝飛んでいる間は回る／寝た向き＝床の上）を、寝かせる割合 flat で混ぜる。
    function drawShard(i) {
      const s = shards[i], shape = SHAPES[i % 4], at = i * 9;
      if (s.gone) { shardPos.fill(0, at, at + 9); return; }
      const [cx, sx, cy, sy, cz, sz] = [Math.cos(s.r[0]), Math.sin(s.r[0]), Math.cos(s.r[1]), Math.sin(s.r[1]), Math.cos(s.r[2]), Math.sin(s.r[2])], ca = Math.cos(s.yaw), sa = Math.sin(s.yaw), f = s.flat;
      for (let k = 0; k < 3; k++) {
        const a = shape[k][0] * s.size, b = shape[k][1] * s.size;
        let y = a * cx - b * sx, q = a * sx + b * cx, x = q * sy; q *= cy; const x2 = x * cz - y * sz; y = x * sz + y * cz; x = x2;
        shardPos[at + k * 3] = s.p[0] + x * (1 - f) + (a * ca - b * sa) * f;
        shardPos[at + k * 3 + 1] = s.p[1] + y * (1 - f) + .012 * f;
        shardPos[at + k * 3 + 2] = s.p[2] + q * (1 - f) + (a * sa + b * ca) * f;
      }
    }
    // What stays in the frame after the break: teeth of glass along the four edges (one mesh).
    const teeth = (() => { const at = [];
      const across = (y, z, dy, dz, wide) => at.push(0, y, z - wide, 0, y, z + wide, 0, y + dy, z + dz);     // on the top and bottom edges
      const along = (y, z, dz, dy, wide) => at.push(0, y - wide, z, 0, y + wide, z, 0, y + dy, z + dz);      // on the two side edges
      for (let k = 0; k < 9; k++) { const u = (k + .5) / 9, zz = PANE.minZ + u * w, yy = PANE.minY + u * h, len = .12 + .2 * ((k * 5) % 4) / 3, lean = .05 * (k % 3 - 1);
        across(PANE.maxY, zz, -len, lean, .08); across(PANE.minY, zz, len * .7, lean, .07); along(yy, PANE.minZ, len * .8, lean, .08); along(yy, PANE.maxZ, -len * .8, lean, .08); }
      const g = new BufferGeometry(); g.setAttribute('position', new Float32Attribute(new Float32Array(at), 3)); const m = new Mesh(g, shardMat); m.position.x = PANE.x; m.visible = false; m.frustumCulled = false; group.add(m); return m; })();
    game.ue.add(group);

    const REACH = .8;   // 飛び込みの姿勢で、体の中心から伸ばした手まで（m）
    let broken = false, flying = 0, prevX = null, lastT = 0, diveT = 0;
    const playing = () => game.modeRef() === 'play' && !game.z.over;
    function restore() { broken = false; flying = 0; diveT = 0; pane.visible = true; teeth.visible = false; shardMesh.visible = false; for (const s of streaks) s.visible = true; for (const s of shards) s.gone = true; }
    // 下に床があるか（屋内の通路 4 m・路地 0 m）と、通路の両側の壁。破片が壁の中・床の下へ行かないように、当たりのデータで見る。
    const ray = (x, y, z, dx, dy, dz, far) => { try { return game.raycast?.(x, y, z, dx, dy, dz, far)?.t ?? null; } catch { return null; } };
    let side = [PANE.minZ, PANE.maxZ];
    function smash(dir, y, z, speed, dive) {
      broken = true; flying = REST + FADE + 2; pane.visible = false; teeth.visible = true; shardMesh.visible = true; for (const s of streaks) s.visible = false;
      const wall = dz => Math.min(...[1.6, 3.6, 6].map(d => ray(PANE.x + dir * d, yc, zc, 0, 0, dz, 6) ?? 6)) - .12;   // 通路は奥（x −11 から）で細くなる：一番細い所に合わせる
      side = [zc - wall(-1), zc + wall(1)];
      shards.forEach((s, i) => {
        // From around the body outward: the nearest pieces go with the runner, the outer ones burst sideways.
        const a = i * 2.399, r = .12 + .85 * ((i * 5) % 9) / 8;
        s.p = [PANE.x + dir * .02, Math.min(PANE.maxY - .05, Math.max(PANE.minY + .05, y + .9 + Math.sin(a) * r)), Math.min(PANE.maxZ - .05, Math.max(PANE.minZ + .05, z + Math.cos(a) * r * .8))];
        s.v = [dir * (1.2 + speed * (.3 + .75 * ((i * 3) % 7) / 6)), .6 + 3.2 * ((i * 7) % 8) / 7 + Math.sin(a) * 1.2, Math.cos(a) * (1.2 + 2.6 * ((i * 11) % 5) / 4)];
        s.spin = 5 + i % 7 * 3; s.r = [a, a * 1.7, a * .6]; s.size = .6 + ((i * 13) % 6) / 5 * .9; s.yaw = a * 2.3; s.flat = 0; s.floor = null; s.bounced = false; s.rest = 0; s.gone = false;
      });
      window.skyImpact?.glass() || (game.Mn?.(.22, 5200, 1.1, .3, 'highpass'), game.Mn?.(.12, 2300, 3, .12, 'bandpass')); // 録音（impact-sfx.js）。読み込み前は合成の割れる音
      c.shake = Math.max(c.shake || 0, dive ? .3 : .12);
      stats.windowBreaks = (stats.windowBreaks || 0) + 1;
      if (dive) stats.windowDives = (stats.windowDives || 0) + 1;
    }
    function stepShards(dt) {
      flying -= dt; let left = 0;
      for (let i = 0; i < SHARDS; i++) {
        const s = shards[i]; if (s.gone) continue;
        if (s.rest > 0) {                                  // 床の上：寝て、滑りが止まり、REST 秒で縮んで消える
          s.rest += dt; s.flat = Math.min(1, s.flat + dt * 9); const drag = Math.exp(-dt * 7); s.v[0] *= drag; s.v[2] *= drag;
          s.p[0] += s.v[0] * dt; s.p[2] = Math.min(side[1], Math.max(side[0], s.p[2] + s.v[2] * dt));
          const life = REST - (i * 7 % 10) * .12;
          if (s.rest > life) { s.size *= Math.exp(-dt * 6 / FADE); if (s.rest > life + FADE) s.gone = true; }
        } else {
          s.v[1] -= U.gravity * dt; for (let k = 0; k < 3; k++) s.p[k] += s.v[k] * dt; s.r[0] += s.spin * dt; s.r[2] += s.spin * .7 * dt;
          const inWall = s.p[0] > WINDOW.minX - .06 && s.p[0] < WINDOW.maxX + .02, lo = inWall ? PANE.minZ + .03 : side[0], hi = inWall ? PANE.maxZ - .03 : side[1]; // 壁の厚みの中では窓の幅まで
          if (s.p[2] < lo || s.p[2] > hi) { s.p[2] = Math.min(hi, Math.max(lo, s.p[2])); s.v[2] *= -.3; }
          if (s.p[1] > PANE.maxY - .04) { s.p[1] = PANE.maxY - .04; s.v[1] = -Math.abs(s.v[1]) * .3; }   // 窓の上枠より上へ行かない（12/29：決め技は割れる位置が高く、1 枚が棚の上に乗っていた）
          if (s.floor === null && s.v[1] < 0) { const t = ray(s.p[0], s.p[1], s.p[2], 0, -1, 0, 12); s.floor = t === null ? -99 : s.p[1] - t; }
          if (s.v[1] < 0 && s.p[1] <= s.floor) {
            s.p[1] = s.floor;
            if (!s.bounced && s.v[1] < -2) { s.bounced = true; s.v[1] *= -.26; s.v[0] *= .5; s.v[2] *= .5; s.floor = null; } else { s.rest = dt; s.v[1] = 0; }
          } else if (s.p[1] < -8) s.gone = true;
        }
        drawShard(i); if (!s.gone) left++;
      }
      shardGeo.attributes.position.needsUpdate = true;
      if (!left || flying <= 0) { flying = 0; shardMesh.visible = false; }
    }
    function step(dt) {
      if (game.z.t < lastT - .5 || (broken && !playing() && game.modeRef() !== 'pause')) restore(); // 試合のやり直し
      lastT = game.z.t;
      if (flying > 0) stepShards(dt);
      const p = c.pos;
      // The dive pose (human-view.js, drawn only): from the jump at the pane until just after going through it.
      const toward = playing() && !broken && !c.onGround && c.vel.x > 3 && p.x > PANE.x - 3.4 && p.x < PANE.x + .2 && p.z > PANE.minZ - .2 && p.z < PANE.maxZ + .2 && p.y > PANE.minY - 1.3 && p.y < PANE.maxY;
      diveT = toward ? .3 : c.onGround || !playing() ? 0 : Math.max(0, diveT - dt);
      const trick = !!window.skyFlowVault?.active, at = PANE.x - (trick ? REACH : 0);   // 決め技の飛び込み（12/29、flow-vault.js の toWindow）：伸ばした手が触れた所で割れる・速さは技の速さ・着地の前転は技が持つ
      if (playing() && !broken && prevX !== null && (prevX - at) * (p.x - at) < 0 && Math.abs(p.x - prevX) < 1.5 &&
          p.z > PANE.minZ - .1 && p.z < PANE.maxZ + .1 && p.y > PANE.minY - .5 && p.y < PANE.maxY) {
        // 飛び込み = 外から、空中で入った。
        const dive = p.x > prevX && !c.onGround;
        smash(p.x > prevX ? 1 : -1, p.y, p.z, trick ? c.ledge?.speed || 7 : Math.hypot(c.vel.x, c.vel.z), dive);
        if (dive && POSE && !trick) { passed = 1; window.skyLandingRoll?.arm?.(.8); }
      }
      prevX = p.x;
      return false;
    }
    // 12/29 窓へ寄せる（docs/TRAP_SPOTS_2026-12-29.md の 6 章。?windowAim=0 で前）。実プレイでは、台から東へ跳んだ 36 回のうち窓に入れたのは 14 回。外れると、作った時は路地へ降りるだけだったが、
    //   11/14 に西の壁を走れるようにしてからは壁走りに吸われて北の端から奈落へ飛び出していた（落ちた 5 回）。台から跳び、いま入れている向きのまま窓の脇（1.8〜1.9 m まで）の壁に
    //   当たるときだけ、横の速さを空中の操作と同じくらいの強さで寄せる。前への速さ・高さは変えない。その間は、壁走りに付かない。
    const AIM = { on: !/[?&]windowAim=0(&|$)/.test(location.search), inset: .4, north: 1.9, south: 1.8, accel: 20, slow: 1.5, seconds: 1.2, away: .6 };
    let aimed = 0, turned = 0, engaged = false;
    // 窓の高さを壁走りで通ったら、窓枠に手を掛けて中へ入る：この高さから北の端へ走り抜けると、蹴る印（地面から走る人の高さ）に届かず、必ず奈落だった。壁から離れる向きへ倒している人は、そのまま。
    function turnIn(ix, mag) {
      const p = c.pos, lo = PANE.minZ + .33, hi = PANE.maxZ - .33;
      if (c.onGround || c.state !== 'wallrun' && c.state !== 'normal' || p.x < WINDOW.minX - .8 || p.x > WINDOW.minX - .2 || p.z < lo || p.z > hi || p.y < WINDOW.minY - 1.95 || p.y > WINDOW.maxY - 1.8 || Math.abs(c.vel.z) < 3 || Math.abs(c.vel.x) > 2.5 || mag > 0 && ix < -.35 || !playing()) return false;
      if (WINDOW.minY - c.lastGround.y > 3.25) return false;   // 路地の地面（0 m）からの壁走りでは、窓へ引き込む手助けをしない（通路の床は 4 m。窓を向いて押し直せば、前からどおり登れる）
      const vz = c.vel.z, left = Math.max(0, p.z + 14) / Math.abs(vz), top = 2.1;   // 北へ走る人が、この先の「JUMP」で蹴れる高さ（印 0.3 m ＋ 1.8 m、wall-jump-spots.js）なら、窓へは引かない
      if (vz < 0 && Math.min(p.y, p.y + c.vel.y * left - .5 * U.gravity * U.wallRunGravity * left * left) <= top) return false;
      c.vel.x = 5.5; c.vel.z *= .15; if (p.y < WINDOW.minY - .36 && !game.vaultToward(1, 0)) { c.vel.x = 0; c.vel.z = vz; return false; }
      if (c.state === 'wallrun') c.state = 'normal'; turned++; return true;
    }
    function aim(ix, iz, mag, cap, dt) {
      const g = c.lastGround, was = engaged; engaged = false; if (AIM.on && dt > 0 && turnIn(ix, mag)) return true;
      if (!AIM.on || !(dt > 0) || c.onGround || c.state !== 'normal' || !c.edgeJump || !(mag > 0) || !(ix > .2) || !(c.vel.x > AIM.slow) || !playing()) return false;
      if (!(g.x > PAD.minX - .4 && g.x < PAD.maxX + .45 && g.z > PAD.minZ - .6 && g.z < PAD.maxZ + .6 && Math.abs(g.y - PAD.y) < .3)) return false;
      const to = WINDOW.minX + .3; if (c.pos.x >= to) return false;
      // いま入れている向きのまま、壁の面に着くときの横の位置（空中の入力の加速は index.html と同じ式）
      let x = c.pos.x, q = c.pos.z, vx = c.vel.x, vz = c.vel.z, t = 0; const step = 1 / 60;
      while (x < to && t < AIM.seconds) { const p = Math.hypot(vx, vz), v = Math.max(cap || U.sprintSpeed, p), w = Math.min(U.airAccel * step, Math.max(0, v - (vx * ix + vz * iz))); vx += ix * w; vz += iz * w; const now = Math.hypot(vx, vz); if (now > v) { vx *= v / now; vz *= v / now; } x += vx * step; q += vz * step; t += step; }
      if (x < to) return false;
      const lo = PANE.minZ + AIM.inset, hi = PANE.maxZ - AIM.inset; if (q < lo - AIM.north || q > hi + AIM.south || (q < lo ? -iz : q > hi ? iz : 0) > AIM.away) return false;   // 窓から離れる向きへはっきり倒している人（北の下の道・南への壁走り）は、そのまま
      engaged = true; if (!was) aimed++; c.wallKey = window.__skyWallFaceKey?.({ minX: WINDOW.minX, maxX: WINDOW.maxX, minZ: -14, maxZ: WINDOW.minZ }, { x: -1, z: 0 }) ?? c.wallKey;
      if (q >= lo && q <= hi) return true;
      const need = ((q < lo ? lo : hi) - q) / Math.max(.05, t), before = Math.hypot(c.vel.x, c.vel.z), add = Math.max(-AIM.accel * dt, Math.min(AIM.accel * dt, need)); c.vel.z += add;
      const now = Math.hypot(c.vel.x, c.vel.z), most = Math.max(before, U.sprintSpeed); if (now > most) { const k = most / now; c.vel.x *= k; c.vel.z *= k; }
      return true;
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
    Object.assign(window.skyWindowDive, { step, restore, aim, aims: () => aimed, turns: () => turned, pose, broken: () => broken, diving: () => POSE ? !!pose() : diveT > 0, group, shards });
  });
})();
