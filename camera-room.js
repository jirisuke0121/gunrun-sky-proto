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
    least: 1.9, miss: .12,                               // これより短くしか居られないなら、今までどおり寄る・一瞬だけ見えなくなっても 0.12 秒は居続ける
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
  // カメラの手前をどこまで描かずに済むか（m）：画面の下の端が床に当たる所まで。これより奥まで描かないと、画面の下に床の無い帯が出る。
  // height＝カメラの床からの高さ・pitch＝見下ろす角・half＝縦の視野角の半分（rad）
  const nearMax = (height, pitch, half) => { const a = half + pitch; return a < .06 ? 99 : Math.max(0, height) * Math.cos(half) / Math.sin(Math.min(a, 1.55)); };
  // 壁の向こうに居てよい長さ（注目点からの m。0＝だめ＝今までどおり寄る）。画面の下に床の無い帯が出ない所まで下がり、そこから人の体と左右 1 m が見えることを箱で確かめる。
  //   from＝注目点・dir＝カメラへの向き（長さ 1）・want＝壁までの長さ・len＝置きたい長さ・view＝視線・right＝右・feet＝足元・box＝ふさいだ壁・near(x0,z0,x1,z1)＝その範囲の箱
  const seeP = [0, 0, 0, 0, 0].map(() => ({ x: 0, y: 0, z: 0 })); let why = null;   // why＝だめだった理由（調べる道具のため）
  function stay({ from, dir, want, len, view, right, half, feet, box, near }) {
    const k = -(dir.x * view.x + dir.y * view.y + dir.z * view.z); why = 'angle'; if (!(k > .5)) return 0;
    const back = cutBack({ from, dir, want, box }), pitch = Math.asin(clamp(-view.y, -1, 1)), top = Math.min(len, ROOM.through); let most = top;
    for (let i = 0; i < 3; i++) most = Math.min(top, back + nearMax(from.y + dir.y * most - feet.y, pitch, half) / k);
    why = 'short'; if (most < Math.max(ROOM.least, want + .3)) return 0;
    const cx = from.x + dir.x * most, cz = from.z + dir.z * most, list = near(Math.min(cx, feet.x) - 1.3, Math.min(cz, feet.z) - 1.3, Math.max(cx, feet.x) + 1.3, Math.max(cz, feet.z) + 1.3);
    let n = 0; const put = (x, y, z) => { const p = seeP[n++]; p.x = x; p.y = y; p.z = z; };
    put(feet.x, feet.y + .3, feet.z); put(feet.x, feet.y + .95, feet.z); put(feet.x, feet.y + 1.55, feet.z);
    for (let s = -1; s <= 1; s += 2) { let free = 1; for (const b of list) if (!b.off && b.solid !== false) { const t = enter(b, feet.x, feet.y + 1, feet.z, right.x * s, 0, right.z * s, free); if (t >= 0 && t < free) free = t; } if (free > .5) put(feet.x + right.x * s * (free - .15), feet.y + 1, feet.z + right.z * s * (free - .15)); }
    for (let d = most; d >= ROOM.least && d > want + .3; d -= .15) {
      const x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d, from0 = (d - back) * k + .03; let ok = true;
      for (let i = 0; ok && i < n; i++) {
        const p = seeP[i], vx = x - p.x, vy = y - p.y, vz = z - p.z, l = Math.hypot(vx, vy, vz) || 1, dx = vx / l, dy = vy / l, dz = vz / l;
        for (const b of list) {
          if (b.off || b.camThrough || b.solid === false || thin(b) || x > b.minX && x < b.maxX && y > b.minY && y < b.maxY && z > b.minZ && z < b.maxZ) continue;   // カメラが中に居る箱は、内側からは描かれない
          const t = enter(b, p.x, p.y, p.z, dx, dy, dz, l); if (t < 0) continue;
          if ((l - t) * -(dx * view.x + dy * view.y + dz * view.z) > from0) { ok = false; why = b; break; }   // 描く範囲の中で、間に挟まる
        }
      }
      if (ok) { why = null; return d; }
    }
    return 0;
  }
  // 人の後ろ何 m から先を描くか：壁の面の少し手前まで（人の後ろ 0.5 m は必ず描く）
  function cutBack({ from, dir, want, box }) { const w = box ? enter(box, from.x, from.y, from.z, dir.x, dir.y, dir.z, want + 1.5) : -1; return Math.max(ROOM.body, (w > 0 ? w : want + .25) - ROOM.skin); }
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
  const score = (place, reach) => Math.min(reach, ROOM.goal) - place.cost;
  function make() {
    let side = 1, lift = 0, target = PLACES[0], got = PLACES.map(() => null), at = 1, clear = 9, far = -1, out = 0, open = 0, cut = 0, wide = 0, held = 0, missed = 0, behind = false;
    return {
      reset(length = -1) { side = 1; lift = 0; target = PLACES[0]; got.fill(null); clear = 9; far = length; out = 0; open = 0; cut = 0; wide = 0; held = 0; missed = 0; behind = false; },   // length＝別の処理が決めていた長さ（かわしの見せ方など。そこから続ける）
      get wide() { return wide; }, get side() { return side; }, get lift() { return lift; }, get far() { return far; }, get target() { return target; },
      // 置き方を決める。test(side, lift, wide)＝その置き方で離れられる長さ（m）。canLift＝見下ろしてよいか（カメラおまかせの人だけ）。free＝別の処理がカメラを持っている間は false
      plan(dt, test, { canLift = true, free = true, through = null } = {}) {
        if (!(dt > 0)) return { side, lift, wide };
        let keep = false;
        if (!free) { target = PLACES[0]; got.fill(null); } else {
          let home = test(1, 0); const beyond = this.hold(home < ROOM.ok ? through?.() || 0 : 0, dt); if (home < ROOM.ok && beyond > 0) home = ROOM.goal; got[0] = home;
          keep = behind && home < ROOM.ok;   // 元の置き方ではだめでも、今の置き方で壁の向こうに居られている：動かさない（動かすと、居られる・居られないを行き来して前後する）
          clear = home >= ROOM.ok ? clear + dt : 0;
          if (home >= ROOM.ok) { if (clear > ROOM.back) target = PLACES[0]; }
          else if (!keep) {
            for (let n = 0; n < 5; n++) { at = at % (PLACES.length - 1) + 1; const p = PLACES[at]; got[at] = p.lift && !canLift ? -1 : test(p.side, p.lift); }   // 1 コマに 5 つずつ試す（3 コマで一巡）
            let best = target, value = got[PLACES.indexOf(target)] == null ? -9 : score(target, got[PLACES.indexOf(target)]) + ROOM.keep;
            for (let i = 0; i < PLACES.length; i++) if (got[i] != null && got[i] >= 0) { const v = score(PLACES[i], got[i]); if (v > value) { value = v; best = PLACES[i]; } }
            target = best;
          }
        }
        if (keep) return { side, lift, wide };
        side = ease(side, target.side, dt, ROOM.side); if (Math.abs(side - target.side) < .004) side = target.side;
        lift = ease(lift, target.lift, dt, target.lift > lift ? ROOM.liftIn : ROOM.liftOut); if (Math.abs(lift - target.lift) < .003) lift = target.lift;
        const tight = free && far >= 0 ? clamp((ROOM.wideFrom - far) / (ROOM.wideFrom - ROOM.wideTo), 0, 1) : 0; let to = 0;
        if (tight > 0) { const put = ROOM.wide * (side < 0 ? -1 : 1); if (test(side, lift, put) >= test(side, lift, 0) - .12) to = put * tight; }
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
  const api = { ROOM, PLACES, thin, wall, enter, nearMax, stay, cutBack, start, sizes, score, make };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (new URLSearchParams(root.location?.search || '').get('camRoom') === '0') return;
  root.skyCamRoom = { ...api, live: make(), get why() { return why; }, get state() { const l = this.live; return { side: +l.side.toFixed(3), lift: +l.lift.toFixed(3), far: +l.far.toFixed(3) }; } };
})(typeof window !== 'undefined' ? window : globalThis);
