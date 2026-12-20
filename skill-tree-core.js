// スキルポイント・課題・スキルツリーの決まり（2026-12-20、docs/SKILL_TREE_2026-12-20.md）。画面は skill-tree.js。
//   狙い：下手な人でも、やられても、遊ぶたびに何かが貯まって次のランが少し楽になる（本人「下手な初心者でも下手なりに継続して楽しめる仕組み」）。
//   ・スキルポイント（SP）：生き延びた 10 秒ごとに 1（逃げ切りで 12）。課題 1 つで 3。やられても入る。
//   ・課題：毎ラン 3 つ（①生き延びる秒数 ②移動の技 ③追手・道具）。達成した物だけ次のランで入れ替わる。4 回続けて逃したら入れ替える。
//   ・ツリー：3 系統 × 3 段＝9 個（10・20・30 SP、合計 180）。段は上から順に。
//   端末にだけ残す（サーバーへは送らない）。得点の式・ランキングの版は変えない。
(function (root) {
  const SAVE = 'gunrun-skill-tree-v1';
  const EARN = Object.freeze({ seconds: 10, task: 3, seedCap: 30, stale: 4 });
  const LINES = Object.freeze([
    { id: 'run', name: '逃げ' }, { id: 'gear', name: '道具' }, { id: 'gun', name: '銃' },
  ]);
  // 効果はそれぞれのファイルが `skySkills.has(id)` で読む（順位の固定設定 ranked-rules.js の値は触らない）。
  // cmp：スキルの画面で見せる「前 → 後」と単位（単位は別の要素に置いて、辞書で訳す）。
  const NODES = Object.freeze([
    { id: 'rescue', line: 'run', tier: 1, cost: 10, name: '緊急退避 +1回', note: '安全な高台へ自動で逃げる「緊急退避」を、1ランに3回使える。' , cmp: ['2', '3', '回'] },
    { id: 'parry', line: 'run', tier: 2, cost: 20, name: 'かわしの再使用 −1秒', note: 'かわした後、次のかわしまでの待ちが2秒になる。' , cmp: ['3', '2', '秒'] },
    { id: 'life', line: 'run', tier: 3, cost: 30, name: 'ライフ +1', note: 'ライフが1つ多い状態で始まる。' , cmp: ['+0', '+1', 'ライフ'] },
    { id: 'shock2', line: 'gear', tier: 1, cost: 10, name: '衝撃玉 2個で開始', note: '近くのゾンビを吹き飛ばす「衝撃玉」を、2個持って始まる。' , cmp: ['1', '2', '個'] },
    { id: 'shockWide', line: 'gear', tier: 2, cost: 20, name: '衝撃玉の範囲 +2m', note: '衝撃玉が周囲10mまで届く。' , cmp: ['8', '10', 'm'] },
    { id: 'decoyFast', line: 'gear', tier: 3, cost: 30, name: '分身の再使用 −4秒', note: '追手をおびき寄せる「分身」を、もう一度出せるまでが14秒になる。' , cmp: ['18', '14', '秒'] },
    { id: 'startGun', line: 'gun', tier: 1, cost: 10, name: 'ハンドガンで開始', note: 'ハンドガンを持って始まる。' , cmp: ['素手', 'ハンドガン', ''] },
    { id: 'ammo', line: 'gun', tier: 2, cost: 20, name: '予備の弾 +1マガジン', note: '武器箱を拾うと予備の弾が1マガジン多い。' , cmp: ['+0', '+1', 'マガジン'] },
    { id: 'dropNear', line: 'gun', tier: 3, cost: 30, name: '武器箱が近くに落ちる', note: '武器箱が落ちてくる場所が、今までの70%の距離まで近づく。' , cmp: ['100', '70', '%'] },
  ]);
  const RANK = { easy: 0, normal: 1, hard: 2, extreme: 3 };
  // 課題。slot：0＝生き延びる／1＝移動の技／2＝追手・道具。test は 1 ランの数（seconds・cleared・c＝数えた回数）を見る。
  // maps：そのマップでだけ出す。from：その難易度以上で出す。need：マップに物があるときだけ（skill-tree.js が答える）。after：先にこの課題を 1 回達成してから。
  const count = (key, n) => r => (r.c[key] || 0) >= n;
  const TASKS = Object.freeze([
    { id: 's30', slot: 0, text: '30秒生き延びる', at: 30, test: r => r.seconds >= 30 },
    { id: 's60', slot: 0, text: '60秒生き延びる', at: 60, test: r => r.seconds >= 60 },
    { id: 's90', slot: 0, text: '90秒生き延びる', at: 90, test: r => r.seconds >= 90 },
    { id: 'clear', slot: 0, text: '夜明けまで逃げ切る', at: 120, test: r => !!r.cleared },
    { id: 'slide3', slot: 1, text: 'スライディングを3回する', test: count('slides', 3) },
    { id: 'zip2', slot: 1, text: 'ジップラインを2回使う', need: 'zips', test: count('zips', 2) },
    { id: 'hook2', slot: 1, text: 'フックを2回使う', need: 'hooks', test: count('hooks', 2) },
    { id: 'wall1', slot: 1, text: '壁走りを1回決める', maps: ['old-town'], test: count('wallruns', 1) },
    { id: 'rope1', slot: 1, text: 'ロープにつかまって振る', maps: ['old-town'], test: count('ropeSwings', 1) },
    { id: 'blast1', slot: 1, text: '爆破ジャンプを1回決める', need: 'barrels', test: count('blastLaunches', 1) },
    { id: 'window1', slot: 1, text: '窓を破って飛び込む', maps: ['old-town'], test: count('windowDives', 1) },
    { id: 'parry1', slot: 2, text: 'かわしを1回決める', test: count('parries', 1) },
    { id: 'shock1', slot: 2, text: '衝撃玉を使う', test: count('shocks', 1) },
    { id: 'rescue1', slot: 2, text: '緊急退避を使う', test: count('rescues', 1) },
    { id: 'weapon1', slot: 2, text: '武器箱を拾う', test: count('weaponPickups', 1) },
    { id: 'kill3', slot: 2, text: '追手を3体倒す', test: count('kills', 3) },
    { id: 'decoy1', slot: 2, text: '分身を使う', from: 'normal', test: count('decoys', 1) },
    { id: 'parry3', slot: 2, text: 'かわしを3回決める', after: 'parry1', test: count('parries', 3) },
    { id: 'red1', slot: 2, text: '赤の合図でかわす', after: 'parry1', test: count('reds', 1) },
  ]);
  const node = id => NODES.find(n => n.id === id) || null;
  const task = id => TASKS.find(t => t.id === id) || null;
  const total = NODES.reduce((sum, n) => sum + n.cost, 0);

  // storage：getItem・setItem だけ使う。random：課題の選び方（検査では決め打ち）。
  function createSkillTree(storage, random = Math.random) {
    const blank = () => ({ sp: 0, earned: 0, runs: 0, best: 0, owned: {}, tasks: [], done: {}, seeded: false, told: {} });
    function read() {
      let v = null; try { v = JSON.parse(storage.getItem(SAVE)); } catch { v = null; }
      const s = blank(); if (!v || typeof v !== 'object') return s;
      s.sp = Math.max(0, Math.floor(+v.sp || 0)); s.earned = Math.max(0, Math.floor(+v.earned || 0));
      s.runs = Math.max(0, Math.floor(+v.runs || 0)); s.best = Math.max(0, Math.min(120, +v.best || 0)); s.seeded = !!v.seeded;
      for (const n of NODES) if (v.owned && v.owned[n.id]) s.owned[n.id] = 1;
      for (const t of TASKS) if (v.done && v.done[t.id] > 0) s.done[t.id] = Math.floor(v.done[t.id]);
      if (Array.isArray(v.tasks)) for (const row of v.tasks) if (row && task(row.id) && !s.tasks.some(x => x.id === row.id)) s.tasks.push({ id: row.id, miss: Math.max(0, Math.floor(+row.miss || 0)) });
      if (v.told && typeof v.told === 'object') for (const key of Object.keys(v.told)) if (v.told[key]) s.told[key] = 1;
      return s;
    }
    let state = read();
    const save = () => { try { storage.setItem(SAVE, JSON.stringify(state)); return true; } catch { return false; } };

    const owned = id => !!state.owned[id];
    // 段は上から順に：同じ系統の 1 つ前の段を持っていること。
    function why(id) {
      const n = node(id); if (!n) return 'unknown';
      if (owned(id)) return 'owned';
      const before = NODES.find(x => x.line === n.line && x.tier === n.tier - 1);
      if (before && !owned(before.id)) return 'order';
      if (state.sp < n.cost) return 'cost';
      return '';
    }
    const canBuy = id => why(id) === '';
    function buy(id) {
      const reason = why(id); if (reason) return { ok: false, why: reason };
      state.sp -= node(id).cost; state.owned[id] = 1; save();
      return { ok: true, sp: state.sp };
    }
    const affordable = () => NODES.filter(n => canBuy(n.id)).map(n => n.id);

    // ctx：{ map, difficulty, has(need) }。そのマップ・難易度で出せる課題か。
    function allowed(t, ctx = {}) {
      if (t.maps && ctx.map && !t.maps.includes(ctx.map)) return false;
      if (t.from && ctx.difficulty && (RANK[ctx.difficulty] ?? 1) < RANK[t.from]) return false;
      if (t.need && typeof ctx.has === 'function' && !ctx.has(t.need)) return false;
      if (t.after && !state.done[t.after]) return false;
      return true;
    }
    function pick(slot, ctx, avoid = []) {
      if (slot === 0) {
        // 自己ベストのすぐ上の秒数。90 秒を越えた人は「逃げ切る」。
        const next = TASKS.find(t => t.slot === 0 && t.at > state.best + 1e-6) || task('clear');
        return next.id;
      }
      const pool = TASKS.filter(t => t.slot === slot && allowed(t, ctx) && !avoid.includes(t.id));
      if (!pool.length) return null;
      // まだ 1 回も達成していない物を先に（表の上から 2 つまでの中で選ぶ＝易しい物から）。全部済んだら、どれでも。
      const fresh = pool.filter(t => !state.done[t.id]);
      const from = fresh.length ? fresh.slice(0, 2) : pool;
      return from[Math.min(from.length - 1, Math.floor(random() * from.length))].id;
    }
    // 3 つの枠を埋める。出せなくなった課題（マップ・難易度を変えた）は入れ替える。変わったら true。
    function ensure(ctx = {}) {
      let changed = false;
      const bySlot = [null, null, null];
      for (const row of state.tasks) { const t = task(row.id); if (t && !bySlot[t.slot] && (t.slot === 0 || allowed(t, ctx))) bySlot[t.slot] = row; else changed = true; }
      // 生き延びる課題は、自己ベストが伸びたら上の秒数へ進める。
      if (bySlot[0] && bySlot[0].id !== pick(0, ctx)) { bySlot[0] = null; changed = true; }
      for (let slot = 0; slot < 3; slot++) {
        if (bySlot[slot]) continue;
        const id = pick(slot, ctx, state.tasks.map(r => r.id));
        if (id) { bySlot[slot] = { id, miss: 0 }; changed = true; }
      }
      const next = bySlot.filter(Boolean);
      if (changed || next.length !== state.tasks.length) { state.tasks = next; save(); return true; }
      return false;
    }
    const tasks = () => state.tasks.map(row => ({ id: row.id, text: task(row.id).text, miss: row.miss }));
    // 途中経過：今のランの数で、どの課題が済んでいるか（払うのは finish）。
    const progress = run => state.tasks.map(row => ({ id: row.id, text: task(row.id).text, done: !!task(row.id).test(norm(run)) }));
    function norm(run = {}) { return { seconds: Math.max(0, Math.min(120, +run.seconds || 0)), cleared: !!run.cleared, c: run.c || {} }; }

    // 1 ランの終わり。SP を払い、済んだ課題と逃し続けた課題を次のランの分へ入れ替える。
    function finish(run, ctx = {}) {
      const r = norm(run), rows = progress(r);
      const survival = Math.floor(r.seconds / EARN.seconds + 1e-9), doneCount = rows.filter(x => x.done).length;
      const gain = { survival, tasks: doneCount * EARN.task, total: survival + doneCount * EARN.task };
      const before = affordable();
      state.sp += gain.total; state.earned += gain.total; state.runs++; state.best = Math.max(state.best, r.seconds);
      const keep = [];
      for (const row of state.tasks) {
        const hit = rows.find(x => x.id === row.id)?.done;
        if (hit) { state.done[row.id] = (state.done[row.id] || 0) + 1; continue; }
        row.miss++;
        // 逃し続けた技・道具の課題は入れ替える（生き延びる課題は、自己ベストで決まるので残す）。
        if (task(row.id).slot !== 0 && row.miss >= EARN.stale) continue;
        keep.push(row);
      }
      const dropped = state.tasks.filter(row => !keep.includes(row)).map(row => row.id);
      state.tasks = keep;
      // 入れ替えるときは、いま外した物をすぐには選ばない。
      for (let slot = 0; slot < 3; slot++) {
        if (state.tasks.some(row => task(row.id).slot === slot)) continue;
        const id = pick(slot, ctx, [...dropped, ...state.tasks.map(row => row.id)]) || pick(slot, ctx, state.tasks.map(row => row.id));
        if (id) state.tasks.push({ id, miss: 0 });
      }
      state.tasks.sort((a, b) => task(a.id).slot - task(b.id).slot);
      save();
      const now = affordable();
      return { gain, sp: state.sp, results: rows, next: tasks(), affordable: now, newlyAffordable: now.filter(id => !before.includes(id)) };
    }
    // 前から遊んでいる端末：端末の履歴（生き延びた秒数）から、最初の分を 1 回だけ入れる。
    function seed(history = []) {
      if (state.seeded) return 0;
      let sp = 0, runs = 0, best = 0;
      for (const row of history) {
        const t = Math.max(0, Math.min(120, +row?.t || 0)); if (!(t > 0)) continue;
        sp += Math.floor(t / EARN.seconds); runs++; best = Math.max(best, t);
      }
      sp = Math.min(EARN.seedCap, sp);
      state.seeded = true; state.sp += sp; state.earned += sp; state.runs += runs; state.best = Math.max(state.best, best); save();
      return sp;
    }
    const tell = key => { if (state.told[key]) return false; state.told[key] = 1; save(); return true; };
    return {
      get sp() { return state.sp; }, get runs() { return state.runs; }, get best() { return state.best; }, get earned() { return state.earned; },
      owned, ownedIds: () => NODES.filter(n => owned(n.id)).map(n => n.id), why, canBuy, buy, affordable,
      ensure, tasks, progress, finish, seed, tell, told: key => !!state.told[key],
      set(change) { Object.assign(state, change); save(); }, reload() { state = read(); }, snapshot: () => JSON.parse(JSON.stringify(state)),
    };
  }
  const api = Object.freeze({ SAVE, EARN, LINES, NODES, TASKS, total, node, task, createSkillTree });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.skySkillCore = api;
})(globalThis);
