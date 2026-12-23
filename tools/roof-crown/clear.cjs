// 案の箱・斜面・鉄棒が、今ある仕掛けの通り道に入っていないか（計算だけ・ブラウザなし）。node tools/roof-crown/clear.cjs
const P = require('./plans.js');
const ditch = [-7, 7, 10, 10.4].map(x => ['溝を跳ぶ線 x=' + x, [x - .45, 8.05, -.2, x + .45, 11.05, 5.4]]).concat([-4.5, -3, -1, 7].map(z => ['溝を跳ぶ線 z=' + z, [-6, 8.05, z - .35, 6, 11.05, z + .35]]), [['東の縁を走り抜ける線', [12.1, 8.05, -2, 12.9, 10, 9.5]]]).filter(([n, b]) => !/z=-(4.5|3)$/.test(n) || (b[0] = -3.4, b[3] = 3.4));
const line = (n, a, b, r, up, down, k = 40, h = 0) => Array.from({ length: k + 1 }, (_, i) => { const t = i / k, [x, y, z] = [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * t), q = y + 4 * h * t * (1 - t); return [n, [x - r, q - down, z - r, x + r, q + up, z + r]]; });
const KEEP = [...ditch, ['溝（東西）の中', [-11, 6.2, 1, 11, 8, 4]], ['溝（南北）の中', [-2, 6.2, -6, 2, 8, 11]], ['筒の打ち上げ', [-3.7, 6, -9.7, -1.3, 23, -7]], ...line('筒の飛ぶ線', [-2.5, 21, -8.4], [-21, 3, -10], .4, 1.8, 0, 40, 4), ['筒の入口', [7.2, 6, -9.6, 14, 10, -7.1]],
  ...line('西のジップ', [-12, 10.3, 12], [-36, 2.3, 8], .45, .2, 1.95), ...line('東の樽の飛ぶ線', [11.5, 9, -6.5], [18, 12, -5], .4, 1.8, 0, 20, 2.5), ...line('西の樽の飛ぶ線', [-18.5, 6, 15.5], [-13, 8.1, 13], .4, 1.8, 0, 20, 2.5),
  ['フックの着地', [-13.7, 8.05, 7.3, -12.3, 10, 8.7]], ['東の斜面の出口', [12, 8.05, 2.2, 14.4, 10, 3.8]], ['南の階段の口', [12, 8.05, 12.4, 14, 10, 14]], ['西の坂の着地', [-14, 8.05, .8, -11, 10, 2]], ['はしごの上', [-.8, 8.05, -14, .8, 10, -12.4]], ['開始 north-roof', [-13.6, 8.05, -13.6, -12.4, 10, -12.4]], ['開始 north-mid', [4.4, 8.05, -13.6, 5.6, 10, -12.4]],
  ['石段①の上', [3.6, 10.05, -4.2, 5.8, 12, -2]], ['石段②の上', [7.8, 11.05, -4.2, 10, 13, -2]], ['石段③の上', [12, 11.45, -4.2, 14, 13.4, -2]]];
const hit = (a, b) => a[0] < b[3] - .01 && a[3] > b[0] + .01 && a[1] < b[4] - .01 && a[4] > b[1] + .01 && a[2] < b[5] - .01 && a[5] > b[2] + .01;
function clash(id) { const p = P[id], bad = new Map();
  for (const q of p.parts) { const S = []; if (q.beam) { const { from: a, to: b, w } = q.beam; for (let i = 0; i < 30; i++) S.push([0, 1, 2].map(j => a[j] + (b[j] - a[j]) * i / 29 - w / 2).concat([0, 1, 2].map(j => a[j] + (b[j] - a[j]) * i / 29 + w / 2))); } if (q.bell) { const { at: [x, y, z], r, h } = q.bell; S.push([x - r, y, z - r, x + r, y + h, z + r]); }
    if (q.box) S.push(q.box); if (q.bar) { const { at: [x, y, z], w = 2.4, dir } = q.bar; S.push([x - (dir[1] ? w / 2 : 1), y - 2, z - (dir[0] ? w / 2 : 1), x + (dir[1] ? w / 2 : 1), y + .3, z + (dir[0] ? w / 2 : 1)]); }
    if (q.slope) { const s = q.slope, x = s.axis === 'x', a0 = x ? s.x0 : s.z0, a1 = x ? s.x1 : s.z1, n = 60; for (let i = 0; i < n; i++) { const lo = a0 + (a1 - a0) * i / n, hi = a0 + (a1 - a0) * (i + 1) / n, y = s.y0 + (s.y1 - s.y0) * (i + .5) / n, k = s.thick || .4; S.push(x ? [lo, y - k, s.z0, hi, y, s.z1] : [s.x0, y - k, lo, s.x1, y, hi]); } }
    for (const b of S) for (const [n, k] of KEEP) if (hit(b, k)) bad.set(q.id + ' × ' + n, 1); }
  return [...bad.keys()]; }
module.exports = { clash };
if (require.main === module) for (const id of Object.keys(P)) { const b = clash(id); console.log(id, b.length ? '★ ' + b.join(' / ') : 'なし'); }
