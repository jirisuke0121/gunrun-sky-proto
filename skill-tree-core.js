// スキルポイント・課題・スキルツリーの決まり（2026-12-20、docs/SKILL_TREE_2026-12-20.md）。画面は skill-tree.js。
//   狙い：下手な人でも、やられても、遊ぶたびに何かが貯まって次のランが少し楽になる（本人「下手な初心者でも下手なりに継続して楽しめる仕組み」）。
//   ・スキルポイント（SP）：生き延びた 10 秒ごとに 1（逃げ切りで 12）。課題 1 つで 3。やられても入る。
//     生存の SP は、まだ逃げ切っていない難易度だけ（12/21、本人「イージークリアするたびに貰えたら、おかしい」）。初めて逃げ切ったランまで入り、
//     次からは 0（`paid: false`）。マップごと。課題の SP は、逃げ切った難易度でも入る。
//   ・課題：日替わり 3 つ（①生き延びる秒数 ②移動の技 ③追手・道具。12/21、本人「デイリーミッションみたいに」）。端末の時計の 0 時に入れ替わる。
//     1 つずつ、どれか 1 ランで条件を満たせば ✓ が付いてその日は残る（何ランかけて埋めてよい）。3 つ埋めたら全部達成ボーナス。
//     どのマップ・難易度でもできる物だけを選ぶ（マップを変えても入れ替わらない）。
//   ・ツリー：3 系統 × 3 段＝9 個（10・20・30 SP、合計 180）。段は上から順に。
//   端末にだけ残す（サーバーへは送らない）。得点の式・ランキングの版は変えない。
(function (root) {
  const SAVE = 'gunrun-skill-tree-v1';
  const EARN = Object.freeze({ seconds: 10, task: 3, bonus: 6, seedCap: 30 });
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
  // maps：そのマップでだけ／from：その難易度以上でだけできる＝日替わりには選ばない（12/21。表には残す）。
  // need：マップに物があるときだけ（旧市街・寺どちらにもある）。after：先にこの課題を 1 回達成してから。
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
    { id: 'leap2', slot: 1, text: '段差を止まらず2回越える', leap: true, test: count('leaps', 2) },   // 12/24 乗り越えの技（vault-switch.js が切なら選ばない）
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

  // storage：getItem・setItem だけ使う。random：課題の選び方（検査では決め打ち）。now：日付（検査では決め打ち）。
  const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const daily = t => !t.maps && !t.from && (!t.leap || !!root.SKY_VAULT?.on);
  function createSkillTree(storage, random = Math.random, now = () => new Date()) {
    const blank = () => ({ sp: 0, earned: 0, runs: 0, best: 0, owned: {}, day: '', tasks: [], bonus: false, done: {}, seeded: false, told: {}, gift: '' });
    function read() {
      let v = null; try { v = JSON.parse(storage.getItem(SAVE)); } catch { v = null; }
      const s = blank(); if (!v || typeof v !== 'object') return s;
      s.sp = Math.max(0, Math.floor(+v.sp || 0)); s.earned = Math.max(0, Math.floor(+v.earned || 0));
      s.runs = Math.max(0, Math.floor(+v.runs || 0)); s.best = Math.max(0, Math.min(120, +v.best || 0)); s.seeded = !!v.seeded;
      s.gift = typeof v.gift === 'string' && node(v.gift) ? v.gift : '';   // 12/23 最初の 1 回でもらったスキル（first-gift.js）
      for (const n of NODES) if (v.owned && v.owned[n.id]) s.owned[n.id] = 1;
      for (const t of TASKS) if (v.done && v.done[t.id] > 0) s.done[t.id] = Math.floor(v.done[t.id]);
      // 12/20 の毎ランの保存（day が無い）は、次に開いたときに今日の課題へ入れ替わる。
      s.day = typeof v.day === 'string' ? v.day : ''; s.bonus = !!v.bonus;
      if (Array.isArray(v.tasks)) for (const row of v.tasks) if (row && task(row.id) && !s.tasks.some(x => x.id === row.id)) s.tasks.push({ id: row.id, done: row.done === true });
      if (v.told && typeof v.told === 'object') for (const key of Object.keys(v.told)) if (v.told[key]) s.told[key] = 1;
      return s;
    }
    let state = read();
    const save = () => { try { storage.setItem(SAVE, JSON.stringify(state)); return true; } catch { return false; } };
    const today = () => dayOf(now());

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
    // 12/23 最初の 1 回の贈り物（first-gift.js）：1 段めのスキルを 1 つ、SP なしで。まだ何も持っていない人に 1 回だけ。
    // 選び直すと前の物を返す（次の段を解放した後は変えられない）。
    const giftDue = () => !state.gift && !NODES.some(n => owned(n.id));
    function giveGift(id) {
      const n = node(id); if (!n || n.tier !== 1) return false;
      if (state.gift === id) return true;
      if (state.gift ? NODES.some(x => owned(x.id) && x.id !== state.gift) : !giftDue()) return false;
      if (state.gift) delete state.owned[state.gift];
      state.gift = id; state.owned[id] = 1; save(); return true;
    }
    const affordable = () => NODES.filter(n => canBuy(n.id)).map(n => n.id);

    // 日替わりに出せる課題か（マップ・難易度に依らない物・先の課題は前の物を済ませてから）。
    const allowed = t => daily(t) && (!t.after || !!state.done[t.after]);
    function pick(slot, avoid = []) {
      if (slot === 0) {
        // 自己ベストのすぐ上の秒数。90 秒を越えた人は「逃げ切る」。
        const next = TASKS.find(t => t.slot === 0 && t.at > state.best + 1e-6) || task('clear');
        return next.id;
      }
      let pool = TASKS.filter(t => t.slot === slot && allowed(t) && !avoid.includes(t.id));
      if (!pool.length) pool = TASKS.filter(t => t.slot === slot && allowed(t));
      if (!pool.length) return null;
      // まだ 1 回も達成していない物を先に（表の上から 2 つまでの中で選ぶ＝易しい物から）。全部済んだら、どれでも。
      const fresh = pool.filter(t => !state.done[t.id]);
      const from = fresh.length ? fresh.slice(0, 2) : pool;
      return from[Math.min(from.length - 1, Math.floor(random() * from.length))].id;
    }
    const valid = () => state.tasks.length === 3 && [0, 1, 2].every(slot => task(state.tasks[slot].id).slot === slot);
    // 日付が変わった（または保存が壊れていた）ら、今日の 3 つを選び直す。変わったら true。ctx は前の版との互換のため受け取るだけ。
    function ensure() {
      const day = today();
      if (state.day === day && valid()) return false;
      const yesterday = state.tasks.map(row => row.id);
      state.tasks = [0, 1, 2].map(slot => pick(slot, yesterday)).filter(Boolean).map(id => ({ id, done: false }));
      state.day = day; state.bonus = false; save();
      return true;
    }
    const tasks = () => state.tasks.map(row => ({ id: row.id, text: task(row.id).text, done: row.done }));
    // 途中経過：今のランの数で、どの課題が済んでいるか（払うのは finish）。earlier＝今日の前のランで済ませた物。
    const progress = run => { const r = norm(run); return state.tasks.map(row => ({ id: row.id, text: task(row.id).text, earlier: row.done, done: row.done || !!task(row.id).test(r) })); };
    function norm(run = {}) { return { seconds: Math.max(0, Math.min(120, +run.seconds || 0)), cleared: !!run.cleared, c: run.c || {} }; }

    // 済んだ課題に ✓ を付けて払う（finish・bank 共通）。
    function settleTasks(r) {
      const rows = progress(r), fresh = rows.filter(x => x.done && !x.earlier);
      const all = rows.length === 3 && rows.every(x => x.done), bonus = all && !state.bonus ? EARN.bonus : 0;
      for (const row of state.tasks) if (fresh.some(x => x.id === row.id)) { row.done = true; state.done[row.id] = (state.done[row.id] || 0) + 1; }
      if (bonus) state.bonus = true;
      return { rows, all, bonus, sp: fresh.length * EARN.task + bonus };
    }
    // 途中でやめたラン：プレイ中に「ミッション達成 +3 SP」と出した課題の分だけ払う（生存の SP・ランの数は数えない）。何度呼んでも 2 回は払わない。
    function bank(run) {
      const { sp } = settleTasks(norm(run)); if (!sp) return 0;
      state.sp += sp; state.earned += sp; save(); return sp;
    }
    // 1 ランの終わり。run.paid が false なら生存の SP は 0（もう逃げ切った難易度）。SP を払い、今日の課題に ✓ を付ける（入れ替えは日付が変わったときの ensure だけ）。
    function finish(run) {
      const r = norm(run), paid = run?.paid !== false, before = affordable();
      const { rows, all, bonus, sp } = settleTasks(r);
      const survival = paid ? Math.floor(r.seconds / EARN.seconds + 1e-9) : 0;
      const gain = { survival, tasks: sp, bonus, total: survival + sp };
      state.sp += gain.total; state.earned += gain.total; state.runs++; state.best = Math.max(state.best, r.seconds);
      save();
      const after = affordable();
      return { gain, paid, sp: state.sp, results: rows, allDone: all, next: tasks(), affordable: after, newlyAffordable: after.filter(id => !before.includes(id)) };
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
      ensure, tasks, progress, finish, bank, seed, tell, told: key => !!state.told[key],
      get day() { return state.day; }, get bonusDone() { return state.bonus; }, left: () => state.tasks.filter(row => !row.done).length,
      giftDue, giveGift, get gift() { return state.gift; },
      set(change) { Object.assign(state, change); save(); }, reload() { state = read(); }, snapshot: () => JSON.parse(JSON.stringify(state)),
    };
  }
  const api = Object.freeze({ SAVE, EARN, LINES, NODES, TASKS, total, node, task, createSkillTree });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.skySkillCore = api;
})(globalThis);
