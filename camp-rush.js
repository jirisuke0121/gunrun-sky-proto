// 居座りの対策（2026-12-07）。docs/MAP_WIDE_2026-12-07.md 9 章
// 「止まって撃つだけで 2 分持つ所」（安全地帯）の原因は場所ではなく、追手が 1 体ずつしか来ない所では
// 自動のナイフ（弾が要らない）が勝ち続けることだった。場所ごとに地形を直す代わりに、同じ所に居座った人の
// すぐ近くへ追手を降らせる：
//   * 半径 6 m の球の中に 15 秒とどまったら「居座り」。球を出たら数え直す（実際の 2 分のラン 3 本の最長は 6.4 秒）。
//   * 居座りの間は 5 秒ごとに、遠くにいる追手を 2 体まで引き上げ、同じ高さの足場（0.8〜7 m）へ頭上から落とす。
//     数は増やさない（遠い 1 体を消して近くに 1 体。上限に空きがあれば足すだけ）。落ち方は走者の前に落ちる追手（jd）と同じ。
//     居座りが続くと 3 回ごとに 1 体増える（2 → 3 → 4 体）。
//     落とすのは「すぐ歩いて来られる点」だけ（同じ高さでも隣の柱に落とすと、また 1 体ずつになる）。2 体めは反対側。
//   * 動けば止まる（逃げるゲームなので、逃げた人には何も起きない）。
// 入門・練習場・記録の再生には入れない。?campRush=0 で外す。乱数はゲームと同じ Math.random。
//
// 戻りの先回り（2026-12-13）。docs/RETURN_RUSH_2026-12-13.md
// 居座りの兄弟：追手が大回りしないと来られない所（鉄棒・フック・ジップ・綱の先など）へ、近道で「戻り続ける」人。
// 走者（撃たない・かわさない）が寺の山頂の輪（フック → ジップ）を回るだけで、ノーマル 8 回中 5 回が 2 分持った。
// 追手の速さ・体力・数は変えず、同じ決まりで直す：
//   * 近道で着いた＝0.35 秒より長く床を離れて 5 m より遠くへ着き、元の所から追手が来る道のり（経路の費用）が 45 以上。
//     道具ごとの決まりは作らない（道のりだけで決める。跳び移りでも同じ。緊急退避・落ちてやり直しは数えない）。
//   * 1 回めは何も起きない（振り切った人は報われる）。40 秒以内に、いちど離れた同じ所（半径 6 m）へ近道でまた着いたら「戻り」：
//     居座りと同じに、遠い追手を 2 体（戻りが続くと 2 回ごとに 1 体多く、4 体まで）引き上げて、着いた所のそば（同じ高さの 4〜9 m。狭い台なら 2〜4 m）の足場へ頭上から落とす。数は増やさない。
//   * 40 秒たてば忘れる。別の所へ行く・別の近道を使う人には起きない。?returnRush=0 で外す。
(function (root) {
  const RETURN = Object.freeze({ air: .35, hop: 5, lead: 45, settle: .45, radius: 6, away: 8, window: 40, pair: 2, pairMax: 4, grow: 2, gap: 4, retry: 1.5,
    maxSpeed: 45, reach: 6,
    // 落とす足場の探し方（上から順に、見つかった段で決める）：同じ高さの 4〜9 m → 同じ高さの 2〜4 m（山頂のような狭い台）→ 3.5 m までの段違い
    //   段違いは最後：追手はよじ登る間に攻撃できないので、着いた人のそばへ来るのが遅い（寺の山頂で 5 秒かかり、ジップで逃げられた）
    tiers: Object.freeze([{ near: 4, far: 9, level: 1.2 }, { near: 2, far: 4, level: 1.2 }, { near: 4, far: 9, level: 3.5 }]) });
  function returnLandings(nodes, field, pos, rule = RETURN) {
    for (const tier of rule.tiers) { const list = landings(nodes, field, pos, { ...tier, reach: rule.reach }); if (list.length) return list; }
    return [];
  }
  // 床を離れて、また床に着くまで。返り値：着いたときだけ { from, to, air（秒）, hop（m） }
  function createFlight(rule = RETURN) {
    let last = null, off = false, prev = -1;
    return {
      reset() { last = null; off = false; prev = -1; },
      update(pos, anchored, t) {
        if (t < prev) { last = null; off = false; }
        prev = t;
        if (!anchored) { off = !!last; return null; }
        const here = { x: pos.x, y: pos.y, z: pos.z, t };
        let out = null;
        if (off && last) {
          const air = t - last.t, hop = Math.hypot(pos.x - last.x, pos.y - last.y, pos.z - last.z);
          if (air >= rule.air && hop / air <= rule.maxSpeed) out = { from: { x: last.x, y: last.y, z: last.z }, to: { x: pos.x, y: pos.y, z: pos.z }, air, hop };
        }
        last = here; off = false;
        return out;
      },
    };
  }
  // 近道か：遠くへ着き、追手の道のりが長い（来られない＝無限も含む）
  const shortcut = (hop, lead, rule = RETURN) => hop >= rule.hop && lead >= rule.lead;
  // 近道で着いた所の覚え。
  //   leave(pos)：床にいる間は毎歩呼ぶ。覚えた所から away m より離れたら「いちど離れた」。
  //   visit(pos, t)：近道で着いたときに呼ぶ。返り値＝window 秒以内に近道で着いて、いちど離れた同じ所（半径 radius）の数（今回を除く）
  //   （段を 2 つ続けて登って同じ所に着く、は戻りに数えない）
  function createRefuges(rule = RETURN) {
    let seen = [], prev = -1;
    const far = (pos, s) => Math.hypot(pos.x - s.x, pos.y - s.y, pos.z - s.z);
    return {
      reset() { seen = []; prev = -1; },
      leave(pos) { for (const s of seen) if (!s.left && far(pos, s) > rule.away) s.left = true; },
      visit(pos, t) {
        if (t < prev) seen = [];
        prev = t;
        seen = seen.filter(s => t - s.t <= rule.window);
        const here = seen.filter(s => far(pos, s) <= rule.radius), n = here.filter(s => s.left).length;
        const stay = here.find(s => !s.left);      // まだ離れていない＝同じ滞在。数を増やさず、時刻だけ新しくする
        if (stay) stay.t = t; else seen.push({ x: pos.x, y: pos.y, z: pos.z, t, left: false });
        return n;
      },
    };
  }
  const RULE = Object.freeze({ radius: 6, after: 15, gap: 5, pair: 2, pairMax: 4, grow: 3, near: .8, far: 7, reach: 4, level: 1.2, pullFrom: 12, endGuard: 3 });

  // 居座りの時計：pos が anchor から radius を超えたら数え直す。時計が戻ったら（新しいラン）も数え直す。
  function createDwell(rule = RULE) {
    let anchor = null, since = 0, last = -1;
    return {
      reset() { anchor = null; since = 0; last = -1; },
      // 返り値：その場にとどまっている秒数
      update(pos, t) {
        if (t < last || !anchor || Math.hypot(pos.x - anchor.x, pos.y - anchor.y, pos.z - anchor.z) > rule.radius) { anchor = { x: pos.x, y: pos.y, z: pos.z }; since = t; }
        last = t;
        return t - since;
      },
    };
  }

  // 落とす足場：走者と同じ高さ（±level）で、水平 near〜far m、走者まで歩いて来られる点。
  function landings(nodes, field, pos, rule = RULE) {
    const out = [];
    for (const n of nodes) {
      const d = Math.hypot(n.x - pos.x, n.z - pos.z);
      if (d < rule.near || d > rule.far || Math.abs(n.y - pos.y) > rule.level || !(field[n.id] < Infinity)) continue;
      out.push({ n, d, cost: field[n.id], a: Math.atan2(n.x - pos.x, n.z - pos.z) });
    }
    // すぐ歩いて来られる点だけ（いちばん近い点の費用 + reach まで）。同じ高さでも隣の足場（跳ぶ・よじ登る）は、また 1 体ずつになる。
    const best = out.reduce((m, c) => Math.min(m, c.cost), Infinity);
    return out.filter(c => c.cost <= best + rule.reach);
  }

  // 2 体めは 1 体めの反対側（90°以上はなれた点）を優先する：同時に 2 方向から来ると、ナイフは片方にしか届かない。
  function pickPair(list, count, random) {
    const picked = [];
    for (let k = 0; k < count && list.length; k++) {
      let pool = list;
      if (picked.length) {
        const away = list.filter(c => picked.every(p => Math.abs(Math.atan2(Math.sin(c.a - p.a), Math.cos(c.a - p.a))) > Math.PI / 2));
        if (away.length) pool = away;
      }
      const c = pool[Math.floor(random() * pool.length)];
      picked.push(c); list = list.filter(x => x !== c);
    }
    return picked;
  }

  const api = { RULE, RETURN, returnLandings, createDwell, createFlight, createRefuges, shortcut, landings, pickPair };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  const replay = /[?&](replay|ownerReplay)=/.test(root.location.search || '');
  const off = /[?&]campRush=0(&|$)/.test(root.location.search || '') || replay;
  const returnOff = /[?&]returnRush=0(&|$)/.test(root.location.search || '') || replay;
  const dwell = createDwell(), flight = createFlight(), refuges = createRefuges();
  const stats = { waves: 0, drops: 0, pulled: 0, dwellMax: 0, shortcuts: 0, returns: 0, returnDrops: 0, returnMiss: 0, returnLog: [] };
  let nextAt = 0, lastT = -1, wave = 0;
  // 戻りの先回りの途中：base＝床にいた最後の時点の落下・緊急退避の数、landed＝着いた後 FIELD の更新を待つ、due＝落とす足場を探している
  let base = null, landed = null, due = null, returnAt = 0, streak = 0, lastReturn = -1e9;
  // 遠い追手を引き上げて、選んだ足場へ頭上から落とす（数は増やさない）。返り値：落とせた数
  function dropAt(g, spots) {
    // もうすぐ着く追手（道のり pullFrom 以内）はそのまま。遠い順に引き上げる。大物・追跡者・動作の途中は触らない。
    const alive = g.zombies.filter(e => !e.dead && !e.remove);
    // 「遠い」は直線ではなく歩く道のり（経路の費用）で決める：真下に溜まった追手は直線では近いが、上がって来られない。
    const dist = e => { const n = g.nodeAt(e.pos.x, e.pos.y + .1, e.pos.z), cost = n >= 0 ? g.FIELD[n] : Infinity; return cost < Infinity ? cost : 999; };
    const far = alive.filter(e => !e.boss && !e.stalker && !e.act && !e.fall && !e.rise && e.onGround && dist(e) > RULE.pullFrom).sort((a, b) => dist(b) - dist(a));
    const live = () => g.zombies.reduce((n, e) => n + (e.dead || e.remove ? 0 : 1), 0);
    let done = 0;
    state.placing = true;      // challenge-difficulty.js の spawnAllowed が、この間だけ追手どうしの間隔を体の幅まで詰める
    for (const s of spots) {
      // 出せたかは「生きている数」で見る（配列の長さは、古い死体の片づけと重なると変わらない）
      const before = live();
      g.postAt(s.n, 1, 0, 'camp', 'drop');
      if (live() === before) {            // 上限いっぱい：遠い 1 体を引き上げてから落とす
        // 先に、その足場に出せるか（ほかの追手との間隔など）を確かめる。出せないのに引き上げると 1 体減るだけになる。
        if (!far.length || root.skyChallenge?.spawnAllowed?.({ x: s.n.x, y: s.n.y + .01, z: s.n.z }, 'camp') === false) continue;
        const e = far.shift();
        e.dead = true; e.remove = true;
        g.postAt(s.n, 1, 0, 'camp', 'drop');
        if (live() < before) { e.dead = false; e.remove = false; continue; }   // 出せなかった：戻す
        stats.pulled++;
      }
      done++;
    }
    state.placing = false;
    return done;
  }
  const nodeNear = (g, p) => { for (const d of [0, 1, 2]) for (const [dx, dz] of d ? [[d, 0], [-d, 0], [0, d], [0, -d]] : [[0, 0]]) { const n = g.nodeAt(p.x + dx, p.y + .1, p.z + dz); if (n >= 0) return n; } return -1; };
  const r1 = v => Math.round(v * 10) / 10;
  // 戻りの先回り（このファイルの先頭の節）
  function returnStep(g, z, c, canDrop) {
    const now = { falls: g.stats?.falls | 0, charges: Number(root.skyRescue?.charges) };
    const anchored = c.onGround && (c.state === 'normal' || c.state === 'slide');
    const hop = flight.update(c.pos, anchored, z.t);
    if (hop) {
      // 落ちてやり直し（置き直される）・緊急退避（回数に限りのある別の道具）は近道に数えない
      const skip = !base || now.falls !== base.falls || (Number.isFinite(base.charges) && now.charges < base.charges);
      landed = skip ? null : { ...hop, at: z.t, node: nodeNear(g, hop.from) };
    }
    if (anchored) { base = now; refuges.leave(c.pos); }
    if (landed && z.t - landed.at >= RETURN.settle) {     // 追手の道のりの場（FIELD）が、着いた所へ向けて更新されるのを待ってから読む
      const L = landed; landed = null;
      const lead = L.node >= 0 ? g.FIELD[L.node] : NaN;
      root.__returnDebug?.push({ t: r1(L.at), from: [r1(L.from.x), r1(L.from.y), r1(L.from.z)], to: [r1(L.to.x), r1(L.to.y), r1(L.to.z)], air: r1(L.air), hop: r1(L.hop), lead: lead < Infinity ? r1(lead) : -1 });   // 検査用（tools/loop-bot）
      if (lead === lead && shortcut(L.hop, lead)) {
        stats.shortcuts++;
        const n = refuges.visit(L.to, L.at);
        if (stats.returnLog.length < 24) stats.returnLog.push({ t: r1(L.at), from: [r1(L.from.x), r1(L.from.y), r1(L.from.z)], to: [r1(L.to.x), r1(L.to.y), r1(L.to.z)], hop: r1(L.hop), lead: lead < Infinity ? Math.round(lead) : -1, n });
        if (n >= 1 && z.t >= returnAt) {
          // 戻りが続くほど増える（居座りと同じ考え）：window 秒あけずに続いた戻りの 2 回ごとに 1 体多く（2 → 3 → 4 体）
          streak = z.t - lastReturn <= RETURN.window ? streak + 1 : 0; lastReturn = z.t;
          stats.returns++; returnAt = z.t + RETURN.gap;
          due = { count: Math.min(RETURN.pairMax, RETURN.pair + Math.floor(streak / RETURN.grow)), until: z.t + RETURN.retry };
        }
      }
    }
    if (due && canDrop && c.onGround) {
      const spots = pickPair(returnLandings(g.NAV.nodes, g.FIELD, c.pos), due.count, Math.random);
      const done = spots.length ? dropAt(g, spots) : 0;
      if (done) { stats.returnDrops += done; due = null; root.__skyInternals?.Tt?.groan?.(.85, 0, false); }
      else if (z.t > due.until) { stats.returnMiss++; due = null; }
    }
  }
  function step() {
    const g = root.__game;
    if ((off && returnOff) || !g || root.skyGuidedMode || root.skyPracticeMode) return;
    const z = g.GAME, c = g.P;
    if (!z || z.over || z.mission || g.mode !== 'play' || !root.skyChallenge?.profile?.()) return;   // 難易度の上限の無い遊び方（旧設定）には入れない：数が増え続ける
    if (z.t < lastT) {
      dwell.reset(); nextAt = 0; wave = 0; stats.waves = stats.drops = stats.pulled = stats.dwellMax = 0;
      flight.reset(); refuges.reset(); base = landed = due = null; returnAt = 0; streak = 0; lastReturn = -1e9; stats.shortcuts = stats.returns = stats.returnDrops = stats.returnMiss = 0; stats.returnLog.length = 0;
    }
    lastT = z.t;
    const canDrop = z.t <= (g.RUN_LEN || 120) - RULE.endGuard && !root.skyZombieSearch?.suppressSpawns?.();
    if (!returnOff) returnStep(g, z, c, canDrop);
    if (off) return;
    const stay = dwell.update(c.pos, z.t);
    if (stay > stats.dwellMax) stats.dwellMax = stay;
    if (stay < RULE.after) { nextAt = 0; wave = 0; return; }
    if (z.t < nextAt || !canDrop || !c.onGround) return;
    nextAt = z.t + RULE.gap;
    // 居座りが続くほど増える：3 回ごとに 1 体多く（2 → 3 → 4 体。上限の数は超えない）
    const count = Math.min(RULE.pairMax, RULE.pair + Math.floor(wave / RULE.grow)); wave++;
    const spots = pickPair(landings(g.NAV.nodes, g.FIELD, c.pos), count, Math.random);
    if (!spots.length) return;
    const done = dropAt(g, spots);
    if (done) { stats.waves++; stats.drops += done; }
  }
  const state = { placing: false };
  root.skyCampRush = { ...api, step, stats, get off() { return off; }, get returnOff() { return returnOff; }, get placing() { return state.placing; } };
})(globalThis);
