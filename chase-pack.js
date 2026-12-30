// 後ろから群れが来る（2026-12-27、docs/CHASE_PACK_2026-12-27.md。本人「まだゾンビがオマケ感ある。追われてる感と、交わす手段としてパルクールという構図」）。寺だけ。既定、?pack=0 で前（RULE）。
//   滑って飛ぶ通し（五重塔 → 山門の楼、約 27 秒）の全部。同じ場所は 20 秒に 1 回・開始 6 秒までと、噛まれた後の 5 秒は出さない。
//   ・縁をよじ登って来る（stations）：人がその場所へ飛び込むころに、遠くの追手が、通り道の脇と後ろの軒へ手を掛けて上がってくる。通り過ぎた後ろに 4〜8 m で付く。
//   ・届かず落ちる（lunge）：人が縁から飛んだら、後ろの追手も縁から飛びつく。人より手前に落ちて、転ぶ。
//   ・追手の総数と足の速さは変えない（camp-rush.js の dropAt：上限がいっぱいなら、遠い追手を引き上げて出し直す）。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), town = root.SKY_TOWN_LINE, on = q.get('pack') !== '0' && (town ? town.on : !!root.SKY_TEMPLE_MAP) && !/[?&](replay|ownerReplay)=/.test(root.location?.search || '');
  const RULE = Object.freeze({ cool: 20, from: 6, mercy: 5, climb: 1.0, below: 1.9, out: .55, lunge: { far: 15, lip: 1.5, gone: 1.6, reach: [5.6, 4.6, 3.6, 2.6], again: 3, down: 1.5 }, most: Object.freeze({ easy: 1, normal: 2, hard: 4, extreme: 4 }) });
  // when：[東0, 東1, 北0, 北1, 高さ0, 高さ1]、bar・after：この棒から飛んで来るとき（ほかは走っているときだけ）。spots：[東, 北, 高さ, 登ってくる向き（外側）, 待ち]
  const STATIONS = Object.freeze([
    { id: 'to', when: [68.5, 73.5, 33.5, 41, 9.6], spots: [[70.4, 31.4, 10.6, 'e', 0], [66.2, 37.4, 10.6, 'n', 0]] },
    { id: 'urayama', bar: 'ita-torii', when: [74, 82, 46.5, 53.5, 5], spots: [[79.6, 51.6, 6.9, 's', 0], [77.4, 51.6, 6.9, 's', .35]] },
    { id: 'waki', when: [75.5, 82, 49.5, 58, 6.4], spots: [[73.2, 52.6, 6, 's', 0], [72.6, 60.0, 6.8, 'n', 0]] },
    { id: 'taki', when: [66, 75.5, 54.5, 57.5, 4], spots: [[57.2, 55.9, 0, 's', .1], [54.2, 55.9, 0, 's', .3]] },
    { id: 'kodo', bar: 'taki-torii', when: [44, 57, 47, 58, 4.4], spots: [[42.6, 57.6, 6.2, 'n', .1], [42.0, 47.4, 6.2, 's', .2], [44.6, 57.6, 6.2, 'n', .4]] },
    { id: 'mune', when: [36.5, 41.5, 50.8, 54.2, 8.2], spots: [[27.2, 57.6, 6.2, 'n', 0], [27.2, 47.4, 6.2, 's', 0], [31.5, 57.6, 6.2, 'n', .5]] },
    { id: 'hata', when: [22, 28.6, 51, 54, 5.8], spots: [[16.8, 51.6, 0, 'e', .1], [16.8, 54.2, 0, 'e', .3]] },
    { id: 'sobo', after: 'hata-sao', when: [-1, 15, 51, 56, 4.3], spots: [[1.7, 55.8, 4.4, 'e', 0], [1.7, 52.4, 4.4, 'e', .2], [-1.0, 56.6, 5.5, 'n', .1]] },
    { id: 'kyozo', when: [-13, -4.6, 49, 55, 3.4], spots: [[-13.0, 55.2, 3.5, 'e', 0], [-16.8, 42.4, 3.5, 'w', .3], [-12.9, 53.0, 3.5, 'e', .2]] },
    { id: 'rouka', when: [-17, -12, 37, 46, 3], spots: [[-15.8, 35.0, 0, 's', 0], [-13.3, 35.0, 0, 's', .15]] },
    { id: 'mon', bar: 'rouka-2', when: [-17, -12, 17, 34, 3], spots: [[-15.6, 19.2, 3.5, 'n', .5], [-16.2, 17.0, 3.5, 'w', .95], [-13.2, 24.6, 3.5, 's', 0]] },
    { id: 'benten', bar: 'ike-torii', when: [-8, 3, 11, 16.5, 3.4], spots: [[1.4, 10.2, 3.5, 's', .45], [1.0, 17.2, 3.5, 'n', .6], [7.6, 10.2, 3.5, 's', 1.15]] },
    { id: 'kairo', when: [9.4, 18.6, 14, 19, 3.4], spots: [[16.6, 21.0, 4.3, 'w', 0], [21.0, 18.5, 4.6, 'n', .45], [20.6, 15.3, 4.6, 's', .8]] },
    { id: 'chumon', when: [24, 30, 15, 19, 4.4], spots: [[38.6, 20.4, 4.6, 'n', .2], [33.4, 13.8, 4.6, 's', .4], [39.6, 13.8, 4.6, 's', .5]] },
    { id: 'sando', when: [34, 38, 12.6, 17.4, 5.2], spots: [[34.4, 10.8, 0, 'g', 0], [37.8, 11.2, 0, 'g', .2]] },
    { id: 'romon', bar: 'sando-sao', when: [34, 38, 8, 14, 5.4], spots: [[32.6, 8.1, 8, 'n', 1.9], [39.4, 8.1, 8, 'n', 2.1], [32.6, 5, 8.6, 'w', 2.3]] },
  ]);
  // 境内を横切る道（temple-cross.js、12/28 から既定、?cross=0 で前）
  const CROSS = Object.freeze([
    { id: 'crs-mune', chain: 'grind', from: 2, when: [38, 47, 31, 33, 9.8], spots: [[42.6, 30.4, 7, 'e', .15], [40.4, 28.4, 7, 's', .3], [39.4, 35.6, 7, 'n', .5]] },
    { id: 'crs-shima', chain: 'kong', from: 2, when: [22, 27, 31, 33, 4.4], spots: [[19.6, 34.4, 4.3, 'e', .35], [19.6, 28.6, 4.3, 'e', 1.0], [16.4, 33.4, 4.3, 'w', .6]] },
    { id: 'crs-kane', chain: 'kane', from: 2, when: [12, 15.6, 25.5, 27.5, 4.4], spots: [[14.2, 23.4, 4.6, 's', .1], [14.4, 29.5, 4.6, 'n', .25]] },
  ]);
  // 堂の中を抜ける道（temple-hall.js）：人が通り過ぎた後の床から起き上がる
  const HALL = Object.freeze([
    { id: 'hal-kondo', chain: 'tourou', from: 2, when: [32, 36, 28.2, 31, 1], spots: [[36, 29.3, 1.2, 'g', .1], [31, 29.4, 1.2, 'g', .3], [40.6, 29.6, 1.2, 'g', .2]] },
    { id: 'hal-niwa', chain: 'hiza', from: 2, when: [32.6, 35, 39.5, 44, -1], spots: [[32.4, 43.6, 0, 'g', .2], [39.2, 44, 0, 'g', .3], [33, 37.6, 1.2, 'g', .1]] },
    { id: 'hal-kodo', chain: 'kake', from: 2, when: [36.5, 40, 53, 56, -1], spots: [[36, 51, 0, 'g', 0], [41.6, 52, 0, 'g', .2], [32.6, 52, 0, 'g', .2]] },
  ]);
  // 滝をさかのぼる道（temple-taki.js、?taki=0 で前）
  const TAKI = Object.freeze([
    { id: 'tak-ogawa', chain: 'hashira', from: 2, when: [54, 58.6, 56, 60.6, -1], spots: [[51.8, 59.8, 0, 'g', .15], [50.4, 57, 0, 'g', .3], [58.2, 54.4, 0, 'g', .6]] },
    { id: 'tak-hane', chain: 'haneki', from: 2, when: [58.6, 66, 55, 61, 2], spots: [[58.0, 59.6, 0, 'g', .1], [62.6, 59.4, 0, 'g', .35], [58.4, 54.2, 0, 'g', .2]] },
    { id: 'tak-dan', chain: 'tobi', from: 2, when: [70, 78, 54, 58, 5.4], spots: [[77.6, 53.4, 6.9, 'g', .5], [78.4, 59.8, 6.9, 'g', .7]] },
  ]);
  // 旧市街のつながる道（town-line.js、12/27 から既定、?line=0 で前）。[x, −z, 高さ, …]
  const TOWN = Object.freeze([
    { id: 'to', when: [36, 46, 4, 13, 13.4], spots: [[45.8, 10.4, 14.4, 'e', 0], [41.2, 13.6, 14.4, 'n', .1]] },
    { id: 'suberi', when: [32.5, 38.5, 6, 10.5, 12], spots: [[28.5, 2.4, 12, 's', 0], [24.5, 2.4, 12, 's', .2]] },
    { id: 'hodo', leap: true /* 大飛びで歩廊へ向かっているときだけ。手前の広場へ降りる人にも出すと、2 体が 12 m 上に取り残されて楽になった（短い往復の走者 平均 64 → 85 秒） */, when: [-30, -16, 6, 12, 11.5], spots: [[-31.4, 11.2, 11.9, 'e', .35], [-31.4, 5.0, 11.9, 'e', .55], [-39.6, 11.2, 11.9, 'n', .7]] },
    { id: 'atama', when: [-43, -31, 4.8, 8.6, 13], spots: [[-41.4, 11.2, 11.9, 'n', 0], [-45.4, 11.2, 11.9, 'n', .3]] },
    { id: 'mune', bar: 'oldtown-high-bar-1', when: [-48, -40, -4, 8, 12], spots: [[-44.2, -7.8, 15, 's', 2.2], [-44.8, -6.4, 15, 'w', 2.5]] },
    { id: 'ishizumi', when: [-42.6, -37, -5, -2.2, 14.4], spots: [[-39.2, -3.4, 15, 'n', .5], [-38.4, -3.8, 15, 's', 1.0]] },
    { id: 'okujo', when: [-20, -8, -8, -2, 8.4], after: 'line-crane', spots: [[-12.8, -5.6, 8, 'w', .1], [-12.8, -8.6, 8, 'w', .25], [-12.8, -11.6, 8, 'w', .3]] },
  ]);
  // 塔へ登る道（temple-ascent.js、12/28 から既定、?ascent=0 で前）：始まりなので 2 秒から出す（from）。chain：その技の途中だけ
  const ASCENT = Object.freeze([
    { id: 'asc-mon', chain: 'under', from: 2, when: [34, 40.5, 9.4, 15.2, 4], spots: [[37.6, 13.9, 4.6, 's', .25], [40.2, 14.2, 4.6, 's', .5], [33.6, 13.9, 4.6, 's', .1]] },
    { id: 'asc-shima', from: 2, when: [46, 55, 24, 31, 4], after: 'rope', spots: [[52.6, 26.9, 4.3, 'w', .55], [54.6, 26.8, 4.6, 's', .75], [52.5, 32.6, 4.3, 'w', .9]] },
    { id: 'asc-niju', chain: 'catch', from: 2, when: [58.2, 60.6, 29, 34, 6.9], spots: [[60.2, 29.6, 7.6, 'w', .15], [60.1, 33.6, 7.6, 'w', .55], [60.2, 27.8, 7.6, 'w', .0]] },
    { id: 'asc-sanju', chain: 'tic', from: 2, when: [59.6, 61.6, 34.2, 37, 9.8], spots: [[60.1, 37.4, 10.6, 'n', .35], [60.0, 35.6, 10.6, 'w', .7]] },
  ]);
  // 登る道（?east=1、docs/EAST_LINE_2026-12-28.md）。move：line-moves.js のこの技が始まったときだけ（屋上・橋を歩く人には出さない）
  const EAST = Object.freeze([
    { id: 'kado', move: 'leap', when: [9, 21, -6, 2, 5], spots: [[11.5, -3.3, 8, 'w', 0], [12.5, 1.2, 8, 'n', .1], [11.5, -1.9, 8, 'w', .3]] },
    { id: 'hashi', move: 'drop', when: [17, 27, 1, 4, 9], spots: [[21.6, 5.5, 12, 'n', 0], [19.2, 5.5, 12, 'n', .15], [24.0, 5.5, 12, 'n', .3]] },
    { id: 'yuka', bar: 'oldtown-east-bar-2', when: [30, 41, -3, 0, 4], spots: [[31.4, -.2, 7, 's', .1], [33.6, -.2, 7, 's', .3]] },
    { id: 'shita', bar: 'oldtown-east-bar-3', when: [38, 52, -3, 0, 5], spots: [[44.4, -2.8, 3, 's', .2]] },
  ]);
  // 今ある壁を 1 回蹴る道（wall-kicks.js、既定、?kicks=0 で前。docs/WALL_KICKS_2026-12-28.md）。move：'場所.技' が始まったときだけ
  const KICKS = !root.SKY_WALL_KICKS?.on ? [] : town ? [
    { id: 'kick-dai', move: 'alley.wall', when: [-19, -13, -18, -9, 3.8], spots: [[-16.4, -17.5, 4.2, 's', 0], [-19.4, -13.3, 4.2, 'n', .2], [-20.8, -17.5, 4.2, 's', .3]] },
    { id: 'kick-mune', move: 'alley.leap', when: [-21, -16, -9, -4, 6.5], spots: [[-18, -3.3, 8.2, 'n', .2], [-24.3, -1.6, 6.4, 'e', 1.3], [-26.6, .7, 6.4, 'n', 1.5]] },
    { id: 'kick-tana', move: 'tower.wall', when: [36, 41, 5, 14, 6], spots: [[37.9, 10.6, 7.4, 'w', .1], [32.4, 13.7, 7.4, 's', .3]] },
    { id: 'kick-kita', move: 'tower.leap', when: [30, 39, 17, 23, 10.8], spots: [[37.4, 18.9, 11.4, 's', .1], [38.5, 20.8, 11.4, 'e', .3], [30, 17, 7.4, 'e', 1.6]] },
    { id: 'kick-roji', move: 'window.wall', when: [-18, -13, 0, 9, -1], spots: [[-17.6, 3.2, 0, 'g', 0], [-15.6, 1.2, 0, 'g', .1], [-19, 5.6, 0, 'g', .3]] },
    { id: 'kick-hashi', move: 'bridge.wall', when: [8, 15, 4, 8, 7.4], spots: [[13.8, 10.8, 8, 'e', .1], [13.8, 13.2, 8, 'e', .3], [29.2, 13.7, 7.4, 's', 1.5]] },
    { id: 'kick-kitaie', move: 'north.wall', when: [20, 27, 21, 26, -1], spots: [[20.4, 23.6, 0, 'g', .1], [22.2, 24.4, 0, 'g', .3], [18.6, 24, 0, 'g', .2]] },
    { id: 'kick-tani', move: 'valley.wall', when: [15, 20, 6, 13, -4.2], spots: [[15.6, 12, -3.5, 'g', .1], [17, 12, -3.5, 'g', .3]] },
    // 谷くぐり（既定、?valley=0 で前。docs/VALLEY_2026-12-29.md）：東の町で折り返す人の後ろの地面・瓦・渡り廊下から
    ...(!root.skyWallKicks?.valley ? [] : [
      { id: 'vly-higashi', move: 'valley.leap', when: [34, 40, -3, 9, -1], spots: [[35.4, 7.2, 0, 'g', .2], [37.2, 5.6, 0, 'g', .5]] },
      { id: 'vly-kawara', move: 'bridgeEnd.wall', when: [34, 40, -3, 7, 2], spots: [[38.6, -1.6, 2.6, 'e', .5], [37.6, 1.4, 0, 'g', .3]] },
      { id: 'vly-rouka', move: 'bridgeBack.wall', when: [30, 40, 5, 12, 6.8], spots: [[37.9, 11.6, 7.4, 'w', .3], [38.2, 13.2, 7.4, 'w', .6]] },
    ]),
    { id: 'kick-dai2', move: 'window.leap', when: [-21, -16, 10, 14, 3.8], spots: [[-20, 11.4, 4.2, 's', .2], [-22.4, 13.3, 4.2, 's', .5]] },
  ] : [
    { id: 'kick-dan', move: 'cliff.wall', when: [84, 94, 40, 54, 4], spots: [[87.6, 47.3, 4.6, 's', 0], [90.6, 51.3, 6.9, 's', .2], [84.6, 47.3, 4.6, 's', .3]] },
    { id: 'kick-soubou', move: 'cliff.leap', when: [83, 90, 31, 41, 4.6], spots: [[88.1, 37.8, 4.6, 'e', .1], [88.1, 28.6, 4.6, 'e', 1.4], [84.4, 33.0, 6.1, 's', .4]] },
  ];
  // 南回り（south-line.js、既定、?south=0 で前）：通り過ぎた屋根の縁から上がってくる
  const SOUTH = Object.freeze([
    { id: 'minami-dai', move: 'south.bou1', when: [-18, -7, -18, -14, 3.8], spots: [[-15.6, -14.8, 4.2, 'e', .5], [-15.6, -16.6, 4.2, 'e', .7], [-17, -13.3, 4.2, 'n', .6]] },
    { id: 'minami-himo', move: 'south.himo', when: [-27, -15, -18, -12, 3.8], spots: [[-23.4, -13, 4.6, 'n', 0], [-23.2, -17.1, 4.6, 's', .2]] },
    { id: 'minami-ie', move: 'south.houri', when: [-56, -45, -21, -14, 2.5], spots: [[-53.9, -17.6, 4.4, 's', .9], [-57, -14.6, 4.4, 's', 1.2]] },
    { id: 'minami-tobi', move: 'south.tobikomi', when: [-68, -54, -14, -2, 4], spots: [[-69.7, -2.6, 4.4, 'w', .5], [-68.6, -4.7, 4.4, 's', .7]] },
    { id: 'minami-watari', move: 'south.suberi', when: [-62, -40, 2, 8, 9], spots: [[-30, 6.8, 11.9, 'e', .3], [-30, 3.6, 11.9, 'e', .5]] },
  ]);
  // お寺の表を抜ける道（temple-front.js、既定、?front=0 で前）：[東, 北] は x+36, 32−z
  const FRONT = !root.SKY_FRONT?.on ? [] : [
    { id: 'omote-gake', move: 'front.sugi', when: [80, 90, 45, 62, 6], spots: [[83, 51.2, 6.9, 's', .1], [87.4, 51.2, 6.9, 's', .3]] },
    { id: 'omote-yane', move: 'front.tobu', when: [80, 90, 26, 40, 5], spots: [[82.4, 33.2, 4.6, 's', 0], [88, 33.4, 4.6, 'e', .1], [80.4, 27, 4.6, 'w', .5]] },
    { id: 'omote-kyozo', move: 'front.take', when: [78, 90, 10, 24, 3], spots: [[85.4, 17.4, 3.9, 'e', .1], [83, 18.4, 3.9, 'n', .3]] },
    { id: 'omote-mon', move: 'front.nori', when: [48, 63, 10, 16, 2], spots: [[52.6, 9, 0, 'g', .1], [54.4, 15.6, 0, 'g', .3]] },
  ];
  const LIST = town ? [...TOWN, ...(root.SKY_SOUTH?.on ? SOUTH : []), ...(town.east ? EAST : []), ...KICKS] : root.SKY_ASCENT?.on ? [...STATIONS, ...ASCENT, ...(root.SKY_CROSS?.on ? CROSS : []), ...(root.SKY_HALL?.on ? HALL : []), ...(root.SKY_TAKI?.on ? TAKI : []), ...FRONT, ...KICKS] : [...STATIONS, ...KICKS];
  const OUT = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] };
  let O = null, T = null, life = 0, hurt = -1e9, seen = [], lastT = -1, lastBar = null, left = null, flung = -9; const stats = { came: 0, asked: 0, lunges: 0, hops: 0, log: [] }, down = new Map(), hopped = new WeakMap(), leapt = new WeakMap();
  const W = (e, n) => [e - O.e, O.n - n];
  function reset() { seen = LIST.map(() => -1e9); lastBar = null; left = null; flung = -9; life = 0; hurt = -1e9; down.clear(); stats.came = stats.asked = stats.lunges = stats.hops = 0; stats.log.length = 0; }
  function bring(g, S) {
    const n = RULE.most[root.skyChallenge.id] ?? 3; let came = 0;
    const fresh = new Set(); for (const [e, no, h, dir, wait] of S.spots.slice(0, n)) {
      const [x, z] = W(e, no), had = new Set(g.zombies); stats.asked++;
      const spot = [{ n: { x, y: h, z } }]; let ok = root.skyCampRush?.dropAt?.(g, spot);
      // 上限いっぱいで、道のりの遠い追手もいないとき：画面の外（人の後ろ 9 m より遠く）にいる 1 体を引き上げて、出し直す
      if (!ok) { const v = Math.hypot(g.P.vel.x, g.P.vel.z) || 1, fx = g.P.vel.x / v, fz = g.P.vel.z / v; let far = null, fd = 9;
        for (const k of g.zombies) { if (k.dead || k.remove || k.boss || k.stalker || k.act || k.fall || k.rise || k.keep > g.GAME.t && k.keep < g.GAME.t + 6 /* 決め技の相手は動かさない */ || had.has(k) && fresh.has(k)) continue; const a = k.pos.x - g.P.pos.x, b = k.pos.z - g.P.pos.z, d = Math.hypot(a, b); if (d > fd && a * fx + b * fz < 0) { fd = d; far = k; } }
        if (!far) continue; far.dead = far.remove = true; ok = root.skyCampRush.dropAt(g, spot); if (!ok) { far.dead = far.remove = false; continue; } }
      const u = g.zombies.find(k => !had.has(k) && !k.dead); if (!u) continue; u.spawnT = 0; u.pack = S.id; fresh.add(u); came++; const out = OUT[dir];
      if (!out) { u.fall = null; u.act = null; u.pos.set(x, h + .01, z); u.rise = { t: -wait, dur: .9 }; continue; }   // 'g'：平らな庭。地面から起き上がる
      const [de, dn] = out; u.fall = null; u.rise = null; u.pos.set(x + de * RULE.out, h - RULE.below, z - dn * RULE.out); u.startAct(x, h + .01, z, RULE.climb); u.act.wait = wait; u.act.emerge = true; u.yaw = Math.atan2(de, -dn);
    }
    stats.came += came; stats.log.push([+g.GAME.t.toFixed(1), S.id, came]);
  }
  // 縁から飛びつく：人が宙（飛び出し・棒）にいて、追手の行く手に床が無いとき
  function lunge(g, t) {
    const I = root.__skyInternals, c = g.P, L = RULE.lunge, air = c.state === 'swing' || !c.onGround; if (air) left = t; if (c.state === 'swing' || root.skySlopeSlide?.lip) flung = t; if (left === null || t - left > L.gone) return;
    for (const e of g.zombies) {
      // 真下・すぐ下にいる追手は、手を伸ばして跳びつく（届かない）
      if (air && e.pack && !e.dead && !e.act && !e.fall && !e.rise && !(e.stun > 0) && e.onGround && t - (hopped.get(e) ?? -9) > .9) { const x = c.pos.x - e.pos.x, z = c.pos.z - e.pos.z, h = Math.hypot(x, z), up = c.pos.y - e.pos.y; if (up > 1.9 && up < 8 && h < 5.5) { const m = Math.min(1.1, h * .5) / (h || 1), tx = e.pos.x + x * m, tz = e.pos.z + z * m, f = I.raycast(tx, e.pos.y + .5, tz, 0, -1, 0, 1); if (f && Math.abs(.5 - f.t) < .3 && I.oe(tx, e.pos.y + .5 - f.t + .05, tz, .3, 1.7)) { e.startAct(tx, e.pos.y + .5 - f.t + .01, tz, .7); e.act.kind = 'leap'; e.act.arc = Math.min(1.35, up - 1.75); hopped.set(e, t + Math.random() * .4); stats.hops++; continue; } } }
      if (!e.pack && t - flung > L.gone) continue;   // ふつうの追手は、棒・滑り板で飛んだときだけ（ふつうのすき間は、前のとおり自分で跳び渡る）
      if (e.dead || e.remove || e.act || e.fall || e.rise || e.boss || e.stalker || e.stun > 0 || !e.onGround || e.spawnT > 0 || t - (leapt.get(e) ?? -9) < L.again) continue;
      const dx = c.pos.x - e.pos.x, dz = c.pos.z - e.pos.z, d = Math.hypot(dx, dz); if (d < 2 || d > L.far || c.pos.y < e.pos.y - 3.5 || Math.hypot(e.vel.x, e.vel.z) < .5 && !e.blocked && d > 9) continue;
      const ux = dx / d, uz = dz / d, floor = (x, z, dep) => I.raycast(x, e.pos.y + .5, z, 0, -1, 0, dep + .5);
      if (floor(e.pos.x + ux * L.lip, e.pos.z + uz * L.lip, 1.6) || !I.oe(e.pos.x + ux * .8, e.pos.y + .3, e.pos.z + uz * .8, .25, 1.4)) continue;
      for (const r of L.reach) { if (r > d - 1) continue; const x = e.pos.x + ux * r, z = e.pos.z + uz * r, hit = floor(x, z, 11); if (!hit) continue; const y = e.pos.y + .5 - hit.t, dh = e.pos.y - y; if (dh < 1.5 || !I.oe(x, y + .05, z, .3, 1.7) || !I.oe(e.pos.x + ux * r * .5, e.pos.y + .2, e.pos.z + uz * r * .5, .25, 1.5)) continue;
        e.startAct(x, y + .01, z, .42 + Math.sqrt(2 * dh / (I.U.gravity || 20))); e.act.kind = 'leap'; e.act.arc = .9; e.act.fall = true; leapt.set(e, t); down.set(e, [ux, uz]); stats.lunges++; if (stats.log.length < 60) stats.log.push([+t.toFixed(1), 'lunge', +d.toFixed(1), +dh.toFixed(1)]); I.Tt?.groan?.(.8, 0, false); break; }
    }
  }
  function step() {
    if (!on) return; const g = root.__game, z = g?.GAME, c = g?.P; if (!z || z.over || g.mode !== 'play' || !root.skyChallenge?.profile?.() || root.skyGuidedMode || root.skyPracticeMode) return;
    T ||= root.SKY_TEMPLE; O ||= town ? { e: 0, n: 0 } : T?.MAP?.origin; if (!O) return; const t = z.t; if (t < lastT || !seen.length) reset(); lastT = t;
    for (const [e, k] of down) if (!e.act) { down.delete(e); if (!e.dead && !e.remove) { e.stun = Math.max(e.stun || 0, RULE.lunge.down); e.vel.x = k[0] * 2; e.vel.z = k[1] * 2; root.skyDodgeShow?.react?.(e, 'down', RULE.lunge.down, { x: k[0], z: k[1] }); } }
    if (t < (root.SKY_ASCENT?.on ? 2 : RULE.from) || root.skyZombieSearch?.suppressSpawns?.()) return;
    const bar = root.skySwing?.active?.bar?.id; if (bar) lastBar = bar; else if (c.onGround && lastBar) lastBar = null;
    const e = c.pos.x + O.e, n = O.n - c.pos.z, h = c.pos.y;
    if (c.life < life) hurt = t; life = c.life; if (t - hurt < RULE.mercy) { lunge(g, t); return; }   // 噛まれた直後の 5 秒は、新しく出さない（1 回の失敗で続けて噛まれないように）
    LIST.forEach((S, i) => { if (t - seen[i] < RULE.cool || S.leap && !root.skyTownLine?.flight || S.move && (root.skyLineMoves?.active?.id !== S.move && root.skyWallKicks?.active?.k + '.' + root.skyWallKicks?.active?.id !== S.move) || t < (S.from ?? RULE.from) || S.chain && root.skyAscent?.active?.id !== S.chain) return; const [e0, e1, n0, n1, lo] = S.when; if (S.after === 'rope') { if (root.skyRopeStations?.current?.()?.id !== 103 && root.skyAscent?.queued !== 'catch') return; } else if (S.after && (bar || lastBar !== S.after) && !c.onGround) return; if (!(S.bar && lastBar === S.bar || S.after && lastBar === S.after || S.chain || S.after === 'rope') && Math.hypot(c.vel.x, c.vel.z) < 4) return;
      if (e < e0 || e > e1 || n < n0 || n > n1 || h < lo) return; seen[i] = t; bring(g, S); });
    lunge(g, t);
  }
  // カメラ：後ろ 9 m 以内に追手がいる間は、引いて上げる。前のカメラは人の 3.3 m 後ろなので、すぐ後ろの追手はカメラの後ろになって見えなかった。絵だけ
  const CAM = Object.freeze({ near: 9, keep: .9, total: 4.9, height: 1.25, tilt: .19, side: .75, air: { total: 6.1, height: 1.5, tilt: .3 }, show: { total: 4.2, height: .7, tilt: .15 }, up: 3.2, back: 1.3, lens: 1.5 }); let k = 0, a = 0, b = 0, tight = 0, hold = 0, dirX = 0, dirZ = 0; const out = { k: 0, side: 0, total: CAM.total, height: 0, tilt: 0 }, hidden = [];
  function camera(dt) {
    const g = root.__game, c = g?.P; if (!on || !c || g.mode !== 'play') { k = 0; return null; } const v = Math.hypot(c.vel.x, c.vel.z), s = Math.min(.05, Math.max(0, dt || 0));
    if (v > 1.5) { dirX = c.vel.x / v; dirZ = c.vel.z / v; } let n = 0;
    for (const e of g.zombies) { if (e.dead || e.remove || !e.pack) continue; const x = e.pos.x - c.pos.x, z = e.pos.z - c.pos.z, d = Math.hypot(x, z); if (d < CAM.near && Math.abs(e.pos.y - c.pos.y) < 7.5 && x * dirX + z * dirZ < 1.5) n++; }
    hold = n ? CAM.keep : Math.max(0, hold - s); const to = hold > 0 ? 1 : 0; k += (to - k) * (1 - Math.exp(-(to > k ? CAM.up : CAM.back) * s)); if (k < .003) { k = 0; return null; }
    a += ((c.onGround ? 0 : 1) - a) * (1 - Math.exp(-2.6 * s)); b += ((root.skyWallKicks?.active || town && (root.skyLineMoves?.active || root.skyTownLine?.flight || c.state === 'swing' || c.swingFlight) || root.skyAscent?.show ? 1 : 0) - b) * (1 - Math.exp(-5 * s)); tight += ((root.skyAscent?.close ? 1 : 0) - tight) * (1 - Math.exp(-5 * s)); const S = tight < .01 ? CAM.show : { total: CAM.show.total - .85 * tight, height: CAM.show.height - .15 * tight, tilt: CAM.show.tilt } /* 滝をさかのぼる道：技が小さく見えないように、もう少し寄る */, mx = (p, q, r) => { const v = p + (q - p) * a; return v + (r - v) * b; };   // 旧市街のつながる道：技の間は引きを浅くして、動きが見える大きさに
    out.k = k; out.side = CAM.side * k; out.total = mx(CAM.total, CAM.air.total, S.total); out.height = mx(CAM.height, CAM.air.height, S.height) * k; out.tilt = mx(CAM.tilt, CAM.air.tilt, S.tilt) * k; return out;
  }
  // レンズのすぐ前に来た追手は、このコマだけ描かない（画面が体で埋まらないように）
  function lens(cam) { if (!on || root.__game?.mode !== 'play') return; for (const r of hidden) r.visible = true; hidden.length = 0; for (const e of root.__game.zombies) { const r = e.m?.root; if (r?.visible && Math.hypot(e.pos.x - cam.position.x, e.pos.y + 1 - cam.position.y, e.pos.z - cam.position.z) < CAM.lens) { r.visible = false; hidden.push(r); } } }
  root.skyChasePack = { CAM, camera, lens, get k() { return k; }, RULE, STATIONS: LIST, on, step, stats };
})(typeof window !== 'undefined' ? window : globalThis);
