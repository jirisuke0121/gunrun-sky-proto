// 犬の飛びつき（2026-12-15、docs/DOG_POUNCE_2026-12-15.md 1 章）。
// 本人「犬ゾンビなら、ただ噛むだけじゃなくて飛びついてくるとか」。
//
// 決まり
//   ・噛みつきの時間は今と同じ（構え atkT 0.3 s、噛むのは横 1.3 m・高さの差 1.25 m 以内）。変えるのは「構えに入る距離」だけ。
//     今はどの追手も 1.1 m。犬だけ D = min(2.2, 1.1 + 0.25 × (構え中の速さ − 6)) m（6 は人の走り）。
//     まっすぐ逃げる人との 0.3 s 後の距離は 1.1 − 0.05 × (速さ − 6) m で、いつも 1.1 m 以下＝今より当たりにくくはならない。
//   ・宙へ上がるのは絵だけ：エンジンの位置（pos.y）は床のまま。犬の包み（dog-model.js の wrapper）を h だけ上げる。
//     h = 0.55 × 4s(1 − s)、s = 1 − atkT / 0.3（踏み切り → 0.15 s で頂点＝合図が赤に変わる → 着地＝噛む）。
//   ・宙へ跳ばないとき（今までの噛みつきの構えを同じ距離 D から）：間の床が続いていない（直線上の 4 点で床の高さの差 0.4 m 超・床なし）・
//     高さの差 0.8 m 超・間に壁（0.25 m おき）。1.1 m のまま（D を使わない）：犬が登り／落下／よろけの途中・犬の体が読み込まれていない・入門／練習場・?dogPounce=0。
//   ・速さ・体力・経路は変えない。
// エンジンの差し込み口（index.html・canyon.html。temple.html は make-page.cjs で作る）：
//   this.atkCD<=0&&(…||this.touching(window.skyDogPounce?.reach(this,s)??1.1))&&(this.atkT=.3,window.skyDogPounce?.begin(this))
(function (root) {
  const POUNCE = Object.freeze({
    start: 1.1,      // エンジンの構えに入る距離（ふつうの追手。読むだけ）
    max: 2.2,        // 犬の構えに入る距離の上限（m）
    gain: .15,       // 速さ 1 m/s あたり伸ばす距離（m）。まっすぐ逃げる人に着く距離が 1.1 m を超えない値（構え 0.3 s > 0.15）。
                     // 設計は 0.25。押し方の模型（ノーマル・全部犬）で見てから押す人の噛まれる回数が 1 → 7 に増えたので、設計の決まりどおり 0.15 にした（設計書 6.3）
    run: 6,          // 人の走り（U.sprintSpeed。読むだけ）
    windup: .3,      // エンジンの構え（s。読むだけ）
    boost: 1.2,      // 構えの間のエンジンの速さの倍率（読むだけ）
    apex: .55,       // 宙の高さ（m。足の下の高さ。仮値）
    probes: 4,       // 間の床を見る点の数（少なくとも）
    wallStep: .25,   // 間の壁を見る点の間隔（m）
    step: .4,        // 間の床の高さの差の上限（m）
    rise: .8,        // 人との高さの差の上限（m）
    fallG: 15.7,     // 途中で止められたときの落ち方（m/s²。宙から床へ 0.2 s ほどで）
    holdMax: .6,     // 赤で背中を踏まれるまでの上限（s。これを過ぎたら落とす）
    // 12/15 夜（設計書 6.7。本人「両方のパターンとも、タイミングがあってない」）：合わせた後も犬は跳んだまま進む。
    // オレンジ（横でんぐり返し）：跳びを打ち切らずに人のいた所の上を越えて先へ着地する（miss）。人のいた所を通るのは押して missCross s 後。
    missCross: .26,  // 押してから人のいた所の上を通るまで（s）
    missSpeed: Object.freeze([3.8, 7.5]),   // 宙の横の速さの下限・上限（m/s）
    missG: 12,       // 宙の弧の重さ（m/s²。頂点が人のいた所のあたりに来る値）
    missSkid: .35,   // 着地したときに残す横の速さの割合（その後はエンジンのよろけの減り方）
    // 赤（背中を踏む）：宙で止めず、残りの弧のまま人へ進みながら下がる（carry）。人の足はこの先の背中へ着く。
    carrySpeed: 1.5, // 踏まれるまでの横の速さ（m/s。人も同じくらい前へ出て、間で背中に足が着く）
    carryRate: .5,   // 残りの弧を進む速さ（1＝そのまま。0.5＝下がり方を半分に：背中の高さは人の足が 0.2 s で届く 1 m ほどに保つ）
  });
  const clampV = (v, a, b) => v < a ? a : v > b ? b : v;
  const q = root.location ? new URLSearchParams(root.location.search) : null;
  const off = q?.get('dogPounce') === '0';

  // 構え中の速さ v（m/s）から、構えに入る距離。
  function reachFor(v, P = POUNCE) {
    if (!Number.isFinite(v)) return P.start;
    return Math.max(P.start, Math.min(P.max, P.start + P.gain * (v - P.run)));
  }
  // 構えの残り atkT（s）から、宙の高さ（m）。
  function heightAt(atkT, P = POUNCE) {
    if (!(atkT > 0)) return 0;
    const s = Math.max(0, Math.min(1, 1 - atkT / P.windup));
    return P.apex * 4 * s * (1 - s);
  }
  // 間の床が続いているか。floorAt(x,z,y,up,down)：y 付近の床の高さか null。free(x,y,z,r,h)：空いているか。
  function pathClear(from, to, floorAt, free, P = POUNCE, why = null) {
    if (Math.abs(to.y - from.y) > P.rise) { if (why) why.reason = 'rise'; return false; }
    // 床は直線上の 4 点、壁は 0.25 m おき（薄い壁を点の間に取りこぼさない）
    const len = Math.hypot(to.x - from.x, to.z - from.z), n = Math.max(P.probes, Math.ceil(len / P.wallStep) - 1);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      const f = floorAt(x, z, from.y, P.step, P.step);
      if (f == null) { if (why) why.reason = 'floor'; return false; }
      if (free && !free(x, f + .3, z, .22, .55)) { if (why) why.reason = 'wall'; return false; }
    }
    return true;
  }

  // 赤で踏むときの、t s 後の宙の犬（carry の動き）。from：今の構えの残り atkT・位置・人へ向かう向き。返り値：位置の差 dx,dz と高さ h。
  function carryAhead(atkT, ux, uz, t, P = POUNCE) {
    const k = Math.max(0, t) * P.carrySpeed;
    return { dx: ux * k, dz: uz * k, h: heightAt(atkT - P.carryRate * Math.max(0, t), P) };
  }
  // オレンジでかわされた犬の宙の弧。cross：人のいた所までの距離・dist：着地までの横の距離・h0：今の高さ。返り値 { T, v0, g, vm }。
  function missArc(cross, dist, h0, P = POUNCE) {
    const vm = clampV(cross / P.missCross, P.missSpeed[0], P.missSpeed[1]);
    const T = Math.max(.15, dist / vm);
    let g = P.missG, v0 = (.5 * g * T * T - h0) / T;
    if (v0 < 0) { v0 = 0; g = 2 * h0 / (T * T); }
    return { T, v0, g, vm };
  }

  const api = { POUNCE, reachFor, heightAt, pathClear, carryAhead, missArc };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root.document) return;

  const stats = { pounces: 0, short: 0, refused: {}, landed: 0, cut: 0, fell: 0, missed: 0, carried: 0, last: null };
  let lastRunT = 0;
  const sky = () => root.__skyInternals;
  function floorAt(x, z, y, up, down) {
    const near = sky()?.near; if (!near) return null;
    let best = null;
    for (const r of near(x - .1, z - .1, x + .1, z + .1)) {
      if (!r.solid || r.off || r.type === 'mono') continue;
      if (x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ) continue;
      if (r.maxY > y + up + .05 || r.maxY < y - down - .05) continue;
      if (best === null || r.maxY > best) best = r.maxY;
    }
    return best;
  }
  const refuse = (z, reason, count) => { z.skyPounceOk = false; if (count) stats.refused[reason] = (stats.refused[reason] || 0) + 1; return POUNCE.start; };   // 数えるのは構えに入る距離の内だけ
  // エンジンが毎コマ、構えに入るかを決める前に呼ぶ。s：そのコマの追手の速さ（犬の 1.2 倍は込み）。
  // 返す距離で touching() を見る。跳べるときは z.skyPounceOk（begin で使う）。
  // z.skyPounceD：合図（parry.js の comingNear）が構えの始まりを読むための距離（跳べない所では 1.1 m）。
  function reach(z, s) {
    z.skyPounceOk = false; z.skyPounceD = POUNCE.start;
    if (off || !z?.dog || !z.dogBody || z.stalker) return POUNCE.start;
    const g = root.__game, c = sky()?.c;
    { const t = g?.z?.t ?? 0; if (t < lastRunT - .5) { Object.assign(stats, { pounces: 0, short: 0, refused: {}, landed: 0, cut: 0, fell: 0, missed: 0, carried: 0, last: null }); } lastRunT = t; }   // 新しいラン：数え直す（記録はランごと）
    if (!c || root.skyGuidedMode || root.skyPracticeMode || g?.z?.mission) return POUNCE.start;
    const D = reachFor(s * POUNCE.boost);
    const dx = c.pos.x - z.pos.x, dz = c.pos.z - z.pos.z, d = Math.hypot(dx, dz);
    if (z.act || z.fall || z.rise || z.stun > 0 || !z.onGround || z.lost || z.h < 1) return refuse(z, 'busy', d < D && d >= POUNCE.start);
    // 構えに入る距離は速さだけで決める（合図の予告 parry.js の comingNear と、いつも同じ距離）。間の床・壁は「宙へ跳ぶか」だけを決める：
    // 跳べない所では、今までの噛みつきの構え（宙へ上がらない）を同じ距離から始める（間が切れていれば届かずに空を切る）。
    // 12/15：最初は跳べない所で 1.1 m に戻していたが、人が段や隙間を跳ぶたびに距離が入れ替わり、予告が出たのに構えが来ない合図が増えた
    // （押し方の模型ノーマル・全部犬で、見てから押す人の合図 54 に構え 16、噛まれる回数 1 → 9。設計書 6.3）。
    z.skyPounceD = D;
    if (d >= D) return D;
    const why = {};
    if (!pathClear(z.pos, c.pos, floorAt, sky()?.oe, POUNCE, why)) { refuse(z, why.reason, d >= POUNCE.start); return D; }
    z.skyPounceOk = true;
    return D;
  }
  // 構えに入った瞬間。
  function begin(z) {
    if (!z?.skyPounceOk) return;
    z.skyPounceOk = false;
    const c = sky()?.c, d = c ? Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z) : 0;
    z.skyPounce = { from: d };
    stats.pounces++; if (d < POUNCE.start) stats.short++;
    stats.last = { d: +d.toFixed(2), from: [z.pos.x, z.pos.y, z.pos.z].map(v => +v.toFixed(2)), to: c ? [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(2)) : null };
  }
  // 今、跳んでいる最中か（構えの間だけ。止められたら false）。
  const active = z => !!(z?.skyPounce && z.atkT > 0 && !z.dead && !(z.stun > 0) && !z.act);
  // エンジンのよろけは毎コマ速さを exp(-3.5 dt) で落とすので、その分を足して置く（このあとのコマで狙った速さになる）。
  const drive = (z, vx, vz, dt) => { const k = Math.exp(3.5 * Math.min(dt || 0, .1)); z.vel.x = vx * k; z.vel.z = vz * k; };
  // オレンジでかわされた（auto-dodge.js の dive）：跳びを打ち切らず、今の高さから弧を描いて人のいた所の上を越え、先へ着地する。
  // o：{ ux, uz 向き, cross 人のいた所までの距離, dist 着地までの横の距離 }。返り値：宙にいる秒数（着地してから倒れる反応を始める）。
  function miss(z, o) {
    const p = z?.skyPounce; if (!p || !o || off) return 0;
    const h0 = p.h || 0, a = missArc(o.cross, o.dist, h0);
    p.miss = { t: 0, ...a, h0, vx: o.ux * a.vm, vz: o.uz * a.vm, s0: p.s ?? 0 };
    p.carry = null; p.hold = false; p.live = false; stats.missed++;
    z.vel.x = p.miss.vx; z.vel.z = p.miss.vz;
    return a.T;
  }
  // 赤で背中を踏まれる（auto-dodge.js の redStepPlan）：宙で止めず、残りの弧のまま人へ進みながら下がる。足が着いたら stomp で叩き落とす。
  function carry(z, ux, uz) {
    const p = z?.skyPounce; if (!p || off) return;
    p.carry = { t: 0, atkT: p.atkT ?? 0, ux, uz }; p.miss = null; p.live = false; stats.carried++;
  }
  // 足が背中に着いた：床へ叩き落とす（横の動きは止める）。
  function stomp(z, v) {
    const p = z?.skyPounce; if (!p) return;
    p.carry = null; p.hold = false; p.v = -v; z.vel.x = z.vel.z = 0;
  }
  // 犬の包みの高さ（m）。dog-model.js が毎コマ呼ぶ。途中で止められたら（撃たれた・踏まれた）、その高さから落とす。
  function height(z, dt) {
    const p = z?.skyPounce; if (!p) return 0;
    if (z.fall && !p.fell) { p.fell = true; stats.fell++; }   // 跳んだ犬が縁から落ちた（跳んでいる間か、落ちてくる途中。追って自分で段を下りる drop は数えない）
    if (active(z)) { const h = heightAt(z.atkT); p.h = h; p.v = 0; p.live = true; p.atkT = z.atkT; p.s = 1 - z.atkT / POUNCE.windup; return h; }
    if (p.live) { p.live = false; if (z.atkT <= 0 && !(z.stun > 0) && (p.h || 0) < .05) stats.landed++; else stats.cut++; }
    if (p.miss && !z.dead && !z.fall) {
      const m = p.miss; m.t += dt;
      if (m.t < m.T) { drive(z, m.vx, m.vz, dt); p.h = Math.max(0, m.h0 + m.v0 * m.t - .5 * m.g * m.t * m.t); return p.h; }
      z.vel.x = m.vx * POUNCE.missSkid; z.vel.z = m.vz * POUNCE.missSkid; z.skyPounce = null; return 0;
    }
    if (p.carry && !z.dead && !z.fall) {
      const k = p.carry; k.t += dt;
      const a = carryAhead(k.atkT, k.ux, k.uz, k.t);
      if (k.t < POUNCE.holdMax && a.h > 0) { drive(z, k.ux * POUNCE.carrySpeed, k.uz * POUNCE.carrySpeed, dt); p.h = a.h; return p.h; }
      p.carry = null; z.vel.x = z.vel.z = 0;   // 踏まれずに着いた（長くても holdMax s）
    }
    p.miss = p.carry = null;
    if (!(p.h > 0)) { z.skyPounce = null; return 0; }
    p.v = (p.v || 0) - POUNCE.fallG * dt; p.h = Math.max(0, p.h + p.v * dt);
    if (p.h <= 0) z.skyPounce = null;
    return p.h;
  }
  // 今の踏み切りからの割合（0 踏み切り → 1 噛む）。跳んでいなければ null。
  const progress = z => active(z) ? Math.max(0, Math.min(1, 1 - z.atkT / POUNCE.windup)) : null;
  // 体の姿勢に使う跳びの割合（dog-model.js）：跳んでいる間と、合わせた後も宙を進む間（miss・carry）。
  function pose(z) {
    const p = z?.skyPounce; if (!p) return null;
    if (active(z)) return progress(z);
    if (p.miss) return Math.min(1, p.miss.s0 + (1 - p.miss.s0) * p.miss.t / p.miss.T);
    if (p.carry) return Math.min(1, 1 - (p.carry.atkT - POUNCE.carryRate * p.carry.t) / POUNCE.windup);
    return null;
  }
  root.skyDogPounce = { ...api, reach, begin, active, height, progress, pose, miss, carry, stomp, stats, get off() { return off; } };
})(globalThis);
