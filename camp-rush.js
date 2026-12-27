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
//
// 小さい輪の先回り（2026-12-16）。docs/LOOP_RUSH_2026-12-16.md
// 居座り・戻りのどちらにも当たらない輪：中央屋上の十字の溝の交点のまわりを回るだけで、超ベリーハードが持った
// （半径 6 m の球は毎周出る・溝の跳びは「道のり 45 以上の近道」ではない・追手は溝を跳べず 1 周ごとに約 7 秒遅れる）。
// 追手の速さ・体力・数・溝は変えず、同じ決まりで直す：
//   * 足あと：床にいる間、0.5 秒ごとに位置を覚える（直近 30 秒）。
//   * 同じ所（3 m 以内・高さ ±1.2 m）を、同じ向き（60° 以内）に、20 m 以上走って戻ってくるのが 30 秒以内に 3 回め＝「輪」。
//     1・2 回めは何も起きない。同じ道を行って戻る人は数えない（実プレイ 3 本のうち 1 本が、西の橋を東・西・東と渡って当たったため）。
//     20 m：1 周 19 m より小さい輪は直径 6 m に収まり、居座りが数える。30 秒：1 周 15 秒より長い輪（旧市街の東ループ 約 20 秒・
//     寺の山頂ループ 約 18 秒）は仕掛けの近道を使う輪で、戻りの先回りが数える（40 秒だと両方に当たった）。
//   * 輪の間は 5 秒ごとに、遠い追手を 2 体（続くと 2 回ごとに 1 体多く、4 体まで）引き上げて、本人の前の周の足あとの
//     1.7 秒先（今の進む向きの側）のまわりの足場へ頭上から落とす。今いる所から 6 m 以内には落とさない。数は増やさない。
//     1.7 秒＝落ちた追手が動き出す（落ちて約 0.9 秒＋起きて約 0.6 秒）ころに人が着く。もっと先（2.5 秒）に落とすと、
//     人を待たずに追い始めて溝へ降り、人はその頭の上を跳び越えた（12/16 に実ゲームで見た）。
//   * 輪をやめれば止まる（足あとは 30 秒で忘れる）。落ちてやり直し・置き直しでも忘れる（同じ跳びに続けて失敗した人を数えない）。?loopRush=0 で外す。
//
// 試作（2026-12-17、docs/LOOP_HUMAN_2026-12-17.md）。既定では何も変わらない。?loopTry= で 1 つだけ選ぶ（同時には入らない）：
//   * ?loopTry=detect … 輪の数え方だけを直す：足あとに走っていた向きを残して比べる。走って角を跳ぶ輪（1 周 5.5 秒）は、18 周しても数えられていなかった。
//   * ?loopTry=fill … 1 回に落とす数の不足を埋める。追手の多くは溝の登り降りの途中で引き上げられず、2〜4 体の予定が 1 体で終わっていた
//     （本人の更新後の 2 ランで 8 回中 7 回が 1 体）。落とせた分だけ数を減らし、期限（retry 秒）まで残りを、その時の足あとの先へ落とす。
//   * ?loopTry=lead … 落とす代わりに、今いる追手 1 体が、前の周で約 3 秒後に通った角へ先に行って待つ（新しい追手は出さない）。
//     先に着ける追手がいなければ何もしない。人が近づく・通り過ぎる・離れる・時間切れで、ふつうの追跡に戻る。行き先は途中で変えない。
(function (root) {
  const LEAD = Object.freeze({ ahead: 3, margin: .3, near: 2.5, level: 1.2, wait: 2, meet: 5, leave: 16, life: 7 });
  const LOOP = Object.freeze({ every: .5, keep: 30, near: 3, level: 1.2, minAge: 4, same: .5, run: 20, after: 2, gap: 5, pair: 2, pairMax: 4, grow: 2, window: 40,
    lead: 1.7, apart: 1.5, maxSpeed: 45, reach: Object.freeze([2.5, 4]), clear: 6, retry: 1.5 });
  // 足あと。add：床にいる間だけ呼ぶ（every 秒ごとに 1 点。d＝そこまでに走った長さ）。
  //   visits(pos, t, dir)：今の所を、今と同じ向き（dir＝進む向き {x,z}。60° 以内）に前に通った回
  //     （回と回の間も、今との間も run m 以上走っていること。minAge 秒より新しい点は数えない。止まっている人は 0 回）。
  //     返り値は新しい回が先。各回 { p: その回でいちばん近い点, i: その番号, t }
  //   ahead(p, dt, dir)：点 p（番号でもよい。古い点が捨てられると番号はずれるので、覚えておくのは点）の dt 秒先の足あと。dir（今の進む向き {x,z}）が前の周と逆なら dt 秒前。無ければ null
  function createTrail(rule = LOOP) {
    let pts = [], dist = 0, last = null, prev = -1;
    const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    return {
      reset() { pts = []; dist = 0; last = null; prev = -1; },
      get points() { return pts; },
      get dist() { return dist; },
      add(pos, t, dir = null) {
        if (t < prev) { pts = []; dist = 0; last = null; }
        prev = t;
        if (last && t - last.t < rule.every) return false;
        // 置き直された（落ちてやり直し・検査の置き直し）：足あとを忘れる。同じ跳びに 3 回失敗した人を輪に数えない
        if (last && Math.hypot(pos.x - last.x, pos.y - last.y, pos.z - last.z) / (t - last.t) > rule.maxSpeed) { pts = []; dist = 0; last = null; }
        if (last) dist += Math.hypot(pos.x - last.x, pos.y - last.y, pos.z - last.z);
        last = { x: pos.x, y: pos.y, z: pos.z, t, d: dist, dir };
        pts.push(last);
        while (pts.length && t - pts[0].t > rule.keep) pts.shift();
        return true;
      },
      visits(pos, t, dir) {
        const out = []; let cur = null;
        if (!dir) return out;
        for (let i = pts.length - 1; i >= 0; i--) {
          const p = pts[i];
          if (t - p.t < rule.minAge || dist - p.d < rule.run) continue;
          const d = flat(p, pos);
          if (d > rule.near || Math.abs(p.y - pos.y) > rule.level) continue;
          // 同じ向きに通った回だけ（行って戻る人の逆向きの通過は数えない）
          //   足あとに、その時に走っていた向き（dir）があればそれで比べる（?loopTry=detect）。無ければ次の足あとへの直線で比べる：
          //   跳んで角を曲がる人は、次の足あとが角の先になり、向きが 60° より大きくずれて、何周しても数えられない（12/17）
          if (p.dir) { if (p.dir.x * dir.x + p.dir.z * dir.z < rule.same) continue; }
          else {
          const q = pts[i + 1] && pts[i + 1].t - p.t <= rule.every * 3 ? pts[i + 1] : null, len = q ? flat(p, q) : 0;
          if (len < .5 || ((q.x - p.x) * dir.x + (q.z - p.z) * dir.z) / len < rule.same) continue;
          }
          if (cur && cur.from - p.d < rule.run) { if (d < cur.d) { cur.d = d; cur.i = i; cur.p = p; cur.t = p.t; } }   // 前の回から run m 走っていない点は同じ回
          else { cur = { i, p, t: p.t, d, from: p.d }; out.push(cur); }
        }
        return out;
      },
      ahead(ref, dt, dir) {
        const i = typeof ref === 'number' ? ref : pts.indexOf(ref), a = pts[i]; if (!a) return null;
        let back = false;
        if (dir) { const b = pts[i + 1] || pts[i - 1], s = pts[i + 1] ? 1 : -1; if (b && ((b.x - a.x) * dir.x + (b.z - a.z) * dir.z) * s < 0) back = true; }
        if (back) { for (let k = i - 1; k >= 0; k--) if (a.t - pts[k].t >= dt) return pts[k]; return null; }
        for (let k = i + 1; k < pts.length; k++) if (pts[k].t - a.t >= dt) return pts[k];
        return null;
      },
    };
  }
  // 輪か：今の所を前に after 回（既定 2 回）以上通っている＝3 回め
  const looping = (visits, rule = LOOP) => visits.length >= rule.after;
  // 落とす足場：足あとの先の点 q の近く（reach m 以内・同じ高さ）で、追手が歩いて来られる点。今の人から clear m 以内は使わない。q に近い順
  function loopLandings(nodes, field, q, runner, rule = LOOP) {
    for (const reach of rule.reach) {
      const out = [];
      for (const n of nodes) {
        const d = Math.hypot(n.x - q.x, n.z - q.z);
        if (d > reach || Math.abs(n.y - q.y) > rule.level || !(field[n.id] < Infinity)) continue;
        if (Math.hypot(n.x - runner.x, n.z - runner.z) < rule.clear) continue;
        out.push({ n, d });
      }
      if (out.length) return out.sort((a, b) => a.d - b.d);
    }
    return [];
  }
  // 先回り役：角 q へ、人（ahead 秒後）より margin 秒以上早く着ける追手のうち、いちばん早い 1 体。list の各要素 { e, cost（角までの道のり）, speed }
  function pickLeader(list, rule = LEAD) {
    let best = null;
    for (const c of list) { const eta = c.cost / Math.max(.1, c.speed); if (eta <= rule.ahead - rule.margin && (!best || eta < best.eta)) best = { ...c, eta }; }
    return best;
  }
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

  const api = { RULE, RETURN, LOOP, LEAD, pickLeader, createTrail, looping, loopLandings, returnLandings, createDwell, createFlight, createRefuges, shortcut, landings, pickPair };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  const replay = /[?&](replay|ownerReplay)=/.test(root.location.search || '');
  const off = /[?&]campRush=0(&|$)/.test(root.location.search || '') || replay;
  const returnOff = /[?&]returnRush=0(&|$)/.test(root.location.search || '') || replay;
  const loopOff = /[?&]loopRush=0(&|$)/.test(root.location.search || '') || replay;
  const loopTry = replay ? '' : (/[?&]loopTry=(detect|fill|lead)(&|$)/.exec(root.location.search || '') || [])[1] || '';
  const dwell = createDwell(), flight = createFlight(), refuges = createRefuges(), trail = createTrail();
  const stats = { waves: 0, drops: 0, pulled: 0, dwellMax: 0, shortcuts: 0, returns: 0, returnDrops: 0, returnMiss: 0, returnLog: [],
    loops: 0, loopDrops: 0, loopMiss: 0, loopFirst: -1, loopLog: [] };
  // 小さい輪の先回りの途中：loopNow＝今、輪の中か（いちばん新しい前の回の足あとの番号つき）、loopDue＝落とす足場を探している
  let loopNow = null, loopDue = null, loopAt = 0, loopStreak = 0, lastLoop = -1e9, loopCheck = 0, loopFalls = 0;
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
  // 先回り役（?loopTry=lead）。行き先は分身と同じ口（skyDecoy の targetFor・navigationFor）で 1 体にだけ渡す。その間は噛まない
  let leader = null, leadWrapped = false;
  const leadStats = { tried: 0, sent: 0, none: 0, arrived: 0, met: 0, passed: 0, left: 0, late: 0, log: [] };
  function wrapLead() {
    const D = root.skyDecoy; if (leadWrapped || !D?.targetFor) return leadWrapped;
    const target = D.targetFor.bind(D), nav = D.navigationFor.bind(D);
    D.targetFor = e => target(e) || (leader && leader.e === e ? leader.q : null);
    D.navigationFor = e => nav(e) || (leader && leader.e === e ? leader.field : null);
    return leadWrapped = true;
  }
  function leadEnd(why, t) {
    const L = leader; leader = null; leadStats[why]++;
    L.e.navT = 0; L.e.edge = -1; L.e.atkT = 0;
    Object.assign(L.log, { end: why, endAt: r1(t) });
  }
  function leadStep(g, z, c) {
    if (leader) {
      const L = leader, e = L.e, d = Math.hypot(c.pos.x - e.pos.x, c.pos.y - e.pos.y, c.pos.z - e.pos.z), away = Math.hypot(c.pos.x - L.q.x, c.pos.z - L.q.z);
      if (e.dead || e.remove) { leader = null; L.log.end = 'dead'; return; }
      if (L.at < 0 && Math.hypot(e.pos.x - L.q.x, e.pos.z - L.q.z) < 1.2 && Math.abs(e.pos.y - L.q.y) < 1) { L.at = z.t; leadStats.arrived++; L.log.arrive = r1(z.t); }
      if (away < LEAD.near && L.log.pass == null) L.log.pass = r1(z.t);
      if (d < LEAD.meet && away < LEAD.meet) return leadEnd('met', z.t);                       // 角で出会った
      if (away > LEAD.leave) return leadEnd('left', z.t);                                      // 別の方へ離れた
      if (L.at >= 0 && z.t - L.at > LEAD.wait && z.t > L.due + 1) return leadEnd('passed', z.t);  // 来なかった・通り過ぎた
      if (z.t - L.from > LEAD.life) return leadEnd('late', z.t);
      return;
    }
    if (!loopDue || !wrapLead()) return;
    const sp = Math.hypot(c.vel.x, c.vel.z), dir = sp > 1 ? { x: c.vel.x / sp, z: c.vel.z / sp } : null;
    const q0 = trail.ahead((loopNow || loopDue).p, LEAD.ahead, dir), I = root.__skyInternals;
    let q = null, best = null;
    if (q0) for (const n of g.NAV.nodes) { const d = Math.hypot(n.x - q0.x, n.z - q0.z); if (d < LEAD.near && Math.abs(n.y - q0.y) < LEAD.level && (!q || d < q.d)) q = { n, d }; }
    if (q) {
      const field = new Float32Array(g.NAV.nodes.length); I.decoyField(q.n.id, field);
      const list = g.zombies.filter(e => !e.dead && !e.remove && !e.boss && !e.stalker && !e.guard && !e.act && !e.fall && !e.rise && e.onGround && !(e.stun > 0)).map(e => {
        const n = g.nodeAt(e.pos.x, e.pos.y + .1, e.pos.z); return { e, cost: n >= 0 ? field[n] : Infinity, speed: root.skyChallenge.speed(e.speedMul || 1, 6.4) * (e.typeSpeed || 1) }; });
      best = pickLeader(list);
      loopDue.least = Math.min(loopDue.least ?? 99, ...list.map(x => x.cost / x.speed));
      if (best) {
        const log = { t: r1(z.t), at: [r1(c.pos.x), r1(c.pos.z)], q: [r1(q.n.x), r1(q.n.y), r1(q.n.z)], eta: r1(best.eta), from: [r1(best.e.pos.x), r1(best.e.pos.y), r1(best.e.pos.z)] };
        leader = { e: best.e, q: { x: q.n.x, y: q.n.y + .01, z: q.n.z, distanceTo: null }, field, from: z.t, due: z.t + LEAD.ahead, at: -1, log };
        leader.q = new I.Geom.Vector3(q.n.x, q.n.y + .01, q.n.z);
        best.e.navT = 0; best.e.edge = -1; best.e.atkT = 0; leadStats.sent++; if (leadStats.log.length < 40) leadStats.log.push(log);
        loopDue = null; return;
      }
    }
    if (z.t > loopDue.until) { leadStats.none++; if (leadStats.log.length < 40) leadStats.log.push({ t: r1(z.t), none: !q0 ? '足あとなし' : !q ? '足場なし' : '間に合う追手なし', least: loopDue.least < 99 ? r1(loopDue.least) : null }); loopDue = null; }
  }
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
  // 小さい輪の先回り（このファイルの先頭の節）
  function loopStep(g, z, c, canDrop) {
    const anchored = c.onGround && (c.state === 'normal' || c.state === 'slide');
    const falls = g.stats?.falls | 0;
    if (falls !== loopFalls) { loopFalls = falls; trail.reset(); loopNow = loopDue = null; }   // 落ちてやり直し：足あとを忘れる
    const spAdd = loopTry === 'detect' ? Math.hypot(c.vel.x, c.vel.z) : 0;
    if (anchored) trail.add(c.pos, z.t, spAdd > 1 ? { x: c.vel.x / spAdd, z: c.vel.z / spAdd } : null);
    if (anchored && z.t >= loopCheck) {
      loopCheck = z.t + LOOP.every;
      const sp0 = Math.hypot(c.vel.x, c.vel.z);
      const seen = trail.visits(c.pos, z.t, sp0 > 1 ? { x: c.vel.x / sp0, z: c.vel.z / sp0 } : null);
      loopNow = seen.length ? { p: seen[0].p, n: seen.length, t: z.t } : (loopNow && z.t - loopNow.t < LOOP.every * 3 ? loopNow : null);
      if (looping(seen) && z.t >= loopAt) {
        loopStreak = z.t - lastLoop <= LOOP.window ? loopStreak + 1 : 0; lastLoop = z.t;
        stats.loops++; loopAt = z.t + LOOP.gap; if (stats.loopFirst < 0) stats.loopFirst = r1(z.t);
        loopDue = { count: Math.min(LOOP.pairMax, LOOP.pair + Math.floor(loopStreak / LOOP.grow)), until: z.t + LOOP.retry, p: seen[0].p };
      }
    }
    if (loopTry === 'lead') { if (loopDue && !loopDue.lead) { loopDue.lead = true; leadStats.tried++; } leadStep(g, z, c); return; }
    if (loopDue && canDrop && c.onGround) {
      const sp = Math.hypot(c.vel.x, c.vel.z), dir = sp > 1 ? { x: c.vel.x / sp, z: c.vel.z / sp } : null;
      // 前の周の足あとの lead 秒先＝落ちた追手が動き出すころに人が着く所。そのまわりに、体の幅より離して count 体
      //   fill：残りを落とすころには人は先へ進んでいるので、いま通っている前の周の点から数え直す
      const q = trail.ahead(loopTry === 'fill' && loopNow ? loopNow.p : loopDue.p, LOOP.lead, dir), spots = [];
      if (q) for (const s of loopLandings(g.NAV.nodes, g.FIELD, q, c.pos)) {
        if (spots.length >= loopDue.count) break;
        if (spots.every(o => Math.hypot(o.n.x - s.n.x, o.n.z - s.n.z) >= LOOP.apart)) spots.push(s);
      }
      root.__loopDebug?.push({ t: r1(z.t), at: [r1(c.pos.x), r1(c.pos.z)], q: q ? [r1(q.x), r1(q.y), r1(q.z)] : null, spots: spots.length, want: loopDue.count });
      const done = spots.length ? dropAt(g, spots) : 0;
      if (done) {
        stats.loopDrops += done;
        if (stats.loopLog.length < 24) stats.loopLog.push({ t: r1(z.t), at: [r1(c.pos.x), r1(c.pos.y), r1(c.pos.z)], to: spots.slice(0, done).map(s => [r1(s.n.x), r1(s.n.y), r1(s.n.z)]), n: done });
        const rest = loopTry === 'fill' ? loopDue.count - done : 0;
        loopDue = rest > 0 && z.t < loopDue.until ? { ...loopDue, count: rest, part: true } : null;
        root.__skyInternals?.Tt?.groan?.(.85, 0, false);
      } else if (z.t > loopDue.until) { if (!loopDue.part) stats.loopMiss++; loopDue = null; }
    }
  }
  function step() {
    root.skyFlingFoe?.step(); // 滑り板に追手を降ろす（fling-foe.js、12/27、寺だけ）
    root.skyChasePack?.step(); // 後ろから来る群れ（chase-pack.js、12/27、寺だけ・?pack=1）
    root.skyEasyHelp?.step(); // イージーの補助（easy-help.js、12/23）
    const g = root.__game;
    if ((off && returnOff && loopOff) || !g || root.skyGuidedMode || root.skyPracticeMode) return;
    const z = g.GAME, c = g.P;
    if (!z || z.over || z.mission || g.mode !== 'play' || !root.skyChallenge?.profile?.()) return;   // 難易度の上限の無い遊び方（旧設定）には入れない：数が増え続ける
    if (z.t < lastT) {
      dwell.reset(); nextAt = 0; wave = 0; stats.waves = stats.drops = stats.pulled = stats.dwellMax = 0;
      flight.reset(); refuges.reset(); base = landed = due = null; returnAt = 0; streak = 0; lastReturn = -1e9; stats.shortcuts = stats.returns = stats.returnDrops = stats.returnMiss = 0; stats.returnLog.length = 0;
      trail.reset(); loopNow = loopDue = null; loopAt = 0; loopStreak = 0; lastLoop = -1e9; loopCheck = 0; stats.loops = stats.loopDrops = stats.loopMiss = 0; stats.loopFirst = -1; stats.loopLog.length = 0; leader = null;
    }
    lastT = z.t;
    const canDrop = z.t <= (g.RUN_LEN || 120) - RULE.endGuard && !root.skyZombieSearch?.suppressSpawns?.();
    if (!returnOff) returnStep(g, z, c, canDrop);
    if (!loopOff) loopStep(g, z, c, canDrop);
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
  // プレイ記録へ：diagnostics.perf.camp（12/16。居座り・戻り・小さい輪が出た回数と、輪の最初の秒・落とした所。auto-dodge.js と同じ道）
  if (typeof setInterval === 'function') {
    let tries = 0;
    const attach = setInterval(() => {
      const perf = root.skyPerfTrace;
      if (perf && !perf.campAttached && typeof perf.snapshot === 'function') {
        const original = perf.snapshot.bind(perf);
        perf.snapshot = () => { const v = original(); return v && typeof v === 'object' && (stats.waves || stats.returns || stats.loops)
          ? { ...v, camp: { waves: stats.waves, drops: stats.drops, returns: stats.returns, returnDrops: stats.returnDrops, loops: stats.loops, loopDrops: stats.loopDrops, loopMiss: stats.loopMiss, loopFirst: stats.loopFirst, loopLog: stats.loopLog.slice(0, 8) } } : v; };
        perf.campAttached = true;
      }
      if (perf?.campAttached || ++tries > 120) clearInterval(attach);
    }, 500);
  }
  root.skyCampRush = { ...api, step, stats, dropAt, send: (g, spots) => root.skyZombieSearch?.suppressSpawns?.() ? 0 : dropAt(g, spots),   // send：決めた足場へ遠い追手を移す（town-line.js、?line=1）
    get off() { return off; }, get returnOff() { return returnOff; }, get loopOff() { return loopOff; },
    loopTry, lead: { stats: leadStats, get now() { return leader; } },
    // 輪の中か（先回り役・挟み撃ちが読む）。ahead(dt)：前の周の足あとの dt 秒先の点（無ければ null）
    loop: { get on() { return !loopOff && !!loopNow; }, get visits() { return loopNow ? loopNow.n : 0; },
      ahead(dt, dir) { return !loopOff && loopNow ? trail.ahead(loopNow.p, dt, dir || null) : null; } }, get placing() { return state.placing; } };
})(globalThis);
