// 噛まれにいって自動のかわしを見る入口（2026-12-06 夜）：`index.html?dodgeDemo=1`（寺は `temple.html?dodgeDemo=1`）。
// 本人の PC のブラウザで、5 つの技＋足がかりの連続を実際に出して、見た目を判断してもらうためのもの。
//   - 画面の左の「かわしの確認」から場面を選ぶと、その技が出る場所へ移り、追手が 2.6 m 先から歩いてきて自分で噛む
//     （噛ませるのは追手の普通の動き。技は auto-dodge.js がふだんどおり選ぶ）。動かずに待つだけでよい。
//   - 「自由」：今いる所の周りに追手 3 体。ふつうに走って、噛まれにいく。
//   - 追手は倒れない（撃っても体力が減らない）。自動射撃と自動のナイフは止める（正面 1.8 m の追手はナイフで先に払われて
//     噛みに来ないため。保存される設定は元のまま）。ほかの追手・大物・夜の出来事は出ない。
//   - ライフは減っても 3 に戻す。クールダウンは 1.5 s（auto-dodge.js の demoCooldown）。決めポーズは有効（?dodgePoses=0 で外す）。
//   - 記録は channel:dev（本番のランキングに混ぜない。AGENTS.md 1 章）。ランは 2 分で終わる（終わったらもう一度スタート）。
// tools/dodge-film.cjs も同じ場面づくり（findSpot・setup）で撮る。
const TAU = Math.PI * 2;
const SCENES = [
  ['wall', '壁キック', '壁ぎわ。追手は壁の反対から'],
  ['crowd', '群れ（頭を踏む）', '後ろ＋左右から 3 体'],
  ['over', '倒立越え', '正面から'],
  ['kick', '蹴り', '右から'],
  ['roll', '前転', '後ろから'],
  ['slide', 'スライディング', '頭上が低い所'],
  ['chain', '足がかり ×3', '正面の追手の先に 2 体'],
  ['pack', '群れ（差をつける）', '正面に 3 体の列。着地から追いつかれるまでを測る'],
  ['ledge', '段の上へ離す', '段のそばで正面に 3 体'],
  ['free', '自由', '周りに 3 体。走って噛まれにいく'],
];
// 追手の来る向き（体の正面＝-Z、yaw 0 のとき）。
const SIDE = { crowd: 0, over: Math.PI, kick: Math.PI / 2, roll: 0, chain: Math.PI };
// 群れの場面（12/06 夜 4、設計書 17 章）：追手の位置（前 m・右 m）。最初の 1 体は噛みかけ。want：その場所で選ばれる技の条件。
const PACK = {
  pack: { layouts: [[[1.1, 0, { atkT: .15 }], [3, .4], [4.6, -.5]]], open: 12, want: choice => !choice.terrain },
  // 段の上がはっきり良い所（平らな着地より 0.3 s 以上長い）。配置は、見つかるまで順に試す（正面に広がる 3 体 → 前後の挟み → 横と正面）。
  // clock：追手の速さは時間で上がる（ノーマル 6.0 → 6.8 m/s）。始まってすぐは遅く、平らな着地で足りるので段は選ばれない。
  // この場面だけ、時計を 1 分経過に進めてから置く（ランは残り 1 分になる）。
  // 残りの 2 体は 5〜6.5 m（空振りの巻き込み 4.5 m の外）＝平らな着地では明らかに足りない並び。4.5 m 以内に置くと巻き込みで足りてしまい、
  // 平らな着地の余裕が「十分」の線の際になって、追手の歩き出しの僅かな違いで答えが変わった（12/07）。
  ledge: { clock: 60, tries: 8000, layouts: [[[1.1, 0, { atkT: .15 }], [5.4, 1.2], [6.2, -1.4]], [[1.1, 0, { atkT: .15 }], [5.2, -1.6], [6.4, .8]], [[0, 1.1, { atkT: .15 }], [1.4, 5.4], [-1.2, 6.2]], [[0, -1.1, { atkT: .15 }], [1.4, -5.4], [-1.2, -6.2]],
    [[1.1, 0, { atkT: .15 }], [3.4, 1.6], [3.6, -1.8]], [[1.1, 0, { atkT: .15 }], [-3.2, 0], [-4.8, .8]], [[0, 1.1, { atkT: .15 }], [3, 1.5], [4.5, -1]]], open: 0,
    want: (choice, to, at, margin = .3) => choice.terrain && to.y > at.y + .5 && choice.respite >= choice.flat + margin,
    // 追手の歩き出しは毎回少し違い（歩きの乱数）、平らな着地が「十分」の線（1.0 s）の際だと答えが変わる。
    // 場所を決める前に実際に 3 回動かし（歩きの乱数を変えて）、3 回とも段に着く所だけを使う。
    live: (choice, dy) => choice.terrain && dy > .5 && choice.flat < .7 && choice.respite >= choice.flat + .4 },
};

if (typeof window !== 'undefined' && !window.skyDodgeDemo) {
  const game = () => window.__game, sky = () => window.__skyInternals;
  const own = new Set();
  const spots = {};
  let last = null, panel = null, statusEl = null, started = false, follow = null, pending = null;

  const floorAt = (x, z, y) => sky().near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' &&
    x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
  // 16 方向のうち、reach m 先まで床があって体（高さ h）が通る向きの数。
  const openDirs = (x, y, z, h = 3.6, reach = 5) => {
    let n = 0;
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
      for (let d = .3; d <= reach && ok; d += .25) ok = sky().oe(x + ux * d, y + .1, z + uz * d, .35, h) && floorAt(x + ux * d, z + uz * d, y);
      if (ok) n++;
    }
    return n;
  };

  // 追手を1体用意する（この入口の追手は倒れない・自動射撃しない）。
  function zombie(i) {
    const s = sky(), list = [...own].filter(z => !z.remove);
    let z = list[i];
    if (!z || z.dead) {
      if (z) own.delete(z);
      const c = game().P;
      z = new s.ri(c.pos.x, c.pos.y + .01, c.pos.z + 30); s.Jt.push(z); own.add(z); z.__dodgeDemo = true;
      // 種類はふつうの追手に揃える（12/09。余裕の見積もりが種類の速さを数えるようになったので、俊足・重装・犬を乱数で引くと場面の答えが変わる。speedMul と同じ考え）
      if (!z.kind) z.kind = 'walker';
    }
    return z;
  }
  function put(z, x, y, zz, extra = {}) {
    z.pos.set(x, y, zz); z.vel.set(0, 0, 0);
    // 判定「合わせて押す」（parry.js）：噛みかけで置くと合わせる間が無いので、1 秒立たせてから構えに入らせる。
    if (extra?.atkT && window.skyParry?.on) extra = { ...extra, atkT: 0, stun: 1 };
    // typeSpeed：種類の速さ（zombie-types.js。犬 1.2 など）。場面が extra で決めたときだけ（前の場面の値を残さない。12/09）。
    Object.assign(z, { stun: 0, atkT: 0, atkCD: 0, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: Infinity, typeSpeed: undefined }, extra);
  }
  // 使わない追手は片付ける（地図の下へ置くと落ちて倒されるので、消して、要るときに作り直す）。
  function park(z) { z.dead = true; z.remove = true; own.delete(z); }
  // この入口の追手以外は消す（湧きは suppressSpawns で止めている）。
  function clearOthers() { for (const z of sky().Jt) if (!own.has(z) && !z.remove) { z.dead = true; z.remove = true; } }

  function home(at, yaw) {
    const g = game(), c = g.P;
    window.skyAutoDodge?.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel(); window.skyDodgeShow?.reset?.(); window.skyParry?.forget?.();
    c.pos.set(at.x, at.y, at.z); c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true; c.invuln = 0; c.catchCD = 0;
    c.life = Math.max(c.life, 3);
    for (let i = 0; i < 4; i++) g.playerStep(1 / 60);
    c.pos.set(at.x, at.y, at.z); c.vel.set(0, 0, 0); c.yaw = yaw;
    window.skyFollowCamera?.reset?.();
  }

  // その場所・向きで、ang の向き 0.8〜1.2 m から噛まれたら kind が出るか（動かさずに確かめる。auto-dodge.js の preview）。
  // 追手が噛む位置は歩き方で少し変わるので、3 つの距離のどれでも同じ技になる所だけ。
  function probe(at, yaw, ang, kind) {
    const g = game(), c = g.P, A = zombie(0);
    for (const z of own) if (z !== A) park(z);
    c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true;
    // 噛まれる前に人は少し押されるので、0.2 m ずれても同じ技が出る所だけ（低い屋根の端で壁キックに変わった）。
    for (const [ox, oz] of [[0, 0], [.2, 0], [-.2, 0], [0, .2], [0, -.2]]) {
      c.pos.set(at.x + ox, at.y, at.z + oz);
      if (!sky().oe(c.pos.x, at.y + .05, c.pos.z, .3, .9)) return false;
      for (const d of [.8, 1, 1.2]) {
        put(A, at.x + Math.sin(ang) * d, at.y, at.z + Math.cos(ang) * d);
        if (window.skyAutoDodge.preview(A)?.kind !== kind) return false;
      }
    }
    return true;
  }
  function findSpot(kind) {
    if (spots[kind] !== undefined) return spots[kind];
    const g = game(), nodes = g.NAV?.nodes || [];
    const c = g.P, keep = { x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw };
    let best = null;
    try {
      if (kind in SIDE) {
        // 6 m 先まで 16 方向のうち 14 方向が空いている所（追手は噛む前に人を 1.7 m まで押すので広めに）。足がかりは前に 9 m。
        for (const n of nodes) {
          if (Math.abs(n.x) > 70 || Math.abs(n.z) > 40) continue;
          if (openDirs(n.x, n.y, n.z, 3.6, 6) < (kind === 'chain' ? 11 : 14)) continue;
          const at = { x: n.x, y: n.y + .001, z: n.z };
          if (kind === 'chain') {
            // 足がかり：8 方向のどれかで、頭を 2 つ踏んで床へ下りられるか。
            for (let k = 0; k < 8 && !best; k++) if (chainProbe(at, k * Math.PI / 4)) best = { home: at, yaw: k * Math.PI / 4, ang: k * Math.PI / 4 + Math.PI };
            if (best) break;
            continue;
          }
          best = { home: at, yaw: 0, ang: SIDE[kind] }; break;
        }
      } else if (kind === 'wall' || kind === 'slide') {
        // 壁キック・スライディング：足場点を歩いて 8 方向から試す。周りが空いている所を優先（見やすい）。
        for (const n of nodes) {
          const at = { x: n.x, y: n.y + .001, z: n.z };
          if (!sky().oe(at.x, at.y + .05, at.z, .35, kind === 'slide' ? 1 : 1.7)) continue;
          const open = openDirs(at.x, at.y, at.z, kind === 'slide' ? 1 : 3.6, 3.5);
          if (open < 5 || (best && open <= best.open)) continue;
          for (let k = 0; k < 8; k++) {
            const ang = k * Math.PI / 4;
            // 追手が 2.6 m 先から歩いてこられる（床と体の入る空間が続く）。
            let walk = true;
            for (let d = .6; d <= 2.6 && walk; d += .2) { const x = at.x + Math.sin(ang) * d, z = at.z + Math.cos(ang) * d; walk = floorAt(x, z, at.y) && (d < 1.2 && kind === 'slide' ? true : sky().oe(x, at.y + .05, z, .3, 1.8)); }
            if (!walk) continue;
            // カメラの入る所：人の後ろ 3.5 m（目の高さ）が空いている（狭い路地では最初から寄って一人称になる。見本には向かない）。
            let room = true;
            for (let d = .4; d <= 3.5 && room; d += .3) room = sky().oe(at.x - Math.sin(ang) * d, at.y + 1.3, at.z - Math.cos(ang) * d, .2, .5);
            if (!room) continue;
            // 追手を正面に（カメラは人の後ろ、追手はその先から来る）。
            if (probe(at, ang + Math.PI, ang, kind)) { best = { home: at, yaw: ang + Math.PI, ang, open }; break; }
          }
          if (best && best.open >= 9) break;
        }
      }
    } finally {
      c.pos.set(keep.x, keep.y, keep.z); c.yaw = keep.yaw;
      for (const z of own) park(z);
    }
    spots[kind] = best;
    return best;
  }
  // 足がかり：正面の追手を倒立越えした先と、その先 2.8 m に追手を置いて、頭を 2 つ踏めるか。
  function chainProbe(at, yaw) {
    const g = game(), c = g.P, [A, B, C] = [zombie(0), zombie(1), zombie(2)];
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    c.pos.set(at.x, at.y, at.z); c.yaw = yaw; c.state = 'normal'; c.onGround = true;
    put(A, at.x + fx * .9, at.y, at.z + fz * .9); put(B, at.x + fx * 3.8, at.y, at.z + fz * 3.8, { spawnT: 999 }); put(C, at.x + fx * 6.6, at.y, at.z + fz * 6.6, { spawnT: 999 });
    const r = window.skyAutoDodge.preview(A);
    return r?.kind === 'over' && r.heads >= 2;
  }

  // 場面を作る。seed：追手の歩きの乱数（撮るときに同じ動きにする。省くと乱数はそのまま）。
  function setup(kind, seed) {
    const g = game(), s = sky(), c = g.P;
    if (!g || g.mode !== 'play') { say('先に「スタート」でランを始めてください'); return false; }
    clearOthers();
    follow = null;
    if (kind === 'free') { freeScene(); return true; }
    if (kind in PACK) {
      const spot = packSpot(kind);
      if (!spot) { say(`この地図では「${label(kind)}」の場所が見つかりませんでした`); return false; }
      if (seed !== undefined) { let st = seed >>> 0; Math.random = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
      if (PACK[kind].clock) g.GAME.t = PACK[kind].clock;   // 毎回ちょうどこの時刻（追手はランが進むほど速く、時刻が違うと答えが変わる）
      return placeSpec({ ...spot, kind, fresh: !!PACK[kind].live, label: `${label(kind)}：動かずに待つ → かわした後、追いつかれるまでの秒数が下に出ます${PACK[kind].clock ? '（追手の速さは 1 分経過に合わせています）' : ''}` });
    }
    const spot = findSpot(kind);
    if (!spot) { say(`この地図では「${label(kind)}」の場所が見つかりませんでした`); return false; }
    if (seed !== undefined) { let st = seed >>> 0; Math.random = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    const { home: at, yaw, ang } = spot;
    home(at, yaw);
    const Z = [zombie(0), zombie(1), zombie(2)];
    const place = (z, a, d, extra) => put(z, at.x + Math.sin(a) * d, at.y, at.z + Math.cos(a) * d, extra);
    // 追手は 2.6 m 先から歩いてきて、自分で噛む（最初に着いた1体は人を押してから噛むので、群れは近めから。スライディングの低い所は短いので 1 m）。
    // 足がかり・スライディング・壁キックは、噛みかけ（atkT）で近くに置く：歩いてくると、噛むまでに人を 0.5〜1.8 m 押して（突き抜けて）、
    // 先の 2 体と並ばない／低い屋根の下から押し出される、になった。
    const close = kind === 'chain' || kind === 'slide' || kind === 'wall';
    place(Z[0], ang, kind === 'crowd' ? 1.3 : kind === 'slide' ? 1 : close ? 1.1 : 2.6, close ? { atkT: .15 } : undefined);
    if (kind === 'crowd') { place(Z[1], ang + 2.1, 1.5); place(Z[2], ang - 2.1, 1.5); }
    if (kind === 'chain') { place(Z[1], ang, 3.8, { spawnT: 6 }); place(Z[2], ang, 6.6, { spawnT: 6 }); }
    if (kind !== 'crowd' && kind !== 'chain') { park(Z[1]); park(Z[2]); }
    last = kind;
    say(`${label(kind)}：動かずに待つと、追手が噛みに来ます`);
    window.__dodgeDemoRun = { kind, home: at, yaw, ang, startDodges: window.skyAutoDodge.counts.dodges, life: c.life };
    return true;
  }
  // 測定・撮影用：決めた所に人と追手を置く（tools/dodge-respite.cjs）。spec = { at:{x,y,z}, yaw, zombies:[{x,z,y?,extra?}] }。
  function placeSpec(spec) {
    const g = game();
    if (!g || g.mode !== 'play') return false;
    clearOthers(); follow = null;
    // 追手は使い回す（作り直すと、続けて何千回も置く測定でメモリを使い切る）。余った分だけ片付ける。
    [...own].filter(z => !z.remove).slice(spec.fresh ? 0 : spec.zombies.length).forEach(park);   // fresh：場面を見せるときは作り直す（使い回した追手は前の動きの続きを持っていて、同じ場面でも答えが変わった）
    home(spec.at, spec.yaw || 0);
    spec.zombies.forEach((q, i) => put(zombie(i), q.x, q.y ?? spec.at.y, q.z, q.extra));
    last = spec.kind || 'custom';
    say(spec.label || '測定用の場面');
    window.__dodgeDemoRun = { kind: last, home: spec.at, yaw: spec.yaw || 0, ang: spec.ang ?? 0, startDodges: window.skyAutoDodge.counts.dodges, life: g.P.life };
    return true;
  }
  // 群れの場面の場所：乱数（固定）で選んだ足場点と向きから、人と追手 3 体が立てて、新しい選び方で want の技が出る所。
  function packSpot(kind) {
    // 検査用の固定口（12/14）：群れの場所は乱数で足場点を選ぶので、マップに物を足すと点の並びが変わって場所が動く（寺のダクト #163 で動いた）。
    // `window.__packOverride`（検査が入れる）があればそれを使う。入れなければ何も起きない。
    if (kind === 'pack' && window.__packOverride) return (spots[kind] = window.__packOverride);
    if (spots[kind] !== undefined) return spots[kind];
    const g = game(), s = sky(), c = g.P, nodes = g.NAV?.nodes || [], P = PACK[kind], A = window.skyAutoDodge;
    const keep = { x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw }, mode = A.planMode;
    const stand = (x, y, z) => floorAt(x, z, y) && s.oe(x, y + .05, z, .32, 1.8);
    if (P.clock) g.GAME.t = P.clock;
    let seed = 20261206, best = null, layout = null, lives = 0;
    const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    A.planMode = 'edge';
    // 直前の場面のかわしが残っていると（着地の直後など）答えが変わるので、まっさらにしてから探す。
    A.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel(); window.skyParry?.forget?.();
    try {
      // 追手の速さは時間で上がるので、差（margin）が僅かな場所は時刻で答えが変わる。見つからなければ差 0 でもう一度。
      for (const margin of [undefined, 0]) { for (layout of P.layouts || [P.zombies]) { seed = 20261206; for (let tries = 0; tries < (P.tries || 4000) && !best; tries++) {
        const n = nodes[Math.floor(rand() * nodes.length)], yaw = Math.floor(rand() * 8) * TAU / 8;
        if (!n || Math.abs(n.x) > 70 || Math.abs(n.z) > 40) continue;
        const at = { x: n.x, y: n.y + .001, z: n.z }, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        if (!stand(at.x, at.y, at.z) || (P.open && openDirs(at.x, at.y, at.z, 3.6, 4) < P.open) /* 12/30：天井の低い所（中央の建物の通り抜け）を選ばない。頭の上が空いていないと、カメラが回り込む技が出ない */) continue;
        const zombies = [];
        for (const [f, r, extra] of layout) {
          const x = at.x + fx * f + rx * r, z = at.z + fz * f + rz * r;
          let ok = stand(x, at.y, z);
          for (let k = 1; k < 6 && ok; k++) ok = s.oe(at.x + (x - at.x) * k / 6, at.y + .3, at.z + (z - at.z) * k / 6, .25, 1.3);
          if (!ok) break;
          zombies.push({ x, z, extra: { ...extra, speedMul: 1 } });   // 追手の速さは 1 体ごとに違う（作り直すたびに変わる）。場面では揃えて、毎回同じ答えにする。
        }
        if (zombies.length < layout.length) continue;
        // カメラの入る所（人の後ろ 3.5 m）。
        let room = true;
        for (let d = .4; d <= 3.5 && room; d += .3) room = s.oe(at.x - fx * d, at.y + 1.3, at.z - fz * d, .2, .5);
        if (!room) continue;
        c.pos.set(at.x, at.y, at.z); c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true;
        // 噛まれるまでに残りの 2 体は 1 m ほど寄るので、寄せた位置でも同じ答えになる所だけ。
        let ok = true;
        for (const pull of P.live ? [0] : [0, 1]) {
          zombies.forEach((q, i) => { const d = Math.hypot(q.x - at.x, q.z - at.z) || 1, k = i ? Math.max(0, d - pull) / d : 1; put(zombie(i), at.x + (q.x - at.x) * k, at.y, at.z + (q.z - at.z) * k, q.extra); });
          const pv = A.preview(zombie(0)), choice = A.lastChoice;
          if (!(pv && choice && P.want(choice, pv.to, at, margin))) { ok = false; break; }
        }
        if (ok && P.live && (lives++ >= 60 || !liveCheck({ at, yaw, zombies }, P))) ok = false;
        if (ok) best = { at, yaw, zombies };
      } if (best) break; } if (best) break; }
    } finally {
      A.planMode = mode;
      c.pos.set(keep.x, keep.y, keep.z); c.yaw = keep.yaw;
      for (const z of own) park(z);
    }
    if (best) spots[kind] = best;   // 見つからなかったときは覚えない（次に選んだときに探し直す）
    return best;
  }
  // 場面を実際に動かして確かめる（かわしが出て着地するまで）。歩きの乱数を変えて 3 回。
  function liveCheck(spec, P) {
    const g = game(), c = g.P, A = window.skyAutoDodge, t0 = g.GAME.t, life = c.life, shown = last, run = window.__dodgeDemoRun;
    let ok = true;
    const random = Math.random;
    for (let rep = 0; rep < 3 && ok; rep++) {
      let st = rep + 1;
      Math.random = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      g.GAME.t = P.clock || t0;
      placeSpec({ ...spec, fresh: true, label: ' ' });
      const n0 = A.counts.dodges;
      let i = 0;
      for (; i < 60 && A.counts.dodges === n0; i++) g.advance(1 / 60);
      const choice = A.counts.dodges > n0 && A.lastChoice;
      for (i = 0; choice && i < 150 && (A.flying || !c.onGround); i++) g.advance(1 / 60);
      ok = !!choice && c.life >= life && P.live(choice, c.pos.y - spec.at.y);
    }
    Math.random = random;
    g.GAME.t = t0; g.GAME.over = false; c.life = life; c.invuln = 0; last = shown; window.__dodgeDemoRun = run;
    A.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel(); window.skyParry?.forget?.(); window.skyDodgeShow?.reset?.();
    return ok;
  }
  // 自由：今いる所の周り 6〜8 m に 3 体。離れすぎたら近くへ戻す。
  function freeScene() {
    const c = game().P;
    for (let i = 0; i < 3; i++) {
      const z = zombie(i);
      let placed = false;
      for (let k = 0; k < 16 && !placed; k++) {
        const a = i * TAU / 3 + k * .4, d = 6 + (k % 3);
        const x = c.pos.x + Math.sin(a) * d, zz = c.pos.z + Math.cos(a) * d;
        if (floorAt(x, zz, c.pos.y) && sky().oe(x, c.pos.y + .05, zz, .3, 1.8)) { put(z, x, c.pos.y + .01, zz); placed = true; }
      }
      if (!placed) park(z);
    }
    follow = true; last = 'free';
    say('自由：ふつうに走って噛まれにいってください（追手は倒れません）');
  }
  function tick() {
    requestAnimationFrame(tick);
    // 一時停止（PC はマウスを出すのに Esc）の間に選んだ場面は、再開で始める。一時停止から戻っただけなら、いまの場面を続ける。
    const g = game(); if (!g || g.mode !== 'play') { if (g?.mode !== 'pause') started = false; if (gap) gap.done = true; return; }
    if (!started) { started = true; own.clear(); for (const k of Object.keys(spots)) delete spots[k]; const k = pending || 'free'; pending = null; setTimeout(() => { if (game()?.mode === 'play') { clearOthers(); setup(k); } }, 400); }
    else if (pending) { const k = pending; pending = null; setup(k); }
    const c = g.P;
    if (c.life < 3) c.life = 3;
    // 自動射撃を止める（正面 1.8 m の追手は、自動射撃がオンだとナイフで先に払われて噛みに来ない）。保存される設定は元のまま。
    g.S.autoFire = false;
    clearOthers();
    if (follow && !c.onGround) return paintStatus();
    if (follow) {
      // 倒れた・落ちた・遠すぎる追手は片付けて、近く（7〜10 m）に出し直す。
      for (const z of [...own]) if (z.remove || z.dead || z.pos.y < c.pos.y - 8 || Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) > 28) park(z);
      for (let i = own.size; i < 3; i++) {
        for (let k = 0; k < 16; k++) {
          const a = Math.random() * TAU, d = 7 + Math.random() * 3, x = c.pos.x + Math.sin(a) * d, zz = c.pos.z + Math.cos(a) * d;
          if (floorAt(x, zz, c.pos.y) && sky().oe(x, c.pos.y + .05, zz, .3, 1.8)) { put(zombie(own.size), x, c.pos.y + .01, zz); break; }
        }
      }
    }
    paintStatus();
  }
  const label = kind => SCENES.find(s => s[0] === kind)?.[1] || kind;
  function say(text) { if (statusEl) statusEl.textContent = text; }
  let lastInfo = '';
  // 余裕の実測：着地してから、よろけていない追手が 1.1 m 以内に来る（噛まれる・次のかわしが出る）まで。6 s で打ち切り。
  let gap = null, gapText = '';
  function measureGap() {
    const c = game().P, A = window.skyAutoDodge, n = A.counts.dodges, now = (sky().ceRef?.() ?? performance.now() / 1000) * 1000;   // ゲームの時間（スロー・重い端末でも同じ）
    if (!gap) { gap = { n, land: -1, done: true }; return; }
    if (n !== gap.n) {
      // 次のかわしが出た＝追いつかれた。場面を作り直して回数が戻ったときは数えない。
      if (!gap.done && gap.land >= 0) finishGap((now - gap.land) / 1000);
      const started = n > gap.n;
      gap = { n, land: -1, done: !started };
      if (started) { gapText = ''; lastInfo = ''; }
      return;
    }
    if (gap.done) return;
    if (gap.land < 0) { if (!A.flying && c.onGround) gap.land = now; return; }
    const t = (now - gap.land) / 1000;
    const near = [...own].some(z => !z.dead && !(z.stun > 0) && Math.abs(z.pos.y - c.pos.y) < 1.2 && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 1.1);
    if (near || t >= 6) finishGap(t);
  }
  function finishGap(t) {
    gap.done = true;
    gapText = t >= 6 ? '追いつかれるまで：6 s 以上' : `追いつかれるまで：${t.toFixed(1)} s`;
    document.body.dataset.skyDodgeGap = t.toFixed(2);
    lastInfo = '';
  }
  function paintStatus() {
    if (!panel) return;
    measureGap(); paintJudge();
    const info = document.body.dataset.skyAutoDodge || '';
    if (info === lastInfo) return;
    lastInfo = info;
    try {
      const d = JSON.parse(info), ch = window.skyAutoDodge.lastChoice;
      const plan = ch ? `見積もり ${ch.respite} s（${ch.enough ? '十分' : '足りない → 余裕の大きい技'}${ch.terrain ? '・段を使う' : ''}）` : '';
      panel.querySelector('.dd-last').textContent = [`出た技：${label(d.kind)}${d.heads ? `（頭 ${d.heads}）` : ''}・${d.total}s・計 ${d.dodges} 回`, plan, gapText].filter(Boolean).join('／');
    } catch {}
  }
  function planButtons() { for (const b of panel.querySelectorAll('[data-plan]')) b.setAttribute('aria-pressed', String(b.dataset.plan === window.skyAutoDodge.planMode)); }
  // スロー（dodge-show.js）の切り替え。dodge-show.js は後から読み込まれるので、付くまで待って印を合わせる。
  function slowButtons() {
    const mode = window.skyDodgeShow?.slowMode;
    if (!mode) { setTimeout(slowButtons, 300); return; }
    for (const b of panel.querySelectorAll('[data-slow]')) b.setAttribute('aria-pressed', String(b.dataset.slow === mode));
  }
  const SLOW = ['off', 'peak', 'full'];
  // かわしの判定（12/07 夜 3、設計書 21 章、parry.js）：今まで／合わせて押す（構えの間に床でジャンプ）。構えの長さ 0.3 s／0.45 s は見比べ用。
  function parryButtons() {
    const P = window.skyParry; if (!P || !panel) return;
    for (const b of panel.querySelectorAll('[data-parry]')) b.setAttribute('aria-pressed', String((b.dataset.parry === '1') === P.on));
    for (const b of panel.querySelectorAll('[data-windup]')) b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.windup - P.windup) < .01));
    panel.querySelector('.dd-windup').style.display = P.on ? '' : 'none';
    for (const b of panel.querySelectorAll('[data-cue]')) b.setAttribute('aria-pressed', String(b.dataset.cue === P.cueStyle));
    panel.querySelector('.dd-cue').style.display = P.on ? '' : 'none';
    for (const b of panel.querySelectorAll('[data-red]')) b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.red - P.red) < .005));
    panel.querySelector('.dd-red').style.display = P.on ? '' : 'none';
  }
  // 2 段の合図（12/10、設計書 27 章）：赤の長さ。0＝1 段（前）。
  const REDS = [0, .12, .15, .2];
  function setParry(v) {
    const P = window.skyParry; if (!P) return;
    P.on = v; P.reset(); window.skyAutoDodge?.reset?.(); judgeText = ''; parryButtons(); paintJudge();
  }
  const CUE = { ring: '追手の胸に輪', head: '追手の頭の上に印（アーカム風）', sense: '自分の頭のまわりが光る（スパイダーセンス風）' };
  const JUDGE = { parry: '合わせた', timing: '構えの外（ふつうのジャンプ）', mash: '連打（数えない）', whiff: '空振りの後（1.2 秒は数えない）', safe: '無敵の間（ふつうのジャンプ）', buffered: '空中で押した（数えない）', state: '床の上ではない', blocked: '技を出す場所がない' };
  let judgeText = '';
  function paintJudge() {
    const P = window.skyParry, el = panel?.querySelector('.dd-judge'); if (!P || !el) return;
    const A = window.skyAutoDodge, s = P.stats, auto = (A.counts.dodges || 0) - (A.counts.manual || 0);
    const text = P.on ? `判定：${JUDGE[P.last] || '—'}${P.lastTier ? `（${P.lastTier === 'red' ? '赤' : 'オレンジ'}）` : ''}／合わせた ${s.parries}（赤 ${s.red || 0}・物の上 ${s.redUp || 0}）・外した ${s.timing + s.mash + s.buffered}・押さずに自動 ${auto}` : '';
    if (text !== judgeText) { judgeText = text; el.textContent = text; }
  }
  // 大きいスロー（12/07 夜、設計書 20 章）：見せ場（追手が 2 体以上そば）だけ／なし（12/06 の短いスローだけ）／毎回（見比べ用）。
  const BIG = ['auto', 'off', 'all'], BIG_NAME = { auto: '見せ場だけ', off: 'なし', all: '毎回' };
  // スローの音（12/08）：歪み＝見せ場（大きいスロー）だけ時空が歪む音・ほかは軽い音／軽い＝いつも軽い音（前）／なし。キー -（4 はジャンプガン）。
  const SFX = ['warp', 'light', 'off'], SFX_NAME = { warp: '歪み（見せ場だけ）', light: '軽い（前）', off: 'なし' };
  function sfxButtons() {
    const mode = window.skyDodgeShow?.sfxMode;
    if (!mode) { setTimeout(sfxButtons, 300); return; }
    for (const b of panel.querySelectorAll('[data-sfx]')) b.setAttribute('aria-pressed', String(b.dataset.sfx === mode));
  }
  function bigButtons() {
    const mode = window.skyDodgeShow?.bigMode;
    if (!mode) { setTimeout(bigButtons, 300); return; }
    for (const b of panel.querySelectorAll('[data-big]')) b.setAttribute('aria-pressed', String(b.dataset.big === mode));
  }
  // 欄から選ぶ。ランの最中でなければ（一時停止・ホーム）、次に始まる・再開したときに始める。
  function pick(kind) {
    const mode = game()?.mode;
    if (mode === 'play') { setup(kind); return; }
    pending = kind;
    say(mode === 'pause' ? `「${label(kind)}」：再開すると始まります` : `「${label(kind)}」：スタートを押すと始まります`);
  }
  function build() {
    const style = document.createElement('style');
    style.textContent = `#dodgeDemo{position:fixed;left:8px;top:50%;transform:translateY(-50%);z-index:60;width:186px;padding:8px;border-radius:8px;background:#10201ee6;color:#e4f4ee;font:12px/1.35 system-ui,sans-serif;box-shadow:0 2px 10px #0006}
#dodgeDemo h3{margin:0 0 4px;font-size:13px;letter-spacing:.04em}
#dodgeDemo button{display:block;width:100%;margin:3px 0;padding:5px 6px;border:1px solid #7fe0c066;border-radius:5px;background:#1d3a35;color:#eafff6;font:600 12px/1.2 system-ui,sans-serif;text-align:left;cursor:pointer}
#dodgeDemo button small{display:block;font-weight:400;color:#a8cfc2;font-size:10px}
#dodgeDemo button:hover{background:#28524a}
#dodgeDemo .dd-judge{margin:5px 0 0;color:#fff;font-size:12px;font-weight:600}
#dodgeDemo .dd-judge:empty{display:none}
#dodgeDemo .dd-status,#dodgeDemo .dd-last{margin:5px 0 0;color:#cfe9df;font-size:11px}
#dodgeDemo .dd-keys{margin:5px 0 0;color:#a8cfc2;font-size:10px;line-height:1.4}
#dodgeDemo .dd-keys b{color:#eafff6}
#dodgeDemo .dd-hide{position:absolute;right:6px;top:5px;width:auto;margin:0;padding:1px 6px;font-size:11px}
#dodgeDemo .dd-slow{display:flex;align-items:center;gap:3px;margin-top:6px}
#dodgeDemo .dd-slow span{flex:none;margin-right:2px;color:#a8cfc2;font-size:11px}
#dodgeDemo .dd-slow button{flex:1;margin:0;padding:4px 2px;text-align:center;font-size:11px;white-space:nowrap}
#dodgeDemo .dd-slow button[aria-pressed="true"]{background:#7fe0c0;color:#0c2420;border-color:#7fe0c0}
#dodgeDemo.dd-min > :not(h3):not(.dd-hide){display:none}`;
    document.head.appendChild(style);
    panel = document.createElement('section');
    panel.id = 'dodgeDemo'; panel.setAttribute('aria-label', 'かわしの確認');
    panel.innerHTML = `<h3>かわしの確認（dev）</h3><button type="button" class="dd-hide">−</button>${SCENES.map(([k, t, d]) => `<button type="button" data-scene="${k}">${t}<small>${d}</small></button>`).join('')}<button type="button" data-scene="again">もう一度（R ではなく ↵ Enter）</button><div class="dd-slow" role="group" aria-label="スロー"><span>スロー</span><button type="button" data-slow="off">なし</button><button type="button" data-slow="peak">決めの一瞬</button><button type="button" data-slow="full">全編</button></div><div class="dd-slow dd-big" role="group" aria-label="大きいスロー"><span>大スロー</span><button type="button" data-big="auto">見せ場</button><button type="button" data-big="off">なし</button><button type="button" data-big="all">毎回</button></div><div class="dd-slow dd-sfx" role="group" aria-label="スローの音"><span>スロー音</span><button type="button" data-sfx="warp">歪み</button><button type="button" data-sfx="light">軽い</button><button type="button" data-sfx="off">なし</button></div><div class="dd-slow dd-plan" role="group" aria-label="技の選び方"><span>選び方</span><button type="button" data-plan="edge">新しい</button><button type="button" data-plan="old">前</button></div><div class="dd-slow dd-parry" role="group" aria-label="かわしの判定"><span>判定</span><button type="button" data-parry="0">今まで</button><button type="button" data-parry="1">合わせて押す</button></div><div class="dd-slow dd-windup" role="group" aria-label="噛みつきの構えの長さ"><span>構え</span><button type="button" data-windup="0.3">0.3 s</button><button type="button" data-windup="0.45">0.45 s</button></div><div class="dd-slow dd-red" role="group" aria-label="合図の赤の長さ"><span>赤</span><button type="button" data-red="0">1 段</button><button type="button" data-red="0.12">0.12 s</button><button type="button" data-red="0.15">0.15 s</button><button type="button" data-red="0.2">0.2 s</button></div><div class="dd-slow dd-cue" role="group" aria-label="構えの合図の見せ方"><span>合図</span><button type="button" data-cue="ring">輪</button><button type="button" data-cue="head">頭の上</button><button type="button" data-cue="sense">自分</button></div><p class="dd-judge"></p><p class="dd-keys">キー：<b>,</b> <b>.</b> 場面を送る／<b>Enter</b> もう一度／<b>0</b> スロー／<b>8</b> 大スロー／<b>-</b> スロー音／<b>9</b> 選び方／<b>7</b> 判定／<b>6</b> 構え／<b>=</b> 赤の長さ。マウスで押すときは Esc（一時停止）→ 選ぶ → 再開</p><p class="dd-status">スタートを押すと「自由」から始まります</p><p class="dd-last"></p>`;
    for (const name of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) panel.addEventListener(name, e => e.stopPropagation());
    panel.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('dd-hide')) { panel.classList.toggle('dd-min'); b.textContent = panel.classList.contains('dd-min') ? '+' : '−'; return; }
      if (b.dataset.plan) { window.skyAutoDodge.planMode = b.dataset.plan; planButtons(); b.blur(); return; }
      if (b.dataset.slow) { const show = window.skyDodgeShow; if (show) show.slowMode = b.dataset.slow; slowButtons(); b.blur(); return; }
      if (b.dataset.big) { const show = window.skyDodgeShow; if (show) show.bigMode = b.dataset.big; bigButtons(); b.blur(); return; }
      if (b.dataset.sfx) { const show = window.skyDodgeShow; if (show) show.sfxMode = b.dataset.sfx; sfxButtons(); b.blur(); return; }
      if (b.dataset.parry) { setParry(b.dataset.parry === '1'); b.blur(); return; }
      if (b.dataset.cue) { const P = window.skyParry; if (P) P.cueStyle = b.dataset.cue; parryButtons(); b.blur(); return; }
      if (b.dataset.red) { const P = window.skyParry; if (P) P.red = +b.dataset.red; parryButtons(); b.blur(); return; }
      if (b.dataset.windup) { const P = window.skyParry; if (P) P.windup = +b.dataset.windup; parryButtons(); b.blur(); return; }
      const k = b.dataset.scene === 'again' ? last : b.dataset.scene;
      if (k) pick(k);
      b.blur();
    });
    document.body.appendChild(panel);
    statusEl = panel.querySelector('.dd-status');
    slowButtons(); bigButtons(); sfxButtons(); planButtons(); parryButtons();
    // PC はラン中マウスが画面に固定されて欄を押せないので、キーでも選べる（, . で場面を送る・Enter でもう一度・0 でスロー）。
    addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') || game()?.mode !== 'play') return;
      const i = SCENES.findIndex(sc => sc[0] === last), n = SCENES.length;
      if (e.key === 'Enter' && last) { e.preventDefault(); setup(last); }
      else if (e.code === 'Period') { e.preventDefault(); setup(SCENES[(i + 1 + n) % n][0]); }
      else if (e.code === 'Comma') { e.preventDefault(); setup(SCENES[(Math.max(i, 0) - 1 + n) % n][0]); }
      else if (e.code === 'Digit9') { e.preventDefault(); const A = window.skyAutoDodge; A.planMode = A.planMode === 'old' ? 'edge' : 'old'; planButtons(); say(`技の選び方：${A.planMode === 'old' ? '前' : '新しい'}`); }
      else if (e.code === 'Digit7') { e.preventDefault(); setParry(!window.skyParry?.on); say(`判定：${window.skyParry?.on ? '合わせて押す（合図が出ている間にジャンプ）' : '今まで'}`); }
      else if (e.code === 'Digit5') { e.preventDefault(); const P = window.skyParry; if (P) { const L = P.cueStyles; P.cueStyle = L[(L.indexOf(P.cueStyle) + 1) % L.length]; parryButtons(); say(`合図：${CUE[P.cueStyle]}`); } }
      else if (e.code === 'Digit6') { e.preventDefault(); const P = window.skyParry; if (P) { P.windup = P.windup > .31 ? .3 : .45; parryButtons(); say(`噛みつきの構え：${P.windup} s`); } }
      else if (e.code === 'Equal') { e.preventDefault(); const P = window.skyParry; if (P) { const i = REDS.findIndex(v => Math.abs(v - P.red) < .005); P.red = REDS[(i + 1) % REDS.length]; parryButtons(); say(`合図の赤：${P.red ? P.red + ' s（オレンジ → 赤）' : '1 段（前）'}`); } }
      else if (e.code === 'Minus') { e.preventDefault(); const show = window.skyDodgeShow; if (show) { show.sfxMode = SFX[(SFX.indexOf(show.sfxMode) + 1) % SFX.length]; sfxButtons(); say(`スローの音：${SFX_NAME[show.sfxMode]}`); } }
      else if (e.code === 'Digit8') { e.preventDefault(); const show = window.skyDodgeShow; if (show) { show.bigMode = BIG[(BIG.indexOf(show.bigMode) + 1) % BIG.length]; bigButtons(); say(`大きいスロー：${BIG_NAME[show.bigMode]}`); } }
      else if (e.code === 'Digit0') { e.preventDefault(); const show = window.skyDodgeShow; if (show) { show.slowMode = SLOW[(SLOW.indexOf(show.slowMode) + 1) % SLOW.length]; slowButtons(); } }
    });
  }

  // 湧き・大物・夜の出来事を止める（zombie-pursuit.js の口）。自動射撃はこの入口の追手を撃たない。記録は channel:dev。
  function install() {
    const search = window.skyZombieSearch, recoil = window.skyGunRecoil, rec = window.skyRunRecording;
    if (!search || !recoil || !rec || !window.skyAutoDodge || !window.__game) return false;
    search.suppressSpawns = () => true;
    const canAutoFire = recoil.canAutoFire.bind(recoil);
    recoil.canAutoFire = target => target?.__dodgeDemo ? false : canAutoFire(target);
    // 設定の保存（各ページの Ua）に、この入口で止めた自動射撃を書かない。
    const keepAutoFire = window.__game.S.autoFire, setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'gunrun-sky-proto-v1') try { const o = JSON.parse(value); if (o && typeof o === 'object') { o.autoFire = keepAutoFire; value = JSON.stringify(o); } } catch {}
      return setItem.call(this, key, value);
    };
    const submit = rec.submit;
    rec.submit = (record, ...rest) => submit({ ...record, channel: 'dev' }, ...rest);
    document.body.dataset.skyDodgeDemo = 'on';
    build(); requestAnimationFrame(tick);
    return true;
  }
  const wait = setInterval(() => { if (install()) clearInterval(wait); }, 200);

  window.skyDodgeDemo = { setup, place: placeSpec, findSpot, packSpot, packs: PACK, scenes: SCENES.map(s => s[0]), get own() { return [...own]; }, get last() { return last; } };
}
