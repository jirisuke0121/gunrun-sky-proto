// つながる道（?line=1）の台本（pursuit.cjs・bench/town-line-browser.cjs が使う）。中身は「輪が出たらジャンプ」だけの走者（ring.js。先に読み込む）。
//   j[0..5]＝ばらつき（−1..1）。press: false＝筒で押さない（今までの広場に降りる）。done：'終点'・'広場'・'× …'
window.TOWN_LINE_PLAY = function (opt = {}) {
  const j = opt.j || [0, 0, 0, 0, 0, 0]; let n = 0; const P = window.TOWN_LINE_RING({ x: 44 + j[0] * .5, z: -8.3 + j[1] * 1.3, skip: opt.press === false ? 'far' : null, delay: () => .22 + j[2 + n++ % 4] * .17 }), tick = P.tick, c = window.__game.P; P.top = 0;
  P.tick = () => { tick(); P.top = Math.max(P.top, c.pos.y); };
  const phases = { 側宙: 'towers', 柱回り: 'towers', 大車輪: 'bar', 宙返り: 'ridge', 棟の連続: 'ridge', 荷揚げの棒: 'board' }; Object.defineProperty(P, 'phase', { get: () => phases[P.marks.at(-1)?.[0]] || P.marks.at(-1)?.[0] || 'slide' });
  return P;
};
