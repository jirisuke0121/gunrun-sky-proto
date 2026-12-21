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
(function (root) {
  const FOOTING = Object.freeze({ step: .05, side: .15, width: .2, plain: 6.2, route: 7, giveUp: .25, jam: 20, near: 4, up: 3, run: 3.2, jump: 1.5 });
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
  function reaching(enemy, player, speed) {
    if (!enemy.reach || speed > FOOTING.run) return false;
    const p = root.skyDecoy?.targetFor?.(enemy) || player;
    return Math.hypot(p.x - enemy.pos.x, p.z - enemy.pos.z) <= FOOTING.near && Math.abs(p.y - enemy.pos.y) <= FOOTING.up;
  }
  const api = { FOOTING, depth, seam, giveUp, jumpDown, reaching };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (new URLSearchParams(root.location?.search || '').get('zombieFooting') !== '0') root.skyZombieFooting = api;
})(typeof window === 'undefined' ? globalThis : window);
