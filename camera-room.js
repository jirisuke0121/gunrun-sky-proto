// カメラの居場所（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md の 4 章。本人「カメラ操作とかで、細かなストレスになりそうなポイント」）。
//   実プレイの足あとをなぞって数えると、自分の体が一瞬消えるのが 1 分に 8〜11 回・カメラが 1 コマで 0.5 m より大きく動くのが 20〜40 回あった。原因は 4 つ：
//   ① 細い柱・手すり・梁が人との間を横切るだけで、カメラが目の前まで寄って戻っていた → 細い物は通す（人は隠れない）
//   ② 後ろ・横が壁だと、肩越しの位置のまま壁に押されて寄るだけだった → 肩の側を替える・（カメラおまかせの人だけ）上から見下ろす、の空いている方へ逃げる
//   ③ 壁の角を曲がるたびに、1 コマで寄っていた → 約 0.15 秒かけて寄る。その間はカメラの手前（ふさいでいる壁）を描かない（cut）ので、壁は映らない
//   ④ 寄った後、離れるのが遅く（12/28 の「技のつなぎ目をなめらかに」が普段の走りにも効いていた）、体が消えている時間が 2 倍になっていた → 体が見える 2.1 m までは速く戻る
//   ⑤ 壁を背にして追い詰められたとき（いちばん周りを見たいとき）、カメラが 0.7 m まで寄って体が消え、壁しか映らなかった → 寄らずに壁の向こうに居たまま、壁を描かない
// 絵だけ。人の位置・速さ・当たり・点は変えない。?camRoom=0 で前。
(root => {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (a, b, dt, rate) => a + (b - a) * (1 - Math.exp(-dt * rate));
  const ROOM = Object.freeze({
    thin: .46,                      // 細い物：小さい方の 2 辺が 0.46 m まで（柱・手すり・梁）。板・壁は通さない
    goal: 2.6, ok: 2.35,            // これだけ離れられれば十分（m）・これより詰まったら逃げ場を探す
    sides: [1, .4, -.2, -1], lifts: [0, .24, .48, .74],   // 肩の側（1＝今まで・−1＝反対の肩）と、上から見下ろす角度（rad）
    sideCost: .22, liftCost: 1.15, keep: .3,             // 今までの置き方から離れるほど損にする（m に換算）・今の選びを変えるのに要る得
    side: 7, liftIn: 6, liftOut: 2.2,                    // 替える速さ（1/秒）。見下ろしは、戻すときゆっくり
    back: .35,                                           // 元の置き方が空いてから戻し始めるまでの秒数
    glide: 17, cutMax: 2.4,                              // 寄る速さ（1/秒）・手前を描かずに寄ってよい長さ（m。これより遠い分はその場で寄る＝足元の床まで消さない）
    wide: .34, wideFrom: 1.9, wideTo: 1.1,               // 詰まって近いほど、肩の側へもう 0.34 m ずらす（体は画面の横へ寄り、行く先は空く）
    hide: .72, show: .95,                                // 体を消す近さ・また見せる近さ（m。前は、おまかせ 1.65／1.95・マウス視点 0.92）
    near: 2.1, fast: 15, hold: .09, accel: 9, slow: 4,   // 離れるとき：2.1 m までは 15 m/s（0.09 秒空き続けたら）、その先は今までどおりゆっくり
    // ⑤ 後ろが壁：寄らずに壁の向こうに居たまま、壁までを描かない（stay・camera.near）
    through: 3.4, body: .5, skin: .3,                    // 居てよい長さの上限（m）・人の後ろ 0.5 m は必ず描く・壁の面より 0.3 m 手前から描く（窓台・柱など、面から出た飾りを描かない）
    lean: .04, nape: .2,                                 // 背中が壁に付いているとき：体の各点から壁の面までの 0.04 m 手前から描く（0.5 m のままだと、壁が人を隠して一人称まで寄っていた）・人の後ろ 0.2 m より近くは削らない
    least: 1.9, miss: .12,                               // これより短くしか居られないなら、今までどおり寄る・一瞬だけ見えなくなっても 0.12 秒は居続ける
    cutNear: .07, cutKeep: .05,                          // 居る長さは「画面の横幅のうち、描き始める所が家の中に入る割合」が一番小さい所：1 m 寄るのは 7%・今の長さから 1 m 動くのは 5% 減るなら
    wait: .1, free: .12,                                 // 元の置き方がふさがってから肩を替えるまで・肩を替えれば何も消さずに済むと分かってから替えるまで（秒）
  });
  // 壁：カメラの線が横の面から入る、頭より高い箱。床・天井・頭より低い物は、今までどおり寄る。p＝注目点（頭の高さ）
  const wall = (b, p) => !!b && b.maxY > p.y + .1 && (p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ);
  // 線分（o から長さ 1 の d の向きへ max m）が箱に入る所。当たらなければ -1、始まりが中なら 0
  function enter(b, ox, oy, oz, dx, dy, dz, max) {
    let p = 0, q = max, s, e;
    if (Math.abs(dx) < 1e-9) { if (ox < b.minX || ox > b.maxX) return -1; } else { s = (b.minX - ox) / dx; e = (b.maxX - ox) / dx; if (s > e) { const t = s; s = e; e = t; } if (s > p) p = s; if (e < q) q = e; if (p > q) return -1; }
    if (Math.abs(dy) < 1e-9) { if (oy < b.minY || oy > b.maxY) return -1; } else { s = (b.minY - oy) / dy; e = (b.maxY - oy) / dy; if (s > e) { const t = s; s = e; e = t; } if (s > p) p = s; if (e < q) q = e; if (p > q) return -1; }
    if (Math.abs(dz) < 1e-9) { if (oz < b.minZ || oz > b.maxZ) return -1; } else { s = (b.minZ - oz) / dz; e = (b.maxZ - oz) / dz; if (s > e) { const t = s; s = e; e = t; } if (s > p) p = s; if (e < q) q = e; if (p > q) return -1; }
    return p;
  }
  const holds = (b, x, y, z) => x > b.minX && x < b.maxX && y > b.minY && y < b.maxY && z > b.minZ && z < b.maxZ;
  // カメラの手前をどこまで描かずに済むか（m）：画面の下の端が床に当たる所まで。これより奥まで描かないと、画面の下に床の無い帯が出る。
  // height＝カメラの床からの高さ・pitch＝見下ろす角・half＝縦の視野角の半分（rad）
  const nearMax = (height, pitch, half) => { const a = half + pitch; return a < .06 ? 99 : Math.max(0, height) * Math.cos(half) / Math.sin(Math.min(a, 1.55)); };
  // 壁の向こうに居てよい長さ（注目点からの m。0＝だめ＝今までどおり寄る）。画面の下に床の無い帯が出ない所まで下がり、そこから人の体と左右 1 m が見えることを箱で確かめる。
  //   from＝注目点・dir＝カメラへの向き（長さ 1）・want＝壁までの長さ・len＝置きたい長さ・view＝視線・right＝右・feet＝足元・box＝ふさいだ壁・near(x0,z0,x1,z1)＝その範囲の箱
  const seeP = [0, 0, 0, 0, 0].map(() => ({ x: 0, y: 0, z: 0 })); let why = null;   // why＝だめだった理由（調べる道具のため）
  //   half＝縦の視野角の半分（rad）・aspect＝画面の横／縦・far＝今の長さ
  function stay({ from, dir, want, len, view, right, half, aspect = 0, far = -1, feet, box, near }) {
    const k = -(dir.x * view.x + dir.y * view.y + dir.z * view.z); why = 'angle'; if (!(k > .5)) return 0;
    const top = Math.min(len, ROOM.through), back = cutBack({ from, dir, want, box, feet, view, right, near }), pressed = back < ROOM.body - 1e-6, pitch = Math.asin(clamp(-view.y, -1, 1)); let most = top;
    for (let i = 0; i < 3; i++) most = Math.min(top, back + nearMax(from.y + dir.y * most - feet.y, pitch, half) / k);
    why = 'short'; if (most < Math.max(ROOM.least, want + .3)) return 0;
    const cx = from.x + dir.x * most, cz = from.z + dir.z * most, side = aspect ? Math.max(1.3, Math.tan(half) * aspect * (most - back) * k) : 1.3, list = near(Math.min(cx, feet.x) - side, Math.min(cz, feet.z) - side, Math.max(cx, feet.x) + side, Math.max(cz, feet.z) + side);
    let n = 0; const put = (x, y, z) => { const p = seeP[n++]; p.x = x; p.y = y; p.z = z; };
    put(feet.x, feet.y + (pressed ? .7 : .3), feet.z); put(feet.x, feet.y + .95, feet.z); put(feet.x, feet.y + 1.55, feet.z);
    if (pressed) for (let s = -1; s <= 1; s += 2) put(feet.x + right.x * s * .16, feet.y + 1.1, feet.z + right.z * s * .16);   // 背中が壁に付いている：体が見えればよい（脇に壁が少し映る）
    else for (let s = -1; s <= 1; s += 2) { let free = 1; for (const b of list) if (!b.off && b.solid !== false) { const t = enter(b, feet.x, feet.y + 1, feet.z, right.x * s, 0, right.z * s, free); if (t >= 0 && t < free) free = t; } if (free > .5) put(feet.x + right.x * s * (free - .15), feet.y + 1, feet.z + right.z * s * (free - .15)); }
    let best = 0, value = 1e9, last = null;
    for (let d = most; d >= ROOM.least && d > want + .3; d -= aspect ? .25 : .15) {
      const x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d, from0 = (d - back) * k + .03; let ok = true;
      for (let i = 0; ok && i < n; i++) {
        const p = seeP[i], vx = x - p.x, vy = y - p.y, vz = z - p.z, l = Math.hypot(vx, vy, vz) || 1, dx = vx / l, dy = vy / l, dz = vz / l;
        for (const b of list) {
          if (b.off || b.camThrough || b.solid === false || thin(b) || holds(b, x, y, z)) continue;   // カメラが中に居る箱は、内側からは描かれない
          const t = enter(b, p.x, p.y, p.z, dx, dy, dz, l); if (t < 0) continue;
          if ((l - t) * -(dx * view.x + dy * view.y + dz * view.z) > from0) { ok = false; last = b; break; }   // 描く範囲の中で、間に挟まる
        }
      }
      if (!ok) continue; if (!aspect) { why = null; return d; }
      const cut = cutShare(x, y, z, (d - back) * k, view, right, half, aspect, list), v = cut + (most - d) * ROOM.cutNear + (far > 0 ? Math.abs(d - far) * ROOM.cutKeep : 0);
      if (v < value) { value = v; best = d; } if (!cut && d === most) break;   // 何も消さずに済むなら、一番遠くのまま
    }
    why = best ? null : last || 'short'; return best;
  }
  // 画面の横幅のうち、描き始める所（カメラから n m）が箱の中に入っている割合。その家は、壁が無くなって向こうの空・床が見える
  const ACROSS = [-.92, -.66, -.4, -.14, .14, .4, .66, .92];
  function cutShare(x, y, z, n, view, right, half, aspect, list) {
    const w = Math.tan(half) * aspect * n, cx = x + view.x * n, cy = y + view.y * n, cz = z + view.z * n; let hit = 0;
    for (const u of ACROSS) { const px = cx + right.x * w * u, pz = cz + right.z * w * u; for (const b of list) if (!b.off && !b.hidden && px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && cy > b.minY && cy < b.maxY) { hit++; break; } }
    return hit / ACROSS.length;
  }
  // 描き始める面が中に入っている箱（人の体との間にある物は除く＝人が暗く隠れない）。body＝人の体の真ん中
  const GRID = [-.97, -.73, -.49, -.25, 0, .25, .49, .73, .97], ROWS = [-.9, -.3, .3, .9];
  function inner(camera, near, body, out = []) {
    out.length = 0; const n = camera.near, e = camera.matrixWorld.elements, p = camera.position, v = Math.tan(camera.fov * Math.PI / 360) * n, h = v * camera.aspect, cx = p.x - e[8] * n, cy = p.y - e[9] * n, cz = p.z - e[10] * n;
    const dx = body.x - p.x, dy = body.y - p.y, dz = body.z - p.z, l = Math.hypot(dx, dy, dz) || 1;
    for (const b of near(cx - h, cz - h, cx + h, cz + h)) {
      if (b.off || b.hidden || b.solid === false || b.camThrough || thin(b) || enter(b, p.x, p.y, p.z, dx / l, dy / l, dz / l, l) >= 0) continue;
      let hit = false;
      for (const a of GRID) { for (const q of ROWS) { const x = cx + e[0] * h * a + e[4] * v * q, y = cy + e[1] * h * a + e[5] * v * q, z = cz + e[2] * h * a + e[6] * v * q; if (x > b.minX && x < b.maxX && y > b.minY && y < b.maxY && z > b.minZ && z < b.maxZ) { hit = true; break; } } if (hit) break; }
      if (hit) out.push(b);
    }
    return out;
  }
  // その箱の内側の面を暗く描く 1 メッシュ（描かなかった家が、空・床に見えないように）
  function walls(Geom, world) {
    const MOST = 10, at = new Float32Array(MOST * 108), shape = new Geom.BufferGeometry(), place = new Geom.Float32Attribute(at, 3), list = [];
    shape.setAttribute('position', place); shape.setDrawRange(0, 0);
    const mesh = new Geom.Mesh(shape, new Geom.Basic({ color: 0x141a26, transparent: true, opacity: .8, side: 1, depthWrite: false })); mesh.name = 'Cut walls'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; world.add(mesh);
    return { mesh, list, hide() { mesh.visible = false; }, draw(camera, near, body) {
      inner(camera, near, body, list); let n = 0;
      for (const b of list.slice(0, MOST)) n = faces(place.array, n, b);
      mesh.visible = n > 0; if (n) { shape.setDrawRange(0, n / 3); place.needsUpdate = true; }
    } };
  }
  const SKIN = .015, QUAD = [0, 1, 2, 0, 2, 3], CORNERS = [[[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]];   // 外向き（内側から見える面だけ描く）
  function faces(to, n, b) { for (const f of CORNERS) for (const i of QUAD) { const q = f[i]; to[n++] = q[0] ? b.maxX - SKIN : b.minX + SKIN; to[n++] = q[1] ? b.maxY - SKIN : b.minY + SKIN; to[n++] = q[2] ? b.maxZ - SKIN : b.minZ + SKIN; } return n; }
  // 人の後ろ何 m から先を描くか：壁の面の少し手前まで（人の後ろ 0.5 m は必ず描く）
  //   背中が壁に付いているときは、体の各点（足・胸・頭・左右の肩）が壁の面に隠れない所まで（見下ろすほど、足元では壁が手前へ出る。斜めなら、壁の側の肩から先に隠れる）
  //   横に並ぶ家（面が視線と 70° より平行に近い）では削らない：人の後ろの壁ではないのに、近くから描き始めて急に寄っていた
  const facing = (b, x, z, view) => (Math.min(Math.abs(x - b.minX), Math.abs(x - b.maxX)) < Math.min(Math.abs(z - b.minZ), Math.abs(z - b.maxZ)) ? Math.abs(view.x) : Math.abs(view.z)) / (Math.hypot(view.x, view.z) || 1);   // 線が入った面と視線：1＝真後ろの壁・0＝横に並ぶ壁
  const BODY = [[0, .3], [0, .95], [0, 1.55], [-.2, 1.1], [.2, 1.1]];
  function cutBack({ from, dir, want, box, feet = null, view = null, right = null, near = null }) {
    const w = box ? enter(box, from.x, from.y, from.z, dir.x, dir.y, dir.z, want + 1.5) : -1; let back = Math.max(ROOM.body, (w > 0 ? w : want + .25) - ROOM.skin);
    const k = view ? -(dir.x * view.x + dir.y * view.y + dir.z * view.z) : 0; if (!box || !feet || !(k > .5)) return back;
    for (const b of near ? near(feet.x - 1, feet.z - 1, feet.x + 1, feet.z + 1) : [box]) {   // 角では、線をふさいだ壁（横）と背中の壁が別の箱
      if (b.off || b.camThrough || b.solid === false || !wall(b, from) || thin(b)) continue;
      for (const [u, h] of BODY) { const x = feet.x + (right ? right.x * u : 0), y = feet.y + h, z = feet.z + (right ? right.z * u : 0), s = enter(b, x, y, z, dir.x, dir.y, dir.z, back + 1);
        if (s >= 0 && facing(b, x + dir.x * s, z + dir.z * s, view) > .35) back = Math.min(back, s - ((x - from.x) * view.x + (y - from.y) * view.y + (z - from.z) * view.z) / k - ROOM.lean); }
    }
    return Math.max(ROOM.nape, back);
  }
  // 見通しを調べる線の始まり：壁の向こうに居る間は、描き始める所から（カメラの場所からだと、描いていない壁に当たる）。aim＝向きだけのとき
  function start(camera, to, aim = false) {
    const p = camera.position; if (!(camera.near > .3) || !camera.matrixWorld) return p;
    const e = camera.matrixWorld.elements, x = aim ? to.x : to.x - p.x, y = aim ? to.y : to.y - p.y, z = aim ? to.z : to.z - p.z, depth = -(x * e[8] + y * e[9] + z * e[10]), t = camera.near / depth;
    return depth <= 1e-4 || !aim && t >= 1 ? p : { x: p.x + x * t, y: p.y + y * t, z: p.z + z * t };
  }
  const sizes = b => { const s = [b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ].sort((p, q) => p - q); return s; };
  const thin = b => { if (b.camThin === undefined) { const s = sizes(b); b.camThin = s[1] <= ROOM.thin ? 1 : 0; } return !!b.camThin; };
  // 候補（元の置き方に近い順）
  const PLACES = []; for (const side of ROOM.sides) for (const lift of ROOM.lifts) PLACES.push({ side, lift, cost: ROOM.sideCost * (1 - side) + ROOM.liftCost * lift });
  PLACES.sort((a, b) => a.cost - b.cost);
  const FLAT = PLACES.filter(p => !p.lift);   // 見下ろさない置き方（肩の側だけ）
  const score = (place, reach) => Math.min(reach, ROOM.goal) - place.cost;
  function make() {
    let side = 1, lift = 0, target = PLACES[0], got = PLACES.map(() => null), at = 1, clear = 9, far = -1, out = 0, open = 0, cut = 0, wide = 0, held = 0, missed = 0, behind = false, tight = 0, flatFree = 0;
    return {
      reset(length = -1) { side = 1; lift = 0; target = PLACES[0]; got.fill(null); clear = 9; far = length; out = 0; open = 0; cut = 0; wide = 0; held = 0; missed = 0; behind = false; tight = flatFree = 0; },   // length＝別の処理が決めていた長さ（かわしの見せ方など。そこから続ける）
      get wide() { return wide; }, get side() { return side; }, get lift() { return lift; }, get far() { return far; }, get target() { return target; },
      // 置き方を決める。test(side, lift, wide)＝その置き方で離れられる長さ（m）。canLift＝見下ろしてよいか（カメラおまかせの人だけ）。free＝別の処理がカメラを持っている間は false
      plan(dt, test, { canLift = true, free = true, through = null } = {}) {
        if (!(dt > 0)) return { side, lift, wide };
        let keep = false;
        if (!free) { target = PLACES[0]; got.fill(null); } else {
          const home = got[0] = test(1, 0); clear = home >= ROOM.ok ? clear + dt : 0; tight = home >= ROOM.ok ? 0 : tight + dt;
          if (home >= ROOM.ok) { this.hold(0, dt); flatFree = 0; if (clear > ROOM.back) target = PLACES[0]; }
          else {
            // ふさがった：① 肩の側を替えれば何も消さずに済むなら、そうする（家の横を走る間、その家が消えて見えない）
            let flat = null, value = -9;
            for (const p of FLAT) { const n = PLACES.indexOf(p); if (n) got[n] = test(p.side, 0); if (got[n] >= ROOM.ok) { const v = score(p, got[n]) + (p === target ? ROOM.keep : 0); if (v > value) { value = v; flat = p; } } }
            flatFree = flat ? flatFree + dt : 0;
            // ② だめなら（と、ふさがってすぐの間は）今の置き方のまま壁の向こうに居る → それもだめなら、元の置き方で
            let stay = 0; if (!flat || flat !== target && (tight < ROOM.wait || behind && flatFree < ROOM.free)) { test(side, lift, wide); stay = through?.() || 0; }
            if (flat && !(stay > 0)) { target = flat; this.hold(0, dt); }
            else if (this.hold(stay, dt) > 0) keep = true;
            else if (through && target !== PLACES[0] && (test(1, 0), through() > 0)) target = PLACES[0];
            else {   // ③ どれもだめなら、見下ろしも含めて一番空いている所へ
              for (let n = 0; n < 5; n++) { at = at % (PLACES.length - 1) + 1; const p = PLACES[at]; if (p.lift) got[at] = canLift ? test(p.side, p.lift) : -1; }   // 1 コマに 5 つずつ試す（3 コマで一巡）
              let best = target; value = got[PLACES.indexOf(target)] == null ? -9 : score(target, got[PLACES.indexOf(target)]) + ROOM.keep;
              for (let i = 0; i < PLACES.length; i++) if (got[i] != null && got[i] >= 0) { const v = score(PLACES[i], got[i]); if (v > value) { value = v; best = PLACES[i]; } }
              target = best;
            }
          }
        }
        if (keep) return { side, lift, wide };
        side = ease(side, target.side, dt, ROOM.side); if (Math.abs(side - target.side) < .004) side = target.side;
        lift = ease(lift, target.lift, dt, target.lift > lift ? ROOM.liftIn : ROOM.liftOut); if (Math.abs(lift - target.lift) < .003) lift = target.lift;
        const near = free && far >= 0 ? clamp((ROOM.wideFrom - far) / (ROOM.wideFrom - ROOM.wideTo), 0, 1) : 0; let to = 0;
        if (near > 0) { const put = ROOM.wide * (side < 0 ? -1 : 1); if (test(side, lift, put) >= test(side, lift, 0) - .12) to = put * near; }
        wide = ease(wide, to, dt, to ? 9 : 5); if (Math.abs(wide - to) < .003) wide = to;
        return { side, lift, wide };
      },
      // カメラまでの長さ。want＝空いている長さ。cut＝まだ壁の向こうにいる長さ（この分だけ、カメラの手前を描かない）
      // stay＝壁の向こうに居てよい長さ（0＝寄る。stay() の答えを hold() に通した物）
      reach(want, dt, stay = 0) {
        const goal = Math.max(want, stay); if (dt > 0) behind = stay > want + .05;
        if (far < 0 || !(dt > 0)) { far = far < 0 ? goal : Math.min(far, Math.max(goal, want + cut)); cut = Math.max(0, far - want); return far; }
        if (goal < far - .01) {
          out = 0; open = 0; far = Math.min(far, Math.max(goal, want + ROOM.cutMax));
          far = goal + Math.max(0, (far - goal) * Math.exp(-dt * ROOM.glide) - .25 * dt); cut = Math.max(0, far - want); return far;
        }
        if (goal > far + .01) {
          open += dt;
          if (far < ROOM.near) { if (open >= ROOM.hold) far = Math.min(goal, ROOM.near + .01, far + ROOM.fast * dt); out = Math.max(out, 1.5); }
          else { out = Math.min(ROOM.slow, out + dt * ROOM.accel); far = Math.min(goal, far + out * dt); }
          if (goal <= far + 1e-4) out = 0;
        } else { far = goal; out = 0; open = 0; }
        cut = Math.max(0, far - want); return far;
      },
      hold(length, dt) { if (length > 0) { held = length; missed = 0; } else if (held > 0 && (missed += dt) > ROOM.miss) held = 0; return held; },
      get held() { return held; },
      get cut() { return cut; },
      sync(length) { far = length; cut = 0; behind = false; },   // 別の処理が決めた長さから続ける
    };
  }
  const api = { ROOM, PLACES, FLAT, thin, wall, enter, nearMax, stay, cutShare, cutBack, inner, faces, walls, start, sizes, score, make };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (new URLSearchParams(root.location?.search || '').get('camRoom') === '0') return;
  root.skyCamRoom = { ...api, live: make(), get why() { return why; }, get state() { const l = this.live; return { side: +l.side.toFixed(3), lift: +l.lift.toFixed(3), far: +l.far.toFixed(3) }; } };
})(typeof window !== 'undefined' ? window : globalThis);
