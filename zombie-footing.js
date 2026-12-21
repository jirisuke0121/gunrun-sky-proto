// 追手の足元の確かめと、離れた所での攻撃の見せ方（2026-12-21、docs/ZOMBIE_FOOTING_2026-12-21.md）。?zombieFooting=0 で前。
// 本人「ノーマルモードプレイしてみたんだけど、ゾンビの挙動がおかしい」。追手の速さ・体力・数・地形は変えない。
//  1) seam  ：追手は 0.25 m 先の 1 点に床があるかで縁を見る。12/08 の階段と橋の間の 5 cm のすき間にその点が入ると「崖」と読んで止まり、
//             止まった後は 1 コマに 1〜2 cm しか進まないので点がすき間から出ず、手を振ったまま最長 14.5 秒足踏みしていた。
//             前後どちらにも床があり、幅が合わせて 0.2 m までなら、すき間は床の続きと見る（体の半径は 0.3 m なので落ちない）。
//  2) depth ：経路の網の「降りる・登る」辺（kind 1・2）は 6.2 m より深い所も通るのに、縁の確かめは 6.2 m までだった。辺に乗っている間は 7 m まで見る。
//  3) giveUp：それでも縁で止められる辺（11.9 m の塔の縁など）は、0.25 秒で閉じて別の道を選ぶ（前は 1.5 秒ずつ順番に試していた）。
//  4) reaching：腕を伸ばす動き（reach）は縁で止められたときにも立つので、45 m 離れていても攻撃の動きになっていた。
//             相手（分身を含む）が 4 m 以内で、走っていないときだけにする。噛みつきの構え（atkT）は今までどおり。
//  5) jumpDown：「降りてから少し登る」辺（kind 1）で 1.5 m より下へ行くときは、よじ登りの動き（0.3 秒で 5 m 落ちて見える）ではなく飛び降りの動きにする。
//  6) around ：壁の角に当たって進めないとき、前は 0.7 秒押してから左右どちらかへ乱数でずれていた（外れるとくり返す）。角の先が見える所を
//             まわりから探して回り込む（zombie-routing.js の waypoint から）。0.5 秒進めない道は 20 秒閉じる。
//  8) wayBack：経路の点が無いくぼみ（寺の反り橋の北の脇の溝など）に落ちた追手は、人の方へまっすぐ歩いて壁に当たり続けていた。0.5 秒
//             進めなければ、一番近い経路の点へ先に戻る。溝の中からは点が見えないので、直角に 1 回曲がる道も探す（12/22）。
//  7) 待ち伏せの番（guard）：目印のそばに出て、人が 12 m 以内に来るまで最長 35 秒棒立ちだった。「追手はずっと追ってくる」に揃えて、出たらすぐ追う。
(function (root) {
  const FOOTING = Object.freeze({ step: .05, side: .15, width: .2, plain: 6.2, route: 7, giveUp: .25, jam: 20, near: 4, up: 3, run: 3.2, jump: 1.5,
    corner: .12, retry: .4, hold: .8, dead: .5, moved: .3, stairs: .9, tread: .45, radii: [.4, .7, 1, 1.4], turns: 16,
    lost: .5, seek: 8, level: .35, back: 4 });
  const routed = (enemy, nav) => { const kind = enemy.edge >= 0 ? nav.E[enemy.edge]?.kind : 0; return kind === 1 || kind === 2; };
  const depth = (enemy, nav) => routed(enemy, nav) ? FOOTING.route : FOOTING.plain;
  // floor(x, z)：その点の下に床があるか。(x, z) は床が無かった点、from は体の位置。
  function seam(floor, from, x, z) {
    const dx = x - from.x, dz = z - from.z, l = Math.hypot(dx, dz); if (l < 1e-6) return false;
    const reach = sign => { for (let k = FOOTING.step; k <= FOOTING.side + 1e-6; k += FOOTING.step) if (floor(x + dx / l * k * sign, z + dz / l * k * sign)) return k; return Infinity; };
    const ahead = reach(1);
    return ahead < Infinity && ahead + reach(-1) <= FOOTING.width + 1e-6;
  }
  // 縁で止められている秒数 enemy.guardT（ページが数える）を見て、通れない辺を閉じる。jam(辺の番号, いつまで)。
  function giveUp(enemy, nav, now, jam) {
    if (!(enemy.guardT > FOOTING.giveUp) || !routed(enemy, nav)) return false;
    jam(enemy.edge, now + FOOTING.jam); enemy.edge = -1; enemy.navT = 0; enemy.guardT = 0;
    return true;
  }
  function jumpDown(enemy, gravity) {
    const a = enemy.act, fall = a ? a.sy - a.ty : 0;
    if (!(fall > FOOTING.jump)) return false;
    a.kind = 'jumpdown'; a.dur = .3 + Math.sqrt(2 * fall / gravity);
    return true;
  }
  // 段のある所を a から b へ歩いて上がれるか（0.1 m ずつ。体の下で一番高い面に立ち、1 歩 0.45 m まで上がる）。free(x, y, z)＝体が入るか、top(x, z, y)＝体の下で y 以下の一番高い面（無ければ null）。
  function climbable(a, b, free, top) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .1)); let y = a.y;
    for (let i = 1; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, floor = top(x, z, y + FOOTING.tread);
      if (floor === null || y - floor > FOOTING.tread || !free(x, floor + .012, z)) return false;
      y = floor;
    }
    return Math.abs(y - b.y) < .3;
  }
  // 回り込む点：いちばん短く回れる所（体が通り、そこから goal が見える）。clear(a, b) は体の幅で a→b を歩けるか。
  function around(pos, goal, clear) {
    const list = [];
    for (const d of FOOTING.radii) for (let k = 0; k < FOOTING.turns; k++) {
      const t = k * 2 * Math.PI / FOOTING.turns, x = pos.x + Math.cos(t) * d, z = pos.z + Math.sin(t) * d;
      list.push({ x, y: pos.y, z, len: d + Math.hypot(goal.x - x, goal.z - z) });
    }
    list.sort((a, b) => a.len - b.len);
    for (const p of list) if (clear(pos, p) && clear(p, goal)) return { x: p.x, y: p.y, z: p.z };
    return null;
  }
  // 当たって進めない間だけ働く。返す点へ先に行く（null＝いつもの行き先）。clear は around と同じ、shut() はその道を閉じる。
  const corners = new WeakMap();
  function corner(enemy, goal, now, clear, shut) {
    let s = corners.get(enemy);
    if (s?.point) {
      if (now < s.until && now >= s.at && Math.hypot(s.point.x - enemy.pos.x, s.point.z - enemy.pos.z) > .15) return s.point;
      s.point = null; s.since = null; enemy.navT = 0;
    }
    if (!enemy.blocked) { if (s) s.since = null; return null; }
    if (!s) corners.set(enemy, s = { point: null, since: null, next: -Infinity });
    // 壁をこすりながらでも進んでいれば数え直す
    if (s.since === null || now < s.since || Math.hypot(enemy.pos.x - s.x, enemy.pos.z - s.z) > FOOTING.moved) {
      s.since = now; s.next = -Infinity; s.x = enemy.pos.x; s.z = enemy.pos.z; return null;
    }
    // 見た目は通れるのに 0.5 秒進まない所（体の幅ちょうどの角の間・坂の段の横腹）は、その道を閉じる
    if (now - s.since >= FOOTING.dead) { shut(); s.since = null; return null; }
    if (now - s.since < FOOTING.corner || now < s.next || Math.abs(goal.y - enemy.pos.y) > FOOTING.stairs) return null;
    s.next = now + FOOTING.retry;
    const from = { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z }, to = { x: goal.x, y: goal.y, z: goal.z };
    if (clear(from, to)) return null;
    s.point = around(from, to, clear);
    if (!s.point) return null;
    s.at = now; s.until = now + FOOTING.hold; enemy.sideT = 0; enemy.stuckT = 0;
    return s.point;
  }
  // 経路の点が無い所で進めない間だけ、戻る点を返す。nodes は経路の点の一覧。
  const strays = new WeakMap();
  function wayBack(enemy, nodes, now, clear) {
    let s = strays.get(enemy);
    if (enemy.node >= 0) { if (s) { s.point = null; s.since = null; } return null; }
    if (s?.point) {
      if (now >= s.since && now < s.until && Math.hypot(s.point.x - enemy.pos.x, s.point.z - enemy.pos.z) > .1) return s.point;
      s.point = s.next; s.next = null; s.since = s.point ? now : null; s.until = now + FOOTING.back;
      if (s.point) return s.point;
    }
    if (!s) strays.set(enemy, s = { point: null, next: null, since: null });
    if (s.since === null || now < s.since || Math.hypot(enemy.pos.x - s.x, enemy.pos.z - s.z) > FOOTING.moved) {
      s.since = now; s.x = enemy.pos.x; s.z = enemy.pos.z; return null;
    }
    if (now - s.since < FOOTING.lost) return null;
    s.since = now; // 見つからなければ、また 0.5 秒後に探す
    const list = [];
    for (const n of nodes) {
      const d = Math.hypot(n.x - enemy.pos.x, n.z - enemy.pos.z);
      if (d <= FOOTING.seek && Math.abs(n.y - enemy.pos.y) <= FOOTING.level) list.push({ n, d });
    }
    list.sort((a, b) => a.d - b.d);
    const from = { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z };
    for (const { n } of list) {
      const to = { x: n.x, y: n.y + .003, z: n.z }, bends = [null, { x: n.x, y: from.y, z: from.z }, { x: from.x, y: from.y, z: n.z }];
      for (const bend of bends) if (bend ? clear(from, bend) && clear(bend, to) : clear(from, to)) {
        s.point = bend || to; s.next = bend ? to : null; s.until = now + FOOTING.back; return s.point;
      }
    }
    return null;
  }
  function reaching(enemy, player, speed) {
    if (!enemy.reach || speed > FOOTING.run) return false;
    const p = root.skyDecoy?.targetFor?.(enemy) || player;
    return Math.hypot(p.x - enemy.pos.x, p.z - enemy.pos.z) <= FOOTING.near && Math.abs(p.y - enemy.pos.y) <= FOOTING.up;
  }
  const api = { FOOTING, depth, seam, giveUp, jumpDown, around, climbable, corner, wayBack, reaching, waits: false };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (new URLSearchParams(root.location?.search || '').get('zombieFooting') !== '0') root.skyZombieFooting = api;
})(typeof window === 'undefined' ? globalThis : window);
