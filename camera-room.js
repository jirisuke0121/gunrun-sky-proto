// カメラの居場所（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md の 4 章。本人「カメラ操作とかで、細かなストレスになりそうなポイント」）。
//   実プレイの足あとをなぞって数えると、自分の体が一瞬消えるのが 1 分に 8〜11 回・カメラが 1 コマで 0.5 m より大きく動くのが 20〜40 回あった。原因は 4 つ：
//   ① 細い柱・手すり・梁が人との間を横切るだけで、カメラが目の前まで寄って戻っていた → 細い物は通す（人は隠れない）
//   ② 後ろ・横が壁だと、肩越しの位置のまま壁に押されて寄るだけだった → 肩の側を替える・（カメラおまかせの人だけ）上から見下ろす、の空いている方へ逃げる
//   ③ 壁の角を曲がるたびに、1 コマで寄っていた → 約 0.15 秒かけて寄る。その間はカメラの手前（ふさいでいる壁）を描かない（cut）ので、壁は映らない
//   ④ 寄った後、離れるのが遅く（12/28 の「技のつなぎ目をなめらかに」が普段の走りにも効いていた）、体が消えている時間が 2 倍になっていた → 体が見える 2.1 m までは速く戻る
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
  });
  const sizes = b => { const s = [b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ].sort((p, q) => p - q); return s; };
  const thin = b => { if (b.camThin === undefined) { const s = sizes(b); b.camThin = s[1] <= ROOM.thin ? 1 : 0; } return !!b.camThin; };
  // 候補（元の置き方に近い順）
  const PLACES = []; for (const side of ROOM.sides) for (const lift of ROOM.lifts) PLACES.push({ side, lift, cost: ROOM.sideCost * (1 - side) + ROOM.liftCost * lift });
  PLACES.sort((a, b) => a.cost - b.cost);
  const score = (place, reach) => Math.min(reach, ROOM.goal) - place.cost;
  function make() {
    let side = 1, lift = 0, target = PLACES[0], got = PLACES.map(() => null), at = 1, clear = 9, far = -1, out = 0, open = 0, cut = 0, wide = 0;
    return {
      reset() { side = 1; lift = 0; target = PLACES[0]; got.fill(null); clear = 9; far = -1; out = 0; open = 0; cut = 0; wide = 0; },
      get wide() { return wide; }, get side() { return side; }, get lift() { return lift; }, get far() { return far; }, get target() { return target; },
      // 置き方を決める。test(side, lift, wide)＝その置き方で離れられる長さ（m）。canLift＝見下ろしてよいか（カメラおまかせの人だけ）。free＝別の処理がカメラを持っている間は false
      plan(dt, test, { canLift = true, free = true } = {}) {
        if (!(dt > 0)) return { side, lift, wide };
        if (!free) { target = PLACES[0]; got.fill(null); } else {
          const home = test(1, 0); got[0] = home;
          clear = home >= ROOM.ok ? clear + dt : 0;
          if (home >= ROOM.ok) { if (clear > ROOM.back) target = PLACES[0]; }
          else {
            for (let n = 0; n < 5; n++) { at = at % (PLACES.length - 1) + 1; const p = PLACES[at]; got[at] = p.lift && !canLift ? -1 : test(p.side, p.lift); }   // 1 コマに 5 つずつ試す（3 コマで一巡）
            let best = target, value = got[PLACES.indexOf(target)] == null ? -9 : score(target, got[PLACES.indexOf(target)]) + ROOM.keep;
            for (let i = 0; i < PLACES.length; i++) if (got[i] != null && got[i] >= 0) { const v = score(PLACES[i], got[i]); if (v > value) { value = v; best = PLACES[i]; } }
            target = best;
          }
        }
        side = ease(side, target.side, dt, ROOM.side); if (Math.abs(side - target.side) < .004) side = target.side;
        lift = ease(lift, target.lift, dt, target.lift > lift ? ROOM.liftIn : ROOM.liftOut); if (Math.abs(lift - target.lift) < .003) lift = target.lift;
        const tight = free && far >= 0 ? clamp((ROOM.wideFrom - far) / (ROOM.wideFrom - ROOM.wideTo), 0, 1) : 0; let to = 0;
        if (tight > 0) { const put = ROOM.wide * (side < 0 ? -1 : 1); if (test(side, lift, put) >= test(side, lift, 0) - .12) to = put * tight; }
        wide = ease(wide, to, dt, to ? 9 : 5); if (Math.abs(wide - to) < .003) wide = to;
        return { side, lift, wide };
      },
      // カメラまでの長さ。want＝空いている長さ。cut＝まだ壁の向こうにいる長さ（この分だけ、カメラの手前を描かない）
      reach(want, dt) {
        if (far < 0 || !(dt > 0)) { far = far < 0 ? want : Math.min(far, want + cut); cut = Math.max(0, far - want); return far; }
        if (want < far - .01) {
          out = 0; open = 0; far = Math.min(far, want + ROOM.cutMax);
          cut = Math.max(0, (far - want) * Math.exp(-dt * ROOM.glide) - .25 * dt); return far = want + cut;
        }
        cut = 0;
        if (want > far + .01) {
          open += dt;
          if (far < ROOM.near) { if (open >= ROOM.hold) far = Math.min(want, ROOM.near + .01, far + ROOM.fast * dt); out = Math.max(out, 1.5); }
          else { out = Math.min(ROOM.slow, out + dt * ROOM.accel); far = Math.min(want, far + out * dt); }
          if (want <= far + 1e-4) out = 0;
        } else { far = want; out = 0; open = 0; }
        return far;
      },
      get cut() { return cut; },
      sync(length) { far = length; cut = 0; },   // 別の処理が決めた長さから続ける
    };
  }
  const api = { ROOM, PLACES, thin, sizes, score, make };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (new URLSearchParams(root.location?.search || '').get('camRoom') === '0') return;
  root.skyCamRoom = { ...api, live: make(), get state() { const l = this.live; return { side: +l.side.toFixed(3), lift: +l.lift.toFixed(3), far: +l.far.toFixed(3) }; } };
})(typeof window !== 'undefined' ? window : globalThis);
