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
    holdMax: .6,     // 赤で背中を踏まれるまで宙に止めておく上限（s）
  });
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

  const api = { POUNCE, reachFor, heightAt, pathClear };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root.document) return;

  const stats = { pounces: 0, short: 0, refused: {}, landed: 0, cut: 0, fell: 0, last: null };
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
    { const t = g?.z?.t ?? 0; if (t < lastRunT - .5) { Object.assign(stats, { pounces: 0, short: 0, refused: {}, landed: 0, cut: 0, fell: 0, last: null }); } lastRunT = t; }   // 新しいラン：数え直す（記録はランごと）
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
  // 犬の包みの高さ（m）。dog-model.js が毎コマ呼ぶ。途中で止められたら（合わせた・撃たれた）、その高さから落とす。
  function height(z, dt) {
    const p = z?.skyPounce; if (!p) return 0;
    if (z.fall && !p.fell) { p.fell = true; stats.fell++; }   // 跳んだ犬が縁から落ちた（跳んでいる間か、落ちてくる途中。追って自分で段を下りる drop は数えない）
    if (active(z)) { const h = heightAt(z.atkT); p.h = h; p.v = 0; p.live = true; return h; }
    if (p.live) { p.live = false; if (z.atkT <= 0 && !(z.stun > 0) && (p.h || 0) < .05) stats.landed++; else stats.cut++; }
    if (!(p.h > 0)) { z.skyPounce = null; return 0; }
    // 赤で背中を踏まれる（auto-dodge.js の redStepPlan）：足が着くまで宙の高さに止める。長くても holdMax s。
    if (p.hold) { p.holdAge = (p.holdAge || 0) + dt; if (p.holdAge < POUNCE.holdMax) return p.h; p.hold = false; }
    p.v = (p.v || 0) - POUNCE.fallG * dt; p.h = Math.max(0, p.h + p.v * dt);
    if (p.h <= 0) z.skyPounce = null;
    return p.h;
  }
  // 今の踏み切りからの割合（0 踏み切り → 1 噛む）。跳んでいなければ null。
  const progress = z => active(z) ? Math.max(0, Math.min(1, 1 - z.atkT / POUNCE.windup)) : null;
  root.skyDogPounce = { ...api, reach, begin, active, height, progress, stats, get off() { return off; } };
})(globalThis);
