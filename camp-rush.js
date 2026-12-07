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
(function (root) {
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

  const api = { RULE, createDwell, landings, pickPair };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  const off = /[?&]campRush=0(&|$)/.test(root.location.search || '') || /[?&](replay|ownerReplay)=/.test(root.location.search || '');
  const dwell = createDwell();
  const stats = { waves: 0, drops: 0, pulled: 0, dwellMax: 0 };
  let nextAt = 0, lastT = -1, wave = 0;
  function step() {
    const g = root.__game;
    if (off || !g || root.skyGuidedMode || root.skyPracticeMode) return;
    const z = g.GAME, c = g.P;
    if (!z || z.over || z.mission || g.mode !== 'play' || !root.skyChallenge?.profile?.()) return;   // 難易度の上限の無い遊び方（旧設定）には入れない：数が増え続ける
    if (z.t < lastT) { dwell.reset(); nextAt = 0; wave = 0; stats.waves = stats.drops = stats.pulled = stats.dwellMax = 0; }
    lastT = z.t;
    const stay = dwell.update(c.pos, z.t);
    if (stay > stats.dwellMax) stats.dwellMax = stay;
    if (stay < RULE.after) { nextAt = 0; wave = 0; return; }
    if (z.t < nextAt || z.t > (g.RUN_LEN || 120) - RULE.endGuard || !c.onGround || root.skyZombieSearch?.suppressSpawns?.()) return;
    nextAt = z.t + RULE.gap;
    // 居座りが続くほど増える：3 回ごとに 1 体多く（2 → 3 → 4 体。上限の数は超えない）
    const count = Math.min(RULE.pairMax, RULE.pair + Math.floor(wave / RULE.grow)); wave++;
    const spots = pickPair(landings(g.NAV.nodes, g.FIELD, c.pos), count, Math.random);
    if (!spots.length) return;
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
    if (done) { stats.waves++; stats.drops += done; }
  }
  const state = { placing: false };
  root.skyCampRush = { ...api, step, stats, get off() { return off; }, get placing() { return state.placing; } };
})(globalThis);
