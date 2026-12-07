// 自動のかわしの「余裕」の見積もり（12/06 夜 4、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 17 章）。
// 本人：「現状だと単に技を決めて交わすだけ。これではすぐに追いつかれてやられてしまう。周囲のゾンビに対して適切なモーションを
// 判定させて、そいつらと差をつける（怯ませるか、距離をもっと取るか）」。
// 物差しは 1 つ：**着地してから、次の追手が噛める距離に来るまでの秒数（余裕）**。候補（技 × 向き × 着地点）ごとに、近くの全員について
//   着くまで ＝ よろけ（技の始まりから）＋（着地点までの道のり − 噛める距離）÷ 速さ − 技の時間
// を出し、いちばん早い 1 体の値がその候補の余裕。道のりは追手の経路（NAV）で測る＝段の上・隙間の向こうは遠くなる（地形で離す）。
// よろけは技が周りに与える分（蹴りの巻き込み・壁のつまずき・踏んだ頭）を数える＝列で来る相手には蹴りが勝つ（巻き込む）。
// ここは計算だけ（ページに触らない）。技を動かすのは auto-dodge.js。
export const RESPITE = Object.freeze({
  radius: 14,     // m これより遠い追手は数えない
  cap: 6,         // s 見積もりの上限
  enough: 1.6,      // s 余裕がこれ以上なら「十分」で同じ扱い＝技の出し分けは前の優先順のまま。足りないときだけ、余裕の大きい候補へ寄せる。
                  //   根拠：立ったままの余裕 0.6 s ＝ 走れば 4 s（ハード 3 s）噛まれない線（tools/dodge-respite.cjs）に、着地してから
                  //   走り出すまでの人の反応 0.4 s を足した。相手が 1 体だけのときの余裕は約 1.3 s＝いつも「十分」（前と同じ技が出る）。
  extra: .3,      // s 12/06 夜 4 に足した候補（正面・後ろからの蹴り・高さの違う着地点・短い壁キック）は、これだけ余裕が増えるときだけ選ぶ
  bite: 1.1,      // m 噛める距離
  refine: 6,      // 直線での見積もりの上位いくつを、経路で測り直すか
  terrain: 4,     // 高さの違う着地点は、上位でなくても経路で測る数（直線では良さが分からない）
  navCap: 60,     // 経路の探しの打ち切り（道のり m 相当。これより遠ければ「遠い」）
  detour: 1.25,   // 経路が分からない追手（空中・登りの途中）は直線の 1.25 倍
  climb: 4,       // 直線の見積もりで、高さの差 1 m を道のり 4 m に数える（経路で測り直す前の並べ方だけ）
  // 余裕が同じくらいのときの順（s 相当）。前の優先順（壁キック → 囲まれ → 相手の向きの技 → 逃げ道）を、同点のときだけ残す。
  style: Object.freeze({ wall: .3, crowd: .25, over: .2, kick: .15, roll: 0, slide: 0 }),
});

// 追手 1 体が着地点に着くまで（着地からの秒。0 以上）。stun：技の始まりから数えたよろけ（s）、travel：道のり（m）、total：技の時間（s）。
export function arrival(stun, travel, speed, total) {
  return Math.max(0, (stun || 0) + Math.max(0, travel - RESPITE.bite) / Math.max(.1, speed) - total);
}

// 候補の余裕（s、上限 cap）。zs：[{ speed }]、travelOf(i)：道のり、stunOf(i)：よろけ。返り値 { t, by }（by＝いちばん早い追手の番号、いなければ -1）。
export function respite(zs, total, travelOf, stunOf) {
  let t = RESPITE.cap, by = -1;
  for (let i = 0; i < zs.length; i++) {
    const a = arrival(stunOf(i), travelOf(i), zs[i].speed, total);
    if (a < t) { t = a; by = i; }
  }
  return { t, by };
}

// 直線での道のり（高さの差は climb 倍して足す）。
export function lineTravel(z, land) {
  return Math.hypot(z.x - land.x, z.z - land.z) + Math.abs(z.y - land.y) * (Math.abs(z.y - land.y) > .8 ? RESPITE.climb : 0);
}

// 着地点 target から逆向きに、wanted の点へ着くまでの道のりを測る（ダイクストラ）。wanted が全部決まるか cap を超えたら打ち切る
// （地図全体を調べる decoyField は 1 回 4 ms。こちらは近くの追手に届くまで＝数百点）。
//   nav：{ nodes, inn:[[辺の番号…]…], E:[{ from, to, … }…] }、cost(辺)：道のり（Infinity＝通れない）。
// 返り値：Map（点 → 道のり）。届かなかった点は入らない。
let heapKey = null, heapNode = null, dist = null;
export function reach(nav, cost, target, wanted, cap = RESPITE.navCap) {
  const out = new Map(), n = nav.nodes.length;
  if (!(target >= 0) || target >= n || !wanted.length) return out;
  if (!dist || dist.length < n) { dist = new Float32Array(n); heapKey = new Float32Array(n * 4); heapNode = new Int32Array(n * 4); }
  dist.fill(Infinity, 0, n);
  const want = new Set(wanted.filter(w => w >= 0 && w < n));
  let size = 0, left = want.size;
  const push = (k, v) => {
    if (size >= heapKey.length) return;
    let s = size++;
    for (; s > 0;) { const r = s - 1 >> 1; if (heapKey[r] <= k) break; heapKey[s] = heapKey[r]; heapNode[s] = heapNode[r]; s = r; }
    heapKey[s] = k; heapNode[s] = v;
  };
  dist[target] = 0; push(0, target);
  while (size && left > 0) {
    const r = heapKey[0], a = heapNode[0];
    size--;
    if (size) {
      const k = heapKey[size], v = heapNode[size];
      let s = 0;
      for (;;) { let l = s * 2 + 1; if (l >= size) break; if (l + 1 < size && heapKey[l + 1] < heapKey[l]) l++; if (heapKey[l] >= k) break; heapKey[s] = heapKey[l]; heapNode[s] = heapNode[l]; s = l; }
      heapKey[s] = k; heapNode[s] = v;
    }
    if (r > dist[a]) continue;
    if (r > cap) break;
    if (want.has(a) && !out.has(a)) { out.set(a, r); left--; }
    const edges = nav.inn[a];
    if (!edges) continue;
    for (let q = 0; q < edges.length; q++) {
      const e = nav.E[edges[q]]; if (!e) continue;
      const w = cost(e); if (!(w < Infinity)) continue;
      const f = Math.fround(r + w), h = e.from;
      if (f < dist[h]) { dist[h] = f; push(f, h); }
    }
  }
  return out;
}

// 候補を選ぶ（下の「十分」の決まり）。同点は技の順（style）、その次は順番の早い方。
//   items：[{ kind, dir:{x,z}, from, land:{x,y,z}, total, stunOf(i), shiftOf(i), extra? }]
//   zs：[{ x, y, z, speed, node }]（近くの追手）、navTravel(land, zs)：経路での道のりの配列（分からない所は NaN）か null、
//   wish：行きたい向き（単位ベクトル）か null、cone：その ±rad 以内の候補を優先（O4）。
// 返り値：{ index, t, by, nav, options:[{ index, kind, t, nav }] }（候補が無ければ null）。
export function pick(items, zs, navTravel, wish = null, cone = Math.PI / 3) {
  if (!items.length) return null;
  const rows = items.map((it, index) => {
    const line = zs.map(z => lineTravel(z, it.land));
    const r = respite(zs, it.total, i => line[i] + (it.shiftOf?.(i) || 0), i => it.stunOf?.(i) || 0);
    return { index, it, line, t: r.t, by: r.by, nav: false };
  });
  // 経路で測り直す：直線での上位と、高さの違う着地点。
  if (navTravel && zs.length) {
    const order = [...rows].sort((a, b) => b.t - a.t || a.index - b.index);
    const chosen = new Set(order.slice(0, RESPITE.refine));
    let extra = 0;
    for (const row of order) { if (extra >= RESPITE.terrain) break; if (!chosen.has(row) && Math.abs(row.it.land.y - row.it.from.y) > .5) { chosen.add(row); extra++; } }
    for (const row of chosen) {
      const nav = navTravel(row.it.land, zs);
      if (!nav) continue;
      const r = respite(zs, row.it.total, i => (nav[i] === nav[i] ? nav[i] : row.line[i] * RESPITE.detour) + (row.it.shiftOf?.(i) || 0), i => row.it.stunOf?.(i) || 0);
      row.t = r.t; row.by = r.by; row.nav = true;
    }
    // 測り直していない候補は、測り直した候補より上に来ない（直線は短く出る＝甘い）。
    const measured = rows.filter(r => r.nav);
    if (measured.length) { const best = Math.max(...measured.map(r => r.t)); for (const row of rows) if (!row.nav) row.t = Math.min(row.t, best - .01); }
  }
  const inCone = row => { const d = row.it.wishDir || row.it.dir; return Math.acos(Math.max(-1, Math.min(1, d.x * wish.x + d.z * wish.z))) <= cone + 1e-6; };
  const pool = wish && rows.some(inCone) ? rows.filter(inCone) : rows;
  // 前からある候補に「十分」な物があれば、その中から前の優先順で（技の出し分けは変えない）。
  // 無ければ、足した候補も入れて余裕のいちばん大きい物（足した候補は extra s 以上増えるときだけ）。
  const good = pool.filter(row => !row.it.extra && row.t >= RESPITE.enough);
  let top = null, topScore = -Infinity;
  for (const row of good.length ? good : pool) {
    const score = (good.length ? 0 : row.t - (row.it.extra ? RESPITE.extra : 0)) + (RESPITE.style[row.it.kind] || 0);
    if (score > topScore + 1e-6) { top = row; topScore = score; }
  }
  return { index: top.index, t: +top.t.toFixed(2), by: top.by, nav: top.nav, enough: good.length > 0,
    options: rows.map(r => ({ index: r.index, kind: r.it.kind, t: +r.t.toFixed(2), nav: r.nav })) };
}
