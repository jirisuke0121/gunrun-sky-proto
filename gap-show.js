// 跳び移りの見せ方（2026-12-24、docs/GAP_LEAP_2026-12-24.md の 6 章・STEP 5）。見た目だけ：速さ・行き先・当たり・点は変えない。`?gapShow=0` で外す（LOOK）。
//   1. 走るだけの跳びの行き先が決まったら、着く床の手前の縁を細く光らせる（どこへ跳ぶかが、跳ぶ前に分かる）。着いたら消える。
//   2. 今押せば決め技が出る間だけ、人の足元に水色の輪を出し、踏み切る縁も光らせる（スマホのジャンプボタンの光と同じ時刻。flow-vault.js の ready）。
//   3. 操作設定の「自動で跳び移る」（既定は入。端末に覚える）。
// どちらも白〜水色：黄・橙は目印、赤はかわしの合図。1・3 は走るだけの跳び（`?gapAuto=1`）のページだけ、2 は決め技が入っていれば出る（12/25 から既定。スマホのボタンは親指で隠れ、PC には合図が無かった）。
(() => {
  const V = window.SKY_VAULT; if (!V?.auto && !V?.gap || window.skyGapShow) return;
  const I = window.__skyInternals, { c } = I, on = new URLSearchParams(location.search).get('gapShow') !== '0';
  const SHOW = Object.freeze({ half: .85, cells: 10, thick: .16, wall: .55, up: .045, near: 2.8, rise: .07, fade: .22, land: .95, take: 1, takeHalf: 1.7, takeWall: .6, takeThick: .3, ring: .78, ringWide: .26, ringUp: .3, seg: 20 });
  const MAX = SHOW.cells * 12 * 2 + SHOW.seg * 12, stats = { landed: 0, ready: 0 };
  const floor = (x, z, y) => { for (const b of I.near(x, z, x, z)) if (!b.off && b.solid !== false && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .12) return true; return false; };
  // 床の縁の形をたどる：点 (x, z) から s（±1）× d の向きへ、床が切れる所まで。横に並べた点を結ぶ（斜めに入っても、線は本当の縁に沿う）。
  function edge(x, y, z, d, s, half = SHOW.half) {
    const out = [];
    for (let i = 0; i <= SHOW.cells; i++) {
      const w = (i / SHOW.cells * 2 - 1) * half, px = x - d.z * w, pz = z + d.x * w; let at = null;
      if (floor(px, pz, y)) for (let k = .05; k <= SHOW.near; k += .05) if (!floor(px + d.x * s * k, pz + d.z * s * k, y)) { at = k - .05; break; }
      out.push(at === null ? null : { x: px + d.x * s * at, z: pz + d.z * s * at, w: 1 - Math.abs(w) / half });
    }
    return { y: y + SHOW.up, d, s, pts: out };
  }
  let mesh = null, pos, col, count = 0;
  function build() {
    const { Mesh, Basic, BufferGeometry, Float32Attribute } = I.Geom, g = new BufferGeometry();
    pos = new Float32Attribute(new Float32Array(MAX * 3), 3); col = new Float32Attribute(new Float32Array(MAX * 4), 4); g.setAttribute('position', pos); g.setAttribute('color', col); g.setDrawRange(0, 0);
    const m = new Basic({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, side: 2, fog: false, toneMapped: false }); m.forceSinglePass = true; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    mesh = new Mesh(g, m); mesh.name = 'Gap show'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; I.ue.add(mesh);
  }
  const v = (x, y, z, rgb, a) => { pos.array.set([x, y, z], count * 3); col.array.set([rgb[0], rgb[1], rgb[2], a], count * 4); count++; };
  function strip(L, rgb, a, thick, wall) {   // 縁に沿った帯＋低い光の壁（上へ消える）：後ろ上からのカメラでは、床の帯だけだと人の足と縁に隠れて見えなかった
    for (let i = 1; i < L.pts.length; i++) { const p = L.pts[i - 1], q = L.pts[i]; if (!p || !q || Math.hypot(p.x - q.x, p.z - q.z) > .5) continue;
      const bx = -L.d.x * L.s * thick, bz = -L.d.z * L.s * thick, A = a * Math.min(1, p.w * 3), B = a * Math.min(1, q.w * 3);
      v(p.x, L.y, p.z, rgb, A); v(q.x, L.y, q.z, rgb, B); v(q.x + bx, L.y, q.z + bz, rgb, B); v(p.x, L.y, p.z, rgb, A); v(q.x + bx, L.y, q.z + bz, rgb, B); v(p.x + bx, L.y, p.z + bz, rgb, A);
      const y = L.y + wall; v(p.x, L.y, p.z, rgb, A * .55); v(q.x, L.y, q.z, rgb, B * .55); v(q.x, y, q.z, rgb, 0); v(p.x, L.y, p.z, rgb, A * .55); v(q.x, y, q.z, rgb, 0); v(p.x, y, p.z, rgb, 0); }
  }
  function ring(x, y, z, a) {   // 足元の輪：縁の線だけだと人の体に隠れ、スマホのボタンは親指に隠れる。いつも目が行っている人の足元に出す
    const R = SHOW.ring, r = R - SHOW.ringWide, n = SHOW.seg, up = y + SHOW.ringUp;
    for (let i = 0; i < n; i++) { const p = i / n * Math.PI * 2, q = (i + 1) / n * Math.PI * 2, px = Math.cos(p), pz = Math.sin(p), qx = Math.cos(q), qz = Math.sin(q);
      v(x + px * R, y, z + pz * R, TAKE, a); v(x + qx * R, y, z + qz * R, TAKE, a); v(x + qx * r, y, z + qz * r, TAKE, a * .08); v(x + px * R, y, z + pz * R, TAKE, a); v(x + qx * r, y, z + qz * r, TAKE, a * .08); v(x + px * r, y, z + pz * r, TAKE, a * .08);
      v(x + px * R, y, z + pz * R, TAKE, a * .5); v(x + qx * R, y, z + qz * R, TAKE, a * .5); v(x + qx * R, up, z + qz * R, TAKE, 0); v(x + px * R, y, z + pz * R, TAKE, a * .5); v(x + qx * R, up, z + qz * R, TAKE, 0); v(x + px * R, up, z + pz * R, TAKE, 0); }
  }
  const land = { L: null, a: 0, key: null, want: false }, take = { L: null, a: 0, key: null, want: false }, LAND = [.62, .93, 1], TAKE = [.3, .95, 1];
  const far = (k, x, y, z) => !k || Math.hypot(k[0] - x, k[1] - y, k[2] - z) > .12;
  function frame(dt) {
    if (!on) return; const auto = window.skyGapAuto, vault = window.skyFlowVault, playing = I.modeRef() === 'play' && !I.z.over;
    const p = playing && auto?.on && (auto.plan || auto.next) || playing && vault?.farNext || null, ready = playing && (!!vault?.ready || !!window.skyTownLine?.ready || !!window.skyAscent?.ready || !!window.skyWallKicks?.ready);   // skyTownLine：滑り台への飛び込み・大飛び（?line=0 で前）
    if (p && far(land.key, p.x, p.y, p.z)) { land.key = [p.x, p.y, p.z]; land.L = edge(p.x, p.y, p.z, p.d, -1); stats.landed++; }
    land.want = !!p;
    // 縁の点は flow-vault.js が見つけた物（readyAt）。0.5 m 手前から探すので、3.6 m 先の縁でも・曲げて跳ぶ時でも、本当に踏み切る縁に出る
    const e = ready && c.onGround ? vault?.readyAt : null; if (e && far(take.key, e.x, e.y, e.z)) { if (!take.want) stats.ready++; take.key = [e.x, e.y, e.z]; take.L = edge(e.x - e.d.x * .5, e.y, e.z - e.d.z * .5, e.d, 1, SHOW.takeHalf); }
    take.want = ready && (c.onGround || !!window.skyTownLine?.ready || !!window.skyAscent?.ready || !!window.skyWallKicks?.ready);
    for (const k of [land, take]) { k.a = Math.max(0, Math.min(1, k.a + (k.want ? dt / SHOW.rise : -dt / SHOW.fade))); if (!k.a) { k.key = null; k.L = null; } }
    if (!land.a && !take.a) { if (mesh?.visible) mesh.visible = false; return; }
    if (!mesh) build(); count = 0;
    if (land.L) strip(land.L, LAND, land.a * SHOW.land, SHOW.thick, SHOW.wall);
    if (take.L) strip(take.L, TAKE, take.a * SHOW.take, SHOW.takeThick, SHOW.takeWall);
    if (take.a) { const b = (window.skyTownLine?.ready || window.skyWallKicks?.ready) && window.skySwing?.active?.pivot; b ? ring(b[0], b[1] - .12, b[2], take.a) : ring(c.pos.x, c.pos.y + .05, c.pos.z, take.a); }   // 鉄棒の間は、回る足ではなく握った手のまわりに
    mesh.visible = count > 0; pos.needsUpdate = col.needsUpdate = true; mesh.geometry.setDrawRange(0, count);
  }
  if (on) build();   // ホームの下準備（home-warm.js）でシェーダーを組み立てておく。初めて光る瞬間に作ると、走っている途中で引っかかる
  // 操作設定の「自動で跳び移る」（pause-focus.js が操作のタブへ並べる）
  const KEY = 'gunrun-auto-leap-v1'; let box = null;
  if (V.auto) {
    let saved = true; try { saved = localStorage.getItem(KEY) !== '0'; } catch {}
    if (window.skyGapAuto) window.skyGapAuto.enabled = saved;
    const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const input = make('input', { type: 'checkbox', id: 'autoLeapToggle', checked: saved });
    input.addEventListener('change', () => { if (window.skyGapAuto) window.skyGapAuto.enabled = input.checked; try { localStorage.setItem(KEY, input.checked ? '1' : '0'); } catch {} });
    box = make('div', { id: 'autoLeapOption', className: 'first-person-option' }, make('label', { className: 'tg' }, input, make('span', { textContent: '自動で跳び移る' })), make('p', { className: 'note', textContent: '走って縁に来ると、届く足場へ自動で跳びます。切ると、縁で止まります。' }));
    box.hidden = !!window.skyGuidedMode || !!window.skyPracticeMode; (document.getElementById('app') || document.body).append(box);
  }
  window.skyGapShow = { SHOW, stats, frame, box, get on() { return on; }, get landing() { return land.a; }, get takeoff() { return take.a; }, get count() { return mesh?.visible ? count : 0; } };
})();
