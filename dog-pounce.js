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
    // 12/15 夜 2（設計書 6.8。本人「でんぐり返しは人が犬の下をくぐる」「噛みつかれてから前宙キックしててタイミング合ってない」）：
    // 宙の高さ（m。犬の包みの持ち上げ）は 踏み切り 0 → apexAt で apex → 噛む瞬間 endH（犬の頭が人の胸〜首 1.1〜1.2 m）→ 床へ落ちる。
    // 12/16（設計書 6.9。本人「赤はまだタイミング合ってない」）：構えの前半（オレンジの間、launch まで）は床で溜め、赤になった瞬間に踏み切る。
    apex: .62, apexAt: .45, endH: .35, launch: .5,
    // 見た目の犬は、踏み切りから噛む瞬間まで人へ等速で近づく（エンジンの位置は前のまま＝構えの前半で人の手前 0.6 m まで詰めて待つ）。
    // reachEnd：噛む瞬間の犬の体の中心と人の距離（鼻先 0.36 m＋人の体 0.25 m）。赤の瞬間（構えの半分）にまだ約 1 m 手前の宙。
    reachEnd: .6,
    probes: 4,       // 間の床を見る点の数（少なくとも）
    wallStep: .25,   // 間の壁を見る点の間隔（m）
    step: .4,        // 間の床の高さの差の上限（m）
    rise: .8,        // 人との高さの差の上限（m）
    fallG: 15.7,     // 途中で止められたときの落ち方（m/s²。宙から床へ 0.2 s ほどで）
    holdMax: .6,     // 赤で背中を踏まれるまでの上限（s。これを過ぎたら落とす）
    // 12/15 夜（設計書 6.7。本人「両方のパターンとも、タイミングがあってない」）：合わせた後も犬は跳んだまま進む。
    // オレンジ（横でんぐり返し）：跳びを打ち切らず、人のいた所の上を missHigh m の高さ（腹が 1.25 m＝低く転がる人の頭より 0.3 m 以上うえ）で越え、
    // 先へ着地する（miss）。人のいた所の上を通るのは押して missCross s 後（宙の横の速さ missSpeed の内）。
    missCross: .22, missSpeed: Object.freeze([4, 6.5]), missHigh: .95,
    missSkid: .35,   // 着地したときに残す横の速さの割合（その後はエンジンのよろけの減り方）
    // 赤（口が届く前に迎え撃つ）：押したら、犬は宙のまま同じ速さで近づき続け（carry）、人は 0.1 s で足を前へ出して犬の胸を蹴る。
    carryMax: .45,   // 蹴られずに着くまでの上限（s）
    kickPush: 3.5,   // 蹴られた犬が後ろへ飛ぶ速さ（m/s。よろけで減る。後ろの床が無ければ押さない）
  });
  const clampV = (v, a, b) => v < a ? a : v > b ? b : v;
  const q = root.location ? new URLSearchParams(root.location.search) : null;
  const off = q?.get('dogPounce') === '0';

  // 構え中の速さ v（m/s）から、構えに入る距離。
  function reachFor(v, P = POUNCE) {
    if (!Number.isFinite(v)) return P.start;
    return Math.max(P.start, Math.min(P.max, P.start + P.gain * (v - P.run)));
  }
  // 踏み切りからの割合 s（0 踏み切り → 1 噛む。1 より先は合わせた後に宙を進む分）から、宙の高さ（m）。
  function heightS(s, P = POUNCE) {
    if (!(s > P.launch)) return 0;
    if (s <= 1) return P.apex * Math.sin(.8 * Math.PI * (s - P.launch) / (1 - P.launch));   // 踏み切り → 頂点（62%）→ 噛む瞬間 endH≒0.36
    return P.apex * Math.sin(.8 * Math.PI) * Math.max(0, 1 - ((s - 1) / .35) ** 2);
  }
  // 構えの残り atkT（s）から、宙の高さ（m）。
  function heightAt(atkT, P = POUNCE) { return atkT > 0 ? heightS(1 - atkT / P.windup, P) : 0; }
  // 見た目の犬と人の距離（踏み切りの距離 d0 から等速で reachEnd へ）。
  const visualDist = (d0, s, P = POUNCE) => Math.max(Math.min(d0, P.reachEnd), d0 - (d0 - P.reachEnd) * Math.max(0, (s - P.launch) / (1 - P.launch)));
  const approach = (d0, P = POUNCE) => Math.max(0, d0 - P.reachEnd) / (P.windup * (1 - P.launch));   // 見た目の近づく速さ（m/s）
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

  // オレンジでかわされた犬の宙の弧。cross：人のいた所までの距離・dist：着地までの横の距離・h0：今の高さ。
  // 弧は (0, h0)・(体の中心が人のいた所の上, missHigh)・(着地, 0) を通る放物線。返り値 { T, v0, g, vm, tc }。
  function missArc(cross, dist, h0, P = POUNCE) {
    const vm = clampV(cross / P.missCross, P.missSpeed[0], P.missSpeed[1]), tc = Math.max(.05, cross / vm);
    const T = Math.max(tc + .2, dist / vm), H = Math.max(P.missHigh, h0);
    const g = Math.max(4, 2 * (H * T / (T - tc) - h0) / (T * tc)), v0 = (.5 * g * T * T - h0) / T;
    return { T, v0, g, vm, tc };
  }
  const api = { POUNCE, reachFor, heightS, heightAt, visualDist, approach, pathClear, missArc };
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
    z.skyPounce = { from: d, d0: d, back: 0 };
    stats.pounces++; if (d < POUNCE.start) stats.short++;
    stats.last = { d: +d.toFixed(2), from: [z.pos.x, z.pos.y, z.pos.z].map(v => +v.toFixed(2)), to: c ? [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(2)) : null };
  }
  // 今、跳んでいる最中か（構えの間だけ。止められたら false）。
  const active = z => !!(z?.skyPounce && z.atkT > 0 && !z.dead && !(z.stun > 0) && !z.act);
  // エンジンのよろけは毎コマ速さを exp(-3.5 dt) で落とすので、その分を足して置く（このあとのコマで狙った速さになる）。
  const drive = (z, vx, vz, dt) => { const k = Math.exp(3.5 * Math.min(dt || 0, .1)); z.vel.x = vx * k; z.vel.z = vz * k; };
  const facing = z => ({ x: -Math.sin(z.yaw || 0), z: -Math.cos(z.yaw || 0) });
  // 見た目の犬はエンジンの位置より back m 後ろ（犬の向きの逆）。合わせた瞬間に、エンジンの位置を見た目の所へ移す（床があって空いていれば）。
  function settle(z) {
    const p = z?.skyPounce; if (!p || !(p.back > .02)) { if (p) p.back = 0; return 0; }
    const f = facing(z), x = z.pos.x - f.x * p.back, zz = z.pos.z - f.z * p.back, b = p.back;
    const fl = floorAt(x, zz, z.pos.y, .3, .3), free = sky()?.oe;
    if (fl != null && (!free || free(x, fl + .05, zz, z.r || .3, .6))) { z.pos.x = x; z.pos.z = zz; z.pos.y = Math.max(z.pos.y, fl); }
    p.back = 0; return b;
  }
  // オレンジでかわされた（auto-dodge.js の dive）：跳びを打ち切らず、人のいた所の上を高く越えて先へ着地する。
  // o：{ ux, uz 向き, at 人のいた所 {x,z}, dist エンジンの位置からの着地までの横の距離 }。返り値：宙にいる秒数（着地してから倒れる反応を始める）。
  function miss(z, o) {
    const p = z?.skyPounce; if (!p || !o || off) return 0;
    const moved = settle(z), cross = o.at ? Math.hypot(o.at.x - z.pos.x, o.at.z - z.pos.z) : o.cross;
    const h0 = p.h || 0, a = missArc(cross, (o.dist || 0) + moved, h0);
    p.miss = { t: 0, ...a, h0, vx: o.ux * a.vm, vz: o.uz * a.vm, s0: p.s ?? 0 };
    p.carry = null; p.live = false; stats.missed++;
    z.vel.x = p.miss.vx; z.vel.z = p.miss.vz;
    return a.T;
  }
  // 赤で迎え撃たれる（auto-dodge.js の redStepPlan）：宙のまま同じ速さで人へ近づき続ける。足が当たったら kick で叩き落とす。
  function carry(z, ux, uz) {
    const p = z?.skyPounce; if (!p || off) return;
    settle(z);
    p.carry = { t: 0, s: Math.max(POUNCE.launch, p.s ?? .5), v: approach(p.d0 ?? POUNCE.start), ux, uz }; p.miss = null; p.live = false; stats.carried++;
  }
  // t s 後の見た目の犬の体の中心（赤の計画用）：今の見た目の所から、人へ向かって見た目の速さで、高さは同じ弧の先。
  function ahead(z, t, toward) {
    const p = z?.skyPounce, f = facing(z), b = p?.back || 0;
    const x0 = z.pos.x - f.x * b, z0 = z.pos.z - f.z * b;
    const u = toward ? (d => ({ x: (toward.x - x0) / d, z: (toward.z - z0) / d }))(Math.hypot(toward.x - x0, toward.z - z0) || 1) : f;
    const s0 = p?.carry ? p.carry.s + p.carry.t / POUNCE.windup : Math.max(POUNCE.launch, p?.s ?? 1), v = approach(p?.d0 ?? POUNCE.start);
    return { x: x0 + u.x * v * t, z: z0 + u.z * v * t, h: heightS(s0 + t / POUNCE.windup), ux: u.x, uz: u.z, v };
  }
  // 足が当たった：床へ叩き落とし、少し後ろへ飛ばす（後ろの床が無ければ押さない）。
  function kick(z, v) {
    const p = z?.skyPounce; if (!p) return;
    const k = p.carry; p.carry = null; p.v = -v; z.vel.x = z.vel.z = 0;
    if (k) { const bx = z.pos.x - k.ux * .6, bz = z.pos.z - k.uz * .6; if (floorAt(bx, bz, z.pos.y, .3, .3) != null) { z.vel.x = -k.ux * POUNCE.kickPush; z.vel.z = -k.uz * POUNCE.kickPush; } }
  }
  // 犬の包みの高さ（m）。dog-model.js が毎コマ呼ぶ。途中で止められたら（撃たれた・蹴られた）、その高さから落とす。
  // 見た目の犬がエンジンの位置より後ろにいる分（p.back）もここで決める（dog-model.js の包み・当たり箱・合図の位置が読む）。
  function height(z, dt) {
    const p = z?.skyPounce; if (!p) return 0;
    if (z.fall && !p.fell) { p.fell = true; stats.fell++; }   // 跳んだ犬が縁から落ちた（跳んでいる間か、落ちてくる途中。追って自分で段を下りる drop は数えない）
    if (active(z)) {
      const s = 1 - z.atkT / POUNCE.windup, h = heightS(s), c = sky()?.c;
      p.h = h; p.v = 0; p.live = true; p.atkT = z.atkT; p.s = s;
      p.back = c ? Math.max(0, visualDist(p.d0 ?? POUNCE.start, s) - Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z)) : 0;
      return h;
    }
    if (p.live) { p.live = false; if (z.atkT <= 0 && !(z.stun > 0) && (p.h || 0) < .05) stats.landed++; else stats.cut++; }
    if (z.dead || z.fall) p.back = 0; else if (p.back > 0) p.back = Math.max(0, p.back - 3 * (dt || 0));   // 合わせずに止められた（撃たれた・ほかの技）：0.2 s ほどでエンジンの位置へ寄せる
    if (p.miss && !z.dead && !z.fall) {
      const m = p.miss; m.t += dt;
      if (m.t < m.T) { drive(z, m.vx, m.vz, dt); p.h = Math.max(0, m.h0 + m.v0 * m.t - .5 * m.g * m.t * m.t); return p.h; }
      z.vel.x = m.vx * POUNCE.missSkid; z.vel.z = m.vz * POUNCE.missSkid; z.skyPounce = null; return 0;
    }
    if (p.carry && !z.dead && !z.fall) {
      const k = p.carry; k.t += dt;
      const h = heightS(k.s + k.t / POUNCE.windup);
      if (k.t < POUNCE.carryMax && h > 0) { drive(z, k.ux * k.v, k.uz * k.v, dt); p.h = h; return p.h; }
      p.carry = null; z.vel.x = z.vel.z = 0;   // 蹴られずに着いた（長くても carryMax s）
    }
    p.miss = p.carry = null;
    if (!(p.h > 0)) { z.skyPounce = null; return 0; }
    p.v = (p.v || 0) - POUNCE.fallG * dt; p.h = Math.max(0, p.h + p.v * dt);
    if (p.h <= 0) z.skyPounce = null;
    return p.h;
  }
  // 見た目の犬のエンジンの位置からのずれ（m。dx・dz と宙の高さ h）。当たり箱・合図・踏み台の高さが読む。
  function vis(z) {
    const p = z?.skyPounce, b = p?.back || 0, f = b ? facing(z) : null;
    return { dx: f ? -f.x * b : 0, dz: f ? -f.z * b : 0, h: z?.dogBody?.air || 0, back: b };
  }
  // 今の踏み切りからの割合（0 踏み切り → 1 噛む）。跳んでいなければ null。
  const progress = z => active(z) ? Math.max(0, Math.min(1, 1 - z.atkT / POUNCE.windup)) : null;
  // 体の姿勢に使う跳びの割合（dog-model.js）：跳んでいる間と、合わせた後も宙を進む間（miss・carry）。
  function pose(z) {
    const p = z?.skyPounce; if (!p) return null;
    const L = POUNCE.launch, fly = s => s <= L ? null : Math.min(1, (s - L) / (1 - L));   // 溜めの間は null（床の構えの姿勢）
    if (active(z)) return fly(progress(z));
    if (p.miss) return Math.min(1, p.miss.t / p.miss.T);
    if (p.carry) return fly(p.carry.s + p.carry.t / POUNCE.windup);
    return null;
  }
  // 自動照準の狙う点（12/15 夜 2）：宙の犬は見た目の体（エンジンの位置より後ろ・上）を狙う（当たり箱も見た目に付いている）。跳んでいなければ null。
  function aimOf(z) {
    if (!z?.dog || !z.skyPounce || !z.dogBody) return null;
    const v = vis(z); if (!(v.h > .02) && !(v.back > .02)) return null;
    return { x: z.pos.x + v.dx, y: z.pos.y + .5 + v.h, z: z.pos.z + v.dz };
  }
  root.skyDogPounce = { ...api, aimOf, reach, begin, active, height, progress, pose, miss, carry, ahead, kick, stomp: kick, vis, stats, get off() { return off; } };
})(globalThis);
