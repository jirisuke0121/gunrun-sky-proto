// 連続技の試作（旧市街、2026-12-18）。docs/COMBO_PLAN_2026-12-17.md の 8 章。
// 本人「ゾンビがいるからこそ、ゾンビがいないときにはできないパルクールができる」。
//   * ?combo=1 のときだけ（試作。既定の地図は同じ）。?combo=bar1／barline は別の試作（外周の北東の角の鉄棒。下の節）。遊びの決まりを変えるので rule-flags.js の RULE。
//   * 北の通りの下屋（西の建物 B の北の壁、x −26.4〜−24・z −3.2〜−1・上面 3.5 m）：
//     実プレイで赤回避が「高すぎて乗れない」と断られた 12 回のうち 5 回がこの通り（壁 6.4 m・北の台 4.2 m。赤の蹴りは 4.0 m まで）。
//     3.5 m は、人はよじ登れない（3.25 m まで）・追手は登れる（3.6 m まで）・赤の蹴りなら乗れる高さ。
//     通りで挟まれる → 赤回避で下屋へ → よじ登って建物の屋根（6.4 m）→ 東の板の坂 → 中央の屋上、がつながる。
//     頭上の板の坂（x −27.3〜−26.7）と爆風樽（x −18.5）は避けた。作りは street-line.js の下屋と同じ（家と同じ漆喰の体＋板屋根）。
(() => {
  const ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('combo') === '1';
  const LEANTO = { id: 'combo-leanto-north', minX: -26.4, maxX: -24, minZ: -3.2, maxZ: -1, top: 3.5, thick: .15, house: [-26.5, 2] };
  const info = { on: ON, LEANTO, built: false };
  function build({ ne, jn }) {
    if (!ON) return info;
    const o = LEANTO;
    const house = jn.find(h => !h.off && !h.hidden && h.minY <= .1 && h.maxY >= o.top && o.house[0] > h.minX && o.house[0] < h.maxX && o.house[1] > h.minZ && o.house[1] < h.maxZ && (h.maxX - h.minX) * (h.maxZ - h.minZ) < 700);
    // 体は屋根の高さまで 1 つの箱（street-line.js の屋台と同じ。薄い板を重ねると、板の下に経路の点が二重にできる）
    const body = ne(o.minX, 0, o.minZ, o.maxX, o.top, o.maxZ, 'slab'); body.streetLine = o.id; body.comboLink = o.id; body.lookPart = house;
    info.built = true; return info;
  }
  // ---- 外周の北東の角 → 東の倉：鉄棒の試作（12/18 その 8。13 章）。?combo=bar1＝1 本／?combo=barline＝西へ渡る 2 本。既定・?combo=1 には出ない ----
  // 今ある道：外周の北東の角から奈落へ跳び、空中で東の倉のフック (36.2, 5.6, −16.2) を掛ける（届くのは 22 m＝x 58.2 より西）。飛び越えの直後はフックの待ちが約 2 秒残り、角で止まって待つことになる。
  // bar1：角から北西へ跳んだ先の奈落の上に、北向きに振れる鉄棒 1 本（北の階段の石の壁から腕木を出して吊る）。
  //        * この鉄棒にぶら下がっている間は、フックの待ちが進む（tickHook。今の鉄棒・綱・取っ手・はしごでは待ちが止まる＝そのままでは振っても待ちが減らなかった）。
  //        * 振り子 1 往復（約 2 秒）で待ちを消して、つかまったままフック（今ある作り）か、離して空中でフック。
  //        * 振れる向きは北（町の外）。フックを掛けずに離すと、先は奈落＝落ちる怖さは残る。西向きにすると、離すだけで 14 m 飛んで塔の足元の地面に着いてしまう（測った）。
  //        * 待ちが無い人の直跳び（今ある道）は、x 58.2 でフックを押した時点で引かれているので、つかまらない（遅れて押した人はつかまるが、つかまったまま押せる）。
  // barline：西へ振れる鉄棒を 2 本（x 55・45.2）。フックを使わずに東の倉の台へ渡る案。当初の「3 本」は入らない（離すと 10〜12 m/s で飛び、次の棒は約 10 m 先でないとつかめない。角から台まで 21 m）。
  const MODE = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('combo') : null;
  const WEST = (id, x, y) => ({ id, at: [x, y, -15.05], direction: [-1, 0], width: 1.4, route: 'combo-east', exitHint: '前へ振れたらジャンプ → 次の鉄棒／東の倉の台' });
  const ARM = (x, y) => [[[x, y, -14.2], [x, y, -14.45]], [[x, y + 1.1, -14.2], [x, y, -15.75]]];   // 壁から棒の端へ・上からの斜めの吊り
  const NORTH = { id: 'combo-east-bar-n', at: [56.3, 6.3, -17.2], direction: [0, -1], width: 1.6, route: 'combo-east', tickHook: true, exitHint: '振って待つ → フックで東の倉へ（離すと奈落）' };
  const GALLOWS = [[[56.3, 6.95, -14.2], [56.3, 6.95, -17.2]], [[55.45, 6.95, -17.2], [57.15, 6.95, -17.2]], [[55.45, 6.95, -17.2], [55.45, 6.3, -17.2]], [[57.15, 6.95, -17.2], [57.15, 6.3, -17.2]], [[56.3, 8.3, -14.2], [56.3, 6.95, -16.4]]];
  const BARS = MODE === 'bar1' ? [NORTH] : MODE === 'barline' ? [WEST('combo-east-bar-1', 55, 6.3), WEST('combo-east-bar-2', 45.2, 6.5)] : [];
  info.mode = MODE; info.bars = BARS;
  if (typeof window !== 'undefined' && BARS.length) window.SKY_COMBO_BARS = { bars: BARS, struts: MODE === 'bar1' ? GALLOWS : BARS.flatMap(b => ARM(b.at[0], b.at[1])) };
  if (typeof window === 'undefined') return;
  window.SKY_COMBO_LINKS = info;
  window.buildComboLinks = build;
  // 見た目だけ（当たりなし）：板屋根・軒桁・垂木の端。street-line.js の annex と同じ寸法
  addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || !info.built || window.skyPracticeMode) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom || {};
    if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .9, metalness: 0 } : { color: hex });
    const timber = mat(0x64513f), board = mat(0x7d5d42), group = new Group(); group.name = 'Combo links dress';
    const add = (w, h, d, x, y, z, m) => { const k = new Mesh(new Box(w, h, d), m); k.position.set(x, y, z); k.userData.skyStaticBatch = true; group.add(k); };
    const o = LEANTO, L = o.maxX - o.minX, Dp = o.maxZ - o.minZ, cx = (o.minX + o.maxX) / 2;
    add(L + .24, .05, Dp + .2, cx, o.top - .024, o.maxZ - Dp / 2 - .06, board);
    add(L + .1, .14, .1, cx, o.top - o.thick - .07, o.minZ - .02, timber);
    const n = Math.max(2, Math.round(L / .62)); for (let i = 0; i <= n; i++) add(.1, .12, .26, o.minX + .05 + i * (L - .1) / n, o.top - .11, o.minZ - .08, timber);
    game.ue.add(group);
  });
})();
