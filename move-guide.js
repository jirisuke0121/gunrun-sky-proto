// 輪の技以外のパルクール技の案内（2026-12-31、docs/TRICK_GUIDE_2026-12-30.md の 6 章）。既定、?moveGuide=0 で前（RULE：技ごとに 1 回だけ、世界をゆっくりにする）。
// 本人「他のパルクール技も同様に欲しい」。どの技も、光や色の合図はあったが、何をするのか・何を押すのかが書いていなかった。
//   ここは「今どの技が出せるか」だけ。札・ゆっくり・覚える・記録は trick-guide.js が受け持つ（輪の技が先。どちらかが出ている間は、もう片方は出ない）。
//   1 回決めたら、その技の札はこの端末ではもう出ない。ゆっくりは、ノーマル以上を逃げ切っていない人だけ・技ごとに 1 ラン 1 回・1 ランに 3 回まで。
//   判定・届く所・速さ・点は変えない。自動では押さない。
(root => {
  const RULE = Object.freeze({ see: .02, zip: 2.1, down: 1.5, near: 1.9, run: 4.5, along: .93, ahead: 3, hang: .2, hook: 5, soon: .75, green: .18 });   // 合図の受け付けが始まってから札までの余り・綱の頭まで・坂を下る速さ・壁までの距離・走る速さ・壁に沿う向き・先に残っている壁・ぶら下がってから・フックまでの近さ・鉄棒：緑までの進みがここを越えたらゆっくり・緑の間の倍率（緑は約 0.1 秒しかない）
  // 技 → その押しですること（9 字まで）。gap：跳び移りの決め技（gap-trick.js の kind）・vault：乗り越え（flow-vault.js の kind）
  const VERB = Object.freeze({
    'gap-hop': '技で跳び移る', 'gap-dive': '飛び込んで渡る', 'gap-flip': '宙返りで降りる', 'gap-swan': '高く飛び込む', 'gap-window': '窓へ飛び込む',
    'vault-over': '手をついて越える', 'vault-dive': '飛び込んで乗る', 'vault-flip': '壁を蹴って乗る',
    dodge: 'かわす', strike: '蹴ってかわす', bar: '離す', rope: '離す', wallrun: '壁を走る', walljump: '壁を蹴る', hang: '登る', zip: 'ジップで滑る', slope: '滑り降りる', hook: 'フックで飛ぶ' });
  const KIND = Object.freeze({ swanFlip: 'swan', tuck: 'hop', stride: 'hop', precision: 'hop' });   // 低い前宙・大股・両足でピタッは、押した瞬間の間合いで入れ替わる（言葉どおりに出たのは 5〜6 割）ので、1 つの言葉
  const EASE = new Set(['bar', 'rope', 'walljump', 'dodge', 'strike', 'vault-over', 'vault-dive', 'vault-flip', 'gap-hop', 'gap-dive', 'gap-flip']);   // 押せる間が短い技だけ、初めてはゆっくり
  const SAME = Object.freeze({ wallrun: 'wall:wall', walljump: 'wall:kick' });   // 輪の技で覚えた物は、出さない
  // 壁走り：この走りで跳べば、壁に付くか。p 位置・v 速さ {x, z}・faces [{ n: {x, z}, plane, lo, hi, y0, y1 }]
  function alongWall(p, v, faces, R = RULE) {
    const s = Math.hypot(v.x, v.z); if (s < R.run) return null;
    for (const f of faces) { const x = !!f.n.x, side = f.n.x || f.n.z, off = ((x ? p.x : p.z) - f.plane) * side; if (off < .3 || off > R.near || p.y + 1 < f.y0 || p.y + 1 > f.y1) continue;
      const go = x ? v.z : v.x, at = x ? p.z : p.x, out = (x ? v.x : v.z) * side; if (Math.abs(go) < s * R.along || out > s * .12) continue;
      if (at < f.lo + .2 || at > f.hi - .2 || (go > 0 ? f.hi - at : at - f.lo) < R.ahead) continue; return f; }
    return null;
  }
  const api = { RULE, VERB, KIND, EASE, SAME, alongWall };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const T = root.skyTrickGuide, asked = new URLSearchParams(root.location?.search || '').get('moveGuide'); if (!T?.on || asked === '0') return;
  const G = () => root.__game, I = () => root.__skyInternals, touch = () => !!root.skyFollowCamera?.touchDevice, own = {}, was = {}; let novice = true, lookT = 0, over = null, faces = null, whiffs = 0;
  const walls = () => { if (faces) return faces; faces = []; for (const { at, normal: [nx, nz], run } of root.__skyWallRunRoutes || []) { const n = { x: nx, z: nz };
    for (const w of I().near(at[0] - 1, at[2] - 1, at[0] + 1, at[2] + 1)) if (root.__skyCanWallRunOnFace?.(w, n)) { faces.push({ n, plane: nx ? (nx > 0 ? w.maxX : w.minX) : nz > 0 ? w.maxZ : w.minZ, lo: run ? run[0] : nx ? w.minZ : w.minX, hi: run ? run[1] : nx ? w.maxZ : w.maxX, y0: w.minY, y1: w.maxY }); break; } } return faces; };
  const wallAt = (x, y, z) => { for (const w of I().near(x, z, x, z)) if (w.type === 'mono' && w.wr !== false && !w.off && x > w.minX && x < w.maxX && y > w.minY && y < w.maxY && z > w.minZ && z < w.maxZ) return w; return null; };
  // ほかの案内が話している間は黙る
  const busy = () => !!root.skyFirstEase?.now || !!root.skyEntry?.coach?.text || !!root.skyFirstRunGuide?.visible || !!root.skyControlNudge?.now || !!root.skyBlastBarrels?.sequence || (root.skySniper?.state || 'off') !== 'off' || !!root.skyHumanView?.firstPersonRun;
  const make = (id, at, o) => ({ key: 'move:' + id, way: 'move', id, at, wait: 0, win: 0, judged: false, got: false, off: false, verb: VERB[id], ease: novice && EASE.has(id), ...o });
  function current(dt = 1 / 60, known = T.known) {
    if (busy()) return null; const g = I(), c = g.c, p = c.pos, chest = [p.x, p.y + 1.3, p.z], v = Math.hypot(c.vel.x, c.vel.z), ground = c.onGround && (c.state === 'normal' || c.state === 'slide'), P = root.skyParry;
    if (ground && P?.shown && P.shown !== 'gray' && c.jumpBuf <= 0 && P.takes && root.skyAutoDodge?.preview?.(P.wind?.z) !== false) return make(root.skyStrike?.charges > 0 && !P.wind?.z?.boss ? 'strike' : 'dodge', chest, { hue: P.shown === 'red' ? 'red' : 'orange' });
    if (P?.shown && P.shown !== 'gray') return null;   // 合図が出ているのに、まだ（もう）押しどきでない：ほかの技の「押せ」を重ねない
    const b = root.skySwing?.active; if (b && b.slipAge === undefined && !b.bar.late && !b.bar.giant) return make('bar', [b.pivot[0], b.pivot[1] - .1, b.pivot[2]], { stage: b.ready ? 'now' : 'wait', soon: !b.ready && b.omega > 0 && b.cue > RULE.soon, rate: b.ready ? RULE.green : 0, before: '緑になったら', hue: 'green' });
    const r = root.skyRopeStations?.current?.(); if (r) return make('rope', [p.x, p.y + 2.1, p.z], { stage: r.ok ? 'now' : 'wait', before: '緑になったら', hue: 'green' });
    if (c.state === 'wallrun') return c.wallN && root.__skyCanWallJumpAtSpot?.(c, wallAt, c.wallN) ? make('walljump', chest) : null;
    const h = root.skyLedgeHang?.current?.(); if (h) return h.age > RULE.hang ? make('hang', [p.x, p.y + 2, p.z], { press: '壁へ進む', hold: 3 }) : null;
    if (c.state !== 'normal' && c.state !== 'slide') return null;
    const V = root.skyFlowVault;
    if (V?.ready && V.readyKind) { const k = KIND[V.readyKind] || V.readyKind; if (VERB['gap-' + k]) return make('gap-' + k, chest); }
    if (ground && v > 4.5) { if ((lookT -= dt) <= 0) { lookT = .07; const q = V?.look?.(); over = q && !q.why ? q.kind : null; } if (over && VERB['vault-' + over]) return make('vault-' + over, chest); } else { over = null; lookT = 0; }
    if (!c.onGround || c.state !== 'normal') return null;
    const zips = !known['move:zip'] && root.skyEscapeRoutes?.zipOptions?.() || []; if (zips.length === 1) { const z = zips[0], hx = z.a[0] - p.x, hz = z.a[2] - p.z, dx = z.b[0] - z.a[0], dz = z.b[2] - z.a[2], l = Math.hypot(dx, dz) || 1; if (Math.hypot(hx, hz) < RULE.zip && (v < 1 || (c.vel.x * dx + c.vel.z * dz) / l > v * .3 || c.vel.x * hx + c.vel.z * hz > 0)) return make('zip', [z.a[0], z.a[1] - .3, z.a[2]], { hold: 3 }); }
    const S = root.skySlopeSlide; if (!known['move:slope'] && S?.canStart?.() && !S.active) { const s = S.here?.(); if (s && c.vel.x * s.dx + c.vel.z * s.dz > RULE.down) return make('slope', chest, { press: touch() ? 'スライド' : 'E', hold: 2.5 }); }
    if (!known['move:wallrun'] && !known[SAME.wallrun] && alongWall(p, c.vel, walls())) return make('wallrun', chest);
    const a = !known['move:hook'] && !(c.hookCD > 0) && I().hookAssist?.()?.target?.(); if (a && Math.hypot(a[0] - p.x, a[1] - p.y, a[2] - p.z) > RULE.hook) return make('hook', a, { press: '', hold: 3 });   // 印にボタンの名前（Q・タップ）が書いてある
    return null;
  }
  // できたか：技の回数。札を出した時より増えていれば「できた」
  const st = () => G()?.stats || {}, bump = k => { own[k] = (own[k] || 0) + 1; };
  function count(id) {
    const V = root.skyFlowVault?.counts, H = root.skyLedgeHang?.stats, s = st();
    if (id.startsWith('gap-')) { const k = id.slice(4), n = V?.gap || {}; return Object.entries(n).reduce((m, [q, v]) => m + ((KIND[q] || q) === k ? v : 0), 0); }
    if (id.startsWith('vault-')) return V?.[id.slice(6)] || 0;
    if (id === 'dodge' || id === 'strike') return root.skyParry?.stats?.parries || 0; if (id === 'hang') return (H?.ups || 0) + (H?.mantles || 0) + (H?.nexts || 0);
    return id === 'wallrun' ? s.wallruns || 0 : id === 'walljump' ? s.walljumps || 0 : id === 'hook' ? s.hooks || 0 : own[id] || 0;
  }
  // 1 コマごと：回数の無い技を数える・外した理由（まだ覚えていない技だけ）
  function watch(known) {
    const c = I().c, f = c.swingFlight, rel = root.skyRopeStations?.lastRelease?.(), zip = c.state === 'zip', slope = !!root.skySlopeSlide?.active, w = root.skyParry?.stats?.whiffs || 0; let say = null;
    if (f && f !== was.flight && f.age < .1) { if (f.perfect || f.style === 'giant') bump('bar'); else if (!known['move:bar'] && T.now?.key === 'move:bar' /* 1 つ前のコマの札 */) say = 'green'; } was.flight = f;
    if (rel && rel !== was.rel && was.rel !== undefined) { if (rel.why === 'jump' && rel.ok) bump('rope'); else if (rel.why === 'jump' && !known['move:rope'] && T.now?.key === 'move:rope') say = 'green'; } was.rel = rel || null;
    if (zip && !was.zip) bump('zip'); was.zip = zip; if (slope && !was.slope) bump('slope'); was.slope = slope;
    if (w > whiffs && !known['move:dodge'] && !known['move:strike']) say = 'glow'; whiffs = w; return say;
  }
  const aliased = (id, known) => !!known[SAME[id]] || (id === 'strike' || id === 'dodge') && !!(known['move:dodge'] || known['move:strike'] || root.skyControlNudge?.known?.parry);
  T.more = { ...api, faces: () => walls(), current, count, watch, aliased, reset() { novice = !['old-town', 'temple'].some(m => root.skyUnlock?.cleared?.(m, 'normal')); whiffs = root.skyParry?.stats?.whiffs || 0; over = null; was.rel = undefined; was.flight = I()?.c.swingFlight; }, set novice(v) { novice = !!v; } };
})(typeof window === 'undefined' ? globalThis : window);
