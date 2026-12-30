// 壁走りできる壁の印（2026-12-28、docs/WALL_KICKS_2026-12-28.md の 7 章）。本人「壁走りできる箇所は、わかるようにして欲しい。でもマップの景観が崩れないように注意」。
//   色の約束は今ある壁走りの帯（wallrun-guides.js）と同じ：青緑＝ここを走る、黄＝ここを蹴る。文字・看板・光・立体の物は足さない。壁に残った古い塗りとして、実際に走る線の上にだけ描く。
//   当たりなし・1 か所 1 枚。同じ場所をまだ使えない間（wall-kicks.js・town-line.js の待ち）は薄くなる＝今は使えないことが見て分かる。
//   同じ壁に横走りの帯が重なる所（窓）は、今の倒し方で出ない方が薄くなる（wall-kicks.js の choice。帯の側は wallrun-guides.js）。
//   ?wallMark=0 で無し。足あとだけ・足あとを重ねる案は、離れると線に見えない・うるさいので取りやめ。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), PALE = .38; if (q.get('wallMark') === '0') return;
  const H = .95, PRE = .55, POST = .75, PX = 210 /* 1 m の画素 */, TRIM = { north: [0, .7], alley: [0, .6], tower: [0, .8], east: [.55, 0], cliff: [.4, 0], bridgeEnd: [0, .65], bridgeBack: [.4, .65] };   // TRIM：壁の角・屋根の線から出る分だけ、始まり・終わりを内側へ寄せる（m）
  const rnd = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  // 印を付ける壁：[名前, 外向き, 足が着く点, 蹴る点, 使えるか]
  function spots() {
    const out = [], K = root.skyWallKicks; if (K) for (const k in K.list) { const L = K.list[k], twin = Object.keys(K.list).find(j => K.list[j].twin === k); if (L.twin) continue;   // twin：同じ帯を逆からも走れる壁。帯は 1 枚のまま、両端の矢印と黄で示す（濃さは、人のいる側の技が使えるか）
      const far = p => Math.hypot(p[0] - root.__game.P.pos.x, p[2] - root.__game.P.pos.z), now = () => twin && far(K.list[twin].on) < far(L.on) ? twin : k;
      out.push({ id: k, both: !!twin, into: L.into && K.aimed ? L : null, n: L.n, on: L.on, off: L.off, open: () => { const j = now(); return L.linked && !K.linked(k) ? false : K.active || !K.barred(j) || root.__game.GAME.t - K.last[j] < 3; } }); }
    const L = root.skyLineMoves; if (root.SKY_TOWN_LINE?.east && L) out.push({ id: 'east', n: [-1, 0], on: L.MOVES.wall.on, off: L.MOVES.wall.off, open: () => L.active || root.skyTownLine.canReel() });
    const A = root.skyAscent; if (A) { out.push({ id: 'pagoda', n: [-1, 0], on: [25.16, 7.92, .75], off: [25.16, 8.45, -1.55], open: () => A.active || !A.barred('tic') });   // 塔の二層の白壁（temple-ascent.js の tic）
      if (root.SKY_HALL?.on) out.push({ id: 'raigo', n: [0, 1], on: [2.4, 1.36, -23.46], off: [2.4, 2.53, -23.46], open: () => A.active || !A.barred('kake') }); }   // 講堂の来迎壁（temple-hall.js の kake）：まっすぐ上へ 2 歩
    return out;
  }
  function paint(ctx, w, h, len, seed, flip, both) {   // 左下から右上へ走る。1 px = len / w m。キャンバスの色は画面で明るく出るので、今ある帯と同じ暗さに置く
    const r = rnd(seed), m = w / len, on = PRE * m, off = (len - POST) * m, mid = h / 2, rag = Math.min(1, (len / 4.5) ** 2);   // rag：短い印ほど、刷毛の端をそろえる（乱れたままだと汚れに見える）
   
    const brush = (x0, x1, y, t, c, a, n) => { for (let i = 0; i < n; i++) { ctx.strokeStyle = `rgba(${c},${(a * (.45 + .55 * r())).toFixed(2)})`; ctx.lineWidth = t * (.14 + .14 * r()); ctx.beginPath(); const yy = y + (i / (n - 1) - .5) * t * .84; ctx.moveTo(x0 + r() * t * .7 * rag, yy); ctx.quadraticCurveTo((x0 + x1) / 2, yy + (r() - .5) * 7, x1 - r() * t * .9 * rag, yy + (r() - .5) * 4); ctx.stroke(); } };
    brush(on - 46, off - 6, mid, h * .62, '4,44,46', .72, 11);                          // 青緑の刷毛：すき間と目地が透ける
    ctx.lineWidth = 13; ctx.lineCap = ctx.lineJoin = 'round';                           // 白い矢印：今ある帯と同じ形
    for (let x = on + 34; x < off - 40; x += .78 * m) { ctx.strokeStyle = `rgba(150,176,160,${(.72 + .2 * r()).toFixed(2)})`; const d = both && x > w / 2 ? -1 : 1;   /* 両向き：どちらの端から来ても、手前の矢印は走っていく向き（外向きに描くと、始める人には来た方を指して見えた） */ ctx.beginPath(); ctx.moveTo(x - 7 - 15 * d, mid - 32); ctx.lineTo(x - 7 + 15 * d, mid); ctx.lineTo(x - 7 - 15 * d, mid + 32); ctx.stroke(); }
    ctx.lineCap = 'butt'; for (const y of [-1, 1]) { brush(off + .04 * m, off + .60 * m, mid + y * h * .2, h * .27, '168,88,8', .95, 7); if (both) brush(on - .5 * m, on + .02 * m, mid + y * h * .2, h * .27, '168,88,8', .95, 7); }   // 黄の刷毛 2 本：両足で蹴る所
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';           // 剥がれ：大きいのを少し、細かいのを多く
    for (let i = 0; i < 190; i++) { const a = i < 22 ? 8 + 13 * r() : 1.5 + 6 * r() * r(); ctx.globalAlpha = i < 22 ? .35 + .35 * r() : .5 + .5 * r(); ctx.beginPath(); ctx.ellipse(r() * w, r() * h, a * (1 + r() * 1.4), a * .6, r() * .6 - .3, 0, 6.283); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (flip) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.translate(w, 0); g.scale(-1, 1); g.drawImage(ctx.canvas, 0, 0); ctx.clearRect(0, 0, w, h); ctx.drawImage(c, 0, 0); }
  }
  addEventListener('load', () => {
    const I = root.__skyInternals, T = I?.Geom, list = spots(); if (!T || !list.length) return; const group = new T.Group(); group.name = 'Wall-run paint'; I.ue.add(group); const marks = [];
    list.forEach((s, i) => { const [nx, nz] = s.n, face = .34, a = [s.on[0] - nx * face, s.on[1] + .28, s.on[2] - nz * face], b = [s.off[0] - nx * face, s.off[1] + .28, s.off[2] - nz * face], d = b.map((v, k) => v - a[k]), full = Math.hypot(...d), u = d.map(v => v / full), [t0, t1] = TRIM[s.id] || [0, 0], run = full - t0 - t1, len = run + PRE + POST;
      a.forEach((v, k) => { a[k] = v + u[k] * t0; }); const right = [nz, 0, -nx], flip = u[0] * right[0] + u[2] * right[2] < 0;   // 壁を外から見て、左へ走るなら絵を裏返す
      const canvas = document.createElement('canvas'); canvas.width = Math.round(len * PX); canvas.height = 200; paint(canvas.getContext('2d'), canvas.width, 200, len, 901 + i * 137, flip, s.both); const map = new T.CanvasTexture(canvas); if ('anisotropy' in map) map.anisotropy = 4;
      const mat = new T.Basic({ map, transparent: true, depthWrite: false }), geo = new T.BufferGeometry();
      const h2 = H / 2, q = flip ? -1 : 1, up = [-nz * u[1] * q, (nz * u[0] - nx * u[2]) * q, nx * u[1] * q] /* 壁の面の中で、走る向きに直角（まっすぐ上へ走る壁では横） */, P = (t, k) => [0, 1, 2].map(j => a[j] + u[j] * t + up[j] * k * h2 + (j === 0 ? nx : j === 2 ? nz : 0) * .03), S = P(-PRE, -1), E = P(run + POST, -1), EU = P(run + POST, 1), SU = P(-PRE, 1), uS = flip ? 1 : 0, uE = 1 - uS;
      const tri = flip ? [[E, uE, 0], [S, uS, 0], [SU, uS, 1], [E, uE, 0], [SU, uS, 1], [EU, uE, 1]] : [[S, uS, 0], [E, uE, 0], [EU, uE, 1], [S, uS, 0], [EU, uE, 1], [SU, uS, 1]];
      geo.setAttribute('position', new T.Float32Attribute(new Float32Array(tri.flatMap(t => t[0])), 3)); geo.setAttribute('uv', new T.Float32Attribute(new Float32Array(tri.flatMap(t => [t[1], t[2]])), 2)); const mesh = new T.Mesh(geo, mat); mesh.name = 'Wall-run paint: ' + s.id; mesh.renderOrder = 1; group.add(mesh); marks.push({ ...s, mesh, mat, level: 1 }); });
    root.skyWallMarks = { group, marks };
    setInterval(() => { if (root.__game?.mode !== 'play') return; for (const k of marks) { const to = !k.open() || k.into && root.skyWallKicks.choice === 'along' ? PALE : 1, v = Math.abs(to - k.level) < .02 ? to : k.level + (to - k.level) * .3; if (v !== k.level) { k.level = v; k.mat.opacity = v; } } }, 100);
  });
})(window);
