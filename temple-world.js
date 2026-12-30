// 暁鐘の寺（お寺マップ）— 白箱の設計データと組み立て。2026-12-01
// 設計の座標は (E 東, N 北, H 高さ)。エンジンの座標は x = E - 36、y = H、z = 32 - N（北は -Z。旧市街・渓谷と同じ）。
// ここにあるのは当たり判定の箱・はしご・綱・鉄棒・樽・台・フックの「どこに何があるか」だけ。見た目は白箱（素材ごとの単色）。
// 数字の根拠と図は docs/TEMPLE_MAP_2026-12-01.md。Node からも読める（tools/temple/*.cjs が同じデータを検証する）。
(function (root) {
  // 測定用の版（?tv=flatring,nowatari …）。部品を1つずつ外して効き目を比べる。ふだんは空。
  const TV = new Set(((typeof location !== 'undefined' && new URLSearchParams(location.search).get('tv')) || (typeof process !== 'undefined' && process.env && process.env.TEMPLE_TV) || '').split(',').filter(Boolean));
  // 12/08：寺の経路（temple-routes.js）。?templeRoutes=0（Node は TEMPLE_ROUTES=0）で前の形。
  const ROUTES = ((typeof location !== 'undefined' && new URLSearchParams(location.search).get('templeRoutes')) || (typeof process !== 'undefined' && process.env && process.env.TEMPLE_ROUTES) || '') !== '0';
  // 12/09 試作：五重塔の見た目（?pagodaLook=1。Node は TEMPLE_PAGODA_LOOK=1）。見た目だけ＝当たり・取っ手・経路の網は 1 つも変えない。既定は無し（今のまま）。
  //   胴の柱を全部の面に・腰壁を柱と長押の壁に・取っ手の桁を縁の框（朱）と柱の頭の組物に・胴の頭の帯を木の色に（登れない壁に「朱の横木」を残さない）・四層の柱を 1 間の壁に・張り出しを根太と持ち送りの舞台に。
  //   ?pagodaBand=red で胴の頭の帯だけ朱のまま（見比べ用）。docs/TEMPLE_PAGODA_LOOK_2026-12-09.md
  const LOOKQ = k => (typeof location !== 'undefined' && new URLSearchParams(location.search).get(k)) || (typeof process !== 'undefined' && process.env && process.env['TEMPLE_' + k.replace(/[A-Z]/g, c => '_' + c).toUpperCase()]) || '';
  // 12/18 フックの届く距離（本人「お寺のフック、どこからでも掴めるように。掴める範囲増やして」）：寺だけ 22 → 45 m。
  //   設定の hookRange（ranked-rules.js の固定値 22）は変えず、狙いの判定（hook-targeting.js）と逃げ道の見積もり（make-page.cjs で差し替え）だけがこの値を読む。
  //   45 m は引き寄せの打ち切り 3 秒（最大 18 m/s、弧の分も込み）で着ける上限。?templeHook=old（Node は TEMPLE_TEMPLE_HOOK=old）で前の 22 m。
  if (typeof window !== 'undefined') window.skyHookRange = LOOKQ('templeHook') === 'old' ? null : 45;
  // 12/09 塔の登り（12/11 から既定。?pagodaClimb=0 で前、Node は TEMPLE_PAGODA_CLIMB=0）：切り欠きの縁に高欄（当たり）と、人だけ縁を直につかめない範囲。
  //   取っ手と道は temple-routes.js（同じ旗）。見た目は ?pagodaLook=1 と一組（旗が立てば LOOK も立つ）。docs/PAGODA_CLIMB_2026-12-09.md
  const CLIMB = ROUTES && LOOKQ('pagodaClimb') !== '0';
  const LOOK = ROUTES ? (CLIMB ? 1 : +LOOKQ('pagodaLook') || 0) : 0, LOOK_BAND_RED = LOOKQ('pagodaBand') === 'red';
  // 12/11 登り始めの印（既定。本人「登り始めの印を既定にして」。?climbEntry=0 で外す。塔の登りのときだけ）：各層の登り始めを、物で見せる（矢印・画面の表示は足さない）。
  //   本人「階段を外して縁につかまる仕様にしたことで、初見だとどこから登ればいいかわからない」。登り始めの柱の間に、框の真下の床の敷石（見た目だけ）と、
  //   その両脇に橙の垂れ布（町の決まり：黄・橙＝目印だけ）。当たりは何も足さない。
  //   ENTRY_BAYS：[層の床の高さ, 面（box の座標）, 外向き, 柱の間の中心（面に沿う座標）]
  const ENTRY = CLIMB && LOOKQ('climbEntry') !== '0';
  const ENTRY_BAYS = ENTRY ? [[4.6, 'N', 36.5, 1, 16.8], [7.6, 'E', 11.5, -1, 32.1], [10.6, 'N', 27.5, -1, 16.3]] : [];
  // 高欄（設計の座標、OX を足す前）：[名前, e0, e1, n0, n1, 床の高さ, 架木が取っ手か]。高さ 1.1 m・厚さ 0.12 m。切れ目（登り切る口）は開ける：
  //   二層の北＝西の 0.9 m（x 27〜27.9）／三層の西＝南の高欄の西の 0.8 m（x 23.7〜24.5）／四層の南＝西の高欄の南の 0.55 m（z 5.45〜6）と入隅（親柱で切る）。
  // 12/10 夜：高欄の当たりは見た目と同じ 1.1 m（架木の上の見えない 0.4 m をやめた。審査：見えない壁＝跳び越えようとして何も無い所に当たる）。
  //   架木の上に立てないのは、エンジンの方で「高欄（type 'rail'）の上には着地しない＝横へ滑り落ちる」にした（tools/temple/make-page.cjs の差し替え）。
  //   ?railGuard=0.4 で 12/10 昼の 1.5 m（見えない上乗せ）。
  const previewKodoVent = LOOKQ('kodoVent') === '1';
  const previewPagodaVent = !previewKodoVent && LOOKQ('pagodaVent') === '1';
  const standardVents = !previewKodoVent && !previewPagodaVent && LOOKQ('templeVents') !== '0';
  const pondSkimMode = LOOKQ('pondSkim');
  const pondSkim = pondSkimMode === '1' || (standardVents && pondSkimMode !== '0');
  const kodoVent = (standardVents || previewKodoVent) && !TV.has('in8') && !TV.has('noinside') && !TV.has('nokodostairw');
  // The east dormitory is split by an alley only on the current map.
  const pagodaVent = (standardVents || previewPagodaVent) && !TV.has('wide') && !TV.has('v7') && !TV.has('noinside');
  // The lower rope and the upper bar share an alley and a landing, but have separate release windows.
  const secondFloor = pagodaVent && (standardVents || LOOKQ('ventFloor') === '2');
  const VENT_MARK = LOOKQ('ventMark') !== '0';   // 12/13 風抜きの入口の橙の枠（見た目だけ）
  const towerFloor = secondFloor ? 7.6 : 13.6;
  const towerRopeId = 102;
  const towerBar = { id: 'pagoda-east-grip', e: 74.6, n: 31.05, h: towerFloor + 1.04, dE: 1, dN: 0, width: 1.35 };
  const gripPitch = secondFloor ? -.26 : -.54;
  const gripE = 37.9, gripN = 54.05;
  // 12/13 講堂の天井裏を広げる（本人「鉄棒掴んでも、振り子運動できるスペースがなくて、やりづらい」→ 案 2。?kodoRoom=0 で前）：
  //   前は鉄棒が天井裏の床から 1.04 m（4.64 m）で、体は床の細い穴（幅 2 m）へ沈んで振れ、上の当たりの天井は 5.8 m。
  //   鉄棒を 6.15 m に上げ、振る所と飛ぶ道の天井（見えない当たり。見た目の屋根はもっと高い）を 7.1／6.75 m まで削る。
  //   体は天井裏の床の上（足が床から 0.35 m 上）で振れる。屋根の上の面（歩く所）は変えない。
  const KODO_ROOM = LOOKQ('kodoRoom') !== '0';
  const gripH = KODO_ROOM ? 6.15 : 4.64, kodoFlightCeil = KODO_ROOM ? 5.1 : 4;   // 飛ぶ線の山の高さ（足）。広げた天井の下で少し上がってから口へ下りる
  // Keep the north walkway and the crossing at E29 to the west roof notch.
  const swingGap = [29.6, gripE + 2.6, 53.6, 55.68];
  const ventGaps = [swingGap, [25.5, 28.2, 53.6, 55.68]];
  const gripId = 'kodo-timber-grip';
  const RAIL_GUARD = +LOOKQ('railGuard') || 0;
  // 12/10 夜 2（審査 2 回め）：切れ目は体の幅（0.54 m）より狭く（0.25〜0.35 m）。親柱で区切った所＝出口の印で、下からも上からも通れない（見えない決まりをやめた）。
  //   架木は 3 辺とも取っ手（朱）。二層の北＝西の 0.35 m（x 27〜27.35）／三層の西＝南の高欄の西の 0.35 m（x 23.7〜24.05）／四層の南＝入隅（x 27〜27.35・z 4.5〜4.75）と西の高欄の南の 0.35 m（z 5.65〜6）。
  // 12/10：区域ごとの景観。12/11 から**既定**（本人「既定にしてよ」。実機の見え方・重さは未確認のまま）。?districts=0（Node は TEMPLE_DISTRICTS=0）で前の見た目。
  //   見た目だけ＝当たり・経路の網は 1 つも変えない。docs/TEMPLE_DISTRICTS_2026-12-10.md
  //   中央＝金色の伽藍（鮮やかな朱・金・蝋燭）／西と北西＝竹林の荒れ寺（色あせ・苔・竹）／南東＝枯山水の庭（白砂の砂紋）／北東＝裏山の墓地（墓石・苔・深い杉）／雲の池は前のまま。
  //   四角は設計の座標 [e0, e1, n0, n1]。temple-dress.js（面の塗り）とこのファイル（崖の上の木立・小物）が同じ表を読む。
  const DIST = LOOKQ('districts') !== '0' && !TV.has('plainlook'); // 12/11：既定にした（本人「既定にしてよ」）。?districts=0（Node は TEMPLE_DISTRICTS=0）で前の見た目
  // 12/10 夜 2（本人「グラデーション的に移り変わりが自然に楽しめたら」）：区域の境を線で切り替えず、10〜12 m の帯で混ぜる（塗りは temple-dress.js、木と小物はここ）。?districtFade=0 で前（線で切り替え）。
  const DFADE = DIST && LOOKQ('districtFade') !== '0';
  const DMORE = DIST && LOOKQ('districtMore') !== '0'; // 12/11：大きい蝋燭・五重塔の風鐸と鮮やかな朱・崖沿いの墓（?districtMore=0 で前）
  const DISTRICTS = DIST ? { aged: [[-30, -7, -5, 70], [-30, 15, 38.6, 70]], vivid: [[16, 56, 13, 60], [29, 43, 2, 14], ...(DMORE ? [[59, 73, 25, 39]] : [])], garden: [[51, 79.6, 4.4, 23.5]], grave: [[56, 96, 39.6, 70]],
    // 枯山水の苔の島 [e, n, 半径, 南北の縮み]。1 つめは御神木の根もと。
    islands: [[72, 9.6, 2.3, 1], [59.5, 15.5, 1.9, 0.72], [66.5, 19.2, 1.2, 1], [55.2, 8.2, 1.3, 0.8]],
    // 塗りの境の帯 [e0, e1, n0, n1, f]：辺を中心に ±f m で 0 → 1（幅 2f）。区域の中（上の箱）では今までどおり濃く、帯は区域の外へ伸ばす（区域を狭めない）。寺の外へ出る辺は遠くへ。
    //   西の帯 → 池（E -7 で濃い・E 3 で 0）／北西の僧房 → 回廊の西の外面（E 16 で 0）・池の北岸／中央 → 回廊が帯（内面 E 21 で濃い・外面の 5 m 先で 0）／墓 → 東回廊の外面（E 56 で 0）・五重塔の北（N 33 で 0）。
    fade: DFADE ? { aged: [[-80, -2, -40, 110, 5], [-80, 12, 34.6, 110, 4]], vivid: [[16, 56, 13, 66, 5], [24, 48, -40, 14, 5], ...(DMORE ? [[59, 73, 25, 39, 2]] : [])], grave: [[60, 140, 37, 110, 4]] } : null } : null;
  const CLIMB_RAILS = CLIMB ? [
    ['1-front', 13.35, 19, 36.38, 36.5, 7.6, 1], ['1-west', 12.87, 12.99, 36.5, 38, 7.6, 1], ['1-east', 19.01, 19.13, 36.5, 38, 7.6, 1],
    ['2-front', 11.5, 11.62, 29, 35, 10.6, 1], ['2-north', 9.7, 11.5, 35.01, 35.11, 10.6, 1], ['2-south', 10.05, 11.5, 28.89, 28.99, 10.6, 1],
    ['3-front', 13.35, 19, 27.5, 27.62, 13.6, 1], ['3-west', 12.87, 12.99, 26.35, 27.25, 13.6, 1], ['3-east', 19.01, 19.13, 26, 27.5, 13.6, 1],
  ].map(([id, e0, e1, n0, n1, h, hold]) => ({ id: 'pagoda-rail-' + id, e0, e1, n0, n1, h0: h, h1: h + 1.1, hold: !!hold })) : [];
  // 縁の框の取っ手（朱）：[e0, e1, n0, n1, 高さ, 外向き]（設計の座標、OX を足す前。外向きは 'E+'・'E-'・'N+'・'N-'）。temple-routes.js の pg*-rim*（3 辺とも）と同じ。
  //   12/10 夜 2：切り欠きに面する 3 辺の全部（前は奥の中ほどの 1 間だけ＝ほかで跳んでも何も起きなかった）。
  const CLIMB_RIMS = CLIMB ? [
    [13, 19, 36.4, 36.6, 7.6, 'N+'], [12.9, 13.1, 36.5, 38, 7.6, 'E+'], [18.9, 19.1, 36.5, 38, 7.6, 'E-'],
    [11.4, 11.6, 29, 35, 10.6, 'E-'], [9.7, 11.5, 34.9, 35.1, 10.6, 'N-'], [9.7, 11.5, 28.9, 29.1, 10.6, 'N+'],
    [13, 19, 27.4, 27.6, 13.6, 'N-'], [12.9, 13.1, 26, 27.5, 13.6, 'E+'], [18.9, 19.1, 26, 27.5, 13.6, 'E-'],
  ] : [];
  // 12/25 遣水（やりみず）（本人「お寺マップとかってさ、全然決め技決める区間なくない？」「緩すぎる気はする」。docs/TEMPLE_STREAMS_2026-12-25.md。?tv=nostreams で前）：
  //   地面の道（南の参道 約 110 m・東の路地 約 40 m・中庭）に縁が 1 つも無く、地面を走る間は跳ぶ所が無かった。物は足さず、地面を切って雲の池の水を境内に巡らせる。
  //   [名前, e0, e1, n0, n1]。幅 3.0 m＝走るだけで跳べて、縁で押すと②の飛び込み前転。追手も跳ぶ（縁は整数から 0.3 m ずらす＝経路の点どうしが 4 m）。底は池と同じ -1.8 m（人も追手もよじ登って出られる）。
  //   間隔は 9〜13 m：決め技の後の速さ（1.2 秒 ≒ 9 m）が切れるころに次の縁が来る。門口・石段・樽（3.5 m）・灯籠の前には置かない。
  //   東の庭だけ幅 6.4 m：まんなかに飛び石（1.2 m 角。③のピタッと止まる技）。
  // 12/27 メリハリ（本人「今のお寺ってメリハリがないよね。どこでも足場になってたりして。見直して欲しい」。docs/TEMPLE_ACCENT_2026-12-27.md。?tv=noaccent で前）：
  //   足場を「見せ場の道」に絞り、使われていない足場（外周の塀・僧房と経蔵の院の塀・東の塀・並んで走る池の塀）をやめて、開けた庭にする。高い所と低い所をはっきり分ける。
  const ACCENT = !TV.has('noaccent') && !TV.has('wide') && !TV.has('nogim') && !TV.has('nofling') && !TV.has('nolong') && !TV.has('plainlook') && !TV.has('v7');
  const STREAMS0 = TV.has('nostreams') || TV.has('wide') ? [] : [
    ['south-1', -15.7, -12.7, 4.4, 13], ['south-2', -4.7, -1.7, 4.4, 10], ['south-3', 9.3, 12.3, 4.4, 10], ['south-4', 20.3, 23.3, 4.4, 15],
    ['south-5', 45.3, 48.3, 8.6, 15], ['south-5b', 45.3, 48.3, 4.4, 6.6], ['garden', 61.3, 67.7, 4.4, 23.6], ['south-7', 74.3, 77.3, 4.4, 19.4],
    ['east-1', 88.4, 91.6, 17.3, 20.3], ['east-2', 88.4, 91.6, 26.3, 29.3], ['east-3', 88.4, 91.6, 37.3, 40.3],
    ['west-1', -21.6, -19, 12.3, 15.3], ['west-2', -21.6, -8.6, 31.3, 34.3],
    ['monk-1', 2, 4.6, 44.3, 47.3], ['monk-2', 2, 4.6, 53.3, 56.3], ['north-1', 17.3, 20.3, 49, 59.6], ['north-2', 52.3, 55.3, 49, 59.6],
    ['court-w', 20, 25, 26.3, 29.3], ['court-e', 47, 52, 26.3, 29.3], ['court-n', 38.3, 41.3, 40, 45], ['court-s', 42.3, 45.3, 19, 24],
  ];
  //   メリハリ：塀が無くなった分、流れを崖の壁ぎわまで延ばす（脇を歩いて通り抜けられないように）。塀で囲んだ庭の中にも 1 本ずつ通す。
  const STREAM_FIX = { 'south-1': null, 'monk-2': null, 'west-1': [-23.1, -8.6, 9.3, 12.3], 'west-2': [-23.1, -6, 31.3, 34.3], 'monk-1': [2, 16, 44.3, 47.3], 'east-1': [85.7, 93.1, 16.3, 19.3], garden: [61.3, 67.7, 2.9, 25.5], ...(TV.has('noisles') ? {} : { 'south-5': [45.3, 48.3, 8.6, 19] }) };
  const STREAMS = !ACCENT ? STREAMS0 : STREAMS0.flatMap(q => { const [id, e0, e1, n0, n1] = q, fix = STREAM_FIX[id]; if (fix === null) return []; if (fix) return [[id, ...fix]];
    return [[id, e0, /^east/.test(id) ? 93.1 : e1, n0 === 4.4 ? 2.9 : n0, n1 === 59.6 ? 61.1 : n1]]; });
  const STREAM_STONES = STREAMS.length ? [[64, 6], [65, 9], [64, 12], [65, 15], [64, 18], [65, 21]] : [];   // 飛び石 [E, N]（1.2 m 角・地面と同じ高さ）
  // 12/26 その 2（本人「滑った勢いで何かに繋げたい」。?tv=nofling で前）：滑る坂は先を切って「滝口」にし、滑り切った所で自分から飛び出す（up＝上への速さ。slope-slide.js の lip）。
  //   飛んだ先の鳥居の棒をつかみ、振った勢いで次の床へ。走って跳んでは届かない。④ 五重塔の三層 → 滑り板 ITA → 鳥居 ITATORII → 裏山の三段目（滑滝の上）→ ③ 滑滝 TAKI → 鳥居 TAKITORII → 講堂の大屋根。
  const FLING = !TV.has('nogim') && !TV.has('nofling');
  const TAKI = FLING ? { e0: 64, e1: 76, n0: 54.9, n1: 57.0, h0: 4.0, h1: 6.9, up: 7.2 } : { e0: 58, e1: 76, n0: 54.9, n1: 57.0, h0: 0.15, h1: 6.9 };
  const YAMA = { e: 84.2, n: 44.4, h: 8.4, w: 3.6, half: 2.45, dE: 0, dN: 1, foot: [2.25, 2.25] };
  // 12/27（本人「より長く技がカッコよく繋がる感じに」。?tv=nolong で前）：講堂の屋根から西の端まで延ばす。
  //   講堂の屋根 → 棟の越屋根を飛び込んで越える → 瓦の滑り板 KAWARA → 幡竿 HATA で大車輪（bar.giant：棒を 1 回転してから放つ。parkour-swing.js）→ 西僧房（二）の屋根 → 滑り板 SOBO → 院の門・小堂 → ② 渡り廊下。
  const LONG = FLING && !TV.has('nolong');
  const TAKITORII = { e: 55.6, n: 56, h: 6.5, w: 3.0, half: 2.15, dE: -1, dN: 0, foot: [0, 0], ...(LONG ? { dE: -0.9864, dN: -0.1644, bar: { fly: 'cork' } } : {}) };
  const KAWARA = { e: 29.0, n: 52.5, h: 8.88, len: 5.0, grade: 0.5, w: 2.0, up: 6.5, dE: -1, dN: 0, look: 'surf' };
  const HATA = { e: 16, n: 53, h: 8.0, w: 3.0, half: 1.9, dE: -0.9962, dN: 0.0872, foot: [0, 0], bar: { giant: { top: 4.2, out: 12, up: 9.05 } } };
  const SOBO = { e: -2.4, n: 55.6, h: 5.98, len: 3.9, grade: 0.4, w: 2.0, up: 5.2, dE: -0.86, dN: -0.5103, look: 'low', to: 'land' };
  const KOSHI = { e0: 33.2, e1: 34.4, n0: 51.5, n1: 53.5, h: 9.6 };
  // 12/27 その 2（本人「3番4番やって欲しい」。?tv=nosouth で前）：池の門の先を、池 → 弁天堂 → 南の回廊 → 中門 → 山門の楼（開始の場所）までつなぐ。
  //   池の鳥居は、弁天堂のフックの引かれる道を柱でふさがない所に置く（12/27 その 4：塀をやめた今のお寺では N 12.0。12.4〜12.9 だと、西から引いた綱が短く終わった。bench/hook-show-browser.cjs）。
  const SOUTH = LONG && !TV.has('nosouth');
  const IKETORII = { e: -4.9, n: 11.9, h: 5.8, w: 3.4, half: 2.0, dE: 1, dN: 0, foot: [-1.8, -1.8], bar: { fly: 'layout' } };
  const TSURI = { e: 7.6, n: 13.3, h: 4.56, len: 3.6, grade: 0.4, w: 2.0, up: 9, dE: 0.9, dN: 0.4359, look: 'surf', to: 'land' };
  const CHUMON = { e: 36, n: 17.0, h: 6.46, len: 2.7, grade: 0.42, w: 2.4, up: 8, dE: 0, dN: -1, look: 'low' };
  const SANDO = { e: 36, n: 10.7, h: 8.8, w: 3.4, half: 2.3, dE: 0, dN: -1, foot: [0, 0], bar: { giant: { top: 4.2, out: 3.6, up: 10 } } };
  const ITA = { e: 71.3, n: 37.7, h: 10.6, len: 6, grade: 0.36, w: 2.3, up: 2.6, dE: 0.4229, dN: 0.9062 };
  const ITATORII = { e: 75.87, n: 47.48, h: 8.0, w: 3.4, half: 2.6, dE: ITA.dE, dN: ITA.dN, foot: [3.1, 2.25] };   // foot＝左右の柱の足元（左は裏山の石段の西の端、右は一段目）
  const ROUKA = { e: -14.6, h: 5.8, w: 2.6, half: 1.8, bars: [36.4, 30.2], up: 0.6, posts: [38.2, 36.4, 35.2, 30.2] };   // 2 本めは up だけ高い（同じ高さだと 8 回中 3 回は飛び越える）。 柱は遣水（N 31.3〜34.3）と池の門の屋根（N 29.4 まで）を避けて置く
  // 12/27 その 2（本人「お寺は何を変えたかわかりづらい」→ 案 A「回廊の屋根を大きく切り、数か所だけ残して、間を鉄棒・綱・滑り板でつなぐ」。docs/TEMPLE_ISLES_2026-12-27.md。?tv=noisles で前）：
  //   ぐるりと一周できた回廊（4.6 m・約 390 ㎡）を、鐘楼の側・五重塔の側・中門・講堂の前の 4 つの島だけにする。切った所は壁ごと無くして、中庭が南へ開く。
  const ISLES = ACCENT && !TV.has('noisles');
  // 切る範囲 [e0, e1, n0, n1]。縁は整数から 0.3 m ずらす。残した 3.4 m の壁の切れ端（RUIN_STUB）は、追手だけがよじ登れる入口（人は 3.25 m まで）。
  const RUIN = !ISLES ? [] : [[23.7, 31, 15, 19], [41, 56, 15, 24.3], [52, 56, 42.3, 45], [16, 24, 41, 49]];
  const RUIN_ROOF = [[52, 56, 40.3, 45], [16, 20, 37, 41], [21.7, 23.7, 15, 19]];                                              // 屋根だけ切って、壁の切れ端を残す
  const RUIN_STUB = [[21.7, 23.7, 15, 19], [52, 56, 24.3, 26.4], [52, 56, 40.3, 42.3], [16, 20, 37, 41]];
  // 焼け残った梁の棒 1 本。隙間（21.7〜31）のまんなかに置いて、どちら向きにも渡る：中門 → 西の島／西の島 → 中門（南の道：弁天堂 → 滑り板 → ここ → 中門 → 山門の楼）。
  //   棒 2 本だと、離した勢いで 14 m 飛んで南西の角を越え、池へ落ちた（16 回中 13 回）。posts＝[東経, 南の柱の折れた高さ, 北の柱の折れた高さ]（0＝折れていない）
  const YAKE = { n: 17, w: 2.8, half: 1.8, h: 7.0, calm: [7.5, 6.5], bars: [26.3], posts: [[28.7, 2.6, 1.4], [26.3, 0, 0], [24.7, 1.5, 2.1]] };
  const SUMI = { e: 23.6, n: 48.2, h: 6.24, len: 5.2, grade: 0.36, w: 2.0, up: 6.4, dE: -0.371, dN: -0.9286, look: 'low', to: 'land' };   // 講堂の南西の角 → 西の島
  // 12/29 角（本人「お寺も同様に」。旧市街の docs/CORNER_PASS_2026-12-29.md と同じ決まり。docs/TEMPLE_CORNERS_2026-12-29.md。?tv=nocorner で前）：
  //   走っていて物と物の間の内側の角で止まる所を、足元の配置だけで減らす。屋根・塔の上・綱・鉄棒・飛ぶ線は変えない。
  const CORNER = ISLES && FLING && !TV.has('nocorner') && !TV.has('notaki') && !TV.has('norouka');
  if (CORNER) { STREAM_FIX['south-5'][2] = 9.2; const q = STREAMS.find(q => q[0] === 'south-5'); if (q) q[3] = 9.2; ROUKA.posts[0] = 38.95; }   // 山門の東の石段を門の北の面までそろえる分・渡り廊下の端の柱は下屋の壁に付ける
  const CAVE = { e0: 70.4, e1: 73.4, h: 2.4 };   // 滑滝の下の岩の抜け道（裏山の石段の脇）
  const inStream = (e, n, m = 0) => STREAMS.some(([, a, b, c, d]) => e > a - m && e < b + m && n > c - m && n < d + m);
  if (ACCENT && DISTRICTS) DISTRICTS.garden = [[51, 79.6, 2.9, 25.5]];   // 白砂も崖ぎわの塀まで
  if (STREAMS.length && DISTRICTS) DISTRICTS.islands[2] = [70.4, 18.6, 1.2, 1];   // 苔の島 1 つを流れの外へ
  // 決め技④（前宙で降りる）の落差の上限：ふだん 3.3 m。寺は塀が 3.5 m・屋根が 4.6 m で、どこから飛び降りても出なかった（12/25）。寺だけ 4.7 m。行ける所は増えない（ふつうに跳んで降りられる所だけ）。?tv=drop33 で前。
  if (typeof window !== 'undefined' && !TV.has('drop33')) window.skyGapDrop = 4.7;
  const R = TV.has('eave44') ? 4.4 : 4.6;      // 回廊屋根・塔の初層・鐘楼・鼓楼・弁天堂（撃ち落とし即死 4.5 m 以上／人が下から登れない 3.2 m 超）
  const NOTCH = 3.4;  // 回廊屋根の切り欠きの底（人は庭から登れない 3.3 m 以上／追手は登れる 3.6 m 以下）
  const HALL = 8.0;   // 拝殿・本殿の屋根
  const STEP = 6.2;   // 石の間の屋根・本殿の裏の段（1.6 m と 1.8 m の2回のよじ登りで 4.6 → 8.0）
  const W_E = -24, E_E = 94; const RISE = 1.5; const LOWROOF = TV.has('lowroof'), CHUMON_RISE = LOWROOF ? 1.5 : 1.75, KONDO_RISE = LOWROOF ? 1.8 : 2.8, KODO_RISE = LOWROOF ? 1.5 : 2.6; // v10：中門・金堂・講堂の棟を上げて勾配を付けた（?tv=lowroof で v9 の高さ） // v2：東西の端（西の僧坊町・東の裏山を足して 118 m）
  const DRUM = 3.5;   // 鼓楼の上（人は庭から登れない 3.3 m 以上／追手は経路の網で登れる 3.6 m 以下。4.6 m だと追手が来られず安全な島になった）
  const BENTEN = 3.5; // 弁天堂：鼓楼と同じ「人は下から登れない（3.2 m 超）・追手は登れる（3.6 m 以下）」高さ。4.6 m だと通常の出現が届かない島になった（実測）
  const WALL = 8.6;   // 外周の塀の上（回廊屋根の棟 5.0 m から 3.6 m。v2 は 8.0。跳んでも縁に手が届かない高さ＝外へ落ちない）
  const POND = -1.8;  // 雲の池の底（落下判定の「穴」-2 m より浅い。縁はどこでもよじ登れる）
  const DEEP = -2.6;  // 箱の底

  function design() {
    let OX = 0; // 部品のかたまり（五重塔・池まわり）を、測った形のまま東西へずらすための足し算
    let pagodaInfo = null; const pagodaCuts = [], solids = [], ladders = [], zips = [], bars = [], barrels = [], pads = [], ropes = [], hooks = [], starts = [], labels = [], torii = [];
    // kind: 素材（見た目と図の色分け）。type: エンジンの種別（slab/beam = 上に立てて経路の点ができる、mono = 壁・柱で上に点を作らない）。
    const box = (id, e0, e1, n0, n1, h0, h1, kind, type = 'slab', extra = {}) => {
      e0 += OX; e1 += OX;
      const b = { id, e0: Math.min(e0, e1), e1: Math.max(e0, e1), n0: Math.min(n0, n1), n1: Math.max(n0, n1), h0, h1, kind, type, ...extra };
      solids.push(b); return b;
    };
    // 階段：dir の向きへ上がる。run の長さで rise を上がる（1段 0.3 m 以下。自動で上がれる段差は 0.42 m まで）。
    const stairs = (id, axis, from, to, lo, hi, h0, h1, base, kind = 'stone', extra = {}, maxRise = 0.29) => {
      // 段の境目が 1 m の格子（経路の点の位置）に重なると、その点が作られない。重なる段数は1段ずらす。
      let steps = Math.max(1, Math.ceil(Math.abs(h1 - h0) / maxRise - 1e-9));
      const onGrid = n => { for (let i = 1; i < n; i++) { const v = from + (to - from) * i / n; if (Math.abs(v - Math.round(v)) < 0.055) return true; } return false; };
      for (let extra = 0; extra < (maxRise < 0.29 ? 40 : 8) && onGrid(steps); extra++) steps++;
      const d = (to - from) / steps;
      for (let i = 0; i < steps; i++) {
        const a = from + d * i, b = a + d, top = h0 + (h1 - h0) * (i + 1) / steps;
        if (axis === 'E') box(`${id}-${i + 1}`, a, b, lo, hi, base, top, kind, 'beam', { stair: id, ...extra });
        else box(`${id}-${i + 1}`, lo, hi, a, b, base, top, kind, 'beam', { stair: id, ...extra });
      }
    };

    const flat = (id, e0, e1, n0, n1, h, kind, part, extra = {}) => box(id, e0, e1, n0, n1, DEEP, h, kind, 'slab', { part, ...extra });
    // v3：切妻屋根（滑らない）。軒の帯（幅 1.0〜1.3 m・もとの屋根の高さのまま）→ 瓦の段（1段 0.15 m 前後・歩いて上がれる）→ 棟（幅 1.2 m の平らな帯）。
    // 軒の高さを変えないので、屋根どうしの跳び移り（v2 で確かめた距離）はそのまま使える。棟は軒より rise だけ高い「上の道」になる。
    // axis = 棟の向き（'N' = 南北に走る棟）。end0／end1 = 妻側にも軒の帯を残す幅（石段が着く側など）。
    const gables = [];
    const nudge = v => (Math.abs(v - Math.round(v)) < 0.06 ? 0.3 : 0);
    const gable = (id, e0, e1, n0, n1, eave, rise, part, axis = 'N', o = {}) => {
      if (TV.has('flatall') || (TV.has('flatring') && rise < 0.5)) return;
      const band = o.band ?? 1.0, end0 = o.end0 || 0, end1 = o.end1 || 0, top = eave + rise, rw = o.rw ?? 0.6; // rw = 棟の幅の半分。0.35 にするのは棟のまんなかが 1 m の格子に乗る建物だけ（追手の点のまわり 0.3 m が平らでないといけない）
      const [a0, a1, l0, l1] = axis === 'N' ? [e0, e1, n0 + end0, n1 - end1] : [n0, n1, e0 + end0, e1 - end1]; // a = 棟に直角、l = 棟に沿う
      const c = o.c ?? (a0 + a1) / 2, b0 = band + nudge(a0 + band), b1 = band + nudge(a1 - band), ax = axis === 'N' ? 'E' : 'N';
      stairs(id + '-ra', ax, a0 + b0, c - rw, l0, l1, eave, top, eave - 0.3, 'roof', { gable: id, part: part + 'の瓦の段' }, 0.16);
      stairs(id + '-rb', ax, a1 - b1, c + rw, l0, l1, eave, top, eave - 0.3, 'roof', { gable: id, part: part + 'の瓦の段' }, 0.16);
      if (axis === 'N') box(id + '-ridge', c - rw, c + rw, l0, l1, eave - 0.3, top, 'roof', 'slab', { part: part + 'の棟', gable: id });
      else box(id + '-ridge', l0, l1, c - rw, c + rw, eave - 0.3, top, 'roof', 'slab', { part: part + 'の棟', gable: id });
      gables.push({ id, part, axis, e0: e0 + OX, e1: e1 + OX, n0, n1, eave, top, band0: b0, band1: b1, c: axis === 'N' ? c + OX : c, end0, end1, rw, out: o.out || 0 });
    };

    // ══ v5：四天王寺式の伽藍配置（山門 → 中門 → 金堂 → 講堂が南北の軸に一直線。回廊が金堂を囲む）══════════════
    // 軸は東経 36。回廊の東に五重塔、西に鐘楼と雲の池。北西に西僧房、東に東僧房、北東の角に裏山と奥の院。
    // 外周は「走れる築地塀」（3.5 m・笠の幅 2 m）が一周し、その外に当たりだけの高い崖（木立と雲海の見た目）。
    const tsuiji = (id, e0, e1, n0, n1, part, top = DRUM) => { const ns = e1 - e0 < n1 - n0; box(id, e0, e1, n0, n1, DEEP, top - 0.25, 'wall', 'mono', { part });
      box(id + '-cap', e0 - (ns ? 0.1 : 0), e1 + (ns ? 0.1 : 0), n0 - (ns ? 0 : 0.1), n1 + (ns ? 0 : 0.1), top - 0.25, top, 'roof', 'slab', { part: part + 'の笠', tsuiji: id }); };
    // v6：石柱の跳び継ぎ（境内鬼ごっこの資料：歩いて上がれる石段はゾンビの上り口になる → 石柱に）。頭 1.2 m 角、1.1 m ずつ高くなる。?tv=stairs で v5 の石段に戻せる。
    const pillars = (id, list, part) => list.forEach(([e, n, top], i) => box(`${id}-${i + 1}`, e - 0.6, e + 0.6, n - 0.6, n + 0.6, DEEP, top, 'stone', 'slab', { part }));
    const STAIRS = TV.has('stairs');
    const WIDE = TV.has('wide'); // 12/05 v7：足場を絞る前の形（下の「足場を絞る」の節）
    // ── 地面（池の所だけ -1.8 m）─────────────────────────────
    box('base', W_E, E_E, 2, 62, DEEP, POND, 'pond', 'slab', { part: '地面' });
    for (const [k, e0, e1, n0, n1] of [['w', W_E, -6, 2, 62], ['s', -6, 16, 2, 10], ['n', -6, 16, 34, 62], ['e', 16, E_E, 2, 62]]) box('ground-' + k, e0, e1, n0, n1, POND, 0, 'ground', 'slab', { part: '地面' });

    // ── 外の崖（当たりだけ。上には立てない・越えられない）と、外周の築地塀（走れる）────────────
    // v19c：崖の上に見えない壁（40 m まで）。崖は幅 0.6 m の壁で、上に立つと追手の点が無いので来られない。山門の楼（2 m 差）・山頂（2.1 m 差）・鳥居の 5 組目（3.2 m 差）からよじ登れて、
    //   12/4 の実機プレイで南の崖の上が無敵になった。見えない壁は崖と同じ広さなので、崖の面が 40 m まで続き、縁をつかめない。?tv=lowcliff で無し。
    const cliff = (id, e0, e1, n0, n1, top) => { const b = box(id, e0, e1, n0, n1, DEEP, top, TV.has('plainlook') ? 'wall' : 'rock', 'mono', { part: '外の崖（木立）' }); if (!TV.has('lowcliff')) box(id + '-sky', e0, e1, n0, n1, top, 40, 'void', 'mono', { part: '崖の上の見えない壁', hidden: true }); return b; }; // v16：白壁の色 → 岩の色（上に木立を描く）
    cliff('cliff-s', W_E, E_E, 2, 2.6, 10); cliff('cliff-s-gate', 28, 44, 2, 2.6, 12.4);
    cliff('cliff-n', W_E, 20, 61.4, 62, 10); cliff('cliff-n-hall', 20, 52, 61.4, 62, 11.6); cliff('cliff-n-e', 52, 74, 61.4, 62, 10); cliff('cliff-n-hill', 74, E_E, 61.4, 62, 18);
    cliff('cliff-w', W_E, W_E + 0.6, 2, 62, 10); cliff('cliff-e', E_E - 0.6, E_E, 2, 42, 10); cliff('cliff-e-hill', E_E - 0.6, E_E, 42, 62, 18);
    tsuiji('outer-s-w', W_E + 0.6, 30, 2.6, 4.4, '外周の築地塀'); tsuiji('outer-s-e', 42, E_E - 0.6, 2.6, 4.4, '外周の築地塀');
    tsuiji('outer-w', W_E + 0.6, W_E + 2.4, 4.4, 59.6, '外周の築地塀'); tsuiji('outer-n', W_E + 0.6, 76, 59.6, 61.4, '外周の築地塀');
    tsuiji('outer-e', E_E - 2.4, E_E - 0.6, 4.4, 43, '外周の築地塀');

    // ── 山門（軸の南の端。屋根 4.6 m、上に楼 7.0 m・棟 8.2 m）─────────────────
    box('gate', 30, 42, 2.6, TV.has('gatestrip') ? 9 : 9.2, DEEP, R, 'wall', 'slab', { part: '山門' }); // v19e：北の縁 9 → 9.2 m。楼の北に幅 0.8 m の帯があり、1 m の格子の点（N 9 は縁ちょうど）が作れず、止まって撃つと 2 分もった（3 回中 1 回・nonav-scan.cjs で発見）。帯を 1.0 m にして N 9 に点を作る。8.2 に削ると参道の灯籠へ跳ぶ所が無くなった
    const GU = TV.has('smallhalls') ? 7.0 : 8.0, GR = TV.has('smallhalls') ? 1.2 : 1.6; // v16：楼を 1 m 高く・勾配を急に（棟 8.2 → 9.6 m）。追手は山門の屋根（4.6）から 3.4 m よじ登れる（上限 3.6）
    if (TV.has('gatebox')) box('gate-upper', 32, 40, 3.4, 8.2, R, GU, 'wall', 'slab', { part: '山門の楼' });
    else { box('gate-upper-s', 32, 40, 3.4, 5, R, GU, 'wall', 'slab', { part: '山門の楼' }); box('gate-upper-n', 32, 40, 6.6, 8.2, R, GU, 'wall', 'slab', { part: '山門の楼' }); box('gate-upper-top', 32, 40, 5, 6.6, GU - 0.2, GU, 'wall', 'slab', { part: '山門の楼（通り抜けの上）' }); } gable('gate-upper', 32, 40, 3.4, 8.2, GU, GR, '山門の楼', 'E', { band: 0.8, out: TV.has('smallhalls') ? 0 : 1.6 }); // v6：楼の中を東西に抜ける道（幅 1.6 m・頭上 2.2 m）
    stairs('stair-gate', 'E', 50, 42, 6.6, CORNER ? 9.2 : 8.6, 0, R, DEEP);
    box('lantern-1', 34.8, 37.2, 10.8, 13.2, DEEP, 3.6, 'stone', 'slab', { part: '参道の灯籠' });

    // ── 回廊（金堂を囲む輪。外形 東経 16〜56・北緯 15〜49。壁 3.4 m ＋ 屋根 4.6 m。切り欠きは底 3.4 m）────────
    const ringWall = (id, e0, e1, n0, n1) => box(id, e0, e1, n0, n1, DEEP, NOTCH, 'wall', 'slab', { part: '回廊' });
    ringWall('ring-s-w', 16, 34.5, 15, 19); ringWall('ring-s-e', 37.5, 56, 15, 19);                          // 34.5〜37.5 は中門の通り抜け
    ringWall('ring-n-a', 16, 20.5, 45, 49); ringWall('ring-n-b', 23.5, 48.5, 45, 49); ringWall('ring-n-c', 51.5, 56, 45, 49); // 20.5〜23.5・48.5〜51.5 は潜り門
    ringWall('ring-w-a', 16, 20, CORNER ? 23 : 19, 41); /* 角：南西の隅は潜り門（鐘楼の南の池へ） */ ringWall('ring-w-b', 16, 20, 44, 45);                               // 41〜44 は潜り門（西僧房・池の北へ）
    ringWall('ring-e-a', 52, 56, 22.5, 44); ringWall('ring-e-b', 52, 56, 47, 49); box('ring-e-c', 52, 56, 19, 19.5, DEEP, NOTCH, 'wall', 'slab', { part: '回廊' }); // 19.5〜22.5・44〜47 は潜り門（五重塔・東僧房へ）
    // 回廊の屋根は当たりを平らにする（v4 までは 0.4 m の低い切妻）。角で屋根どうしがつながる所で、棟の線から 0.9 m 外れて走ると、隣の屋根の妻の段に引っかかって止まった（平らな帯を足しても同じ）。
    // 低い切妻は追手の圧に差が出ない（v3 で実測）。見た目は絵の工程で切妻にする。?tv=ringgable で元の形を出せる。
    // v7：回廊の屋根を「切妻の輪」にする。高さは、回廊の外周（E 16〜56・N 15〜49）からの内向きの距離 t だけで決まる：
    //   軒の帯 1.35 m（4.6 m・平ら）→ 段 2 つ → 棟（幅 0.7 m・4.9 m）→ 段 2 つ → 軒の帯。角は 45°で突き合わせ（等高線が四角い輪になる）ので、
    //   角を曲がっても・切り欠きを跳んでも、同じ t の所は同じ高さ。段の境目は 1 m の格子（t = 1, 2, 3）を避けてある。?tv=flatring で平らに戻る。
    const RING = { e0: 16, e1: 56, n0: 15, n1: 49 }, RING_RISE = (() => { for (const v of TV) { const m = /^ringrise(\d\d)$/.exec(v); if (m) return +m[1] / 100; } return 0.3; })(), RING_LEVELS = [];
    // 段の切り方：追手の経路の点は 1 m の格子（t = 1, 2, 3）に乗る。追手が点から跳ぶ・点へ降りるには、体の半径 0.3 m ぶんが同じ高さで平らでないといけない
    //   （細かい段だけで作ると、隣の段に体が食い込む扱いになって跳ぶ道が全部消えた。v7 で実測：屋根から石幢へ来ない、講堂への到着が 23 秒）。
    //   なので t = 1, 2, 3 のまわり 0.7 m は 1 枚の平らな段（踏み面）にして、その間を幅 0.2〜0.3 m の低い段でつなぐ。見た目の傾いた面は、軒の内側の縁から棟の縁までをまっすぐ結ぶ。
    //   もう 1 つ：追手が跳べるのは、点どうしの高さの差が 1.0 m まで。軒に近い点（t = 1, 3）を 4.6 m から上げると、灯籠（3.6 m）との跳ぶ道が消える
    //   （t = 1 を 4.75 m にしたら、講堂への到着が最長 23 秒・金堂の下の屋根を傾けると 47 秒になった）。なので軒から 1.35 m は 4.6 m のまま平らにして、まんなかの棟だけ上げる。
    // v8：軒先から棟まで傾ける。追手が屋根と行き来する「跳ぶ点」は、屋根の一番外の 1 列（t = 1, 3）だけ。その 1 列を元の高さ 4.6 m の平らな踏み面（幅 0.7 m）で残し、
    //   その外（軒先）を EAVE_DROP だけ下げ、内（棟）を RING_RISE だけ上げる。見た目の面は軒先から棟の縁までまっすぐ。?tv=ringbump で v7 の形（軒は平ら・まんなかだけ棟）。
    const EAVE_DROP = TV.has('ringbump') ? 0 : 0.3;
    { const r = RING_RISE, d = EAVE_DROP, vis = t => { const u = Math.min(t, 4 - t); return d ? R - d + (r + d) * Math.min(1, u / 1.65) : R + r * Math.min(1, Math.max(0, (u - 1.35) / 0.3)); };
      const L = (ta, tb, h, half, kind) => RING_LEVELS.push([ta, tb, h, half, kind, vis(ta), vis(tb)]);
      if (d) { L(0, 0.45, R - d, 'lip', 'lip'); L(0.45, 0.65, R - d / 2, 'o', 'step'); L(0.65, 1.35, R, 'o', 'tread'); L(3.55, 4, R - d, 'lip', 'lip'); L(3.35, 3.55, R - d / 2, 'i', 'step'); L(2.65, 3.35, R, 'i', 'tread'); }
      else { L(0, 1.35, R, 'lip', 'lip'); L(2.65, 4, R, 'lip', 'lip'); }
      L(1.35, 1.5, R + r / 3, 'o', 'step'); L(1.5, 1.65, R + r * 2 / 3, 'o', 'step'); L(1.65, 2.35, R + r, 'o', 'ridge'); L(2.35, 2.5, R + r * 2 / 3, 'i', 'step'); L(2.5, 2.65, R + r / 3, 'i', 'step'); }
    // 枠の形の屋根：外周 O からの内向きの距離 t で高さが決まる段を、(e0〜e1, n0〜n1) の範囲だけ積む。
    // 段の下に残る「台」は mono（上に経路の点を作らない）にする。台が slab のままだと、段に 0.46 m まで埋もれた点が残り、追手がその点を目指して屋根の上で迷った（v7 で実測：石幢へ跳んで来ない・開始位置への到着が 48 秒）。
    //   そのぶん軒の帯（縁）は levels に [0, 縁の幅, 軒の高さ] として入れて、薄い slab で積む。
    const frame = (id, e0, e1, n0, n1, O, levels, gableId, part, h0 = R - 0.3, ringExtra = {}) => levels.forEach(([ta, tb, h, half, kind, v0, v1], k) => {
      const strips = [['w', O.e0 + ta, O.e0 + tb, O.n0 + ta, O.n1 - ta], ['e', O.e1 - tb, O.e1 - ta, O.n0 + ta, O.n1 - ta],
        ['s', O.e0 + tb, O.e1 - tb, O.n0 + ta, O.n0 + tb], ['n', O.e0 + tb, O.e1 - tb, O.n1 - tb, O.n1 - ta]];
      for (const [side, a0, a1, b0, b1] of strips) { const x0 = Math.max(a0, e0), x1 = Math.min(a1, e1), y0 = Math.max(b0, n0), y1 = Math.min(b1, n1); if (x1 - x0 < 0.05 || y1 - y0 < 0.05) continue;
        const ring = { side, v0, v1, ridge: kind === 'ridge', ...ringExtra }, type = kind === 'step' ? 'beam' : 'slab', pt = part + (kind === 'lip' ? 'の軒' : kind === 'ridge' ? 'の棟' : kind === 'tread' ? 'の踏み面' : 'の瓦の段');
        box(`${id}-${side}${k + 1}`, x0, x1, y0, y1, h0, h, 'roof', type, half === 'lip' ? { part: pt, gable: gableId, ring } : { part: pt, stair: `${id}-${side}-${half}`, gable: gableId, ring }); }
    });
    // v11：寄棟（四方へ下る屋根）。金堂の上と講堂。切妻だと、綱の着地台にした東の 5〜6 m が平らに残り「屋根が途中で切れて」見えた。
    //   軒の帯（幅 1.3 m・平ら・追手が跳ぶ点）は四方に残し、その内側を外周からの距離で段にして棟まで上げる。台は mono（段に埋もれた経路の点を作らない）。?tv=gableroof で v10 の切妻に戻る。
    const HIP = !TV.has('gableroof'), hips = [];
    const hip = (id, baseId, e0, e1, n0, n1, eave, rise, part, o = {}) => {
      const half = Math.min(e1 - e0, n1 - n0) / 2, rw = o.rw ?? 0.6, band = 1.3, run = half - rw - band, levels = [[0, band, eave, 'lip', 'lip', eave, eave]];
      // 段の境目が 1 m の格子（経路の点の位置）に重なると、その点が作られない。格子から 0.07 m 以内の境目は 0.07 m 離す（段の幅が少し不ぞろいになるだけ）。
      const n = Math.ceil(rise / 0.16), cut = []; for (let i = 0; i <= n; i++) { let t = band + run * i / n; const r = Math.round(t); if (i > 0 && i < n && Math.abs(t - r) < 0.07) t = r + (t < r ? -0.07 : 0.07); cut.push(t); }
      for (let i = 0; i < n; i++) levels.push([cut[i], cut[i + 1], eave + rise * (i + 1) / n, 'o', 'step', eave + rise * i / n, eave + rise * (i + 1) / n]);
      frame(id, e0, e1, n0, n1, { e0, e1, n0, n1 }, levels, id, part, eave - 0.4, { hip: true });
      box(id + '-ridge', e0 + half - rw, e1 - half + rw, n0 + half - rw, n1 - half + rw, eave - 0.4, eave + rise, 'roof', 'slab', { part: part + 'の棟', gable: id, ring: { side: 'w', v0: eave + rise, v1: eave + rise, ridge: true, hip: true } }); // 棟は 1 つの箱（まんなかの 1 m の格子に継ぎ目を作らない）
      hips.push({ id, base: baseId, part, e0: e0 + OX, e1: e1 + OX, n0, n1, eave, top: eave + rise, band, rw, half, steps: n });
    };
    const roof = (id, e0, e1, n0, n1) => {
      box(id, e0, e1, n0, n1, NOTCH, TV.has('flatring') ? R : R - EAVE_DROP, TV.has('flatring') ? 'roof' : 'wall', TV.has('flatring') || TV.has('slabbase') ? 'slab' : 'mono', { part: '回廊屋根' }); // 台は壁の色（屋根の色だと、屋根が厚さ 0.9 m の黒い板に見えた） // 軒の高さの台（v6 までの平らな屋根）。この上に軒の帯・段・棟を積む
      if (!TV.has('flatring')) frame(id, e0, e1, n0, n1, RING, RING_LEVELS, 'ring', '回廊屋根', R - EAVE_DROP - 0.4);
    };
    roof('roof-s-w', 16, 28, 15, 19); roof('roof-s-e', 44, 56, 15, 19);                             // 28〜31・41〜44 は切り欠き（中門の両脇）
    roof('roof-w-a', 16, 20, 19, 37); roof('roof-w-b', 16, 20, 40.4, 45);                           // 37〜40.4 は切り欠き（池の北の塀が来る）
    roof('roof-e-a', 52, 56, 19, 23); roof('roof-e-b', 52, 56, 26.4, 45); // 23〜26.4 は切り欠き（北東の切り欠きはやめた：角を曲がってすぐ 1.6 m の助走で跳ぶ形になり、通し走行が落ちた）
    roof('roof-n-w', 16, 24, 45, 49); roof('roof-n-e', 48, 56, 45, 49);
    box('roof-e-bump', 56, 56.7, 29, 35, CORNER ? 2.6 : DEEP, R, 'wall', 'slab', { part: '回廊屋根', note: '五重塔の初層へ 3.0 m で跳ぶための張り出し（追手も跳べる幅）' });
    // 中門（回廊の南のまんなか。通り抜け 3 m。切妻の棟 6.1 m）
    box('chumon-w', 31, 34.5, 14, 20, DEEP, R, 'wall', 'slab', { part: '中門' }); box('chumon-e', 37.5, 41, 14, 20, DEEP, R, 'wall', 'slab', { part: '中門' });
    box('chumon-top', 34.5, 37.5, 14, 20, 3.2, R, 'wall', 'slab', { part: '中門' }); gable('chumon', 31, 41, 14, 20, R, CHUMON_RISE, '中門', 'E', { end0: 1.0, end1: 1.0, rw: LOWROOF ? 0.6 : 0.35 }); // 東西の端 1 m は平ら（切り欠きを跳んで来たときの着地。妻の段に当たって切り欠きへ落ちた）

    // ── 金堂（本堂。石の基壇 1.2 m の上。下の屋根 4.6 m が四方を回り、上の屋根 6.2 m・棟 8.0 m）─────────
    box('kondo-plinth', 25, 47, 24, 40, DEEP, 1.2, 'stone', 'slab', { part: '金堂の基壇' });
    stairs('stair-kondo-s', 'N', 21.6, 24, 33, 39, 0, 1.2, DEEP);
    const SKIRT = !TV.has('flatkondo'), KLOW = SKIRT ? R - 0.3 : R; // v8：金堂の下の屋根（裳階）。軒先 4.3 m → 外の 1 列（跳ぶ点）は 4.6 m の踏み面 → 4.9 m の踏み面 → 壁ぎわ 5.05 m。壁の残りは 1.15 m。?tv=flatkondo で平ら。
    box('kondo-low', 26, 46, 25, 39, 1.2, KLOW, 'wall', SKIRT && !TV.has('slabbase') ? 'mono' : 'slab', { part: '金堂の下の屋根' });
    // v7 で試してやめた（?tv=skirt で出せる）：金堂の下の屋根（裳階）を傾ける。経路の点が 4.6 m より上がり、中庭の灯籠（3.6 m）との跳ぶ道（高さの差 1.0 m まで）が消えて、講堂への到着が最長 47 秒になった。縁 0.45 m は 4.6 m のまま、そこから金堂の壁まで 6 段で 5.05 m へ。壁の残りは 1.15 m（乗り越えの高さ）。?tv=flatkondo で平らに戻る。
    if (SKIRT) frame('kondo-low', 26, 46, 25, 39, { e0: 26, e1: 46, n0: 25, n1: 39 }, (() => { const v = t => R - 0.3 + 0.75 * Math.min(1, t / 2.65); return [[0, 0.45, R - 0.3, 'lip', 'lip'], [0.45, 0.65, R - 0.15, 'o', 'step'], [0.65, 1.35, R, 'o', 'tread'], [1.35, 1.65, R + 0.15, 'o', 'step'], [1.65, 2.35, R + 0.3, 'o', 'tread'], [2.35, 2.65, R + 0.375, 'o', 'step'], [2.65, 3, R + 0.45, 'o', 'tread']].map(([a, b, h, half, kind]) => [a, b, h, half, kind, v(a), v(b)]); })(), 'kondo-low', '金堂の下の屋根', R - 0.7);
    // 上の屋根は 6.2 m・棟 8.0 m（下の屋根から 1.6 m。人も追手も、四方のどこからでもよじ登れる）。8.0 m ＋階段2本だと、上で止まって撃つだけで 2分生き残れた（上の屋根 1/6、棟 4/6）。
    const KONDO = TV.has('smallhalls') ? 6.2 : 7.0; // v16：6.2 → 7.0（棟 9.0 → 9.8 m。講堂 8.8 より高く、境内でいちばん大きい屋根に）。下の屋根の内側（5.05）から 1.95 m なので人はよじ登れる（上限 2.0）
    box('kondo-up', 29, 43, 28, 36, R, KONDO, 'wall', HIP ? 'mono' : 'slab', { part: '金堂' }); if (HIP) hip('kondo', 'kondo-up', 29, 43, 28, 36, KONDO, KONDO_RISE, '金堂', { rw: 0.35 }); else gable('kondo', 29, 43, 28, 36, KONDO, KONDO_RISE, '金堂', 'E', { end1: 5, rw: LOWROOF ? 0.6 : 0.35 }); // 東の 5 m は平ら（五重塔からの綱の着地台）
    // 金堂の裏（北）の石段：庭 → 下の屋根（東西に1本ずつ）、下の屋根 → 上の屋根（東西に1本ずつ）。追手が歩いて上まで来られる道。
    // よじ登りだけ（3.4 m ＋ 1.8 m）だと、上の屋根で止まって撃つだけで 2分生き残れた（上の屋根 1/6、棟 3/6）。
    if (STAIRS) { stairs('stair-kondo-ne', 'E', 47, 41, 39, 40.6, 0, R, DEEP); stairs('stair-kondo-nw', 'E', 25, 31, 39, 40.6, 0, R, DEEP); }
    else { pillars('pillar-kondo-e', [[46, 40.5, 1.5], [44, 40.5, 2.6], [42, 40.5, 3.7]], '金堂の裏の石柱（東）'); pillars('pillar-kondo-w', [[26, 40.5, 1.5], [28, 40.5, 2.6], [30, 40.5, 3.7]], '金堂の裏の石柱（西）'); }
    stairs('stair-kondo-ue', 'E', 42.6, 38.6, 36, 37.6, R, KONDO, R - 0.4, 'wood'); stairs('stair-kondo-uw', 'E', 29.4, 33.4, 36, 37.6, R, KONDO, R - 0.4, 'wood');
    // （試してやめた）軒廊：金堂の下の屋根 → 講堂を結ぶ柱の上の屋根（幅 2.4 m）。止まって撃つだけで 2分生き残れた（3/6）。追手が 1 体ずつしか来ない。北の灯籠に替えた。
    box('lantern-4', 34.8, 37.2, 40.8, 43.2, DEEP, 3.6, 'stone', 'slab', { part: '中庭の灯籠（北）' });
    // 中庭の灯籠（3.6 m）：回廊の屋根 → 灯籠 → 金堂の下の屋根
    if (TV.has('lantern2')) box('lantern-2', 22.6, 25, 30.8, 33.2, DEEP, 3.6, 'stone', 'slab', { part: '中庭の灯籠（西）' }); else pillars('sekido-w', [[23, 32, TV.has('sekido36') ? 3.6 : R]], '中庭の石幢（西）'); box('lantern-3', 47, 49.4, 30.8, 33.2, DEEP, 3.6, 'stone', 'slab', { part: '中庭の灯籠（東）' }); // v6：片足ぶんの足場（頭 1.2 m 角・屋根と同じ 4.6 m）。回廊 ↔ 金堂を高さを落とさず 2.4 m ＋ 2.4 m で渡る。東は灯籠のまま（低いが広い）。

    // ── 講堂（軸の北の端。軒 6.2 m・棟 7.7 m。回廊の北辺にまたがる）────────────────
    box('kodo', 24, 48, 47, 58, DEEP, STEP, 'wall', HIP ? 'mono' : 'slab', { part: '講堂' }); if (HIP) hip('kodo', 'kodo', 24, 48, 47, 58, STEP, KODO_RISE, '講堂'); else gable('kodo', 24, 48, 47, 58, STEP, KODO_RISE, '講堂', 'E', { end1: 6 });
    roof('roof-n-mid', 24, 48, 45, 47);              // 北回廊の屋根は講堂の前を通って一周する // 東の 6 m は平ら（奥の院からの綱の着地台）
    // 講堂の両脇の石段：北回廊の屋根（4.6）→ 講堂の軒（6.2）。北東の庭 → 北回廊の屋根の石段も1本。
    // よじ登り（1.6 m）だけだと、講堂の東の台で止まって撃つだけで 2分生き残れた（6/12）。追手が歩いて上がれる道にする。
    stairs('stair-kodo-e', 'N', 49, 53, 48, 49.6, TV.has('flatring') ? R : R - EAVE_DROP, STEP, DEEP); stairs('stair-kodo-w', 'N', 49, 53, 22.4, 24, TV.has('flatring') ? R : R - EAVE_DROP, STEP, DEEP);
    if (STAIRS) stairs('stair-ring-ne', 'E', 61.5, 55.5, 49, 50.6, 0, R, DEEP); else pillars('pillar-ring-ne', CORNER ? [[61.75, 51, 1.5], [59.75, 51, 2.6], [57.75, 51, 3.7]] : [[61, 50, 1.5], [59, 50, 2.6], [57, 50, 3.7]], '北東の庭の石柱');

    // ── 五重塔（回廊の東。v4 までの形のまま 50 m 東へ）────────────────────────
    OX = 50;
    box('pagoda-plinth', 9.5, 22.5, 25.5, 38.5, POND, 0.25, 'stone', 'slab', { part: '五重塔の基壇' });
    box('pagoda-body', 13, 19, 29, 35, 0.25, 16.9, 'wall', 'slab', { part: '五重塔の胴' });
    box('pagoda-cap', 9.5, 22.5, 25.5, 38.5, 16.6, 17.0, 'roof', 'mono', { part: '五重塔の屋根' });
    // 12/05：最上の屋根を金堂と同じ寄棟の段に（高さ 2.6 m・前の四角錐と同じ頂点）。前は平らな当たりの上に四角錐の見た目だけで、立つと体が瓦に入った。?tv=cappyramid で前。
    if (HIP && !TV.has('cappyramid')) hip('pagoda-hip', 'pagoda-cap', 9.5, 22.5, 25.5, 38.5, 17.0, 2.6, '五重塔の屋根', { rw: 0.35 });
    if (!TV.has('polish11')) box('pagoda-sorin', 15.54, 16.46, 31.54, 32.46, 19.4, 23.6, 'gold', 'mono', { part: '五重塔の相輪', hidden: true }); // 12/06：相輪に当たり（屋根の頂に立つと体が相輪を抜けた。人は頂まで来られないので遊びは変わらない）。?tv=polish11 で前
    // 12/05：最上の屋根へ追手が登れるように（前は経路の点が 0。四層の床が屋根の下にそろっていて、「降りる」と解釈され、よじ登りの辺が作られなかった）。
    //   西の縁に、屋根の外へ 1.2 m 張り出す縁（四層と同じ高さ 13.6 m）と、その奥の軒の下に床から屋根まで届く柱（二〜三層の階段（北寄り）を避けて、南西寄りの 2 m。四層より下は当たりだけで、地面まで届かせる）。
    //   縁から屋根の上まで 3.4 m：追手 3.6 m は登れて、人 3.2 m は登れない。?tv=capclimb0 で前。
    if (HIP && !TV.has('cappyramid') && !TV.has('capclimb0')) { box('pagoda-corner', 9.5, 10.4, 26.5, 28.5, 13.6, 16.6, 'post', 'mono', { part: '五重塔の四層の柱' }); // 12/10 夜：登りの塔では、柱の下の 10.6〜13.2 m を抜く（三層の出口に降りた人の後ろのカメラがこの見えない柱に当たり、一人称に切り替わっていた。抜いても経路の網は三層の床から地面へ跳び降りる辺が増えるだけ＝よじ登りの辺は同じ。?cornerLo=0 で前）。
      { const cl = CLIMB ? (LOOKQ('cornerLo') || '10.6,13.2') : ''; const cuts = cl && cl !== '0' ? cl.split(',').map(Number) : []; let lo = 0.25; for (let i = 0; i <= cuts.length; i += 2) { const hi = i < cuts.length ? cuts[i] : 13.6; if (hi > lo) box(i ? 'pagoda-corner-lo-' + i : 'pagoda-corner-lo', 9.5, TV.has('cornerlo0') ? 10.4 : 9.7, 26.5, 28.5, lo, hi, 'void', 'mono', { part: '五重塔の四層の柱の下（当たりだけ。地面まで届かないと、経路の網が「降りる」と解釈してよじ登りの辺が作られない）', hidden: true }); lo = cuts[i + 1]; } } box('t4-wing', 8.3, 9.7, 26, 29.5, 13.2, 13.6, 'wood', 'beam', { part: '五重塔の縁（四層・西の張り出し）' }); }
    const W0 = 9.7;
    const ring = (tier, top, open) => {
      const e = (id, e0, e1, n0, n1) => box(`t${tier}-${id}`, e0, e1, n0, n1, top - 0.4, top, 'wood', 'beam', { part: `五重塔の縁（${['初', '二', '三', '四'][tier - 1]}層）` });
      e('sw', W0, 13, 26, 29); e('se', 19, 22, 26, 29); e('ne', 19, 22, 35, 38); e('nw', W0, 13, 35, 38);
      if (open === 'n') e('n', 13, 19, 35, 36.5); else e('n', 13, 19, 35, 38);
      if (open === 'w') e('w', 11.5, 13, 29, 35); else e('w', W0, 13, 29, 35);
      if (open === 's') e('s', 13, 19, 27.5, 29); else e('s', 13, 19, 26, 29);
      e('e', 19, 22, 29, 35);
    };
    ring(1, R, null); ring(2, 7.6, 'n'); ring(3, 10.6, 'w'); ring(4, 13.6, 's');
    // v12 で試してやめた：二層〜四層の東の縁に、はしごの口とはしご（/home/claude/work/temple-world.v12-ladder-try.js）。
    //   五重塔の四層に立つと、通常の追手が湧く点が 0（三層は 1.6%）。湧く条件は「道のり 60 以下・直線の 1.6 倍＋8 以下」（spawn-reach.js）で、四層は最短でも 9.8 超える（tools/temple/spawn-gate.cjs）。
    //   追手の道のりは、はしご 3 m が約 21、よじ登り 3 m が約 16、階段 1 層ぶんが約 10。階段が一番安いので、はしごや切り欠きを足しても変わらなかった。
    //   よじ登りの道は、床が宙に浮いている所には作られない（下に立てる面があると「降りる」と判定される）。直すなら塔を低くするか、エンジン側の湧く条件を変える。
    stairs('stair-pagoda-0', 'N', 27, 35.5, 22, 23.6, 0, R, POND);
    box('stair-pagoda-0-top', 22, 23.6, 35.5, 37.5, POND, R, 'stone', 'slab', { part: '五重塔の大階段の踊り場' });
    // 12/08：外の木の階段 3 本を外し、切り欠きの上の層の軒の桁にぶら下がって登る塔にした（temple-routes.js の R1。旧市街の取っ手と同じ仕組み）。
    //   本人「アサシンクリードの感じを出したい」。?templeRoutes=0 で前（階段あり・取っ手なし）。docs/TEMPLE_ROUTES_2026-12-08.md
    if (!ROUTES) {
      stairs('stair-pagoda-1', 'E', 19, 13, 36.5, 38, R, 7.6, R - 0.4, 'wood');
      stairs('stair-pagoda-2', 'N', 35, 29, W0, 11.5, 7.6, 10.6, 7.2, 'wood');
      stairs('stair-pagoda-3', 'E', 13, 19, 26, 27.5, 10.6, 13.6, 10.2, 'wood');
    }
    // 切り欠きの上の層の縁（幅 1.5 m）は宙に浮いていて、下を走り抜けてしまい、軒の桁の下に壁が無かった（12/08 の実測）。
    //   縁の外の面に、下の層の床から縁の下まで白壁の腰壁（厚さ 0.3 m）を立てて、登る面にする。壁の裏（幅 1.2 m）は通れる廊下のまま
    //   （塔の中の踊り場・三層の窓から縁へ出る口を塞がない）。端は開けておく。
    else {
      box('pagoda-wall-1', 13, 19, 36.2, 36.5, R, 7.2, 'wall', 'mono', { part: '五重塔の腰壁（初層の北）' });
      box('pagoda-wall-2', 11.5, 11.8, 29, 35, 7.6, 10.2, 'wall', 'mono', { part: '五重塔の腰壁（二層の西）' });
      box('pagoda-wall-3', 13, 19, 27.5, 27.8, 10.6, 13.2, 'wall', 'mono', { part: '五重塔の腰壁（三層の南）' });
      // 12/11 塔の登り（?pagodaClimb=1）：腰壁の裏の廊下（幅 1.2 m）をふさぐ。廊下には経路の点が無く（1 m の格子に体の幅が入らない）、
      //   人が入ると、いちばん近い点が壁の向こうの塔の中の踊り場になり、追手は壁に向かって押し続けて止まった
      //   （止まって撃つ：旗なしの三層の廊下で 16 回中 8 回が 2 分。旗ありでも、二層の出口の床から追手に押し込まれて 2 分持つ回があった）。
      //   登りの塔では廊下を通る道が無い（框 → 架木 → 高欄を越える）。?pagodaHall=1 で前（廊下を開けたまま）。
      if (CLIMB && LOOKQ('pagodaHall') !== '1') {
        box('pagoda-hall-1', 13, 19, 35, 36.2, R, 7.2, 'wall', 'mono', { part: '五重塔の腰壁の裏（初層の北）' });
        box('pagoda-hall-2', 11.8, 13, 29, 35, 7.6, 10.2, 'wall', 'mono', { part: '五重塔の腰壁の裏（二層の西）' });
        box('pagoda-hall-3', 13, 19, 27.8, 29, 10.6, 13.2, 'wall', 'mono', { part: '五重塔の腰壁の裏（三層の南）' });
      }
      // 12/11 登り始めの印（既定。?climbEntry=0 で外す）は見た目だけ（当たり無し）。下の (2e) の ENTRY_BAYS。高さ 0.35 m の石の段（当たりあり）は、跳びが段の上に吸われて框をつかめず、追手に噛まれた（キーの追う検査で初層・三層 6/6）のでやめた。
      // 12/09 塔の登り：高欄の当たり。type 'rail'＝人のよじ登り・乗り越え・段の上がりの対象にしない（高欄の上に乗らない・越えて落ちない）。
      //   上に経路の点ができないよう、1 m の格子（整数の座標）に掛からない位置（縁から 1 cm 内）に置く。高さ 1.1 m＝上に乗っても横の床の追手が噛める（噛む届きは上下 1.25 m 未満）。
      //   白箱は描かない。見た目は下の (g)
      //   12/10：当たりだけ架木の上へ 0.4 m 伸ばす（1.5 m）。1.1 m だと跳んで 12 cm の架木の上に乗れ（3936 回中 200 回）、親柱・擬宝珠に体がめり込んだ（clip-check +12）。
      //   跳びの頂（床 +1.25 m）より高いので乗れない。ぶら下がる手は架木の外の面・体はその下なので当たらない。登り切る弧（切れ目のそば）は位置を決めて動かすので当たらない。
      //   12/10 夜：上乗せはやめた（RAIL_GUARD 0。見えない壁になる）。代わりにエンジンが高欄の上に着地させない（make-page.cjs）。当たり＝見た目の 1.1 m。
      for (const r of CLIMB_RAILS) box(r.id, r.e0, r.e1, r.n0, r.n1, r.h0, r.h1 + RAIL_GUARD, 'post', 'rail', { part: '五重塔の高欄', hidden: true, rail: { hold: r.hold, top: r.h1 } });
    }
    // v9（12/05 夕）：初層の中（4 × 4 m の吹き抜け）を南北に通り抜けられる。まんなかに心柱、西の壁ぎわに 10 m のはしご → 三層の西の窓（金堂への綱の起点の脇）。
    //   人：地面から一気に三層へ（外の階段 3 本を回らない近道）。追手もはしごを使えるが、道のりは階段が安い（v12 の実測）ので外を回りがち。?tv=in8 で前。
    if (TV.has('pg9') && !TV.has('in8') && !TV.has('noinside')) { const P0 = 0.25, SH = 12.4;
      const PT = 10.6, PW = TV.has('pgwin1') ? [31, 33] : [31, 34];
            pagodaCuts.push(...[[14, 18, 30, 34, P0, SH], [15, 17, 29, 30, P0, 3.0], [15, 17, 34, 35, P0, 3.0], [13, 14, PW[0], PW[1], PT, PT + 2.0]].map(([e0, e1, ...r]) => [e0 + OX, e1 + OX, ...r]));
      box('pagoda-shinbashira', 15.6, 16.4, 31.6, 32.4, P0, SH, 'post', 'mono', { part: '五重塔の心柱' });
      // 三層の高さに床（踊り場）を張り、四方に窓（西・北・南・東。外は三層の縁）。西の窓だけだと、窓の中で止まって撃つと 12 回中 1 回が 2 分（窓を 4 m に広げても、二層にしても同じだった）。
      //   東の窓は付けない（付けると、三層の東の縁で止まって撃つと、はしごを上って来た追手が窓から 1 体ずつ出て来て 12 回中 1 回が 2 分。?tv=pgeast）。
      //   はしごは北西の隅（穴は東経 14〜15・北緯 32.8〜34）。西の窓を北緯 31〜34 に広げ、はしごの上で窓へ出る。窓の前の 31〜32.8 は踊り場の床（追手が中から窓へ来られる）。
      //   穴を窓の正面に開けると、踊り場から窓へ追手が入れず、窓の中で止まって撃つと最長 111 秒だった。はしごを南の口の脇に付けると、口を通る人がはしごをつかんだ。?tv=pgwin1 で西の窓だけ。
      if (!TV.has('pgwin1')) { for (const c of [[15, 18, 30, 34], [14, 15, 30, 32.8]]) box('pagoda-landing', c[0], c[1], c[2], c[3], PT - 0.3, PT, 'wood', 'slab', { part: '五重塔の踊り場（三層）' });
        pagodaCuts.push(...[[15, 17, 34, 35], [15, 17, 29, 30], ...(TV.has('pgeast') ? [[18, 19, 31, 33]] : [])].map(([e0, e1, n0, n1]) => [e0 + OX, e1 + OX, n0, n1, PT, PT + 2.0])); }
      ladders.push(!TV.has('pgwin1') ? { id: 'ladder-pagoda', e: 14 + OX, n: 33.4, dE: 1, dN: 0, h0: P0, h1: PT, w: 1.0, name: '五重塔 初層 → 三層の西の窓（はしご）' } : { id: 'ladder-pagoda', e: 14 + OX, n: 32, dE: 1, dN: 0, /* dE・dN は壁から人の側へ向く */ h0: P0, h1: PT, w: 1.0, name: '五重塔 初層 → 三層（心柱のはしご）' }); }
    // v10（12/05 夜）：五重塔の中を「跳んで登る塔」に。壁を 0.5 m に薄くして中を 5 × 5 m（v9 は 4 × 4 m でカメラが窮屈）。?tv=pg9 で v9（はしご 1 本）。
    //   地面 → 跳ぶ → 須弥壇 2.5 m → 跳ぶ → 北西の踊り場 4.6 m（窓＝初層の縁の西・北）→（はしご）→ 三層の床 10.6 m（窓 3 つ＝三層の縁）。
    //   踊り場と台を東にも並べて跳び継ぐ形も試したが、狭い塔の中の台は追手が 1 体ずつしか来られず、北東の台で止まって撃つと 12 回中 6〜7 回が 2 分（台を 5.5 m に下げて追手が跳べるようにしても同じ）→ やめた。
    //   はしごは三層の床の穴（北西の踊り場の真上）の南の縁。踊り場で南を向くとつかむ。
    if (!TV.has('pg9') && !TV.has('in8') && !TV.has('noinside')) { const P0 = 0.25, PT = 10.6, SH = TV.has('ceil13') ? 13.0 : 13.2, A = [13.5, 18.5, 29.5, 34.5]; // 12/23 天井 13.0 → 13.2：三層の床から 2.4 m ちょうどで、背の高さ 2.4 m の追跡者（自由調整だけに出る）が部屋に入れず、上の人に届かなかった
      const win = (e0, e1, n0, n1, h) => pagodaCuts.push([e0 + OX, e1 + OX, n0, n1, h, h + 2.0]);
      pagodaCuts.push([A[0] + OX, A[1] + OX, A[2], A[3], P0, SH], ...[[34.5, 35], [29, 29.5]].map(q => [(CORNER ? 13.5 : 15) + OX, (CORNER ? 18.5 : 17) + OX, ...q, P0, 3.0]), ...(CORNER ? [[13 + OX, 13.5 + OX, 32.2, 34.5, P0, 3.0]] : []));   /* 角：初層は南北とも吹き放ち（四隅は柱）。須弥壇の北の脇は西へも抜ける */
      win(13, 13.5, 32.7, 34.5, R); win(13.5, 15.3, 34.5, 35, R);                 // 北西の踊り場 → 初層の縁（西・北）。窓が西だけだと、踊り場で止まって撃つと中央 64 秒・12 回中 1 回が 2 分
      win(13, 13.5, 31, 34, PT); win(15, 17, 34.5, 35, PT); win(15, 17, 29, 29.5, PT);   // 三層：西・北・南
      box('pagoda-shinbashira', 15.6, 16.4, 31.6, 32.4, P0, SH, 'post', 'mono', { part: '五重塔の心柱' });
      const L = (id, e0, e1, n0, n1, h, nm) => box(`pagoda-landing-${id}`, e0, e1, n0, n1, h - 0.3, h, 'wood', 'slab', { part: `五重塔の中の${nm}` });
      L('l1', 13.5, 15.3, 32.7, 34.5, R, '踊り場（北西・4.6 m）');
      box('pagoda-dais', 13.5, CORNER ? 14.6 : 15.3, CORNER ? 29 : 30.0, 32.2, P0, 2.5, 'wood', 'slab', { part: '五重塔の中の須弥壇（西）' });   // 地面 → 須弥壇（2.25 m）→ 北西の踊り場（2.1 m）：人は跳んでよじ登る、追手も登れる。須弥壇の北の縁は踊り場の縁から 0.5 m 手前（真下だと跳んでも頭が踊り場の裏に当たってつかめなかった）
      L('top', 13.5, 18.5, 29.5, 32.7, PT, '三層の床'); L('top2', 15.3, 18.5, 32.7, 34.5, PT, '三層の床');   // 穴は北西の踊り場の真上
      ladders.push({ id: 'ladder-pagoda-2', e: 14.4 + OX, n: 32.7, dE: 0, dN: 1, h0: R, h1: PT, w: 1.0, name: '五重塔の中：北西の踊り場 → 三層の床（はしご）' });
      pagodaInfo = { room: [A[0] + OX, A[1] + OX, A[2], A[3]], floor: P0, ceil: SH, windows: pagodaCuts.slice(CORNER ? 4 : 3).map(c => c.slice(0, 6)) }; }
    OX = 0;

    // ── 雲の池・鐘楼・弁天堂・池の塀・池の渡廊（回廊の西。v4 までの形のまま 50 m 西へ）──────────
    OX = -50;
    // 雲の池のイカダが鐘楼北側から西回廊の軒まで駆け上がる石段。
    if (pondSkim) {
      stairs('pond-skimmer-step', 'E', 60.35, 66, 30, 33.3, -1.35, 3.4, DEEP);
    }
    box('bell-base', 59, 66, 23, 30, DEEP, R, 'stone', 'slab', { part: '鐘楼' });
    for (const [i, e, n] of [[1, 59, 23], [2, 59, 29.5], [3, 65.5, 23], [4, 65.5, 29.5]]) box(`bell-post-${i}`, e, e + 0.5, n, n + 0.5, R, 8.0, 'post', 'mono');
    // 12/25：鐘楼の東の縁と回廊の屋根の間の溝（幅 0.7 m・深さ 0.3 m）を同じ高さで埋める。人はまたげるのに、追手の経路の点が置けずに途切れ、すぐ隣へ来るのに 30 秒の遠回りをしていた。?tv=bellgroove で前。
    if (!TV.has('bellgroove')) box('bell-sill', 66, 66.7, 23, 28.4, 4.2, R, 'stone', 'slab', { part: '鐘楼' });
    box('bell-roof', 58.4, 66.6, 22.4, 30.6, 8.0, 8.4, 'roof', 'mono', { part: '鐘楼の屋根' });
    // 12/05：鐘楼の屋根も寄棟の段に（高さ 2.0 m・前の四角錐と同じ頂点）。?tv=bellpyramid で前（平らな当たり＋四角錐の見た目）。
    if (HIP && !TV.has('bellpyramid')) hip('bell-hip', 'bell-roof', 58.4, 66.6, 22.4, 30.6, 8.4, 2.0, '鐘楼の屋根', { rw: 0.35 });
    // 12/05：鐘楼の屋根へ追手が登れるように（前は経路の点が 0。軒の下に地面があり、経路の網が「降りる」と解釈して、よじ登りの辺が作られなかった）。
    //   北東の角の軒の下に太い柱（床から屋根まで届く面）と、その前に 0.3 m 高い踏み台（4.9 m）。屋根の上までは 3.5 m：追手 3.6 m は登れて、人 3.2 m は登れない。?tv=bellclimb0 で前。
    if (!TV.has('bellclimb0') && !TV.has('bellpyramid')) { box('bell-corner', 66, 66.6, 28.4, 30.6, 4.0, 8.0, 'post', 'mono', { part: '鐘楼の角の柱' }); box('bell-step', 66.6, 67.8, 28.6, 30.6, 4.0, 4.9, 'wood', 'slab', { part: '鐘楼の踏み台' }); }
    stairs('stair-bell', 'E', 54, 59, TV.has('narrowbell') ? 25.5 : CORNER ? 23 : 23.6, TV.has('narrowbell') ? 27.5 : CORNER ? 30 : 29.4, 0, R, DEEP); // v17：幅 2 → 5.8 m。渡廊から飛び降りて石段の横の縁に乗ると、段の横からは上がれず動けなくなった（機械が実際にはまった）
    box('bell-landing', 51.8, 54, 25.4, 27.6, DEEP, 0, 'stone', 'slab', { part: '鐘楼の石段の踊り場' });
    box('stone-1', 46.8, 49.0, 25.4, 27.6, DEEP, 0, 'stone', 'slab', { part: '飛び石' });
    box('benten', 50, 58, 9.7, 17.7, DEEP, BENTEN, 'wall', 'slab', { part: '弁天堂' }); gable('benten', 50, 58, 9.7, 17.7, BENTEN, 1.0, '弁天堂', 'E');
    box('stone-2', 56.4, 58.8, 18.5, 20.9, DEEP, 0, 'stone', 'slab', { part: '飛び石（撞木の受け）' }); box('stone-3', 55.2, 57.4, 22.2, 24.4, DEEP, 0, 'stone', 'slab', { part: '飛び石' });
    tsuiji('wall-pond-s0', 41.4, 42.6, 4.4, 7, '池の塀'); tsuiji('wall-pond-s', 41.4, 42.6, 10, 24.5, '池の塀'); // 北緯 7〜10 は門（上は 3 m を跳ぶ）。塞ぐと西の庭が袋小路になり、経蔵で止まって撃つと 2分生き残れた（5/6）
    if (TV.has('shumokubar')) box('gate-pond', 39.5, 43.2, 24.5, 28.5, 3.1, DRUM, 'roof', 'slab', { part: '池の門の屋根' });
    else box('gate-pond', 32.4, 43.2, 23.6, 29.4, 3.1, DRUM, 'roof', 'slab', { part: '池の門の屋根（撞木の大スイングの着地。10.8 × 5.8 m）' }); // v13：3.7 × 4 m → 10.8 × 5.8 m。7 m だと、振りのまんなか（0.25 秒ぶん）で離すと屋根を跳び越えて西の庭に落ちた
    // 池の門の柱 6 本の当たり：?tv=pondpost で入る（12/06 は入れない）。鳥居・大鳥居の柱と一緒に入れると、山門の楼から始めて最初の追手まで 12 秒を超える回が 32 回中 2 回（どれか 1 つ外すと 0 回）。柱は見た目だけのまま。
    if (!TV.has('shumokubar') && !TV.has('pondpost0') && (TV.has('pondpost') || !TV.has('polish11'))) { const [ge0, ge1, gn0, gn1] = [32.4, 43.2, 23.6, 29.4]; let k = 0; // 12/06：四隅の 4 本のうち東の 2 本に当たり（まんなかの 2 本は見た目からも外す）。6 本は ?tv=pondpost
      for (const e of TV.has('pondpost') ? [ge0 + 0.2, (ge0 + ge1) / 2 - 1.2, ge1 - 0.5] : [ge1 - (CORNER ? 0.86 : 0.6)]) /* 12/06：当たりは池の塀にぴったり付く東の 2 本だけ（西の 2 本にも付けると、山門の楼から始めて最初の追手まで 12.1 秒の回が 32 回中 1 回出た） */ for (const n of [gn0 + 0.2, gn1 - 0.5]) box(`gate-pond-post-${++k}`, e, e + 0.3, n, n + 0.3, -0.05, 3.03, 'wood', 'mono', { part: '池の門の柱' }); } // kind は post にしない（post の箱は鳥居の鉄棒の仕掛けに数えられ、近くの跳び移りが通らなくなった）
    tsuiji('wall-pond-n', 41.4, 42.6, 28.5, 40.1, '池の塀');
    tsuiji('wall-north-w', 42.6, 52, 38.9, 40.1, '池の北の塀'); tsuiji('wall-north-e', 55, 63, 38.9, 40.1, '池の北の塀');
    box('beam-pond', 42.6, 50, 16.6, 17.4, 3.2, DRUM, 'wood', 'beam', { part: '池の梁（幅 0.8 m。池の塀 → 弁天堂）' });
    box('gate-north', ACCENT ? 49.3 : 52, 55, 38.8, 40.2, 3.1, DRUM, 'roof', 'slab', { part: '池の北の門の屋根' });
    box('roka', 52, 54.2, 17.7, 38.8, 3.1, DRUM, 'roof', 'slab', { part: '池の渡廊の屋根' });
    for (const [i, n] of [[1, 19.6], [2, 24.6], [3, 28.2], [4, 33.2]]) for (const [k, e] of [['w', 52], ['e', 53.8]]) box(`roka-post-${i}${k}`, e, e + 0.4, n, n + 0.4, DEEP, 3.1, 'post', 'mono', { part: '池の渡廊の柱' });
    OX = 0;
    ladders.push({ id: 'ladder-benten', e: 1, n: 17.7, dE: 0, dN: 1, h0: POND, h1: BENTEN, w: 1.1, name: '池の底 → 弁天堂' });
    // v13：撞木の大スイング。鐘楼の南西の角から、雲の池を越えて経蔵へ（振り子の長さ 8.5 m・約 20 m 先）。旧市街の復帰ロープと同じ部品（rope-stations.js）。
    //   v12 までの撞木は鉄棒（振り子 2.15 m・飛び石へ降りるだけ）だった。?tv=shumokubar で鉄棒に戻る。
    if (TV.has('shumokubar')) bars.push({ id: 'shumoku', e: 9.0, n: 21.1, h: 7.6, dE: -0.6, dN: -0.8, width: 2.6, name: '撞木' });
    else ropes.push({ id: 101, park: [9.7, 26.5, R], dE: -1, dN: 0, alpha: 38, mast: [4.6, 30.4, -1.8], /* 柱は池の中（見た目だけ）。鐘楼の北の縁に立てると屋根を突き抜けて見えた */ minGain: -1.6, land: { f: DRUM, edge: 16.5, end: 27.3 }, name: '撞木の大スイング（鐘楼 → 雲の池を越えて池の門の屋根）' });
    // 最初は南西の経蔵（斜め 21 m 先）へ向けた。降りる先が幅 1.6 m の下屋と屋根の斜面で、離す瞬間が 0.05〜0.2 秒の細切れになった（壁に当たる・縁に近すぎる、が間に挟まる）。真西の池の門の屋根を広げて、そこへ降ろす。

    // ── 西の庭の経蔵（軒 4.6・棟 6.1。東に庇 3.5）──────────────────────────
    flat('sutra', -19, -11, 13, 23, R, 'wall', '経蔵'); gable('sutra', -19, -11, 13, 23, R, RISE, '経蔵');
    flat('sutra-eave', -11, -9.4, 15, 21, DRUM, 'wood', '経蔵の下屋（東）'); flat('sutra-low', -19, -11, 10.6, 13, DRUM, 'wood', '経蔵の下屋（南）'); // 柱で浮いた庇だと追手が上がれず、経蔵が安全な島になった（6/6）

    // ── 西僧房（北西。南北に長い棟が3本。谷 3.6 m を跳び移る）──────────────────────
    for (const [k, e0, e1, nm] of [['a', -18.4, -10, '西僧房（一）'], ['b', -6.4, 2, '西僧房（二）'], ['c', 5.6, 13, '西僧房（三）']]) {
      // v7b：西僧房（二）は軒 4.4 m（両隣を院にしたので、追手が院の塀・門の屋根（3.5 m）から跳べる高さの差 0.9 m に。4.6 m だと北の下屋からしか追手が来ず、最初の追手が 21 秒になった）。
      const ev = k === 'b' && !WIDE ? 4.4 : R;
      // v8：西僧房（二）を 2 棟に分ける（北緯 48.7〜51.7 に幅 3 m の路地。両隣の院の門口と一直線）。棟の上を走って跳び越す。追手も跳べる（縁を整数から 0.7 ずらす）。?tv=v7 で 1 棟。
      if (k === 'b' && !WIDE && !TV.has('v7')) { flat('wmonk-b', e0, e1, 43, 48.7, ev, 'wall', nm); gable('wmonk-b', e0, e1, 43, 48.7, ev, RISE, nm, 'N', { end0: 1.0 }); // 路地の側は棟を妻の端まで（棟から棟へ跳ぶ）
        flat('wmonk-b2', e0, e1, 51.7, 57, ev, 'wall', nm + '・北'); gable('wmonk-b2', e0, e1, 51.7, 57, ev, RISE, nm + '・北', 'N'); continue; }
      flat('wmonk-' + k, e0, e1, 43, 57, ev, 'wall', nm); gable('wmonk-' + k, e0, e1, 43, 57, ev, RISE, nm, 'N', { end0: 1.0 }); }
    flat('wmonk-b-low', -6.4, 2, 57, 59.5, DRUM, 'wood', '西僧房（二）の下屋');
    // v7d：南にも下屋（3.5 m）。両隣を院にしたあと、開始位置（西僧房（二）の棟）へ最初の追手が 14〜15 秒かかる回が出た（16 回中 2 回）。追手が下屋から 0.9 m 登れる道を南にも。
    if (!WIDE && !TV.has('nolows')) flat('wmonk-b-s-low', -6.4, 2, 41.6, 43, DRUM, 'wood', '西僧房（二）の下屋（南）');
    flat('wmonk-a-low', -18.4, -12, 38.8, 43, DRUM, 'wood', '西僧房（一）の下屋'); flat('wmonk-c-low', 5.6, 13, 40.2, 43, DRUM, 'wood', '西僧房（三）の下屋'); // （三）は下屋が無いと追手が届かなかった

    // ── 東僧房（東の端。南北に長い棟が2本、あいだに下屋）────────────────────────
    flat('emonk-s', 80, 88.4, 7, 20, R, 'wall', '東僧房（南）'); gable('emonk-s', 80, 88.4, 7, 20, R, RISE, '東僧房（南）', 'N', { end0: 1.0 });
    flat('emonk-low', 80, 88.4, 20, 23, DRUM, 'wood', '東僧房の下屋');
    // v7：御神木（南東の庭）。幹は立てない柱（上に乗れない）。枝先のフック点へ引かれ、離れたあと東僧房（南）の屋根へ降りる。回廊の南東の角 → 東僧房を空で渡る近道（追手は地面を回る）。
    if (!TV.has('notree')) { box('shinboku', 71.4, 72.6, 9, 10.2, DEEP, 10.5, 'wood', 'mono', { part: '御神木の幹' }); hooks.push({ id: 'hook-shinboku', at: [74.5, 13, 8.6], name: '御神木の枝' }); }
    // v7：灯籠渡り（北東の庭）。北東の塀（3.5 m）→ 灯籠 2 本（頭 1.2 m 角・3.5 m）→ 外周の塀（北・3.5 m）。間は 3.1〜3.2 m（3 本・間 2 m で置くと 1 本飛ばして着地した。助走が 1 m でも 4 m 跳ぶ）。
    //   庭を南北に渡る道はここだけ。追手は地面からよじ登れる高さ。?tv=toro3 で 3 本（間 2 m）に戻る。
    if (!TV.has('notoro')) pillars('toro', (TV.has('toro3') ? [50.4, 53.6, 56.8] : TV.has('nogim') || TV.has('notaki') ? [51.4, 55.8] : [51.4]).map(n => [66, n, DRUM]), '北東の庭の灯籠'); // 3.5 m のまま（追手が地面からよじ登れる上限 3.6 m 以下。4.3 m に上げたら、灯籠で止まって撃つと 83〜98 秒もった）
    if (!TV.has('nochozu')) flat('chozuya', 74.6, 78, 19.4, 22.8, 3.0, 'stone', '手水舎'); // v6：南東の庭の地面 → 手水舎（3.0 m）→ 東僧房の下屋・東の塀（どちらも 3.5 m）。際どい跳び（東の塀の門）で落ちたときの戻り道。庭から上がる道が石段（山門の東）しか無かった。白箱では中まで詰まった箱（柱の上に浮いた屋根だと、下をくぐるだけで縁をつかめなかった）。
    // 東僧房の石段：東の路地 → 東僧房（北）の軒。ここから棟 → 登廊 → 五重塔の三層まで、追手が歩いて上がれる（無いと三層 1/12・四層 2/12 が 2分生存）。
    if (STAIRS) stairs('stair-emonk', 'N', 27.5, 33.5, 78.4, 80, 0, R, DEEP); else pillars('pillar-emonk', [[79, 28, 1.5], [79, 30, 2.6], [79, 32, 3.7]], '東僧房の石柱');
    // v8：東僧房（北）を 2 棟に分ける（北緯 29.7〜32.7 に幅 3 m の路地。棟の上を走って跳び越す。追手も跳べる）。北の棟に登廊。?tv=v7 で 1 棟。
    if (!WIDE && !TV.has('v7')) { flat('emonk-n', 80, 88.4, 23, 29.7, R, 'wall', '東僧房（北）'); gable('emonk-n', 80, 88.4, 23, 29.7, R, RISE, '東僧房（北）', 'N', { end0: 1.0 });
      flat('emonk-n2', 80, 88.4, 32.7, 40, R, 'wall', '東僧房（北）・奥'); gable('emonk-n2', 80, 88.4, 32.7, 40, R, RISE, '東僧房（北）・奥', 'N'); }
    else { flat('emonk-n', 80, 88.4, 23, 40, R, 'wall', '東僧房（北）'); gable('emonk-n', 80, 88.4, 23, 40, R, RISE, '東僧房（北）', 'N', { end0: 1.0 }); }

    // ── 裏山と奥の院（北東の角。石垣 2.3 m の3段。百段は西の面に沿って上がる）────────────────
    flat('hill-1', 76, E_E, 43, 47, 2.3, 'stone', '裏山の一段目'); flat('hill-2', 76, E_E, 47, 51, R, 'stone', '裏山の二段目'); flat('hill-3', 76, E_E, 51, 62, 6.9, 'stone', '裏山の三段目');
    stairs('stair-hill', 'N', 43, 55, 73.4, 76, 0, 6.9, DEEP);
    flat('okunoin', 82, 91, 54, 60.6, 9.2, 'wall', '奥の院');
    // v15：山頂（15.9 m）。本線「山門 → 回廊 → 鳥居 → 裏山 → 山頂 → 綱 → 五重塔の四層 → 綱 → 鐘楼 → 撞木 → 池の門 → 鐘楼 → 回廊」を一周にするための、裏山 → 五重塔のつなぎ。
    //   v14 までは綱が「五重塔 → 奥の院」の向きで、鳥居を上がった先は行き止まり、五重塔の綱は階段を 3 層ぶん上がらないと乗れなかった。
    //   奥の院の東に岩の段 2 つ（11.4・13.65 m。1 段 2.25 m ＝ 人は跳んでよじ登る・追手はよじ登る）と山頂。鉤（山頂）なら三段目や鳥居の 5 組目から一気に上がる。?tv=nopeak で前の形。
    const PEAK = !TV.has('nopeak');
    if (PEAK) { const RK = TV.has('plainlook') ? 'stone' : 'rock'; flat('peak-1', 85.5, 91, 54, 60.6, 11.4, RK, '山頂への岩（一）'); flat('peak-2', 87.5, 91, 54, 57.3, 13.65, RK, '山頂への岩（二）'); flat('peak', 87.5, 91, 57.3, 60.6, 15.9, RK, '山頂');
    // 12/06：山頂の祠と幟の竿に当たり（見た目だけで、山頂を歩くと体が祠と竿を抜けた）。見た目と同じ大きさ。?tv=shrine9 で前。
    if (PEAK && !TV.has('shrine9')) { box('peak-shrine', 90.0, 90.9, 59.6, 60.5, 15.9, TV.has('shrine12') ? 17.45 : 16.9, 'wood', 'mono', { part: '山頂の祠' }); // 12/06：屋根の頂まで上げると、祠の上で止まって撃つ時間が延びた（平均 45 → 54 秒）ので前の高さのまま（?tv=shrine12 で試せる）
      for (const [e, n, k] of [[90.85, 57.45, 'a'], [87.65, 60.45, 'b']]) box(`peak-pole-${k}`, e - 0.1, e + 0.1, n - 0.1, n + 0.1, 15.9, TV.has('polish11') ? 18.5 : 23.1, 'wood', 'mono', { part: '山頂の幟の竿' }); } // 12/06：竿の先まで
      stairs('stair-peak', 'E', 87.6, 90.8, 56.2, 57.3, 13.65, 15.9, DEEP); }
    // 二段目 → 山頂は石段（追手が走って上がれる）。よじ登りだけだと、追手が 1 体ずつ山頂の縁に顔を出して撃たれ、山頂で止まって撃つと 6 回中 1 回（南と西の 2 方向からよじ登れる形では 5 回）2 分生き残った。

    // ── 区画をつなぐ塀（上が道。3.5 m）────────────────────────────────
    // 東の塀：東回廊の切り欠き（北緯 23〜26.4）→ 3 m → 塀 → 門 3 m → 塀 → 3 m → 東僧房（北）の軒。五重塔の基壇の南の縁に沿う。
    tsuiji('wall-east-w', 59, 66, 23.6, 24.8, '東の塀'); 
    // v7：際どい跳び。門の幅 GATE_W（既定 6 m）。立って着地できるのは 4.3 m まで、縁をつかめば約 6 m。まんなかに低い石柱（1.9 m）を置く（落ちたときの上り口と、追手の道）。
    //   追手は直には跳べないので、石柱と手水舎が追手の道になる。?tv=gate30 のように幅を変えて測れる（30 = 3.0 m。4.3 m 以下なら石柱なし）。v6 の 3.9 m は「際どくならず、追手だけ跳べない」で不採用だった。
    const GATE_W = (() => { for (const v of TV) { const m = /^gate(\d\d)$/.exec(v); if (m) return +m[1] / 10; } return 6; })();
    tsuiji('wall-east-e', 66 + GATE_W, 77, 23.6, 24.8, '東の塀'); if (GATE_W > 4.3 && !TV.has('nogatepost')) pillars('pillar-gate-east', [[66 + GATE_W / 2, 24.2, TV.has('gatepost24') ? 2.4 : 1.9]], '東の塀の門の石柱'); // 高さ 1.9 m：2.4 m だと「着地の助け」が働いて、直に跳んでも全部この石柱に降りた（踏み切りより 1.5 m 以内の低さの台は、越えそうな跳びを自動で引き戻す）。1.9 m なら直の跳びは引き戻されない。落ちた人の上り口と追手の道。
    // 北東の塀：回廊の北東の角の屋根 → 3 m → 塀 → 3 m → 百段（裏山へ）。
    // v13：鳥居の列。北東の塀（3.5 m の築地塀）を外して、回廊の北東の角 → 東へ 3 組 → 北へ折れて 2 組 → 裏山の三段目。1 組 = 鳥居 4 基（笠木の上が道）。
    //   組ごとに 0.8 m 上がり、あいだは 2.3〜2.5 m。追手の跳び移り（高さの差 1.0 m まで）が通る段差にしてある。下は鳥居のトンネル（当たりは笠木だけ・柱は見た目）。?tv=wallne で前の塀。
    const group = (k, e0, e1, n0, n1, top, axis, o = {}) => { const { skip, side } = CORNER ? o : {}; box(`torii-${k}`, e0, e1, n0, n1, top - 0.35, top, 'post', 'slab', { part: '鳥居の列', torii: true }); torii.push({ id: `torii-${k}`, axis, e0, e1, n0, n1, top, skip, side });   // skip＝柱を立てない組（壁・石段との間が体の幅より狭い）・side＝石段で受ける側
      // 12/06：柱にも当たり（v14 までは見た目だけで、鳥居の列を横切ると体が柱を抜けた）。当たりは地面から 2.0 m まで（地面を歩く体の高さ）。
      //   笠木の下まで当たりにすると、笠木の縁にぶら下がってよじ登る体が柱に当たり、鳥居どうしの跳び移りが 3 つ通らなくなった（links7）。?tv=toripost9 で前。
      if (!TV.has('toripost9')) { const E = axis === 'E', l0 = E ? e0 : n0, l1 = E ? e1 : n1, a0 = E ? n0 : e0, a1 = E ? n1 : e1, m = Math.max(1, Math.round((l1 - l0) / 1.2)), w = (l1 - l0) / m;
        for (let i = 0; i < m; i++) { if (i === skip) continue; const c = l0 + w * (i + 0.5); for (const a of [a0 + 0.12, a1 - 0.34].slice(0, side ? 1 : 2)) { const [b0, b1, c0, c1] = E ? [c - 0.11, c + 0.11, a, a + 0.22] : [a, a + 0.22, c - 0.11, c + 0.11]; box(`torii-${k}-post-${i}-${a === a0 + 0.12 ? 'a' : 'b'}`, b0, b1, c0, c1, 0, Math.min(top - 0.42, 2.0), 'wood', 'mono', { part: '鳥居の柱' }); } } } };
    if (TV.has('wallne')) tsuiji('wall-ne', 59, 71.4, 46.4, 47.6, '北東の塀');
    else { group(1, 56, 61.7, 45.8, 48.2, 4.2, 'E', { skip: 0 }); group(2, 64.2, 67.6, 45.8, 48.2, 4.4, 'E'); group(3, 69.9, 73.3, 45.3, 48.7, 5.2, 'E', { skip: 2 }); group(4, 70.7, 73.3, 51.2, 54.6, 6.0, 'N', { side: true }); group(5, 70.7, 73.3, 57.1, 60.5, 6.8, 'N', { skip: 0 }); }
    if (!TV.has('wallne') && !TV.has('otorii9')) for (const [a, k] of [[44.6, 'a'], [49.4, 'b']]) box(`otorii-post-${k}`, 58.48, 59.12, a - 0.32, a + 0.32, -0.05, 8.45, 'wood', 'mono', { part: '大鳥居の柱' }); // 12/06：大鳥居の柱に当たり（見た目だけだった）。?tv=otorii9 で前
    // 高さは 4.2 → 4.4 → 5.2 → 6.0 → 6.8（三段目は 6.9）。最初は 4.4 から 0.8 m ずつ上げた（2 組目 5.2 m）。笠木は下が空いているので追手は地面からよじ登れず、1 組目で止まって撃つと 6/6 生き残った。
    //   2 組目を 4.4 m にして、北の灯籠（3.5 m・地面からよじ登れる）から追手が跳び移れる高さ（差 1.0 m まで）にした。
    //   1 組目は回廊の屋根の東の縁（東経 56）にじかに付ける（追手が屋根から歩いて入る）。2.3 m 離すと、追手は 1 体ずつ跳ぶか石柱をよじ登るしかなく、真下に溜まって撃たれた（石柱を足しても 12 回中 7 回生き残り）。 // 3 組目は曲がり角なので 3.4 m 角（2.4 m 幅だと、降りて 90° 曲がって跳ぶ間に外へ流れた）
    // 東回廊の内側の石段：中庭 → 東回廊の屋根。切り欠きだけだと、東回廊で止まって撃つと 2分生き残れた（2/6）。
    if (STAIRS) stairs('stair-ring-e', 'N', 43.4, 36.6, 50.4, 52, 0, R, DEEP); else pillars('pillar-ring-e', [43, 41, 39].map((n, i) => [CORNER ? 50.25 : 51, n, [1.5, 2.6, 3.7][i]]), '中庭の石柱（東回廊へ）');
    // 登廊：東僧房（北）の棟（6.1 m）→ 五重塔の三層（10.6 m）。三層・四層は、離れた屋根から歩いて上がる道がないと追手が届かない（v2 で実測。v5 でも外すと三層 2/6）。
    const SLIDE4 = !TV.has('nogim') && !TV.has('noslide4') && !FLING, SLIDE4_END = 78.2;
    { const from = 83.6, to = 72, h0 = R + RISE, h1 = 10.6; let n = Math.ceil((h1 - h0) / 0.29);
      const onGrid = k => { for (let i = 1; i < k; i++) { const v = from + (to - from) * i / k; if (Math.abs(v - Math.round(v)) < 0.055) return true; } return false; };
      for (let x = 0; x < 8 && onGrid(n); x++) n++;
      for (let i = 0; i < n; i++) { const a0 = from + (to - from) * i / n, top = h0 + (h1 - h0) * (i + 1) / n; box(`noboriro-${i + 1}`, a0, a0 + (to - from) / n, 36, 37.6, top - 0.3, top, 'wood', 'beam', { part: '登廊（東僧房の棟 → 五重塔の三層）', stair: 'noboriro', ...(SLIDE4 && a0 < SLIDE4_END ? { slide: { axis: 'x', grade: (h1 - h0) / (from - to), dx: 1, dz: 0 } } : {}) }); } }
    // ── 綱（人だけ・下り一方通行）。終点は立たせたい所の約 3 m 手前 ─────────────────────
    if (PEAK) zips.push({ id: 'zip-peak-pagoda', a: [88.2, 58.6, 15.9], b: [71.1, 37.0, 13.6], name: '山頂 → 五重塔 四層' }); // v15：向きを逆にした（前は 五重塔 四層 → 奥の院）
    else zips.push({ id: 'zip-pagoda-okunoin', a: [70.6, 36.6, 13.6], b: [83.2, 55.0, 9.2], name: '五重塔 四層 → 奥の院' });
    zips.push({ id: 'zip-pagoda-kondo', a: [60.5, 32, 10.6], b: HIP ? [41.4, 32, KONDO + KONDO_RISE] : [42.3, 32, 6.2], name: HIP ? '五重塔 三層 → 金堂の棟' : '五重塔 三層 → 金堂の屋根' }); // v11：寄棟にしたので終点を棟の東の端へ（軒に降ろすと、放された勢いで斜面の最初の段に当たって止まった）
    // v13：五重塔の四層から、金堂の屋根の上（足もとで約 2 m 上）を越えて、西回廊の屋根 → 鐘楼へ。水平 40 m・落差 8.3 m。降りた先の鐘楼に撞木の大スイング。
    if (!TV.has('nolongzip')) zips.push({ id: 'zip-pagoda-bell', a: [60.3, 33.5, 13.6], b: TV.has('smallhalls') ? [20.5, 27.0, 5.3] : [20.5, 25.0, 5.3], /* v16：金堂を上げたので、綱を少し南へ（西の軒で足もとの余裕が 0.07 m になった） */ land: R, name: '五重塔 四層 → 金堂の上を越えて → 鐘楼' });
    zips.push({ id: 'zip-okunoin-kodo', a: PEAK ? [82.8, 54.8, 9.2] : [83, 57, 9.2], /* v15：奥の院の南西の角へ。まんなかにあると、山頂への岩へ跳んだときに綱をつかんで講堂へ運ばれた（綱の起点の 2 m 以内で跳ぶとつかむ） */ b: HIP ? [45.2, 52.5, STEP + KODO_RISE] : [46.5, 52, STEP], name: HIP ? '奥の院 → 講堂の棟' : '奥の院 → 講堂の屋根' });
    barrels.push({ id: 'barrel-kondo', e: 29.5, n: 21.4, h: 0, land: [29.8, 26.6, R], name: '中庭の樽 → 金堂の下の屋根' });

    hooks.push({ id: 'hook-gate', at: [36, 5.8, GU + GR + 1.5], name: '山門の楼' }); hooks.push({ id: 'hook-kondo', at: [36, TV.has('kondohook265') ? 26.5 : 25.2, 6.1], name: '金堂の正面' }); /* v7：N 26.5 → 25.2。26.5 だと降りる先が金堂の壁に近すぎて、着地の助けが手前の石段へ引き戻した（中庭・中門から実測） */
    /* 12/06：回廊より西（池の塀の外の路地と僧房の院）には、地面から高台へ戻る手段が無かった（docs/TEMPLE_WEST_HOOKS_2026-12-06.md）。 */
    if (!TV.has('nowesthooks')) { hooks.push({ id: 'hook-pondgate', at: [-12.5, 27.0, 4.9], name: '池の門の屋根' }); hooks.push({ id: 'hook-benten', at: [4, 11.8, 4.9], name: '弁天堂' }); /* 置き場所は tools/temple/hook-site-search.cjs（戻る手段の無い地面を多く覆う、幅 5.5 m 以上の面）。台の縁に置くと遠くから引いたとき勢いで飛び越えるので、面の中ほど */ }
    hooks.push({ id: 'hook-bell', at: [12.5, 26.5, TV.has('bellhook61') ? 6.1 : 5.0], name: '鐘楼' }); /* v7：6.1 → 5.4 m。6.1 だと引かれる途中で頭が鐘楼の屋根（8.0 m）に当たり、勢いが落ちないまま台を飛び越えた（西回廊から実測） */ hooks.push(PEAK ? { id: 'hook-peak', at: [88.6, 59.2, 17.4], name: '山頂' } : { id: 'hook-okunoin', at: [86.5, 57, 10.7], name: '奥の院' });

    // v15：開始位置を山門の楼の棟に（境内を北に見渡す。本線の起点）。前は五重塔の初層。?tv=startpagoda で前の位置。
    starts.push({ id: 'sanmon', at: [36, 5.8, GU + GR], face: [36, 32], name: '山門の楼', default: !TV.has('startpagoda') });
    starts.push({ id: 'pagoda', at: [70.5, 32, R], face: [36, 32], name: '五重塔 初層', default: TV.has('startpagoda') });
    starts.push({ id: 'bell', at: [12.5, 26.5, R], face: [36, 32], name: '鐘楼' });
    starts.push({ id: 'chumon', at: [36, 17, R + CHUMON_RISE], face: [36, 32], name: '中門の棟' });
    starts.push({ id: 'kodo', at: [36, HIP ? 52.5 : 51.5, STEP + KODO_RISE], face: [36, 32], name: '講堂の棟' });
    starts.push({ id: 'wmonk', at: [-2.2, WIDE || TV.has('v7') ? 50 : 46, R + RISE], face: [36, 32], name: '西僧房（二）の棟' }); // v8：2 棟に分けたので南の棟
    starts.push({ id: 'emonk', at: [84.2, WIDE || TV.has('v7') ? 30 : 26.5, R + RISE], face: [36, 32], name: '東僧房（北）の棟' }); // v8：2 棟に分けたので南の棟
    starts.push({ id: 'kondo-low', at: [36, 26.2, R], face: [36, 10], name: '金堂の下の屋根' });

    // ══ 12/05：足場を絞る＋堂の中を通る（docs/TEMPLE_FOOTING_PLAN_2026-12-05.md）══════════════════════════
    // 測ると、3 m 以上の足場の 77% が「跳ばずに歩ける 100 ㎡ 以上の面」の上で、跳び移りは旧市街の約半分だった（tools/temple/footing.cjs）。
    // 屋根を細くしても歩きでは縁から落ちない（段を付けても自動でよじ登る）ので、「切る」と「広い屋根を塀の線に置き換える」で絞る。
    // ?tv=wide で STEP 1・2 の前の形、?tv=noinside で堂の中を詰めたまま（STEP 3 の前）。
    // 切れ目の縁は整数の座標から 0.3 か 0.7 ずらす：追手の経路の点（1 m の格子・縁から 0.3 m 以上内側）の間が 4 m になり、追手も跳べる（塔の初層 ↔ 西回廊と同じ）。
    const INSIDE = !TV.has('noinside'), whole = {};
    const drop = test => { for (let i = solids.length - 1; i >= 0; i--) if (test(solids[i])) solids.splice(i, 1); };
    // 箱から (e0〜e1, n0〜n1, h0〜h1) をくり抜く。残りは最大 6 個の箱に分ける（種類・印はそのまま）。元の外形は whole に残す（見た目の皮が使う）。
    const carve = (test, e0, e1, n0, n1, h0, h1) => { const out = [];
      for (let i = solids.length - 1; i >= 0; i--) { const s = solids[i]; if (!test(s)) continue;
        if (s.e1 <= e0 || s.e0 >= e1 || s.n1 <= n0 || s.n0 >= n1 || s.h1 <= h0 || s.h0 >= h1) continue;
        const base = s.id.split('#')[0]; if (!whole[base]) whole[base] = { id: base, e0: s.e0, e1: s.e1, n0: s.n0, n1: s.n1, h0: s.h0, h1: s.h1, kind: s.kind, type: s.type };
        solids.splice(i, 1); const piece = (k, a) => { const p = { ...s, ...a, id: `${base}#${(carve.n = (carve.n || 0) + 1)}` }; if (p.ring && p.h1 < s.h1 - 0.01) p.ring = { ...p.ring, v0: p.h1, v1: p.h1 }; /* 上を削った瓦の段は、削った高さで平らに塗る（元の傾きのままだと、くぼみが見えず瓦に足が埋まった） */ if (p.e1 - p.e0 > 0.01 && p.n1 - p.n0 > 0.01 && p.h1 - p.h0 > 0.01) out.push(p); };
        piece(0, { e1: e0 }); piece(1, { e0: e1 });                                     // 東西の外
        const E0 = Math.max(s.e0, e0), E1 = Math.min(s.e1, e1);
        piece(2, { e0: E0, e1: E1, n1: n0 }); piece(3, { e0: E0, e1: E1, n0: n1 });     // 南北の外
        const N0 = Math.max(s.n0, n0), N1 = Math.min(s.n1, n1);
        piece(4, { e0: E0, e1: E1, n0: N0, n1: N1, h1: h0 }); piece(5, { e0: E0, e1: E1, n0: N0, n1: N1, h0: h1 }); } // 上下の外
      solids.push(...out); };
    const idIs = (...ids) => s => ids.includes(s.id.split('#')[0]);
    const footprint = [];  // STEP ごとに変えた範囲（設計書の図と検査が読む）
    if (!WIDE) {
      // STEP 1-a：外周の築地塀に切れ目（幅 3 m・胴ごと地面まで）。奥は崖の壁なので外へは出られない。
      const cutE = (id, a) => { carve(idIs(id, id + '-cap'), a, a + 3, -99, 99, -99, 99); footprint.push({ step: 1, what: '塀の切れ目', e: [a, a + 3], id }); };
      const cutN = (id, a) => { carve(idIs(id, id + '-cap'), -99, 99, a, a + 3, -99, 99); footprint.push({ step: 1, what: '塀の切れ目', n: [a, a + 3], id }); };
      //   v7b：切れ目は長い塀 1 本に 1〜2 か所だけ（区間を 22 m 以上残す）。14 か所にしたら、区間が短くなって同じ区間の上に追手の出現の候補が無くなり、
      //   止まって撃つと外周の塀（北）で 2 分生き残る回が出た（8 回中 2 回・最初の追手 27 秒）。東の塀（38 m）は切らない。
      //   西の塀の切れ目（北緯 32.7）も、切れ目の端で止まって撃つと 2 分生き残る回が出た（北から来る追手が切れ目で 1 体ずつ跳んで撃たれる）ので切らない。
      cutE('outer-s-w', -1.3); cutE('outer-s-e', 65.7);
      for (const a of [2.3, 39.3]) cutE('outer-n', a); // 東経 60〜72 は灯籠渡りの着地なので切らない
      // STEP 1-b：池まわり（弁天堂・池の門の屋根・渡廊・池の塀が一続きの 274 ㎡ だった）を、渡廊の 2.7 m の跳びで切る。
      //   v7b：池の塀と池の門の屋根の間も切ったら、池の門の屋根（下が空いていて追手がよじ登れない）が跳んでしか来られない島になり、止まって撃つと 8 回とも 2 分生き残った。塀はつないだまま。
      carve(idIs('roka'), -99, 99, 26.8, 29.5, -99, 99); drop(s => s.id === 'roka-post-3w' || s.id === 'roka-post-3e');
      footprint.push({ step: 1, what: '池の切れ目', list: ['渡廊 北緯 26.8〜29.5'] });
      // STEP 1-c：講堂へ歩いて上がる石段は東の 1 本を外す（北回廊の屋根から 1.6 m のよじ登りで上がる。人も追手も登れる高さ）。
      //   v7e：2 本とも外すと、開始位置の候補「講堂の棟」へ最初の追手が 12 秒を超える回が 16 回中 4 回（最長 15.3 秒）になった。西の 1 本を残すと 1 回（12.6 秒）。
      //   東を残す形は 3 回（最長 15.6 秒）。?tv=nokodostairw で 2 本とも外した形、?tv=kodostaire で東も残す。
      drop(s => (s.stair === 'stair-kodo-e' && !TV.has('kodostaire')) || (s.stair === 'stair-kodo-w' && TV.has('nokodostairw')));

      // v8（本人：跳ぶ所が増えた方が楽しい）：関所にならない切れ目だけを足す＝切れ目の両側に、追手が地面からよじ登れる面か、別の道がある所。
      if (!TV.has('v7')) {
        // 北回廊の屋根に切り欠き 2 つ（幅 3.4 m・底 3.4 m。ほかの 3 辺の切り欠きと同じ。人は跳び、追手は底へ降りて登り直す＝追手の入口にもなる）。
        for (const a of [27.3, 41.3]) { carve(s => /^roof-n-/.test(s.id.split('#')[0]), a, a + 3.4, 44.9, 49.1, NOTCH + 0.01, 99); footprint.push({ step: 8, what: '北回廊の切り欠き', e: [a, a + 3.4] }); }
        // 池の塀（北）のまんなかに切れ目 2.7 m（西は地面で追手がどこからでも登れる。池の門の屋根は南の区間で池の塀とつながったまま）。
        carve(idIs('wall-pond-n', 'wall-pond-n-cap'), -99, 99, 34.7, 37.4, -99, 99); footprint.push({ step: 8, what: '池の塀（北）の切れ目', n: [34.7, 37.4] });
      }
      // STEP 2：僧房 3 棟と経蔵を「院」（築地塀の庭＋まんなかの小さな堂）に。8 × 14 m の平らに走れる屋根が、塀の線と跳び移りになる。
      //   塀：笠 1.4 m・3.5 m（人は下から登れず、追手は登れる）。長い辺のまんなかに門口 3 m（追手も跳べる）。
      //   小堂：軒 3.5 m（塀と同じ。人は庭から登れず、追手は庭のどこからでも登れる）・棟 4.1 m。幅 3.3 m の中に、軒の帯 2 本と棟に経路の点が 1 列ずつ乗るように置いた。
      //   v7b：はじめ軒 4.4 m（塀から 0.9 m 上がる）にしたら、追手は塀から 1 体ずつ跳んで来るしかなく、止まって撃つと小堂の上で 2 分生き残る回が出た（経蔵 5/8）。
      //   v7c：軒を塀と同じにしても、四方を跳びで囲まれた小堂は 1 体ずつ跳んで来る所になった（東僧房（南）3/8）。小堂の片方の端を塀につなげ（歩いて渡れる）、跳ばずに来られる道を 1 本残す。
      //   石柱の 3 連（1.5／2.6／3.7 m）：庭へ落ちた人が塀の上へ戻る道。
      const HALL_EAVE = TV.has('hall44') ? 4.4 : DRUM;
      const yard = (id, part, e0, e1, n0, n1, o) => {
        const g = o.gateN, T = 1.4;
        drop(s => s.id === id || s.gable === id); for (let i = gables.length - 1; i >= 0; i--) if (gables[i].id === id) gables.splice(i, 1);
        for (const k of o.dropAlso || []) drop(s => s.id === k);
        if (ACCENT && o.gone) return;
        if (!ACCENT) {   // 12/27 メリハリ：院の塀は外す（庭にお堂が 1 つ立つ形）
        tsuiji(`${id}-yw1`, e0, e0 + T, n0, o.gateW === false ? n1 : g, `${part}の院の塀`); if (o.gateW !== false) tsuiji(`${id}-yw2`, e0, e0 + T, g + 3, n1, `${part}の院の塀`);
        tsuiji(`${id}-ye1`, e1 - T, e1, n0, o.gateE === false ? n1 : g, `${part}の院の塀`); if (o.gateE !== false) tsuiji(`${id}-ye2`, e1 - T, e1, g + 3, n1, `${part}の院の塀`);
        const gs = o.gateS; tsuiji(`${id}-ys1`, e0 + T, gs ? gs : e1 - T, n0, n0 + T, `${part}の院の塀`); if (gs) tsuiji(`${id}-ys2`, gs + 3, e1 - T, n0, n0 + T, `${part}の院の塀`);
        const gn = o.gateNorth; tsuiji(`${id}-yn1`, e0 + T, gn ? gn : e1 - T, n1 - T, n1, `${part}の院の塀`); if (gn) tsuiji(`${id}-yn2`, gn + 3, e1 - T, n1 - T, n1, `${part}の院の塀`);
        }
        const [a0, a1, h0n, h1n] = o.hall;
        flat(`${id}-hall`, a0, a1, h0n, h1n, HALL_EAVE, 'wall', `${part}の小堂`); gable(`${id}-hall`, a0, a1, h0n, h1n, HALL_EAVE, 0.6, `${part}の小堂`, 'N', { band: 1.0, rw: 0.35 });
        if (o.pillars) pillars(`${id}-pillar`, o.pillars, `${part}の院の石柱`);
        for (const [k, ge0, ge1, gn0, gn1] of o.gatehouses || []) tsuiji(`${id}-gh-${k}`, ge0, ge1, gn0, gn1, `${part}の院の門の屋根`);
        footprint.push({ step: 2, what: '院', id, part, e: [e0, e1], n: [n0, n1], hall: o.hall });
      };
      yard('emonk-s', '東僧房（南）', 80, 88.4, 7, 20, { gateN: 12.7, hall: [ACCENT ? 80.4 : 82.4, 85.7, 11, 18.6], /* 12/27：庭に 1 つだけの茶室。御神木のフックで飛んで来た人を受ける幅に広げた（前は塀が受けていた） */ pillars: ACCENT ? [[82, 9, 2.6], [84, 9, 1.5]] /* 3 段め（3.5 m）は、1 体ずつしか来られず止まって撃つと 8 回中 1 回が 2 分 → 2 段にして、2.6 m から茶室へ跳ぶ */ : [[82, 9, 3.7], [84, 9, 2.6], [86, 9, 1.5]] });
      yard('wmonk-a', '西僧房（一）', -18.4, -10, 43, 57, { gateN: 48.7, hall: [-15.7, -12.4, 47.5, 55.6], pillars: [[-16.4, 45, 3.7], [-14.4, 45, 2.6], [-12.4, 45, 1.5]], gatehouses: TV.has('v7') ? [['e', -10, -8.4, 44.5, 48.7]] : [['e', -10, -8.4, 44.5, 48.7], ['e2', -10, -8.4, 51.7, 55.9]] }); // v8：西僧房（二）を 2 棟に分けたので、北の棟の前にも門の屋根（追手が 0.9 m 跳べる道。無いと北の棟で止まって撃つと 12 回中 1 回が 2 分）
      // 西僧房（三）は幅 7.4 m だと庭が狭すぎる（小堂の脇の路地が 0.6 m）ので、西へ 1 m 広げて他と同じ 8.4 m に。東は回廊へ跳ぶ受けの門の屋根。
      yard('wmonk-c', '西僧房（三）', 4.6, 13, 43, 57, { gateN: 48.7, hall: [7.3, 10.6, 47.5, 55.6], pillars: [[6.6, 45, 3.7], [8.6, 45, 2.6], [10.6, 45, 1.5]], gatehouses: [['e', 13, 14, 43, 47]], gone: true });
      // 経蔵：東は下屋（池の塀へ跳ぶ受け）を残すので、門口は西と北（池の門の屋根の下へ抜ける）。南の下屋は外す。
      // 12/06：経蔵の院だけ庭から上がる道が無かった（ほかの院は石柱の 3 連）。小堂が庭をほぼ埋め、塀との間が 1〜1.6 m なので 3 連は入らない。
      //   北東の隅（北の門口の東、東の細い路地の口）に 1.5 m の石柱を 1 本：そこから北の塀・東の塀の笠（3.5 m、差 2.0 m）へ。?tv=nosutrapillar で外す。
      yard('sutra', '経蔵', -19, -11, 13, 23, { gateN: 16.7, gateE: false, gateNorth: -16.7, hall: [-16.6, -13.3, 14.4, 20], dropAlso: ['sutra-low'], pillars: TV.has('nosutrapillar') ? null : [[-13.0, 20.8, 1.5]] });
    }

    // ══ 12/27 メリハリ（ACCENT。docs/TEMPLE_ACCENT_2026-12-27.md）：足場をやめる ══
    if (ACCENT) {
      const base = s => s.id.split('#')[0].replace(/-cap$/, ''), gone = new Set(['outer-s-w', 'outer-s-e', 'outer-w', 'outer-n', 'outer-e', 'wall-east-w', 'wall-east-e', 'pillar-gate-east-1',
        'wall-pond-s0', 'wall-pond-n', 'wall-north-w', 'wmonk-c-low', 'pillar-kondo-e-1', 'pillar-kondo-e-2', 'pillar-kondo-e-3']);
      drop(s => gone.has(base(s)));
      // 外周の塀 → 崖の面に付いた塀（厚さ 0.4 m の壁と、0.5 m の瓦の庇）。上は崖の見えない壁が続き、乗る面が無い＝乗れそうにも見えない。
      const face = (id, e0, e1, n0, n1) => { const ns = e1 - e0 < n1 - n0, west = ns && e0 < 0, south = !ns && n0 < 30, D = 0.4, C = 0.5, cut = w => ns ? (west ? [e0, e0 + w, n0, n1] : [e1 - w, e1, n0, n1]) : (south ? [e0, e1, n0, n0 + w] : [e0, e1, n1 - w, n1]);
        box(id, ...cut(D), DEEP, 3.25, 'wall', 'mono', { part: '崖ぎわの築地塀（乗れない）' }); box(id + '-cap', ...cut(C), 3.25, 3.5, 'roof', 'mono', { part: '崖ぎわの築地塀（乗れない）', tsuiji: id });
        box(id + '-sky', ...cut(C), 3.5, 40, 'void', 'mono', { part: '崖の上の見えない壁', hidden: true }); };
      face('rim-s-w', W_E + 0.6, 30, 2.6, 4.4); face('rim-s-e', 42, E_E - 0.6, 2.6, 4.4); face('rim-w', W_E + 0.6, W_E + 2.4, 2.6, 61.4); face('rim-n', W_E + 0.6, 76, 59.6, 61.4); face('rim-e', E_E - 2.4, E_E - 0.6, 2.6, 43);
      // 北の長屋（下屋）：講堂の天井裏の抜け穴から北へ飛び出した人が着く所（前は外周の塀の上）→ 西へ走って 2.7 m 跳ぶと西僧房（二）の下屋。北の庭の足場はこれ 1 つ。
      flat('nagaya-low', 4.7, 16.7, 58.3, 61, DRUM, 'wood', '北の長屋（下屋）');
      // 西僧房（一）の下屋を、石柱の頭まで北へ延ばす（小堂 → 3.1 m 跳ぶ → 下屋 → 渡り廊下の梁。塀が無くなった分のつなぎ）
      const low = solids.find(s => s.id === 'wmonk-a-low'); if (low) low.n1 = 44.4;
      for (const [k, n] of [['s', 38.9], ['n', 39.8]]) box('gate-north-post-' + k, -0.6, -0.3, n, n + 0.3, -0.05, 3.1, 'post', 'mono', { part: '池の北の門の柱' });
      // 池の北の門の屋根は西へ 2.7 m 延ばしてある（gate-north）：渡廊 → 門 → 1.4 m 跳ぶ → 西僧房（二）の下屋。塀 1 本の代わり。
      footprint.push({ step: 15, what: 'メリハリ', gone: [...gone] });
    }

    // STEP 3：堂の中を通る道。軒の下の列（外から 3 m）は埋めたまま残す：中を抜くと、その列で追手のよじ登りの辺が消えて屋根が安全地帯になる。
    //   扉は付けない（開いたまま）。追手も人と同じに通れる（旧市街の「入るまで追手は入れない」決まりは持ち込まない）。
    if (INSIDE) {
      const KL = idIs('kondo-low'), KLALL = s => /^kondo-low(-[wesn]\d+)?$/.test(s.id.split('#')[0]);
      // 金堂：基壇（1.2 m）の上の部屋 14 × 8 m（上の堂の真下、天井 4.6 m）。南・北・東に口（高さ 2.7 m。外の 3 m は軒の下を抜けるトンネル）。
      carve(KL, 29, 43, 28, 36, 1.2, 4.3);
      carve(KL, 34.5, 37.5, 25, 28, 1.2, 3.9); carve(KL, 31.5, 34.5, 36, 39, 1.2, 3.9); carve(KL, 43, 46, 28, 30.8, 1.2, 3.9);
      // 北の口の外に、基壇（1.2 m）から庭へ降りる石段。歩きでは縁から落ちないので、段が無いと口の外で止まった。北の口は灯籠（北）の正面を避けて西寄り。
      //   v7b：東の口の石段は外した（灯籠（東）の南の面をふさぎ、止まって撃つと灯籠で 2 分生き残る回が出た）。東の口からは基壇の縁を跳んで降りる。
      stairs('stair-kondo-n', 'N', 41.6, 40, 31.6, 34.4, 0, 1.2, DEEP);
      // 南東の隅の脇壇（1.0 m）の真上を、下の屋根まで抜く（破れ屋根）。人は脇壇から 2.5〜2.9 m よじ登って屋根へ。
      //   西の面（北緯 30〜34）に開けると、石幢から跳んで来た人の着地点（軒から 1.5 m 内側）が穴になった。南の面の東寄り（参道の正面の口と東の口の間）に開ける。
      carve(KLALL, 39.5, 43, 26.5, 28, 1.2, 99);
      // v7d：穴は人だけ。脇壇を mono（上に追手の経路の点を作らない）にして、追手は穴を上りも下りもしない（堂の中は口から通る）。
      //   追手も穴をよじ登れる形（?tv=holeup）は、止まって撃つと破れ屋根の縁で 12 回中 1 回が 2 分（追手が穴を 1 体ずつ登って来て撃たれる。堂の中が無い形は最長 55 秒）。
      //   穴を広げる（5.4 m）と 2/12、脇壇を 1.6 m に上げても 1/8 で直らなかった（本人と合意して人だけに。docs/TEMPLE_FOOTING_PLAN_2026-12-05.md の 8 章）。
      box('kondo-wakidan', 39.5, 43, 26.5, 28, 1.2, 2.2, 'wood', TV.has('holeup') ? 'slab' : 'mono', { part: '金堂の脇壇（破れ屋根の下）' });
      box('kondo-dais', 32, 40, 30.5, 33.5, 1.2, 2.2, 'wood', 'slab', { part: '金堂の須弥壇' }); if (TV.has('in8')) box('kondo-buddha', 34.5, 37.5, 31, 33, 2.2, 3.8, 'gold', 'mono', { part: '金堂の本尊' });
      else { // v9：本尊は光背・天蓋まで当たりで包む（上に乗ると天蓋の瓔珞に頭が埋まった）。脇侍は置かない（当たり無しだと体が像を抜け、当たりを付けると須弥壇の奥が関所になって 12 回中 1 回が 2 分）。
        if (TV.has('zushi0')) box('kondo-buddha', 34.5, 37.5, 30.85, 33.2, 2.2, 6.85, 'gold', 'mono', { part: '金堂の本尊' });
        // v10：本尊は厨子（屋根の付いた箱。前は格子）に納める。当たり＝見た目の箱（v9 は天蓋の下まで見えない柱だった）。上（5.3 m）は乗れて、追手も須弥壇から登れる（slab）。
        //   人は高窓（4.6 m）から 3.4 m 跳んで厨子の屋根へ → 反対の高窓へ（追手は跳べない間＝人だけの空中の渡り）。?tv=zushi0 で v9b。
        else box('kondo-zushi', 33.9, 38.1, 31.0, 33.2, 2.2, 5.1, 'wood', 'slab', { part: '金堂の厨子' }); } // 幅 4.2 m・高さ 5.1 m：高窓の内の縁から 3.4 m・0.5 m 上（4.1 m・0.7 m では届かず須弥壇へ落ちた）
      // 講堂：中庭の北の壁（回廊の壁 4 m ＋ 講堂の壁）を抜けて、中で東か西へ。部屋 21 × 8 m・天井 3.4 m。
      const KD = idIs('kodo'), RN = idIs('ring-n-b');
      carve(KD, 25.5, 46.5, 48.5, 56.5, 0, 3.4); carve(RN, 25.5, 46.5, 48.5, 49, 0, 3.4);
      carve(RN, 34.5, 37.5, 45, 49, 0, 3.4); carve(KD, 34.5, 37.5, 47, 48.5, 0, 3.4);
      // 石段（北緯 49〜53）を残した側の口は北へずらす
      { const w = TV.has('nokodostairw') ? 51.5 : 53.6, e = TV.has('kodostaire') ? 53.6 : 51.5; carve(KD, 24, 25.5, w, w + (w > 52 ? 2.8 : 3), 0, 3.0); carve(KD, 46.5, 48, e, e + (e > 52 ? 2.8 : 3), 0, 3.0); }
      box('kodo-dais', 32, 40, 54.5, 56.5, 0, 1.0, 'wood', 'slab', { part: '講堂の須弥壇' }); if (!TV.has('in8') && !TV.has('zushi0')) box('kodo-zushi', 35, 37, 54.5, 55.8, 1.0, 3.0, 'wood', 'slab', { part: '講堂の厨子' }) /* slab：上に人が立てるので追手も（mono だと追手の来られない台。12/06 nonav-scan） */; else box('kodo-buddha', 35, 37, TV.has('in8') ? 54.9 : 54.5, TV.has('in8') ? 56.3 : 55.8, 1.0, TV.has('in8') ? 2.4 : 3.4, 'gold', 'mono', { part: '講堂の本尊' }); // 本尊の見た目に当たりを付ける（無いと須弥壇の上で体が本尊に埋まった）
      footprint.push({ step: 3, what: '金堂の中', room: [29, 43, 28, 36], hole: [39.5, 43, 26.5, 28] }, { step: 3, what: '講堂の中', room: [25.5, 46.5, 48.5, 56.5] });
      // ── v9（12/05 夕）：堂の中の見直し。中で跳ぶ・高さを変える道を足す。?tv=in8 で v8 の中。────────────
      if (!TV.has('in8')) {
        // 金堂：上の堂の中を吹き抜けに（天井 6.9 m）。東西の妻に高窓（敷居 5.05 m＝下の屋根の壁ぎわの踏み面と同じ）。
        //   敷居は 4.6 m（外の踏み面 5.05 m から 0.45 m 下がる）。5.05 m にすると窓の高さが 1.85 m しかなく、屋根から入ろうとすると上の屋根へよじ登った（12/05 実測）。
        //   人：須弥壇（2.2 m）の端から 1.5 m 跳んで高窓の敷居をつかみ、下の屋根へ抜ける（堂の中 → 屋根の 2 本目・3 本目の道）。
        //   追手：下の屋根から高窓を通って堂の中へ飛び降りられる。中から高窓へは上がれない（敷居の下は空き）。外を回る。
        carve(idIs('kondo-up'), 30.5, 41.5, 29.5, 34.5, R, 6.9);
        for (const [e0, e1, s, nm] of [[29, 30.5, 'w', '西'], [41.5, 43, 'e', '東']]) { carve(idIs('kondo-up'), e0, e1, 30.8, 33.2, R, 6.9); box(`kondo-win-${s}`, e0, e1, 30.8, 33.2, R - 0.3, R, 'wood', 'slab', { part: `金堂の高窓（${nm}）` });
          carve(KLALL, s === 'w' ? 26.6 : e1, s === 'w' ? e0 : 45.4, 30.8, 33.2, R, 99); } // 窓の前の踏み面も 4.6 m に（溝）。5.05 m の段のままだと窓の上の屋根へよじ登った
        // 講堂：天井裏（床 3.6・天井 6.0 m）。須弥壇の上の天井板が外れていて（北緯 54.8〜55.8）、須弥壇（1.0 m）から 2.6 m よじ登る。
        //   天井裏の南の端は、北回廊の切り欠き 2 つ（東経 27.3〜30.7・41.3〜44.7、底 3.4 m）へ口が開く。屋根から切り欠きへ降りて、講堂の下をくぐって反対の切り欠きへ。
        //   追手は 3 か所（切り欠き 2 つ・須弥壇）から入れる。床は slab（講堂の箱は mono で、そのままでは上に追手の経路の点ができない）。
        //   天井板の縁だけではつかめない（下に壁の面が要る）。本尊の後ろに来迎壁（須弥壇の上 1.0 → 3.6 m）を立て、その上へよじ登る。
        const ATT = 3.6, ATTC = 6.0;
        carve(KD, 25.5, 46.5, 48.5, 56.5, 3.4, ATTC);
        //   穴は須弥壇の内側だけ（東経 33〜39・北緯 54.8〜55.8）。須弥壇の縁の真上に天井板の縁があると、須弥壇から跳んで降りるたびに天井板をつかんで天井裏へ上がった。
        box('kodo-attic', 25.5, 46.5, 48.5, 54.8, 3.4, ATT, 'wood', 'slab', { part: '講堂の天井裏' });
        box('kodo-attic-w', 25.5, 33, 54.8, 56.5, 3.4, ATT, 'wood', 'slab', { part: '講堂の天井裏' }); box('kodo-attic-e', 39, 46.5, 54.8, 56.5, 3.4, ATT, 'wood', 'slab', { part: '講堂の天井裏' });
        box('kodo-raigo', 33, 39, 55.8, 56.5, 1.0, ATT, 'wood', 'slab', { part: '講堂の来迎壁' });
        for (const a of [27.3, 41.3]) carve(KD, a + 0.1, a + 3.3, 47, 48.5, ATT, 5.79);
        // v10：天井裏の床に 2 か所、天井板の抜けた所（東西 2.6 m・南北 5.1 m）。人は跳び越える（北の端を回っても行ける）。?tv=attic9 で v9。
        const ATTGAP = TV.has('attic9') ? [] : [[31.3, 33.9], [38.1, 40.7]];
        if (kodoVent) {
          for (const gap of ventGaps) carve(idIs('kodo-attic', 'kodo-attic-w'), ...gap, 3.3, 3.7);
          // The passage turns inside the thickness of the west wall and opens to the north.
          carve(KD, 24.12, 25.5, 54.32, 55.68, 3.48, 4.33);
          carve(KD, 24.12, 25.48, 55, 58, 3.48, 4.33);
          bars.push({ id: gripId, e: gripE, n: gripN, h: gripH, dE: -1, dN: 0, width: 1.35 });
          if (KODO_ROOM) {
            // 屋根の段（瓦の段の当たり。見た目は隠れている）は、上の面から 0.3 m は残す（屋根の上を歩く当たりを抜かない）。
            //   東の端（天井裏の東の端 46.3 まで）も削る：振っている間、後ろのカメラが低い天井に当たって人に寄りすぎた（連続写真）。
            const ROOFSTEP = s => /^kodo-([nsew]\d+|ridge)$/.test(s.id.split('#')[0]);
            for (const [e0, e1, n0, n1, top] of [[26.0, 46.3, 53.35, 54.8, 7.1], [26.0, 46.3, 54.8, 55.7, 6.75]]) {   // 鉄棒のまわり／北の端（屋根が低い）
              carve(idIs('kodo'), e0, e1, n0, n1, 5.5, top);
              for (const r of solids.filter(r => ROOFSTEP(r) && r.e1 > e0 && r.e0 < e1 && r.n1 > n0 && r.n0 < n1 && r.h0 < top && r.h1 - 0.3 > 5.5))
                carve(x => x === r, e0, e1, n0, n1, 5.5, Math.min(top, r.h1 - 0.3));
            }
          }
        }
        for (const [g0, g1] of ATTGAP) carve(idIs('kodo-attic'), g0, g1, 48, 53.6, 3.3, 3.7); // 北の 1.2 m（穴の手前）と北の通り（来迎壁の上）は切らない：南北いっぱい切ると、まんなかの区切りが追手の来られない島になり、止まって撃つと 12 回中 12 回が 2 分（2.6 m の隙間を追手が跳ばなかった） // 上は講堂の軒の段（5.8 m）の真下まで。低いと口の前に回廊の朱の柱が立った（柱の裏に壁があると判定）
        for (const c of pagodaCuts) carve(idIs('pagoda-body'), ...c);
        if (pagodaInfo) footprint.push({ step: 10, what: '五重塔の中', ...pagodaInfo });
        else if (pagodaCuts.length) footprint.push({ step: 9, what: '五重塔の初層の中', room: [64, 68, 30, 34], floor: 0.25, ceil: 12.4, window: pagodaCuts[3], extra: pagodaCuts.slice(4).map(c => [...c, c[1] - c[0] < 1.5 ? 'E' : 'N']) });
        footprint.push({ step: 9, what: '金堂の吹き抜けと高窓', room: [30.5, 41.5, 29.5, 34.5], windows: [[29, 30.5], [41.5, 43]] }, { step: 9, what: '講堂の天井裏', attic: [25.5, 46.5, 48.5, 56.5, ATT, ATTC], hatch: [33, 39, 54.8, 55.8], raigo: [33, 39, 55.8, 56.5], gaps: ATTGAP, gapN: 53.6 });
      }
    }

    if (pagodaVent) {
      if (secondFloor) {
        ropes.push({ id: towerRopeId, park: [72.45, towerBar.n, towerFloor], dE: 1, dN: 0, alpha: 44,
          mast: [80.5, 28.7, 4.6] });
      } else bars.push(towerBar);
      // A shallow timber link between the two gables. The alley stays open below it.
      const link = (id, e0, e1, n0, n1, h0, h1, kind) =>
        box('emonk-vent-' + id, e0, e1, n0, n1, h0, h1, kind, 'slab', { part: '東僧房の渡り廊下' });
      link('floor', 86.3, 88.3, 29.7, 32.7, 3, 3.23, 'wood');
      link('cap', 86.3, 88.3, 29.7, 32.7, 4.08, 4.6, 'roof');
      link('back', 88.04, 88.3, 29.7, 32.7, 3.23, 4.08, 'wood');
      link('south', 86.3, 88.04, 29.7, 30.35, 3.23, 4.08, 'wood');
      link('corner', 86.3, 86.56, 31.75, 32.7, 3.23, 4.08, 'wood');
      carve(idIs('emonk-n2'), 86.56, 88.04, 32.7, 40, 3.23, 4.08);
    }

    // ── 遣水：地面を切る。縁は石（幅 0.55 m。地面と同じ高さ＝当たりは続き）で、走っていて縁がどこかが見える ──
    { const GROUND = s => s.kind === 'ground', CURB = 0.55;
      for (const [id, e0, e1, n0, n1] of STREAMS) { const ew = !/^(east|west|monk|court-[we])/.test(id);   // ew：東西に走る道を切る（縁は東と西）
        const [a0, a1, b0, b1] = ew ? [e0 - CURB, e1 + CURB, n0, n1] : [e0, e1, n0 - CURB, n1 + CURB];
        carve(GROUND, a0, a1, b0, b1, POND, 1);
        const curb = (k, ...q) => box(`stream-${id}-curb-${k}`, ...q, POND, 0, 'stone', 'slab', { part: '遣水の縁石', stream: id });
        if (ew) { curb('a', a0, e0, n0, n1); curb('b', e1, a1, n0, n1); } else { curb('a', e0, e1, b0, n0); curb('b', e0, e1, n1, b1); } }
      STREAM_STONES.forEach(([e, n], i) => box(`stream-stone-${i + 1}`, e - 0.6, e + 0.6, n - 0.6, n + 0.6, DEEP, 0, 'stone', 'slab', { part: '遣水の飛び石' }));
      if (STREAMS.length) footprint.push({ step: 13, what: '遣水', streams: STREAMS, stones: STREAM_STONES }); }

    for (const [text, e, n, h] of [['山門', 36, 5.8, GU + GR], ['中門', 36, 17, 6.1], ['金堂', 36, 32, KONDO + KONDO_RISE], ['講堂', 36, 51.5, 7.7], ['五重塔', 66, 32, 17], ['鐘楼', 12.5, 26.5, 4.6],
      ['弁天堂', 4, 13.7, 4.5], ['経蔵', -15, 18, 6.1], ['奥の院', 86.5, 57.3, 9.2], ['雲の池', 5, 20, -1.8]]) labels.push({ text, e, n, h });

    // ── 12/26 鉄棒と滑る坂（docs/TEMPLE_GIMMICKS_2026-12-26.md。本人「旧市街にあるような、鉄棒とかスライディングできるスポットあんまりなくない？」「マップの景観に馴染む形で」。?tv=nogim で前）──
    //   鉄棒は「そこにあって自然な建物の横木」にする。④ 滑り板 → 鳥居 → 裏山 → ③ 滑滝 → 滝見の鳥居 → 講堂の屋根、が 1 本でつながる（設計書 5 章）。?tv=nofling の形は 3 章まで。
    const GIM = !TV.has('nogim');
    // ③ 滑滝：裏山の三段目（6.9 m）から北東の庭へ、湧き水が岩を流れ落ちる坂（長さ 18 m・幅 2.1 m）。石段の上がり切り（N 55）と鳥居の 5 組目（N 57.1）の間を通す。
    //   灯籠渡りの 2 本めの灯籠は外した：同じ所に坂の中ほど（3.1 m）が来るので、灯籠 → 坂 → 外周の塀、と渡れる。
    if (GIM && !TV.has('notaki')) footprint.push({ step: 14, what: '滑滝', ...TAKI, flow: [55.15, 56.75], spring: 81.74, out: 55.4, fall: FLING });
    if (GIM && !TV.has('notaki')) { const K = TAKI, slide = { axis: 'x', grade: (K.h1 - K.h0) / (K.e1 - K.e0), dx: -1, dz: 0 };
      if (FLING) slide.lip = { at: [K.e0 - 36, 32 - (K.n0 + K.n1) / 2], up: K.up }; if (LONG) slide.look = 'carve';
      stairs('namedaki', 'E', K.e1, K.e0, K.n0, K.n1, K.h1, K.h0, DEEP, 'stone', { part: '滑滝', slide }, 0.15);
    }
    // 鳥居の棒（貫のすぐ下）と、柱の当たり。u＝棒に沿う向き。
    const toriiBar = (id, part, Y) => { const uE = -Y.dN, uN = Y.dE; bars.push({ id, e: Y.e, n: Y.n, h: Y.h, dE: Y.dE, dN: Y.dN, width: Y.w, ...Y.bar });
      for (const [k, d, i] of [['w', 1, 0], ['e', -1, 1]]) { const e = Y.e + d * uE * Y.half, n = Y.n + d * uN * Y.half; box(id.split('-')[0] + '-post-' + k, e - 0.2, e + 0.2, n - 0.2, n + 0.2, Y.foot[i], Y.h + 1.85, 'wood', 'mono', { part: part + 'の柱', camThrough: true }); } };
    // ① 山の鳥居：裏山の一段目に立つ鳥居の貫。東僧房（北）の屋根 → 裏山の三段目・奥の院。直線 7 m に、歩くと 38 m の回り道だった。
    if (GIM && !TV.has('noyama')) toriiBar('yama-torii', '山の鳥居', YAMA);
    if (FLING && !TV.has('notaki')) toriiBar('taki-torii', '滝見の鳥居', TAKITORII);
    if (FLING && !TV.has('notaki') && !(typeof location !== 'undefined' && (new URLSearchParams(location.search).get('taki') === '0' || new URLSearchParams(location.search).get('ascent') === '0'))) box('haneki-post', 60.42, 60.78, 56.82, 57.18, 0, 3.54, 'wood', 'mono', { part: '跳ね木の柱', camThrough: true });   // 滝をさかのぼる道（temple-taki.js、?taki=0 で前）
    // ④ 滑り板：五重塔の三層の北東の角から、鳥居へまっすぐ下る磨いた板（長さ 6 m・先は宙に浮く）。斜めの面は持てないので、当たりは小さい段を 3 列に敷く。
    const plank = (id, part, L, skip) => { const m = Math.ceil(L.len / 0.3), q = L.w / 6 * 1.15, slide = { axis: 'd', grade: L.grade, dx: L.dE, dz: -L.dN, lip: { at: [L.e + L.dE * L.len - 36, 32 - (L.n + L.dN * L.len)], up: L.up, to: L.to }, look: L.look };
      for (let i = 0; i < m; i++) for (let j = -1; j <= 1; j++) { const p = L.len * (i + 0.5) / m, o = j * L.w / 3, e = L.e + L.dE * p - L.dN * o, n = L.n + L.dN * p + L.dE * o, top = L.h - L.grade * (p - 0.2);
        if (skip && n + q <= 38.02 && e < 72) continue;   // 三層の縁の上には敷かない
        box(`${id}-${i + 1}-${j + 2}`, e - q, e + q, skip && e - q < 72 ? Math.max(n - q, 38) : n - q, n + q, top - 0.3, top, 'wood', 'beam', { part, slide }); } };
    if (LONG) { const K = KOSHI; box('koshiyane', K.e0, K.e1, K.n0, K.n1, 8.4, K.h, 'wood', 'slab', { part: '講堂の越屋根' });
      plank('kawara', '講堂の滑り板', KAWARA); plank('sobo', '僧房の滑り板', SOBO); toriiBar('hata-sao', '幡竿', HATA); }
    if (SOUTH) { toriiBar('ike-torii', '池の鳥居', IKETORII); plank('tsuri', '弁天堂の滑り板', TSURI); plank('chuban', '中門の滑り板', CHUMON); toriiBar('sando-sao', '参道の幡竿', SANDO); }
    if (FLING && !TV.has('noslide4')) { plank('ita', '滑り板', ITA, true);
      toriiBar('ita-torii', '滑り板の鳥居', ITATORII); }
    // ② 朽ちた渡り廊下：屋根が落ちて柱と梁だけ残った廊下の梁 2 本。西僧房（一）の下屋 → 池の門の屋根を越えて → 経蔵の小堂。
    if (GIM && !TV.has('norouka')) { const L = ROUKA; L.bars.forEach((n, i) => bars.push({ id: 'rouka-' + (i + 1), e: L.e, n, h: L.h + L.up * i, dE: 0, dN: -1, width: L.w }));
      for (const [i, n] of L.posts.entries()) for (const d of [-1, 1]) box(`rouka-post-${i}-${d < 0 ? 'w' : 'e'}`, L.e + d * L.half - 0.15, L.e + d * L.half + 0.15, n - 0.15, n + 0.15, -0.05, i === 2 && d > 0 ? 2.6 : L.h + 0.34 + (i === 3 ? L.up : 0), 'wood', 'mono', { part: '朽ちた渡り廊下の柱' }); }   // 当たりは見た目の柱の頭まで（人の背丈で切ると、見えない頭に立てる）

    // ══ 12/27 その 2：回廊を 4 つの島に（ISLES。docs/TEMPLE_ISLES_2026-12-27.md）══
    if (ISLES) {
      const RG = s => /^(ring|roof)-[nsew](-|$)/.test(s.id.split('#')[0]) && !/^roof-e-bump/.test(s.id), RF = s => /^roof-/.test(s.id) && RG(s);
      for (const q of RUIN) carve(RG, ...q, -99, 99); for (const q of RUIN_ROOF) carve(RF, ...q, -99, 99);
      // 残った壁は、切った端から建て直した 1 枚の壁として扱う（元の外形のままだと、柱・腰板・連子窓の塗りが付かず、無地の箱に見える）。中門の下に隠れる切れ端は捨てる。
      drop(s => /^ring-s-[we]#/.test(s.id) && s.e0 > 30 && s.e1 < 42);
      for (const id of ['ring-s-w', 'ring-e-a', 'roof-s-w', 'roof-e-b']) { const left = solids.filter(s => s.id.split('#')[0] === id); if (left.length === 1) { left[0].id = id; delete whole[id]; } }
      drop(s => s.stair === 'stair-kodo-w' || /^stair-kodo-w/.test(s.id));
      YAKE.bars.forEach((e, i) => bars.push({ id: 'yake-' + (i + 1), e, n: YAKE.n, h: YAKE.h, dE: -1, dN: 0, width: YAKE.w, calm: YAKE.calm }));
      for (const [i, [e, ...cut]] of YAKE.posts.entries()) for (const d of [-1, 1]) box(`yake-post-${i}-${d < 0 ? 's' : 'n'}`, e - 0.15, e + 0.15, YAKE.n + d * YAKE.half - 0.15, YAKE.n + d * YAKE.half + 0.15, -0.05, cut[(d + 1) / 2] || YAKE.h + 0.34, 'wood', 'mono', { part: '焼け残りの柱', camThrough: true });
      plank('sumi', '講堂の隅の滑り板', SUMI);
      for (const d of [-1, 1]) { const o = d * (SUMI.w / 2 - 0.12), e = SUMI.e + SUMI.dE * 4.4 - SUMI.dN * o, n = SUMI.n + SUMI.dN * 4.4 + SUMI.dE * o; box('sumi-leg-' + (d < 0 ? 'a' : 'b'), e - 0.1, e + 0.1, n - 0.1, n + 0.1, -0.05, SUMI.h - SUMI.grade * 4.4 - 0.35, 'wood', 'mono', { part: '滑り板の脚' }); }
      ropes.push({ id: 103, park: [39.8, 18.5, R], dE: 0.804, dN: 0.595, alpha: 38, mast: [46.6, 19.8, 0], minGain: -1.6, lead: 1.2, vMax: 9, rough: .45, land: { f: R, edge: 15.6, end: 21 }, name: '中門 → 中庭を越えて五重塔の側へ' });
      footprint.push({ step: 16, what: '回廊の島', cut: RUIN, roof: RUIN_ROOF });
    }

    // ══ 12/29 角（CORNER）：歩く所の内側の角を、口と抜け道に変える ══
    if (CORNER) {
      const KL = idIs('kondo-low'), KD = idIs('kodo'), RN = idIs('ring-n-b');
      // 金堂：口は南・北・東（南寄り）だけで、部屋の三隅が行き止まりだった。東西とも、南と北の端を口に（鏡に写した形）。
      for (const q of [[26, 29, 28, 30.8], [26, 29, 33.2, 36], [43, 46, 33.2, 36]]) carve(KL, ...q, 1.2, 3.9);
      // 講堂：西と東の口を部屋の隅まで広げ、南の隅にも口。
      carve(KD, 24, 25.5, 56.4, 56.5, 0, 3.0); carve(KD, 24, 25.5, 48.5, 51, 0, 3.0); carve(KD, 46.5, 48, 54.5, 56.5, 0, 3.0); carve(KD, 46.5, 48, 48.5, 51.5, 0, 3.0); carve(RN, 46.5, 48.5, 48.5, 49, 0, 3.0); carve(RN, 24, 25.5, 48.5, 49, 0, 3.0);
      // 山門の東の石段：門のきわは下をくぐれる（石段と崖ぎわの塀に挟まれた袋小路だった）。
      for (const s of solids) if (s.stair === 'stair-gate' && s.e1 < 44.05) s.h0 = 2.4;
      // 滑滝：裏山の石段のきわに、下をくぐる岩の抜け道。滝の裏（北の帯）が袋小路だった。
      for (const s of solids) if (s.stair === 'namedaki' && s.e0 > CAVE.e0 - 0.03 && s.e1 < CAVE.e1 + 0.03) { s.h0 = CAVE.h; CAVE.lo = Math.min(CAVE.lo ?? 99, s.e0); CAVE.hi = Math.max(CAVE.hi ?? 0, s.e1); }
      // 西僧房（一）の石柱 3 本（下屋の壁との間に体の入らないすき間）→ 下屋の北の面いっぱいの 3 段の石の段。
      drop(s => /^wmonk-a-pillar-/.test(s.id)); for (const [i, [e0, e1, h]] of [[-18.4, -16.4, DRUM], [-16.4, -14.4, 2.6], [-14.4, -12, 1.5]].entries()) box('wmonk-a-dan-' + (i + 1), e0, e1, 44.4, 45.6, DEEP, h, 'stone', 'slab', { part: '西僧房（一）の石の段' });
      // 東僧房（北）の石柱も同じ形に：高い端を路地の角にそろえる。壁から離すだけだと、追手が低い柱から屋根へ直に登れず、棟へ来るのが約 2 秒遅れた。
      drop(s => /^pillar-emonk-/.test(s.id)); for (const [i, [n0, n1, h]] of [[27.7, 29.7, 3.7], [25.7, 27.7, 2.6], [23.7, 25.7, 1.5]].entries()) box('emonk-dan-' + (i + 1), 78.65, 80, n0, n1, DEEP, h, 'stone', 'slab', { part: '東僧房の石の段' });
      footprint.push({ step: 17, what: '角', cave: CAVE });
    }

    return { version: WIDE ? 'temple-v6-design' : 'temple-v7-footing', name: '暁鐘の寺', english: 'Dawn Bell Temple', whole, footprint,
      bounds: { e: [W_E - 2, E_E + 2], n: [0, 64], h: [POND, 17] }, origin: { e: 36, n: 32 },
      tiers: { ground: 0, pond: POND, wall: WALL, notch: NOTCH, drum: DRUM, roof: R, step: STEP, hall: HALL, pagoda: [R, 7.6, 10.6, 13.6] },
      solids, gables, hips, torii, ladders, zips, bars, barrels, pads, ropes, hooks, starts, labels,
      // v19：鐘（撞木の綱をつかむと撞く）。鐘楼のまんなか・効く範囲・次に効くまで。?tv=nobell で鳴るだけ（v18 まで）。
      // v19e：次に効くまで 25 → 60 秒（2 分で 2〜3 回）。25 秒は一周 39 秒より短く、毎周いつでも効くので「追手が遠いときは取っておく」判断が生まれなかった。?tv=bell25 で前。
      bell: ropes.some(r => r.id === 101) && !TV.has('nobell') ? { e: 12.5, n: 26.5, h: R, base: 'bell-base', radius: TV.has('bell7') ? 7 : 10, cool: TV.has('bell25') ? 25 : 60 } : null };
  }

  const MAP = design();
  MAP.districts = DISTRICTS;
  // 設計の点 → エンジンの点
  const at = (e, n, h) => [e - MAP.origin.e, h, MAP.origin.n - n];
  // 12/25：遣水を追手も両側から跳べるように（人は全部跳べるのに、経路の網の跳びは 8 本が片側だけ・5 本は無しで、追手は底へ降りて登っていた）。
  // zombie-hang.js が、ページが網を作る途中で呼ぶ。skyFord は、その辺が遣水を越える跳びか（zombie-routing.js が、跳び損ねの損を深さ 1.8 m の分だけに見る）。?tv=nofords で前。
  const WATER = MAP.footprint && MAP.footprint.find(f => f.what === '遣水');
  if (WATER && WATER.streams.length && typeof window !== 'undefined' && !new URLSearchParams(root.location ? root.location.search : '').getAll('tv').join().split(',').includes('nofords')) {
    const wet = (x, z) => { const e = x + MAP.origin.e, n = MAP.origin.n - z; return WATER.streams.some(([, a, b, c, d]) => e > a && e < b && n > c && n < d); };
    root.skyFord = (a, b) => Math.abs(a.y) < 0.3 && Math.abs(b.y) < 0.3 && [0.3, 0.5, 0.7].some(t => wet(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
    root.skyFordJumps = (nav, add, nodeAt) => { let added = 0;
      const dry = (x, z) => { const id = nodeAt(x, 0.1, z), n = id >= 0 ? nav.nodes[id] : null; return n && Math.abs(n.y) < 0.3 && Math.hypot(n.x - x, n.z - z) < 0.3 ? n : null; };
      const link = (A, B) => { if (!A || !B || A === B) return; const len = Math.hypot(B.x - A.x, B.z - A.z); if (len > 4.3) return;
        for (const [a, b] of [[A, B], [B, A]]) if (!nav.out[a.id].some(i => nav.E[i].to === b.id)) { add(a, b, 6, 0, len); added++; } };
      for (const [id, e0, e1, n0, n1] of WATER.streams) { const alongE = Math.abs(e1 - e0 - 3) < 0.01;   // 渡る向き＝幅がちょうど 3 m の方（細い路地では、もう一方が 3 m より狭い）
        const lo = alongE ? e0 : n0, hi = alongE ? e1 : n1, la = alongE ? n0 : e0, lb = alongE ? n1 : e1, P = (p, l) => { const [x, , z] = alongE ? at(p, l, 0) : at(l, p, 0); return dry(x, z); };
        if (id !== 'garden') for (let l = Math.ceil(la); l <= lb; l++) link(P(Math.floor(lo), l) || P(Math.floor(lo) - 1, l), P(Math.ceil(hi), l) || P(Math.ceil(hi) + 1, l));
        else for (const [i, [e, n]] of WATER.stones.entries()) { const S = P(e, n), next = WATER.stones[i + 1]; if (next) link(S, P(next[0], next[1])); for (let d = -1; d <= 1; d++) { link(S, P(Math.floor(e0), n + d)); link(S, P(Math.ceil(e1), n + d)); } }
      }
      root.skyFordCount = added; };
  }

  // 12/26 滝口・滑り板のまわりで、人だけが跳べて追手は大回りしていた隙間（tools/zombie-gaps.cjs で 7 か所中 2 か所）を、追手も跳べるように。
  //   外周の塀 ↔ 滝口の岩の上／滑り板の先 → 鳥居の列。辺の gap は zombie-routing.js が長さ・高さの上限を広げる印。
  if (FLING && typeof window !== 'undefined') { const prev = root.skyFordJumps;
    root.skyFordJumps = (nav, add, nodeAt) => { prev?.(nav, add, nodeAt); let n = 0;
      const pairs = []; if (!TV.has('notaki')) for (const e of [65, 66, 67]) pairs.push([[e, 61, 3.5], [e, 56, TAKI.h0 + (TAKI.h1 - TAKI.h0) * (e - TAKI.e0) / (TAKI.e1 - TAKI.e0)], 1]); if (!TV.has('noslide4')) { pairs.push([[72, 41, 9.4], [70, 46, 5.2]], [[73, 42, 9.0], [71, 47, 5.2]]);
        // 滑り板の先に立つ人へは、板の上から 1 体ずつしか来られず長く持った（ノーマル 中央 62 秒・最長 102 秒）。登廊からも跳び移れるように。
        const top = (e, n) => ITA.h - ITA.grade * ((e - ITA.e) * ITA.dE + (n - ITA.n) * ITA.dN - 0.2), stair = e => 6.1 + 4.5 * (83.6 - e) / 11.6 + 0.1;
        for (const [a, b] of [[[74, 37], [73, 41]], [[75, 37], [73, 41]], [[75, 37], [73, 42]], [[76, 37], [73, 42]], [[76, 37], [74, 42]], [[77, 37], [74, 42]]]) pairs.push([[...a, stair(a[0])], [...b, top(...b)], 0, 1]); }
      if (CORNER) pairs.push([[45, 37, 4.6], [50, 39, 3.7]]);   // 12/29 金堂の下の屋根 → 中庭の石柱（柱を壁から離した分、人だけが跳べるようになった）
      for (const [a, b, both, lift] of pairs) { const node = q => { const [x, y, z] = at(...q), i = nodeAt(x, y + 0.2, z), m = i >= 0 ? nav.nodes[i] : null; return m && Math.abs(m.y - y) < 0.35 && Math.hypot(m.x - x, m.z - z) < 0.5 ? m : null; }, A = node(a), B = node(b); if (!A || !B || A === B) continue;
        for (const [f, t] of both ? [[A, B], [B, A]] : [[A, B]]) if (!nav.out[f.id].some(i => nav.E[i].to === t.id)) { add(f, t, 6, Math.max(0, t.y - f.y), Math.hypot(t.x - f.x, t.z - f.z)); Object.assign(nav.E[nav.E.length - 1], { gap: true, lift: !!lift }); n++; } }
      root.skyFlingJumps = n; }; }

  // 白箱の色（世界観の素材の決まり：石／漆喰と弁柄の木組み／瓦／素木／黄・橙は目印だけ）
  const COLORS = { ground: 0xb9ad98, pond: 0x8fa3b3, stone: 0x9a9690, wall: 0xe6dccb, roof: TV.has('plainlook') ? 0x4d5560 : 0x5f5953, wood: 0xb08a5e, post: 0x8a3b2a, rock: 0x8a8174, gold: 0x9c7a3c };

  function build({ ne, Mh, ld, us }) {
    for (const s of MAP.solids) {
      const [x0, , z0] = at(s.e0, s.n0, 0), [x1, , z1] = at(s.e1, s.n1, 0);
      const b = ne(x0, s.h0, z0, x1, s.h1, z1, s.type);
      b.temple = s.id; b.templeKind = s.kind; b.canyonTier = s.kind; if (s.slide) b.slideSlope = s.slide; if (s.camThrough) b.camThrough = true; if (s.wallrun) b.templeWallrun = s.wallrun; // canyonTier は白箱の色分け（finish）に使う名前
      s.block = b; if (s.hidden) b.templeHidden = true;
    }
    if (root.skyStairWalk) {
      const groups = new Map();
      for (const s of MAP.solids) if (s.stair) { if (!groups.has(s.stair)) groups.set(s.stair, []); groups.get(s.stair).push(s.block); }
      const roofOf = new Map(); for (const s of MAP.solids) if (s.stair && s.gable) roofOf.set(s.stair, s.gable);
      const byId = new Map(MAP.solids.map(s => [s.id, s]));
      for (const [id, blocks] of groups) { const f = root.skyStairWalk.tag(blocks, 'temple-' + id); if (!f) continue;
        if (roofOf.has(id) && !TV.has('noroofwalk')) f.roof = roofOf.get(id); // 屋根の段：同じ屋根の上ではどの向きにも歩ける（stair-walk.js）
        const m = /^(roof-.+|kondo-low|kondo|kodo)-([wesn])-[oi]$/.exec(id); if (!m) continue;     // 回廊の輪：角の突き合わせで段の長さが違うので、段の向きを自分で決める。軒の台に立っているときも「同じ屋根の上」
        const axis = m[2] === 'w' || m[2] === 'e' ? 'x' : 'z', A = axis === 'x' ? 'X' : 'Z', B = axis === 'x' ? 'Z' : 'X';
        Object.assign(f, { axis, from: Math.min(...blocks.map(b => b['min' + A])), to: Math.max(...blocks.map(b => b['max' + A])), left: Math.max(...blocks.map(b => b['min' + B])), right: Math.min(...blocks.map(b => b['max' + B])), base: (byId.get((MAP.hips.find(h => h.id === m[1]) || {}).base) || byId.get(m[1]))?.block });
      }
    }
    for (const L of MAP.ladders) { const [x, , z] = at(L.e, L.n, 0); Mh(x, z, L.dE, -L.dN, L.h0, L.h1, L.w); }
    for (const Z of MAP.zips) { const a = at(...Z.a), b = at(...Z.b); ld([a[0], a[1] + 2.3, a[2]], [b[0], b[1] + 2.3, b[2]]); }
    for (const h of MAP.hooks) us.push(at(...h.at));
    // 火薬樽：渓谷と同じ作り（円柱＋ふた）。blast-barrels.js が共有の SKY_CANYON_BLAST_BARRELS を読む。
    root.SKY_CANYON_BLAST_BARRELS = MAP.barrels.map(barrel => {
      const [x, y, z] = at(barrel.e, barrel.n, barrel.h), land = at(...barrel.land);
      const block = ne(x - 0.36, y, z - 0.36, x + 0.36, y + 1.12, z + 0.36, 'prop'); block.shape = 'barrel'; block.blastBarrel = barrel.id;
      const cap = ne(x - 0.7, y + 1.02, z - 0.7, x + 0.7, y + 1.12, z + 0.7, 'prop'); cap.blastBarrel = barrel.id;
      return { id: barrel.id, x, y, z, land, block, cap };
    });
    // 鉄棒（鳥居の貫・撞木）。parkour-swing.js が skySwingCourse.bars を読む。
    // wall: 渓谷の壁蹴りの登録先（wall-jump-spots.js が読む）。このマップには無いので、届かない所を指す。
    root.skySwingCourse = { id: 'temple', oldTown: true, name: 'Temple bars', wall: { at: [999, -99, 999], normal: [1, 0] },
      bars: MAP.bars.map(b => ({ id: b.id, at: at(b.e, b.n, b.h), direction: [b.dE, -b.dN], width: b.width, giant: b.giant, fly: b.fly, calm: b.calm })), supports: [], signs: [], arrows: [] };
    root.SKY_JUMP_PADS_TEMPLE = MAP.pads.map(p => ({ at: at(...p.at), land: at(...p.land), name: p.name }));
    // 壁走り：旧市街の登録（wall-jump-spots.js）は座標が旧市街専用なので、このマップの許可（wallrun の印の面だけ）に差し替える。
    const FACE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }; // 設計の向き → エンジンの法線（北 = −z）
    root.__skyCanWallRunOnFace = (wall, normal) => { const f = wall && wall.templeWallrun && FACE[wall.templeWallrun]; return !!f && !!normal && wall.type === 'mono' && normal.x === f[0] && normal.z === f[1]; };
    root.__skyWallFaceKey = () => null;
    MAP.world = { solids: MAP.solids.length };
  }

  // ── 屋根の見た目（v6）──────────────────────────────────────────
  // エンジンの当たり判定は軸に沿った箱だけ（傾いた面は持てない）。そこで、当たりは測った「瓦の段」のまま、見た目は本物の斜面の三角屋根にする。
  // 段の箱は隠し、同じ場所に 斜面2枚＋妻の三角壁 を1つのメッシュで描く。斜面は段の高さのまんなかを通る（足と屋根のずれは ±0.08 m 以内）。
  // 当たりのない飾り（五重塔の宝形の屋根と相輪、鐘楼の屋根、回廊の低い棟）は、人が立てない所にだけ足す。?tv=boxroof で箱の屋根に戻る。
  function dressRoofs(game, mats) {
    if (TV.has('boxroof') || !game.Geom || !game.Geom.BufferGeometry) return;
    const { BufferGeometry, Float32Attribute, Mesh, Standard } = game.Geom;
    const buf = { ventmark: { pos: [], nor: [] }, crag: { pos: [], nor: [] }, deck: { pos: [], nor: [] }, bark: { pos: [], nor: [] }, maku: { pos: [], nor: [] }, rope: { pos: [], nor: [] }, sand: { pos: [], nor: [] }, path: { pos: [], nor: [] }, pathline: { pos: [], nor: [] }, lamp: { pos: [], nor: [] }, cloth: { pos: [], nor: [] }, mark: { pos: [], nor: [] }, moss: { pos: [], nor: [] }, pine: { pos: [], nor: [] }, vermil: { pos: [], nor: [] }, roof: { pos: [], nor: [] }, wall: { pos: [], nor: [] }, gold: { pos: [], nor: [] }, ridge: { pos: [], nor: [] }, leaf: { pos: [], nor: [] }, wood: { pos: [], nor: [] }, post: { pos: [], nor: [] }, stone: { pos: [], nor: [] }, wains: { pos: [], nor: [] }, rockface: { pos: [], nor: [] }, inwall: { pos: [], nor: [] }, urushi: { pos: [], nor: [] }, ceil: { pos: [], nor: [] }, gilt: { pos: [], nor: [] }, renji: { pos: [], nor: [] } };
    const SURF = !TV.has('oldsurface'); // 12/04：面の塗りの直し（鳥居の上の板・御神木・軒先の線・参道の目地は temple-dress.js の模様に任せる）。?tv=oldsurface で前。
    const SKIN = !TV.has('noskin'); // v9：見た目の皮（軒の出・薄い屋根・棟瓦・柱と長押・石幢の形・塔の屋根）。当たりは 1 つも変えない。?tv=noskin で v8 の見た目。
    const V = (e, n, h) => at(e, n, h);
    const tri = (k, a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (const q of [a, b, c]) { buf[k].pos.push(q[0], q[1], q[2]); buf[k].nor.push(nx, ny, nz); } };
    const quad = (k, a, b, c, d) => { tri(k, a, b, c); tri(k, a, c, d); };
    // 12/10：区域の飾り（崖の上の竹・紅葉・深い杉、墓石、蝋燭、金の飾り）。頂点ごとの色・材質 1 つ（temple-dress-district。12/10 夜から 6 つの区画に分けて、見えない区画は描かない）。当たりなし。
    const dz = { pos: [], nor: [], col: [] }, lin = hex => [((hex >> 16) / 255) ** 2.2, (((hex >> 8) & 255) / 255) ** 2.2, ((hex & 255) / 255) ** 2.2];
    const ctri = (c, a, b, d, k = 1) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (const q of [a, b, d]) { dz.pos.push(q[0], q[1], q[2]); dz.nor.push(nx, ny, nz); dz.col.push(c[0] * k, c[1] * k, c[2] * k); } };
    const cquad = (c, a, b, d, f, k = 1) => { ctri(c, a, b, d, k); ctri(c, a, d, f, k); };
    // 箱（側面 4 枚＋上。底は描かない）。側面は向きで少し明るさを変える（影のない端末でも立体に見える）。
    // 12/10（2 回め）：金の建物＝山門・中門・金堂・講堂（軒の出まで含めた範囲）。軒先の小口・長押の下の線・柱の金具・釣灯籠を金にする。回廊は朱のまま（差で金が立つ）。
    const GOLDHALL = DIST ? [[29, 43, 1, 11], [30, 42, 13, 21], [24, 48, 23, 41], [22, 50, 45, 60]] : [], inGold = (e, n) => GOLDHALL.some(r => e > r[0] && e < r[1] && n > r[2] && n < r[3]);
    /* 12/10 夜 3：金が朝の光で黄色い箱（＝目印の色）に見えたので、彩度と明るさを落とした古金に（前 0xd0a438・0xe6c25a）。金具は細く。 */ const GILT1 = DIST ? lin(0xa3853f) : null, GILT2 = DIST ? lin(0xbc9f58) : null, gstat = { bands: 0, lips: 0, lanterns: 0 };
    const cband = (c, e0, e1, n0, n1, h0, h1) => { const q = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; cquad(c, V(a[0], a[1], h0), V(b[0], b[1], h0), V(b[0], b[1], h1), V(a[0], a[1], h1), [0.82, 1, 0.9, 1.06][i]); } };
    let LIPK = 'ridge';
    const cbox = (c, e0, e1, n0, n1, h0, h1, k = 1) => { const q = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
      for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; cquad(c, V(p[0], p[1], h0), V(r[0], r[1], h0), V(r[0], r[1], h1), V(p[0], p[1], h1), k * [0.86, 0.94, 1.0, 0.9][i]); }
      cquad(c, V(e0, n0, h1), V(e0, n1, h1), V(e1, n1, h1), V(e1, n0, h1), k * 1.06); };
    // 12/06：陰の板（1 回の描画・半透明）。頂点ごとの濃さ（0〜1）。白壁の軒の下・柱の脇などに。?tv=look10 で無し。
    const SHADE = !TV.has('look10') && !TV.has('plainwalls'), shadeBuf = { pos: [], s: [] };
    // 12/14（本人「白壁・軒下の陰・中門の通路をやってほしい。プレイ中の負荷にも気をつけて」）：白壁の小壁に束・腰長押、陰を濃く、中門の通り抜けを門の中らしく。全部、今ある描画のまとまりに三角形を足すだけ（描画命令は増えない）。?tv=look14 で前。docs/TEMPLE_LOOK_2026-12-14.md
    const L14 = !TV.has('look14') && SHADE, l14 = { rails: 0, struts: 0, passage: 0, windows: 0 };
    // 12/14 その 2（本人「そうして」）：白壁に連子窓（緑青の縦格子）。「窓・扉・入口を塗らない」の決まりを、寺の白壁だけ次の条件で外す：
    //   ① 床から 1.15 m より上（腰長押の上〜内法長押の下。くぐれる高さに見せない）② 縦格子で塞がった窓（奥は暗い穴にしない＝格子の間は沈んだ緑灰）
    //   ③ 本物の入口・通り抜けがある面には置かない（その面のどこかで、壁の足もとが空いていたら面ごと無し。中門の通り抜けの中も無し）。
    //   窓 1 つ＝板 1 枚（格子は temple-dress.js の PATTERNS.renji が塗る）＋朱の枠 4 本。壁から 4.5〜5.5 cm。当たりは無い。?tv=norenji で無し。
    const RENJI = L14 && !TV.has('norenji'); let noWin = false;
    // 12/14 その 3（本人「6〜11 も同様に進めて」）：堂の中・木・池・屋根・雲・動く物。?tv=look15 で前。docs/TEMPLE_LOOK_2026-12-14.md の 8 章〜
    const L15 = L14 && !TV.has('look15'), l15 = { gables: 0, flags: 0, spill: 0, poles: [], indoor: [] };
    const L17 = L15 && !TV.has('look16') && !TV.has('look17'), l17 = { sugi: 0, tall: 0, gaps: 0, domes: 0, shinboku: 0 }; // 12/14 その 5（7 の残り）：木の形と並び。?tv=look17 で前
    const shadeQuad = (a, b, c, d, sa, sb, sc, sd) => { for (const [p, v] of [[a, sa], [b, sb], [c, sc], [a, sa], [c, sc], [d, sd]]) { shadeBuf.pos.push(p[0], p[1], p[2]); shadeBuf.s.push(v); } };
    // 切妻：g.axis='N' は棟が南北。P(横, 縦, 高さ) で向きをそろえる（横＝棟に直角、縦＝棟の向き）。
    const finials = [], glowAt = [], poolAt = [];
    for (const g of MAP.gables) {
      const N = g.axis === 'N', a0 = N ? g.e0 : g.n0, a1 = N ? g.e1 : g.n1, l0 = (N ? g.n0 : g.e0) + (g.end0 || 0), l1 = (N ? g.n1 : g.e1) - (g.end1 || 0);
      const P = (a, l, h) => N ? V(a, l, h) : V(l, a, h);
      const rise = g.top - g.eave, lift = Math.min(0.08, rise * 0.06), rw = g.rw ?? 0.6, r0 = g.c - rw, r1 = g.c + rw, b0 = a0 + g.band0, b1 = a1 - g.band1, bl = SKIN ? Math.min(0.22, rise * 0.12) : 0, y0 = g.eave + (SKIN ? bl : lift), y1 = g.top + 0.01;
      quad('roof', P(b0, l0, y0), P(b0, l1, y0), P(r0, l1, y1), P(r0, l0, y1)); quad('roof', P(r1, l0, y1), P(r1, l1, y1), P(b1, l1, y0), P(b1, l0, y0));
      quad('roof', P(r0, l0, y1 + 0.004), P(r0, l1, y1 + 0.004), P(r1, l1, y1 + 0.004), P(r1, l0, y1 + 0.004)); // 棟の上も瓦の色で覆う（中門の棟だけ、別の部品に白い材質へ替えられて白く見えた）
      if (SKIN) { for (const [a, b] of [[g.c - Math.min(0.17, rw), g.c + Math.min(0.17, rw)]]) { quad('ridge', P(a, l0, y1), P(a, l1, y1), P(a, l1, y1 + 0.16), P(a, l0, y1 + 0.16)); quad('ridge', P(b, l0, y1), P(b, l1, y1), P(b, l1, y1 + 0.16), P(b, l0, y1 + 0.16)); quad('ridge', P(a, l0, y1 + 0.16), P(a, l1, y1 + 0.16), P(b, l1, y1 + 0.16), P(b, l0, y1 + 0.16)); for (const l of [l0, l1]) quad('ridge', P(a, l, y1), P(b, l, y1), P(b, l, y1 + 0.16), P(a, l, y1 + 0.16)); } } // 棟瓦（濃い色の低い畝。明るい線は道路の線に見えた）
      else quad('ridge', P(g.c - 0.2, l0, y1 + 0.008), P(g.c - 0.2, l1, y1 + 0.008), P(g.c + 0.2, l1, y1 + 0.008), P(g.c + 0.2, l0, y1 + 0.008));
      quad('roof', V(g.e0, g.n0, g.eave + 0.012), V(g.e0, g.n1, g.eave + 0.012), V(g.e1, g.n1, g.eave + 0.012), V(g.e1, g.n0, g.eave + 0.012)); // 軒の帯と平らな端も瓦の色にする（屋根が箱の上の小屋根に見えた）
      if (SKIN) { quad('roof', P(a0, l0, g.eave + 0.014), P(a0, l1, g.eave + 0.014), P(b0, l1, y0), P(b0, l0, y0)); quad('roof', P(b1, l0, y0), P(b1, l1, y0), P(a1, l1, g.eave + 0.014), P(a1, l0, g.eave + 0.014)); // 軒の帯はゆるく上げる（軒はゆるく・棟へ向かって急に。帯の内側の端で足もとより最大 0.22 m 高い）
        for (const l of [l0 - 0.015, l1 + 0.015]) { tri('wall', P(a0, l, g.eave), P(b0, l, y0), P(b0, l, g.eave)); tri('wall', P(b1, l, g.eave), P(b1, l, y0), P(a1, l, g.eave)); }
        if (rise >= 2) for (const [l, d] of [[l0 + 0.3, -1], [l1 - 0.3, 1]]) { const ll = TV.has('finial9') ? l : l + d * 0.3, [e, n] = N ? [g.c, ll] : [ll, g.c]; finials.push([g.id === 'kondo' || (DIST && g.id === 'kodo') ? 'gold' : 'ridge', e, n, y1 + 0.16, N ? 'n' : 'e', d]); } } // 棟の両端の飾り（鴟尾の代わりの小さな錐）
      for (const l of [l0 - 0.015, l1 + 0.015]) { tri('wall', P(b0, l, g.eave), P(r0, l, y1), P(r0, l, g.eave)); tri('wall', P(r1, l, g.eave), P(r1, l, y1), P(b1, l, g.eave)); quad('wall', P(r0, l, g.eave), P(r0, l, y1), P(r1, l, y1), P(r1, l, g.eave)); }
      // 12/14 その 3（9 屋根の輪郭）：妻の白い三角が無地だった。破風板（屋根の線に沿う木の帯）・束（まんなかの朱の柱）・懸魚（頂の下の木の飾り）。妻の面から 4.5〜6 cm（当たり無し・屋根の上には出さない）。
      if (L15 && y1 - g.eave >= 0.9) { for (const [l, d] of [[l0 - 0.015, -1], [l1 + 0.015, 1]]) { const o = l + d * 0.045, o2 = l + d * 0.06, c = (r0 + r1) / 2, bw = 0.2;
          { const q = l + d * 0.3, xa = SKIN ? a0 : b0, xb = SKIN ? a1 : b1, nk = Math.max(2, Math.ceil((xb - xa) / 0.4) + 1), near = Array.from({ length: nk }, (_, i) => xa + (xb - xa) * i / (nk - 1)).some(x => MAP.solids.some(s => !s.hidden && String(s.id).split('#')[0] !== g.id && s.h1 > g.eave - 0.1 && s.h1 < y1 && (N ? x : q) > s.e0 && (N ? x : q) < s.e1 && (N ? q : x) > s.n0 && (N ? q : x) < s.n1)); if (near) continue; } // 妻のすぐ前に、軒より高い立てる床がある所には付けない（体に掛かる）
          const pts = SKIN ? [[a0, g.eave], [b0, y0], [r0, y1], [r1, y1], [b1, y0], [a1, g.eave]] : [[b0, g.eave], [r0, y1], [r1, y1], [b1, g.eave]];
          for (let i = SKIN ? 1 : 0; i + 1 < pts.length - (SKIN ? 1 : 0); i++) { const [x0, h0] = pts[i], [x1, h1] = pts[i + 1]; quad('wood', P(x0, o2, h0), P(x1, o2, h1), P(x1, o2, Math.max(h1 - bw, g.eave + 0.55)), P(x0, o2, Math.max(h0 - bw, g.eave + 0.55))); } // 軒の帯（足もとの高さ）には付けない＝屋根の端に立つ足に掛かる
          // 虹梁（軒の高さの横木）は置かない：妻の前の低い段に立つ足に掛かった（すり抜けの検査）
          quad('post', P(c - 0.08, o, g.eave + 0.3), P(c + 0.08, o, g.eave + 0.3), P(c + 0.08, o, y1 - bw), P(c - 0.08, o, y1 - bw));
          const gy = y1 - bw, gh = Math.min(0.62, (y1 - g.eave) * 0.36); quad('wood', P(c - 0.2, o2, gy), P(c + 0.2, o2, gy), P(c + 0.13, o2, gy - gh * 0.55), P(c - 0.13, o2, gy - gh * 0.55)); tri('wood', P(c - 0.13, o2, gy - gh * 0.55), P(c + 0.13, o2, gy - gh * 0.55), P(c, o2, gy - gh)); l15.gables++; } }
      // 妻の壁は 1.5 cm 外へ（棟の箱の端面と同じ面だと、点々の模様にちらついた）
    }
    for (const s of MAP.solids) if (s.gable && s.stair && !s.ring && s.block && s.block.mesh) s.block.mesh.visible = false; // 瓦の段の箱は隠す（当たりは残る）
    // 宝形（四方に下る屋根）：立てない所だけ。cx, cy の四角の上に高さ rise の四角錐。
    const pyramid = (k, e0, e1, n0, n1, h, rise) => { const c = [(e0 + e1) / 2, (n0 + n1) / 2]; const q = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
      for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; tri(k, V(p[0], p[1], h), V(r[0], r[1], h), V(c[0], c[1], h + rise)); tri(k, V(r[0], r[1], h), V(p[0], p[1], h), V(c[0], c[1], h + rise)); } };
    const prism = (k, e0, e1, n0, n1, h0, h1) => { const q = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
      for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; quad(k, V(p[0], p[1], h0), V(r[0], r[1], h0), V(r[0], r[1], h1), V(p[0], p[1], h1)); quad(k, V(r[0], r[1], h0), V(p[0], p[1], h0), V(p[0], p[1], h1), V(r[0], r[1], h1)); } };
    if (pagodaVent && !secondFloor) {
      // Project two rafters from the pagoda and hang the grip between them.
      const soffit = 16.6;
      for (const n of [towerBar.n - .76, towerBar.n + .76]) {
        prism('bark', 71.4, 74.86, n - .10, n + .10, soffit - .32, soffit - .03);
        prism('post', 74.5, 74.7, n - .09, n + .09, towerBar.h - .11, soffit - .31);
        for (const h of [towerBar.h - .07, soffit - .5]) prism('gold', 74.48, 74.72, n - .11, n + .11, h, h + .1);
      }
    }
    // 12/13 風抜きの入口の目印（本人「通気口は使いづらいし分かりづらい」→ 案 A「入口を見せる」。?ventMark=0 で外す）：
    //   踏み切る所（講堂＝天井裏の板の縁、塔＝二層の東の縁）から、入る口が見えるように、口のまわりを橙の枠で囲む。
    //   色は目印の決まり（黄・橙＝目印だけ）の橙。暗い天井裏でも見えるよう光を受けない材質。当たりは無い。口の中は狭めない（枠は口の外側）。
    const ventFrame = (e, dir, n0, n1, h0, h1) => { const a = e, b = e + dir * 0.05, E0 = Math.min(a, b), E1 = Math.max(a, b), t = 0.09;
      prism('ventmark', E0, E1, n0 - t, n0, h0 - t, h1 + t); prism('ventmark', E0, E1, n1, n1 + t, h0 - t, h1 + t);
      prism('ventmark', E0, E1, n0, n1, h1, h1 + t); prism('ventmark', E0, E1, n0, n1, h0 - t * .7, h0); };
    //   口の両脇に橙の垂れ布（塔の登り始めの印と同じ言葉：「ここから入る」）。壁に貼り付けた薄い布で、体の通る所には出さない。
    const ventCloth = (e, dir, n, top, bottom) => { const a = e, b = e + dir * 0.025; prism('ventmark', Math.min(a, b), Math.max(a, b), n - 0.17, n + 0.17, bottom, top); };
    if (VENT_MARK && kodoVent) { ventFrame(25.5, 1, 54.32, 55.68, 3.48, 4.33); for (const n of [54.0, 56.0]) ventCloth(25.5, 1, n, 5.45, 3.5); }
    if (VENT_MARK && pagodaVent) { ventFrame(86.18, -1, 30.35, 31.75, 3.23, 4.08); for (const n of [30.0, 32.15]) ventCloth(86.27, -1, n, 4.55, 3.05); }
    if (pagodaVent) {
      // Slats stop short of the open bay. The same worn sill marks the exit.
      for (const n of [29.78, 29.97, 30.16, 30.30, 31.8, 32, 32.2, 32.4, 32.6])
        prism('bark', 86.20, 86.3, n - .04, n + .04, 3.2, 4.12);
      for (const h of [3.14, 4.08]) {
        prism('wood', 86.18, 86.32, 29.7, 32.7, h, h + .09);
        prism('wood', 86.52, 88.08, 40, 40.12, h, h + .09);
      }
      for (const n of [30.31, 31.79]) prism('gold', 86.16, 86.21, n - .04, n + .04, 3.2, 3.43);
      prism('bark', 88.02, 88.04, 30.35, 32.7, 3.23, 4.08);
      for (const e of [86.56, 88.02]) prism('bark', e, e + .02, 32.7, 40, 3.24, 3.54);
      for (const n of [32.7, 34.16, 35.62, 37.08, 38.54]) {
        for (const e of [86.56, 87.97]) prism('bark', e, e + .07, n, n + .11, 3.23, 4.08);
        prism('wood', 86.56, 88.04, n, n + 1.45, 3.23, 3.24);
        prism('bark', 86.56, 88.04, n, n + 1.45, 4.06, 4.08);
      }
    }
    // 12/05：両面の材質（wood など side 2）用の箱：側面 1 枚ずつ＋底（組物の下から見て中が抜けない）。prism の半分の三角形。
    //   下に立てる面が頭の高さ（1.95 m）以内にある所は底を付けない（前の箱と同じ。底があると走る人の頭が面に埋まって見える）。
    const block1 = (k, e0, e1, n0, n1, h0, h1) => { const q = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
      for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; quad(k, V(p[0], p[1], h0), V(r[0], r[1], h0), V(r[0], r[1], h1), V(p[0], p[1], h1)); }
      if (![[e0, n0], [e1, n0], [e1, n1], [e0, n1], [(e0 + e1) / 2, (n0 + n1) / 2]].some(([e, n]) => standBelow(e, n, h0 - 1.95, h0))) quad(k, V(e0, n0, h0), V(e0, n1, h0), V(e1, n1, h0), V(e1, n0, h0)); };
    // 棟の端の飾り：v9 までは棟の上（端から 0.3 m）に高さ 0.75 m の錐で、棟を走る人の体が抜けた（sink-scan 0.58 m）。
    //   12/06：妻の端の面に外向きの鬼瓦（板。棟の上には出さない）にした。?tv=finial9 で前。
    const onigawara = (k, e, n, h, ax, d) => { const w = 0.34, t = 0.06, up = 0.42, P = (a, y, o) => ax === 'n' ? V(e + a, n + d * o, y) : V(e + d * o, n + a, y);
      for (const o of [0.005, t]) { quad(k, P(-w, h - 0.16, o), P(w, h - 0.16, o), P(w, h + up * 0.55, o), P(-w, h + up * 0.55, o)); tri(k, P(-w, h + up * 0.55, o), P(w, h + up * 0.55, o), P(0, h + up, o)); }
      for (const [a0, y0, a1, y1] of [[-w, h - 0.16, -w, h + up * 0.55], [w, h - 0.16, w, h + up * 0.55], [-w, h + up * 0.55, 0, h + up], [w, h + up * 0.55, 0, h + up]]) quad(k, P(a0, y0, 0.005), P(a1, y1, 0.005), P(a1, y1, t), P(a0, y0, t)); };
    for (const [k, e, n, h, ax, d] of finials) TV.has('finial9') ? pyramid(k, e - 0.28, e + 0.28, n - 0.28, n + 0.28, h, 0.75) : onigawara(k, e, n, h, ax, d);
    const byId = id => MAP.solids.find(s => s.id === id) || (MAP.whole || {})[id]; // 12/05：くり抜いた箱（金堂の下の屋根など）は元の外形で飾る
    // 12/05：五重塔の最上の屋根は寄棟の段（hip('pagoda-hip')）が屋根を描く。?tv=cappyramid のときだけ前の四角錐。相輪は前と同じ高さ（棟の上）。
    const cap = byId('pagoda-cap'); if (cap) { if (!(MAP.hips || []).some(h => h.id === 'pagoda-hip')) pyramid('roof', cap.e0, cap.e1, cap.n0, cap.n1, cap.h1, 2.6); const ce = (cap.e0 + cap.e1) / 2, cn = (cap.n0 + cap.n1) / 2; prism('gold', ce - 0.16, ce + 0.16, cn - 0.16, cn + 0.16, cap.h1 + 2.4, cap.h1 + 6.4); pyramid('gold', ce - 0.5, ce + 0.5, cn - 0.5, cn + 0.5, cap.h1 + 2.5, 0.5); }
    // 12/05：鐘楼の屋根は寄棟の段（hip('bell-hip')）が屋根を描く。?tv=bellpyramid のときだけ前の四角錐。
    const bell = byId('bell-roof'); if (bell && !(MAP.hips || []).some(h => h.id === 'bell-hip')) pyramid('roof', bell.e0 - 0.5, bell.e1 + 0.5, bell.n0 - 0.5, bell.n1 + 0.5, bell.h1 - 0.1, 2.0);
    // 五重塔の各層の軒：縁（歩く床）の外へ 0.8 m 張り出して 0.5 m 下がる斜面。
    //   12/04：初層の軒は、東の大階段（stair-pagoda-0）の上半分に重なっていた（階段を上る人の体が軒の瓦に埋まって見えた）。
    //   下に人が立てる面（その面から 1.9 m 以内に軒が来る）がある所は、0.5 m きざみで軒を切る。
    const body = byId('pagoda-body');
    const standBelow = (e, n, lo, hi) => MAP.solids.some(s => s.h1 > lo && s.h1 < hi && e > s.e0 && e < s.e1 && n > s.n0 && n < s.n1);
    //   12/08：軒の内側の縁の下に縁の床（t<層>-…）が無い所（切り欠き）も切る。外の階段を外すと、切り欠きの前で軒の帯だけが縁から 1.5 m 離れて宙に浮いて見えた（軒の桁にぶら下がって登る所）。
    if (body) for (const top of MAP.tiers.pagoda) { const o = 3.0, w = 0.8, y1 = top - 0.02, y0 = top - 0.52; const E0 = body.e0 - o, E1 = body.e1 + o, N0 = body.n0 - o, N1 = body.n1 + o;
      const rimTop = MAP.solids.filter(r => /^t\d-/.test(r.id) && Math.abs(r.h1 - top) < 0.01), onRim = (e, n) => !rimTop.length || rimTop.some(r => e > r.e0 - 0.12 && e < r.e1 + 0.12 && n > r.n0 - 0.12 && n < r.n1 + 0.12);
      const inner = [[E0, N0], [E1, N0], [E1, N1], [E0, N1]], outer = [[E0 - w, N0 - w], [E1 + w, N0 - w], [E1 + w, N1 + w], [E0 - w, N1 + w]];
      const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, k = Math.max(1, Math.round(Math.hypot(inner[j][0] - inner[i][0], inner[j][1] - inner[i][1]) / 0.5));
        const open = s => [0.2, 0.5, 0.8].some(u => !onRim(...lerp(inner[i], inner[j], (s + u) / k))) || [0.15, 0.5, 0.85].some(d => [0.2, 0.5, 0.8].some(u => { const [e, n] = lerp(lerp(inner[i], inner[j], (s + u) / k), lerp(outer[i], outer[j], (s + u) / k), d); return standBelow(e, n, y0 - 1.9, y1 - 0.03); }));
        const notch = s => [0.2, 0.5, 0.8].some(u => !onRim(...lerp(inner[i], inner[j], (s + u) / k)));   // 切り欠き（縁の床が無い所）で切れた端だけ。下に立てる床があって切った端は体の入る所なので付けない
        for (let s = 0; s < k;) { if (open(s)) { s++; continue; } let t = s + 1; while (t < k && !open(t)) t++;
          quad('roof', V(...lerp(outer[i], outer[j], s / k), y0), V(...lerp(outer[i], outer[j], t / k), y0), V(...lerp(inner[i], inner[j], t / k), y1), V(...lerp(inner[i], inner[j], s / k), y1));
          if (LOOK) for (const u of [s > 0 && notch(s - 1) ? s : -1, t < k && notch(t) ? t : -1]) if (u >= 0) { const pi = lerp(inner[i], inner[j], u / k), po = lerp(outer[i], outer[j], u / k); tri('ridge', V(...pi, y1), V(...po, y0), V(...pi, y0)); } // 12/09 試作：切った軒の端に小口（瓦の帯が紙 1 枚に見えた）
          s = t; } } }
    // 金堂の下の屋根（当たりは平ら）：外へ 0.8 m 張り出して 0.5 m 下がる軒だけ足す。
    const lip = (r, w, d) => { const inner = [[r.e0, r.n0], [r.e1, r.n0], [r.e1, r.n1], [r.e0, r.n1]], outer = [[r.e0 - w, r.n0 - w], [r.e1 + w, r.n0 - w], [r.e1 + w, r.n1 + w], [r.e0 - w, r.n1 + w]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad('roof', V(outer[i][0], outer[i][1], r.h1 - d), V(outer[j][0], outer[j][1], r.h1 - d), V(inner[j][0], inner[j][1], r.h1 - 0.02), V(inner[i][0], inner[i][1], r.h1 - 0.02)); } };
    const klow = byId('kondo-low'); if (klow) { if (!SKIN) lip(klow, 0.8, 0.5);
      // 12/06：瓦の色の板は、くり抜いた後の箱ごとに（前は元の外形 1 枚で、堂の中の天井の下 0.3 m に軒裏の縞の板が一面に張られ、格天井と吹き抜けが見えなかった）。?tv=look10 で前。
      const parts = TV.has('look10') ? [klow] : MAP.solids.filter(r => r.id.split('#')[0] === 'kondo-low');
      for (const q of parts.length ? parts : [klow]) quad('roof', V(q.e0, q.n0, q.h1 + 0.012), V(q.e0, q.n1, q.h1 + 0.012), V(q.e1, q.n1, q.h1 + 0.012), V(q.e1, q.n0, q.h1 + 0.012)); } // 縁の帯も瓦の色に
    // 回廊の屋根（当たりは平ら）：まんなかに低い棟瓦（高さ 0.12 m・幅 0.5 m）の線だけ足す。
    // 回廊の屋根（切妻の輪）：段の箱 1 つごとに、その幅ぶんの傾いた面をかぶせる（段の中央の高さを通る線）。棟のまんなかに明るい棟瓦の線。
    const ringBase = {}; for (const r of MAP.solids) if (r.ring) ringBase[r.gable] = Math.min(ringBase[r.gable] ?? 99, r.ring.v0, r.ring.v1);
    const ringO = {}; for (const r of MAP.solids) if (r.ring) { const o = ringO[r.gable] ||= { e0: 99, e1: -99, n0: 99, n1: -99 }; o.e0 = Math.min(o.e0, r.e0); o.e1 = Math.max(o.e1, r.e1); o.n0 = Math.min(o.n0, r.n0); o.n1 = Math.max(o.n1, r.n1); }
    // 寄棟（金堂の上・講堂）：段の箱は隠して、軒の帯 4 枚・斜面 4 枚・棟を描く。
    if (SKIN) for (const h of MAP.hips || []) { const { e0, e1, n0, n1, eave, top, band, rw, half } = h, bl = Math.min(0.22, (top - eave) * 0.12), y0 = eave + bl, y1 = top + 0.01, i = half - rw;
      const O = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]], B = [[e0 + band, n0 + band], [e1 - band, n0 + band], [e1 - band, n1 - band], [e0 + band, n1 - band]], T = [[e0 + i, n0 + i], [e1 - i, n0 + i], [e1 - i, n1 - i], [e0 + i, n1 - i]];
      for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; quad('roof', V(...O[k], eave + 0.014), V(...O[j], eave + 0.014), V(...B[j], y0), V(...B[k], y0)); quad('roof', V(...B[k], y0), V(...B[j], y0), V(...T[j], y1), V(...T[k], y1)); }
      quad('roof', V(...T[0], y1 + 0.004), V(...T[1], y1 + 0.004), V(...T[2], y1 + 0.004), V(...T[3], y1 + 0.004));
      const EW = e1 - e0 >= n1 - n0, c = EW ? (n0 + n1) / 2 : (e0 + e1) / 2, l0 = (EW ? e0 : n0) + i, l1 = (EW ? e1 : n1) - i, w = Math.min(0.17, rw), P = (a, l, y) => EW ? V(l, a, y) : V(a, l, y);
      for (const a of [c - w, c + w]) quad('ridge', P(a, l0, y1), P(a, l1, y1), P(a, l1, y1 + 0.16), P(a, l0, y1 + 0.16)); quad('ridge', P(c - w, l0, y1 + 0.16), P(c - w, l1, y1 + 0.16), P(c + w, l1, y1 + 0.16), P(c + w, l0, y1 + 0.16)); for (const l of [l0, l1]) quad('ridge', P(c - w, l, y1), P(c + w, l, y1), P(c + w, l, y1 + 0.16), P(c - w, l, y1 + 0.16));
      if (top - eave >= 2 && !/^(bell|pagoda)-hip$/.test(h.id)) for (const [l, d] of [[l0 + 0.3, -1], [l1 - 0.3, 1]]) { /* 12/05：鐘楼・五重塔の宝形（頂点が小さい）には付けない（頂点に立つ人に掛かる・相輪と重なる） */ const k = h.id === 'kondo' ? 'gold' : 'ridge';
        if (TV.has('finial9')) { const [e, n] = EW ? [l, c] : [c, l]; pyramid(k, e - 0.28, e + 0.28, n - 0.28, n + 0.28, y1 + 0.16, 0.75); } /* 12/06：寄棟の棟の端は、その先が隅棟の段で走って下りる道なので、飾りを置かない（置くと体が抜ける） */ } }
    for (const r of MAP.solids) if (r.ring) { const { side, v0, v1, ridge } = r.ring, ns = side === 'w' || side === 'e';
      if (r.ring.hip && SKIN) { if (r.block && r.block.mesh) r.block.mesh.visible = false; continue; }
      if (SKIN) { // 段の箱は隠し、上面は軒先から棟までまっすぐな 1 枚の面にする（段の縞が踏み段に見えた）。切り口は壁の色の面でふさぐ（ギザギザに見えた）。
        if (r.block && r.block.mesh) r.block.mesh.visible = false;
        const hOut = v0 + 0.012, hIn = v1 + 0.012, base = ringBase[r.gable] - 0.02;
        const A = side === 'w' ? [r.e0, r.e1] : side === 'e' ? [r.e1, r.e0] : side === 's' ? [r.n0, r.n1] : [r.n1, r.n0]; // [外周側の辺, 内側の辺]
        const Q = (o, l, h) => ns ? V(o, l, h) : V(l, o, h), [l0, l1] = ns ? [r.n0, r.n1] : [r.e0, r.e1];
        // v12：隅は 45° に突き合わせる。段の箱は、隅の四角を東西の辺の段が持っている（南北の辺の段は隅の手前で終わる）。そのまま面を張ると、隅の線が階段状のギザギザ（壁の色の歯）に見えた。
        const O = ringO[r.gable], ta = side === 'w' ? r.e0 - O.e0 : side === 'e' ? O.e1 - r.e1 : side === 's' ? r.n0 - O.n0 : O.n1 - r.n1, tb = side === 'w' ? r.e1 - O.e0 : side === 'e' ? O.e1 - r.e0 : side === 's' ? r.n1 - O.n0 : O.n1 - r.n0;
        const L0 = ns ? O.n0 : O.e0, L1 = ns ? O.n1 : O.e1, m0 = Math.abs(l0 - (L0 + (ns ? ta : tb))) < 0.011, m1 = Math.abs(l1 - (L1 - (ns ? ta : tb))) < 0.011;
        const o0 = m0 ? L0 + ta : l0, i0 = m0 ? L0 + tb : l0, o1 = m1 ? L1 - ta : l1, i1 = m1 ? L1 - tb : l1;
        quad('roof', Q(A[0], o0, hOut), Q(A[0], o1, hOut), Q(A[1], i1, hIn), Q(A[1], i0, hIn));
        for (const [l, m] of [[l0, m0], [l1, m1]]) if (!m) quad('wall', Q(A[0], l, base), Q(A[1], l, base), Q(A[1], l, hIn - 0.012), Q(A[0], l, hOut - 0.012));
        if (ridge && Math.abs(A[1] - A[0]) >= 0.6) { const c = (A[0] + A[1]) / 2, y = r.h1; for (const o of [c - 0.15, c + 0.15]) quad('ridge', Q(o, l0, y), Q(o, l1, y), Q(o, l1, y + 0.14), Q(o, l0, y + 0.14)); quad('ridge', Q(c - 0.15, l0, y + 0.14), Q(c - 0.15, l1, y + 0.14), Q(c + 0.15, l1, y + 0.14), Q(c + 0.15, l0, y + 0.14)); for (const l of [l0, l1]) quad('ridge', Q(c - 0.15, l, y), Q(c + 0.15, l, y), Q(c + 0.15, l, y + 0.14), Q(c - 0.15, l, y + 0.14)); }
        continue; }

      if (ridge) { const ns = side === 'w' || side === 'e', c = ns ? (r.e0 + r.e1) / 2 : (r.n0 + r.n1) / 2, wd = ns ? r.e1 - r.e0 : r.n1 - r.n0; if (wd >= 0.6) {
        if (ns) quad('ridge', V(c - 0.15, r.n0, r.h1 + 0.02), V(c - 0.15, r.n1, r.h1 + 0.02), V(c + 0.15, r.n1, r.h1 + 0.02), V(c + 0.15, r.n0, r.h1 + 0.02)); else quad('ridge', V(r.e0, c - 0.15, r.h1 + 0.02), V(r.e0, c + 0.15, r.h1 + 0.02), V(r.e1, c + 0.15, r.h1 + 0.02), V(r.e1, c - 0.15, r.h1 + 0.02)); } }
      // 外周に近い辺 = 外向きの辺。外側の半分（slope > 0）は外が低い、内側の半分（slope < 0）は外が高い。
      const hOut = Math.max(v0, r.h1 - 0.02) + 0.012, hIn = Math.max(v1, r.h1 - 0.02) + 0.012; // 見た目の面は段の上面より下には潜らせない（v0 = 外周側の辺の高さ、v1 = 内側の辺の高さ）
      if (side === 'w') quad('roof', V(r.e0, r.n0, hOut), V(r.e0, r.n1, hOut), V(r.e1, r.n1, hIn), V(r.e1, r.n0, hIn));
      else if (side === 'e') quad('roof', V(r.e1, r.n0, hOut), V(r.e1, r.n1, hOut), V(r.e0, r.n1, hIn), V(r.e0, r.n0, hIn));
      else if (side === 's') quad('roof', V(r.e0, r.n0, hOut), V(r.e1, r.n0, hOut), V(r.e1, r.n1, hIn), V(r.e0, r.n1, hIn));
      else quad('roof', V(r.e0, r.n1, hOut), V(r.e1, r.n1, hOut), V(r.e1, r.n0, hIn), V(r.e0, r.n0, hIn)); }
    for (const r of MAP.solids) if (TV.has('flatring') && /^roof-(s|n|w|e)-/.test(r.id) && r.type !== 'mono' && !r.gable && r.id !== 'roof-e-bump' && r.id !== 'roof-n-mid') { const ns = r.n1 - r.n0 > r.e1 - r.e0, c = ns ? (r.e0 + r.e1) / 2 : (r.n0 + r.n1) / 2;
      if (ns) prism('roof', c - 0.25, c + 0.25, r.n0, r.n1, r.h1, r.h1 + 0.12); else prism('roof', r.e0, r.e1, c - 0.25, c + 0.25, r.h1, r.h1 + 0.12);
      if (ns) quad('roof', V(c - 0.25, r.n0, r.h1 + 0.12), V(c - 0.25, r.n1, r.h1 + 0.12), V(c + 0.25, r.n1, r.h1 + 0.12), V(c + 0.25, r.n0, r.h1 + 0.12)); else quad('roof', V(r.e0, c - 0.25, r.h1 + 0.12), V(r.e0, c + 0.25, r.h1 + 0.12), V(r.e1, c + 0.25, r.h1 + 0.12), V(r.e1, c - 0.25, r.h1 + 0.12)); }
    // 御神木：幹の上に葉のかたまり（当たりなし）と、フック点へ伸びる枝。
    const tree = byId('shinboku'); if (tree) { const ce = (tree.e0 + tree.e1) / 2, cn = (tree.n0 + tree.n1) / 2;
      if (!SURF) { pyramid('leaf', ce - 4.2, ce + 4.2, cn - 4.2, cn + 4.2, 9.4, 3.2); pyramid('leaf', ce - 3.2, ce + 3.2, cn - 3.2, cn + 3.2, 11.2, 3.0); pyramid('leaf', ce - 2.2, ce + 2.2, cn - 2.2, cn + 2.2, 12.9, 2.8); }
      else { // 12/05：四角錐 3 つ（仮置きの木に見えた）→ 枝の先に平たい葉のかたまり 8 つ（松の段の形）。前と同じ広さの中だけ（半径 4.2 m・高さ 9.4〜15.7 m）。
        const hs = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
        if (TV.has('polish11')) { prism('bark', ce - 0.4, ce + 0.4, cn - 0.4, cn + 0.4, tree.h1 - 0.1, 12.6); prism('bark', ce - 0.24, ce + 0.24, cn - 0.24, cn + 0.24, 12.5, 14.4); }
        else { // 12/06：幹の上（立てる 1.2 m 角）から先は、東の縁から外へ傾けて上る（まっすぐ上に続けると、幹の上に立つ体が幹を抜けた）
          const lean = (b, bw, t, tw, y0, y1) => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [a1, a2] = q[i], [c1, c2] = q[(i + 1) % 4];
            quad('bark', V(b[0] + a1 * bw, b[1] + a2 * bw, y0), V(b[0] + c1 * bw, b[1] + c2 * bw, y0), V(t[0] + c1 * tw, t[1] + c2 * tw, y1), V(t[0] + a1 * tw, t[1] + a2 * tw, y1));
            quad('bark', V(t[0] + a1 * tw, t[1] + a2 * tw, y1), V(t[0] + c1 * tw, t[1] + c2 * tw, y1), V(b[0] + c1 * bw, b[1] + c2 * bw, y0), V(b[0] + a1 * bw, b[1] + a2 * bw, y0)); } };
          lean([tree.e1 + 0.12, cn], 0.3, [tree.e1 + 0.9, cn + 0.2], 0.3, tree.h1 - 0.4, tree.h1 + 1.2); lean([tree.e1 + 0.9, cn + 0.2], 0.3, [ce + 0.5, cn + 0.1], 0.26, tree.h1 + 1.2, 12.9); lean([ce + 0.5, cn + 0.1], 0.26, [ce, cn], 0.2, 12.9, 14.4); }
        [[0, 0, 14.4, 1.6, 1.5, 0.7], [0.3, -0.2, 13.3, 2.6, 2.3, 0.8], [1.9, -1.1, 12.0, 2.0, 1.7, 0.7], [-1.9, 0.7, 11.6, 2.1, 1.8, 0.7], [0.6, 2.0, 10.9, 1.9, 1.6, 0.6], [-0.8, -2.1, 10.4, 2.0, 1.7, 0.6], [2.1, 1.4, 9.9, 1.5, 1.3, 0.55], [-2.2, -0.6, 9.8, 1.4, 1.3, 0.5]].forEach(([de, dn, y0, rx, rz, th], q) => {
          let y = y0; if (Math.hypot(de, dn) - Math.max(rx, rz) * 1.15 < 0.95 && y - th * 0.45 < tree.h1 + 1.95) y = tree.h1 + 1.95 + th * 0.45 + 0.05; // 12/05：幹の上に立てる（0.6 m 角）ので、葉の底は頭の上（1.95 m）より上に
          const e = ce + de, n = cn + dn, k = 9, rim = [];
          for (let i = 0; i < k; i++) { const a = q * 0.7 + i / k * Math.PI * 2, j = 0.8 + 0.35 * hs(q, i); rim.push(V(e + Math.cos(a) * rx * j, n + Math.sin(a) * rz * j, y + (hs(q + 9, i) - 0.5) * 0.3)); }
          /* 12/14 その 3（7）：葉むらが平たい板に見えた → 上を高く・下もふくらませる（下は頭の上 1.95 m を割らない） */ const up = L15 ? th * 1.9 : th, dn2 = L15 ? Math.min(th * 0.95, Math.max(th * 0.45, y - (tree.h1 + 1.97))) : th * 0.45;
          const T = V(e, n, y + up), B = V(e, n, y - dn2);
          if (L17) { /* 12/14 その 5：ひし形 → 肩のあるドーム（縁の内側・上に 2 周め） */ l17.shinboku++; const sh = rim.map((p, i) => { const a = q * 0.7 + i / k * Math.PI * 2 + 0.35, j = 0.58 + 0.12 * hs(q + 3, i); return V(e + Math.cos(a) * rx * j, n + Math.sin(a) * rz * j, y + up * 0.62); });
            for (let i = 0; i < k; i++) { const i2 = (i + 1) % k; tri('leaf', sh[i], sh[i2], T); quad('leaf', rim[i], rim[i2], sh[i2], sh[i]); tri('leaf', rim[i2], rim[i], B); } }
          else for (let i = 0; i < k; i++) { const a = rim[i], b = rim[(i + 1) % k]; tri('leaf', a, b, T); tri('leaf', b, a, B); }
          if (Math.hypot(de, dn) > 0.5) { const w = 0.08, y0 = Math.max(tree.h1 + 1.95, Math.min(y - 0.9, 14.0)); quad('bark', V(ce - w, cn, y0), V(ce + w, cn, y0), V(e + w, n, y - 0.25), V(e - w, n, y - 0.25)); quad('bark', V(ce, cn - w, y0), V(ce, cn + w, y0), V(e, n + w, y - 0.25), V(e, n - w, y - 0.25)); } });
        // 注連縄と紙垂（幹のまわり。幹の当たりの 8 cm 外。人は当たりから 0.3 m で止まるので体に掛からない）
        const g0 = Math.max(0, ...MAP.solids.filter(q => q.h1 <= 5 && tree.e1 + 1 > q.e0 && tree.e1 + 1 < q.e1 && cn > q.n0 && cn < q.n1).map(q => q.h1)), ry = g0 + 2.1, o = 0.09, R = [[tree.e0 - o, tree.n0 - o], [tree.e1 + o, tree.n0 - o], [tree.e1 + o, tree.n1 + o], [tree.e0 - o, tree.n1 + o]];
        const Ri = [[tree.e0, tree.n0], [tree.e1, tree.n0], [tree.e1, tree.n1], [tree.e0, tree.n1]];
        for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], ai = Ri[i], bi = Ri[(i + 1) % 4], lo = ry - 0.09, hi = ry + 0.09;
          quad('rope', V(...a, lo), V(...b, lo), V(...b, hi), V(...a, hi)); quad('rope', V(...ai, hi), V(...bi, hi), V(...b, hi), V(...a, hi)); quad('rope', V(...a, lo), V(...b, lo), V(...bi, lo), V(...ai, lo)); }
        for (const [e, n, oe, on] of [[ce, tree.n0 - o - 0.01, 0, -1], [ce, tree.n1 + o + 0.01, 0, 1], [tree.e0 - o - 0.01, cn, -1, 0], [tree.e1 + o + 0.01, cn, 1, 0]]) {
          const ta = oe ? [0, 1] : [1, 0]; let y = ry - 0.09, s = 1; for (let z = 0; z < 4; z++) { const y1 = y - 0.13, x0 = s * 0.05, x1 = -s * 0.05, P = (t, yy) => V(e + ta[0] * t, n + ta[1] * t, yy);
            quad('wall', P(x0 - 0.05, y), P(x0 + 0.05, y), P(x1 + 0.05, y1), P(x1 - 0.05, y1)); y = y1; s = -s; } } }
      const hk = MAP.hooks.find(h => h.id === 'hook-shinboku'); if (hk) { const [he, hn, hh] = hk.at, w = 0.18;
        quad(SURF ? 'bark' : 'wood', V(ce - w, cn, hh - 0.25), V(ce + w, cn, hh - 0.25), V(he + w, hn, hh - 0.05), V(he - w, hn, hh - 0.05)); quad(SURF ? 'bark' : 'wood', V(ce, cn - w, hh - 0.45), V(ce, cn + w, hh - 0.05), V(he, hn + w, hh + 0.1), V(he, hn - w, hh - 0.25)); } }
    if (SKIN) {
      const RG = { e0: 99, e1: -99, n0: 99, n1: -99 }; for (const r of MAP.solids) if (r.gable === 'ring') { RG.e0 = Math.min(RG.e0, r.e0); RG.e1 = Math.max(RG.e1, r.e1); RG.n0 = Math.min(RG.n0, r.n0); RG.n1 = Math.max(RG.n1, r.n1); }
      const S = MAP.solids, inside = (s, e, n) => e > s.e0 && e < s.e1 && n > s.n0 && n < s.n1;
      const topUnder = (e, n, lim) => { let h = -99; for (const s of S) if (s.h1 <= lim && s.h1 > h && inside(s, e, n)) h = s.h1; return h; };       // その点で、lim 以下で一番高い面
      const blocked = (e, n, lo, hi) => S.some(s => s.h1 > lo && s.h0 < hi && inside(s, e, n));                                                   // その点の lo〜hi に物があるか
      // (1) 軒の出：屋根の縁から外へ OUT、下へ DROP。乗れない（当たりなし）ので、縁の折れ目より急に下げて「床ではない」と分かるようにする。
      //     軒の下 2.3 m 以内に人が立てる面がある所（切り欠き・下屋・石柱の上など）は出さない（頭に掛かる）。1 m ごとに判定。
      const OUT = 0.9, DROP = 0.38, OUT0 = OUT, DROP0 = DROP;
      const skirt = (ns, edge, dir, l0, l1, h, OUT = OUT0, DROP = DROP0) => { const n = Math.max(1, Math.round((l1 - l0) / 1)), w = (l1 - l0) / n, Q = (o, l, y) => ns ? V(o, l, y) : V(l, o, y);
        for (let i = 0; i < n; i++) { const a = l0 + w * i, b = a + w, m = (a + b) / 2;
          // 12/04：軒の中ほどだけでなく、軒先と、その外の人の半径ぶん（0.3 m）も、区切りの両端寄りも見る（参道の灯籠の北の縁に立つと、中門の軒に胸まで埋まった）。
          //   掛かるときは、まず軒の出を半分にしてみる（丸ごと消すと軒に切れ目ができて見えた）。半分でも掛かる所だけ出さない。
          const hit = f => [0.55 * f, f, f + 0.3 / OUT].some(k => [a + 0.1, m, b - 0.1].some(l => { const o = edge + dir * OUT * k, [e, nn] = ns ? [o, l] : [l, o]; return blocked(e, nn, h - DROP * f - 2.3, h + 0.25); }));
          const f = !hit(1) ? 1 : !hit(0.5) ? 0.5 : 0; if (!f) continue; const ow = OUT * f, dr = DROP * f;
          quad('roof', Q(edge, a, h + 0.012), Q(edge, b, h + 0.012), Q(edge + dir * ow, b, h - dr), Q(edge + dir * ow, a, h - dr));
          const lip = SURF ? 0.12 : 0.07; if (LIPK === 'gold') { cquad(GILT1, Q(edge + dir * (ow + 0.004), a, h - dr + 0.01), Q(edge + dir * (ow + 0.004), b, h - dr + 0.01), Q(edge + dir * (ow + 0.004), b, h - dr - 0.15), Q(edge + dir * (ow + 0.004), a, h - dr - 0.15), ns ? 0.94 : 1.04); gstat.lips++; }
          quad('ridge', Q(edge + dir * ow, a, h - dr), Q(edge + dir * ow, b, h - dr), Q(edge + dir * ow, b, h - dr - lip), Q(edge + dir * ow, a, h - dr - lip)); // 軒先の小口（薄い縁）
          // 12/04：軒先の瓦（軒瓦）の濃い帯を上面にも。屋根の縁がどこか、上から見て分かる（瓦の面が軒先まで同じ色で、縁が溶けていた）。
          if (SURF) { const k = Math.max(0, ow - 0.18) / ow; quad('ridge', Q(edge + dir * ow * k, a, h + 0.012 - (dr + 0.012) * k + 0.008), Q(edge + dir * ow * k, b, h + 0.012 - (dr + 0.012) * k + 0.008), Q(edge + dir * ow, b, h - dr + 0.008), Q(edge + dir * ow, a, h - dr + 0.008)); } } };
      for (const g of MAP.gables) { const N = g.axis === 'N', o = g.out || OUT, d = g.out ? 0.6 : DROP; LIPK = DIST && /^(chumon|gate-upper|gate)$/.test(g.id) ? 'gold' : 'ridge'; if (N) { skirt(true, g.e0, -1, g.n0, g.n1, g.eave, o, d); skirt(true, g.e1, 1, g.n0, g.n1, g.eave, o, d); } else { skirt(false, g.n0, -1, g.e0, g.e1, g.eave, o, d); skirt(false, g.n1, 1, g.e0, g.e1, g.eave, o, d); } }
      for (const r of S) if (r.ring && r.gable === 'ring' && /の軒$/.test(r.part || '')) { const { side, v0, v1 } = r.ring, ns = side === 'w' || side === 'e', outer = v0 < v1;
        const edge = side === 'w' ? (outer ? r.e0 : r.e1) : side === 'e' ? (outer ? r.e1 : r.e0) : side === 's' ? (outer ? r.n0 : r.n1) : (outer ? r.n1 : r.n0);
        const dir = (side === 'w' || side === 's' ? -1 : 1) * (outer ? 1 : -1); let [l0, l1] = ns ? [r.n0, r.n1] : [r.e0, r.e1];
        if (outer) { if (ns) { if (l0 === RG.n0) l0 -= OUT; if (l1 === RG.n1) l1 += OUT; } else { if (Math.abs(l0 - RG.e0 - 0.45) < 0.01) l0 -= 0.45 + OUT; if (Math.abs(l1 - RG.e1 + 0.45) < 0.01) l1 += 0.45 + OUT; } }
        skirt(ns, edge, dir, l0, l1, Math.min(v0, v1)); }
      // 12/05：鐘楼・五重塔の最上の屋根（寄棟の段にした 2 つ）は、前の四角錐と同じくらいの浅い軒（金堂・講堂の 1.7 m だと、塔の上がいちばん大きな屋根になった）。
      const HIPEAVE = h => h.id === 'pagoda-hip' ? [0.35, 0.2] : h.id === 'bell-hip' ? [0.55, 0.25] : TV.has('smallhalls') ? [OUT, DROP] : [1.7, 0.62];
      LIPK = 'ridge'; for (const h of MAP.hips || []) { const [o, d] = HIPEAVE(h); /* v16：寄棟（金堂・講堂）は軒を深く */ LIPK = DIST && /^(kondo|kodo)$/.test(h.id) ? 'gold' : 'ridge';
        const pier = LOOK && h.id === 'pagoda-hip' && byId('pagoda-corner'); // 12/09 試作：頂の取っ手（柱の幅）の上だけ軒先の瓦を切り、軒の桁が空に出る（下の 3 つの切り欠きと同じ形）
        if (pier) { skirt(true, h.e0, -1, h.n0 - o, pier.n0 - 0.1, h.eave, o, d); skirt(true, h.e0, -1, pier.n1 + 0.1, h.n1 + o, h.eave, o, d); } else skirt(true, h.e0, -1, h.n0 - o, h.n1 + o, h.eave, o, d); skirt(true, h.e1, 1, h.n0 - o, h.n1 + o, h.eave, o, d); skirt(false, h.n0, -1, h.e0, h.e1, h.eave, o, d); skirt(false, h.n1, 1, h.e0, h.e1, h.eave, o, d); }
      LIPK = DIST ? 'gold' : 'ridge'; if (klow) { skirt(true, klow.e0, -1, klow.n0 - OUT, klow.n1 + OUT, klow.h1); skirt(true, klow.e1, 1, klow.n0 - OUT, klow.n1 + OUT, klow.h1); skirt(false, klow.n0, -1, klow.e0, klow.e1, klow.h1); skirt(false, klow.n1, 1, klow.e0, klow.e1, klow.h1); } LIPK = 'ridge';
      // v20 (1b) 軒の反り：軒の四隅の先を、斜め外へ 0.35 m・上へ 0.45 m 持ち上げる薄い面（当たりなし）。下に人が立てる面がある隅は出さない。
      if (!TV.has('plainwalls')) { const Y = (k, a, b, c) => tri(k, V(...a), V(...b), V(...c));
        // 12/04：反りの先の下も見る（五重塔の南東の隅の先が、東の塀の笠に立つ人の頭に掛かった）
        const tipHip = (ce, cn, de, dn, y) => { if (blocked(ce, cn, y - 2.3, y + 0.25) || blocked(ce + de * 0.35, cn + dn * 0.35, y - 2.3, y + 0.7)) return; const c = [ce, cn, y], T = [ce + de * 0.35, cn + dn * 0.35, y + 0.45]; Y('roof', c, [ce - de * 1.3, cn, y + 0.02], T); Y('roof', c, [ce, cn - dn * 1.3, y + 0.02], T); };
        const tipGable = (ns, edge, out, dir, l, dl, eave, y) => { const Q = (o, ll, h) => ns ? [o, ll, h] : [ll, o, h], c = Q(out, l, y); if (blocked(...c.slice(0, 2), y - 2.3, y + 0.25)) return; const T = Q(out + dir * 0.15, l + dl * 0.5, y + 0.4);
          Y('roof', c, Q(out, l - dl * 1.3, y + 0.02), T); Y('roof', Q(edge, l, eave + 0.02), c, T); };
        for (const g of MAP.gables) { const N = g.axis === 'N', o = g.out || OUT, d = g.out ? 0.6 : DROP, [l0, l1] = N ? [g.n0, g.n1] : [g.e0, g.e1];
          for (const [edge, dir] of N ? [[g.e0, -1], [g.e1, 1]] : [[g.n0, -1], [g.n1, 1]]) for (const [l, dl] of [[l0, -1], [l1, 1]]) tipGable(N, edge, edge + dir * o, dir, l, dl, g.eave, g.eave - d); }
        for (const h of MAP.hips || []) { const [o, d] = HIPEAVE(h); for (const [ce, de] of [[h.e0 - o, -1], [h.e1 + o, 1]]) for (const [cn, dn] of [[h.n0 - o, -1], [h.n1 + o, 1]]) tipHip(ce, cn, de, dn, h.eave - d); }
        if (body) for (const top of MAP.tiers.pagoda) { const o = 3.8, y = top - 0.52; for (const [ce, de] of [[body.e0 - o, -1], [body.e1 + o, 1]]) for (const [cn, dn] of [[body.n0 - o, -1], [body.n1 + o, 1]]) tipHip(ce, cn, de, dn, y); } }
      // (2) 柱と長押：建物の壁に、朱の柱（0.26 m 角）を 3.2 m 以内の間隔で立て、軒の下に横木を回す。壁の無い所（門・通り抜け）には立てない。
      const bodies = [...MAP.gables, ...(MAP.hips || [])].map(g => ({ e0: g.e0, e1: g.e1, n0: g.n0, n1: g.n1, eave: g.eave, id: g.id }));
      for (const r of S) if (/^roof-(s|n|w|e)-[a-z-]+$/.test(r.id) && r.type === 'mono') bodies.push({ e0: r.e0, e1: r.e1, n0: r.n0, n1: r.n1, eave: r.h1 });
      if (ISLES) for (const [e0, e1, n0, n1] of RUIN_STUB) bodies.push({ e0, e1, n0, n1, eave: NOTCH });   // 残した壁の切れ端
      const gate = byId('gate'); if (gate) bodies.push({ e0: gate.e0, e1: gate.e1, n0: gate.n0, n1: gate.n1, eave: gate.h1 });
      if (klow) bodies.push({ e0: klow.e0, e1: klow.e1, n0: klow.n0, n1: klow.n1, eave: klow.h1 });
      const lowBodies = [];
      // v20：柱を太く（0.26 → 0.32 m）・間を詰める（3.2 → 2.4 m 以内）。柱の頭に組物（木の色の台）。柱の間の壁に、石の足もと・濃い腰板・朱の横木（内法長押）。?tv=plainwalls で v19 まで。
      const W20 = !TV.has('plainwalls'), PS = W20 ? 0.16 : 0.13, SP = W20 ? 2.4 : 3.2;
      // 12/08：取っ手の軒の桁（temple-routes.js が足す朱の桁と斗。SKY_HANG_HOLDS はこの見た目を作る前に読み込まれている）の箱（寺の座標）。柱の上の組物が桁を突き抜けないように。
      const hangBeams = (root.SKY_HANG_HOLDS || []).map(h => { const o = MAP.origin, xs = [h.a[0], h.b[0], h.a[0] + h.n[0] * 0.3, h.b[0] + h.n[0] * 0.3], zs = [h.a[1], h.b[1], h.a[1] + h.n[1] * 0.3, h.b[1] + h.n[1] * 0.3];
        return { e0: Math.min(...xs) + o.e - 0.15, e1: Math.max(...xs) + o.e + 0.15, n0: o.n - Math.max(...zs) - 0.15, n1: o.n - Math.min(...zs) + 0.15, h0: h.y - 0.47, h1: h.y + 0.02 }; });   // 桁は両端へ 0.1 m 出る
      const hitBeam = (e0, e1, n0, n1, h0, h1) => hangBeams.find(b => e1 > b.e0 && e0 < b.e1 && n1 > b.n0 && n0 < b.n1 && h1 > b.h0 && h0 < b.h1);
      const post = (e, n, oe, on, eave) => { const base = Math.max(-0.05, topUnder(e + oe * 0.3, n + on * 0.3, eave - 0.9)); let top = eave - 0.32; if (top - base < 0.6) return;
        if (!blocked(e - oe * 0.2, n - on * 0.2, base + 0.3, top - 0.1)) return;   // 柱の裏に壁が無い＝開口
        if (!TV.has('in8') && !blocked(e - oe * 0.2, n - on * 0.2, base + 0.3, Math.min(top - 0.1, base + 1.8))) return; // 12/05 v9：裏の壁が上の方だけ（口・窓・抜け道の上の鴨居）なら立てない（口の前に柱が立ち、体が抜けた）
        const c = [e + oe * 0.06, n + on * 0.06], beam = hitBeam(c[0] - 0.47, c[0] + 0.47, c[1] - 0.47, c[1] + 0.47, top - 0.06, eave); if (beam) top = Math.min(top, beam.h0 + 0.02); // 12/08：取っ手の桁の下では組物を出さず、柱は桁の斗の下の面で止める（桁と斗が柱の上の受けになる）
        prism('post', c[0] - PS, c[0] + PS, c[1] - PS, c[1] + PS, base, top);
        if (DIST && (oe === 0 || on === 0) && inGold(c[0], c[1]) && top - base > 1.6) { /* 角の柱（斜めに出ていて体が届く）には付けない */ const g = PS + 0.012; cband(GILT1, c[0] - g, c[0] + g, c[1] - g, c[1] + g, base + 0.01, base + 0.075); cband(GILT2, c[0] - g, c[0] + g, c[1] - g, c[1] + g, top - 0.17, top - 0.09); gstat.bands += 2; } // 柱の根巻と頭の金具
        if (W20 && !beam) { const k = [c[0] + Math.sign(oe) * 0.1, c[1] + Math.sign(on) * 0.1];
          // 12/05（B2）：組物を 2 段に（下に小さな斗、上に壁に沿った肘木）。前の 1 つの台（0.54 角）の中に収める（外に出さない）。?tv=onebracket で前。
          // 12/05 v9：下に立てる床があって頭の高さ（床から 1.95 m 以内）に組物が来る所は、壁から 0.25 m 以内に収める（下の屋根で壁ぎわに立つと頭が組物に埋まった）。
          const flat = !TV.has('in8') && (top - 0.06) - base < 1.95; if (flat) { k[0] = c[0] + Math.sign(oe) * 0.02; k[1] = c[1] + Math.sign(on) * 0.02; }
          if (SURF && !TV.has('onebracket')) { const alongE = Math.abs(on) === 1 && Math.abs(oe) < 1, alongN = Math.abs(oe) === 1 && on === 0, corner = flat && oe !== 0 && on !== 0, he = corner ? 0.1 : alongN ? (flat ? 0.1 : 0.18) : 0.27, hn = corner ? 0.1 : alongE ? (flat ? 0.1 : 0.18) : 0.27, ym = top + 0.08;
            block1('wood', k[0] - 0.15, k[0] + 0.15, k[1] - 0.15, k[1] + 0.15, top - 0.06, ym); block1('wood', k[0] - he, k[0] + he, k[1] - hn, k[1] + hn, ym, eave - 0.06); }
          else prism('wood', k[0] - 0.27, k[0] + 0.27, k[1] - 0.27, k[1] + 0.27, top - 0.06, eave - 0.06); } };
      // 柱の間（1 間）の壁：外に物が無く、裏に壁がある所だけ。帯は壁から 3〜5 cm 外に浮かせた 1 枚の面（横木だけ上面も）。
      const bay = (a, b, oe, on, eave, sub, postA = true, postB = true) => {
        if (!sub && !TV.has('in8')) { // 12/05 v9：裏に壁がある所だけを 0.25 m 刻みで（口にかかる 1 間が口をふさいで、体が抜けた）
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / 0.25)), P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const mm = P(0.5), base0 = Math.max(-0.05, topUnder(mm[0] + oe * 0.3, mm[1] + on * 0.3, eave - 0.9)), ok = t => { const q = P(t); return blocked(q[0] - oe * 0.2, q[1] - on * 0.2, base0 + 0.3, base0 + 1.8); };
          let i0 = -1; for (let i = 0; i <= k; i++) { const good = i < k && ok((i + 0.5) / k); if (good && i0 < 0) i0 = i; if (!good && i0 >= 0) { bay(P(i0 / k), P(i / k), oe, on, eave, true, i0 === 0, i === k); i0 = -1; } } return; }
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], base = Math.max(-0.05, topUnder(m[0] + oe * 0.3, m[1] + on * 0.3, eave - 0.9)), top = eave - 0.34, H = top - base; if (H < 1.6) return;
        if (!blocked(m[0] - oe * 0.2, m[1] - on * 0.2, base + 0.3, top - 0.1) || blocked(m[0] + oe * 0.35, m[1] + on * 0.35, base + 0.4, base + 1.2)) return;
        const F = (k, y0, y1, o) => quad(k, V(a[0] + oe * o, a[1] + on * o, y0), V(b[0] + oe * o, b[1] + on * o, y0), V(b[0] + oe * o, b[1] + on * o, y1), V(a[0] + oe * o, a[1] + on * o, y1));
        F('stone', base, base + 0.28, 0.05); if (H > 2.2) F('wains', base + 0.28, base + 0.95, 0.03);
        if (SHADE) { const g = topUnder(m[0] + oe * 0.3, m[1] + on * 0.3, eave - 0.9); if (g < base - 0.1) F('stone', g, base, 0.05); } // 12/06：池の中に立つ壁（弁天堂）は水の中まで石の土台（白い漆喰が水に浸かって見えた）
        const band = H > 2.8 ? base + Math.max(1.95, H * 0.62) : null;
        if (band != null) { const y = band; F('post', y, y + 0.17, 0.06); quad('post', V(a[0] + oe * 0.06, a[1] + on * 0.06, y + 0.17), V(b[0] + oe * 0.06, b[1] + on * 0.06, y + 0.17), V(b[0], b[1], y + 0.17), V(a[0], a[1], y + 0.17)); }
        // 12/14：白い 1 間が「無地の板」に見えた。窓・扉は塗らない決まり（本物の入口と紛れる）なので、木組みだけ足す：
        //   腰板の上に腰長押（朱の細い横木）、内法長押の無い低い壁（上の層の壁など）には貫を 1 本、小壁（長押・貫の上）のまんなかに間斗束（朱の束＋木の斗）。壁から 5〜6 cm（柱と同じ・体は届かない）。
        if (L14) { const Lb = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / (Lb || 1), uy = (b[1] - a[1]) / (Lb || 1);
          const Fp = (k, t0, t1, y0, y1, o) => quad(k, V(a[0] + ux * t0 + oe * o, a[1] + uy * t0 + on * o, y0), V(a[0] + ux * t1 + oe * o, a[1] + uy * t1 + on * o, y0), V(a[0] + ux * t1 + oe * o, a[1] + uy * t1 + on * o, y1), V(a[0] + ux * t0 + oe * o, a[1] + uy * t0 + on * o, y1));
          if (H > 2.2) { F('post', base + 0.95, base + 1.05, 0.05); l14.rails++; }
          const rail = band != null ? band + 0.17 : (H > 2.2 ? null : base + H * 0.56 + 0.1); if (band == null && rail != null) { F('post', rail - 0.1, rail, 0.05); l14.rails++; }
          if (rail != null && top - rail > 0.5 && Lb > 1.1) { const c = Lb / 2; Fp('post', c - 0.07, c + 0.07, rail, top - 0.15, 0.05); Fp('wood', c - 0.19, c + 0.19, top - 0.15, top, 0.055); l14.struts++; }
          if (RENJI && !noWin && band != null && H > 2.2 && Lb >= 1.5) { const m0 = Math.min(0.42, Lb * 0.2), w0 = m0, w1 = Lb - m0, y0 = base + 1.17, y1 = band - 0.13, f = 0.06;
            if (y1 - y0 >= 0.55) { Fp('renji', w0, w1, y0, y1, 0.045); Fp('post', w0 - f, w1 + f, y0 - f, y0, 0.055); Fp('post', w0 - f, w1 + f, y1, y1 + f, 0.055); Fp('post', w0 - f, w0, y0, y1, 0.055); Fp('post', w1, w1 + f, y0, y1, 0.055); l14.windows++; } } }
        // 12/06 仕上げ：白壁の陰（軒の下・柱の脇・長押の下・腰板の上に、柔らかい暗がり）。真っ白な一枚の板に見えた。?tv=look10 で前。
        if (SHADE) { const lo = H > 2.2 ? base + 0.95 : base + 0.28, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / (L || 1), uy = (b[1] - a[1]) / (L || 1), o = 0.014;
          const Pt = (t, y) => V(a[0] + ux * t + oe * o, a[1] + uy * t + on * o, y);
          const S4 = (t0, t1, y0, y1, s00, s10, s11, s01) => shadeQuad(Pt(t0, y0), Pt(t1, y0), Pt(t1, y1), Pt(t0, y1), s00, s10, s11, s01);
          S4(0, L, top - (L14 ? Math.min(1.7, H * 0.55) : 1.1), top, 0, 0, 1, 1);                 // 軒の下（頭貫の下）。12/14：1.1 → 1.7 m まで（軒の影が壁に落ちて見える深さ）
          if (band != null) S4(0, L, band - 0.32, band, 0, 0, 0.7, 0.7);                         // 内法長押の下
          S4(0, L, lo, lo + 0.35, 0.6, 0.6, 0, 0);                                               // 腰板の上（はね返りの汚れ）
          const pw = Math.min(0.42, L * 0.22); if (postA) S4(0, pw, lo, top, 0.8, 0, 0, 0.8); if (postB) S4(L - pw, L, lo, top, 0, 0.8, 0.8, 0); } };
      const bays = (b) => { if (!W20) return; const le = b.e1 - b.e0, ln = b.n1 - b.n0, ke = Math.max(1, Math.ceil(le / SP)), kn = Math.max(1, Math.ceil(ln / SP));
        // 12/14：その面に入口・通り抜け（壁の足もとが空いている所）があるか。0.25 m 刻みで、壁の 0.2 m 内側の足もと 0.3〜1.8 m を見る。あれば、その面には連子窓を置かない。
        const opens = (a, c, oe, on) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), k = Math.max(1, Math.round(L / 0.25)), mm = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], g0 = Math.max(-0.05, topUnder(mm[0] + oe * 0.3, mm[1] + on * 0.3, b.eave - 0.9));
          for (let i = 0; i < k; i++) { const t = (i + 0.5) / k, e = a[0] + (c[0] - a[0]) * t, n = a[1] + (c[1] - a[1]) * t; if (!blocked(e - oe * 0.2, n - on * 0.2, g0 + 0.3, g0 + 1.8)) return true; } return false; };
        const side = (a, c, oe, on, k) => { noWin = !RENJI || opens(a, c, oe, on); for (let i = 0; i < k; i++) bay([a[0] + (c[0] - a[0]) * i / k, a[1] + (c[1] - a[1]) * i / k], [a[0] + (c[0] - a[0]) * (i + 1) / k, a[1] + (c[1] - a[1]) * (i + 1) / k], oe, on, b.eave); noWin = false; };
        side([b.e0, b.n0], [b.e1, b.n0], 0, -1, ke); side([b.e0, b.n1], [b.e1, b.n1], 0, 1, ke); side([b.e0, b.n0], [b.e0, b.n1], -1, 0, kn); side([b.e1, b.n0], [b.e1, b.n1], 1, 0, kn); };
      for (const b of bodies) { if (LOOK && b.id === 'pagoda-hip') continue; /* 12/09 試作：五重塔の最上の軒と四層の柱は下の pagodaLook が描く */ bays(b); const le = b.e1 - b.e0, ln = b.n1 - b.n0, ke = Math.max(1, Math.ceil(le / SP)), kn = Math.max(1, Math.ceil(ln / SP));
        for (let i = 0; i <= ke; i++) { const e = b.e0 + le * i / ke, oe = i === 0 ? -0.5 : i === ke ? 0.5 : 0; post(e, b.n0, oe, -1, b.eave); post(e, b.n1, oe, 1, b.eave); }
        for (let i = 1; i < kn; i++) { const n = b.n0 + ln * i / kn; post(b.e0, n, -1, 0, b.eave); post(b.e1, n, 1, 0, b.eave); }
        const y0 = b.eave - 0.34, y1 = b.eave - 0.1, o = 0.05; prism('post', b.e0 - o, b.e1 + o, b.n0 - o, b.n1 + o, y0, y1);
        if (DIST && inGold((b.e0 + b.e1) / 2, (b.n0 + b.n1) / 2)) { cband(GILT1, b.e0 - o - 0.008, b.e1 + o + 0.008, b.n0 - o - 0.008, b.n1 + o + 0.008, y0 - 0.005, y0 + 0.055); cband(GILT1, b.e0 - o - 0.008, b.e1 + o + 0.008, b.n0 - o - 0.008, b.n1 + o + 0.008, y1 - 0.045, y1 + 0.005); } } // 長押の上下の金の線
      // (2a) 12/14：中門の通り抜け（開幕の正面の軸。両側が白い壁・上が無地の板で「白いトンネル」に見えた）。壁に 1 間ずつの柱・腰板・腰長押・内法長押・間斗束と陰、
      //   天井に化粧垂木（軒裏と同じ塗り）と虹梁 3 本。柱は壁から 7 cm・虹梁は天井から 14 cm（頭上 3.06 m）。当たり・経路は同じ。窓・扉・くぼみは描かない。
      if (L14) { const cw = byId('chumon-w'), ce = byId('chumon-e'), ct = byId('chumon-top');
        if (cw && ce && ct && ct.h0 > 2.6) { const n0 = ct.n0, n1 = ct.n1, ceil = ct.h0, kb = Math.max(1, Math.round((n1 - n0) / 2));
          for (const [face, d] of [[cw.e1, 1], [ce.e0, -1]]) { const f0 = Math.min(face, face + d * 0.07), f1 = Math.max(face, face + d * 0.07);
            noWin = true; for (let i = 0; i < kb; i++) bay([face, n0 + (n1 - n0) * i / kb], [face, n0 + (n1 - n0) * (i + 1) / kb], d, 0, ceil + 0.34, true); noWin = false;
            for (let i = 0; i <= kb; i++) { const n = Math.min(n1 - 0.14, Math.max(n0 + 0.14, n0 + (n1 - n0) * i / kb)); block1('post', f0, f1, n - 0.13, n + 0.13, -0.05, ceil - 0.2); }
            block1('post', f0, f1, n0, n1, ceil - 0.2, ceil - 0.01); l14.passage++; }
          const c = ceil - 0.012; quad('wood', V(cw.e1, n0, c), V(ce.e0, n0, c), V(ce.e0, n1, c), V(cw.e1, n1, c));
          for (let i = 0; i < 3; i++) { const n = n0 + (n1 - n0) * (i + 0.5) / 3; block1('post', cw.e1, ce.e0, n - 0.1, n + 0.1, ceil - 0.14, ceil - 0.012); } } }
      // (2b) v12 下屋（僧房・経蔵の脇の 3.5 m の台）：木の色の箱に見えた。白壁・瓦の色の上面・軒の出・柱にする（当たりは箱のまま）。
      for (const r of S) if (/-(low|eave)$/.test(r.id) && r.kind === 'wood' && /下屋/.test(r.part || '')) { if (r.block && r.block.mesh) r.block.mesh.visible = false;
        prism('wall', r.e0, r.e1, r.n0, r.n1, -0.05, r.h1); quad('roof', V(r.e0, r.n0, r.h1 + 0.012), V(r.e0, r.n1, r.h1 + 0.012), V(r.e1, r.n1, r.h1 + 0.012), V(r.e1, r.n0, r.h1 + 0.012));
        skirt(true, r.e0, -1, r.n0 - OUT, r.n1 + OUT, r.h1); skirt(true, r.e1, 1, r.n0 - OUT, r.n1 + OUT, r.h1); skirt(false, r.n0, -1, r.e0, r.e1, r.h1); skirt(false, r.n1, 1, r.e0, r.e1, r.h1); lowBodies.push({ e0: r.e0, e1: r.e1, n0: r.n0, n1: r.n1, eave: r.h1 }); }
      for (const b of lowBodies) { bays(b); for (const [e, n, oe, on] of [[b.e0, b.n0, -0.5, -1], [b.e1, b.n0, 0.5, -1], [b.e0, b.n1, -0.5, 1], [b.e1, b.n1, 0.5, 1]]) post(e, n, oe, on, b.eave); prism('post', b.e0 - 0.05, b.e1 + 0.05, b.n0 - 0.05, b.n1 + 0.05, b.eave - 0.34, b.eave - 0.1); }
      // (2c) v12 五重塔の胴：層ごとに朱の柱（角と 2 m おき）と、縁の下の横木。
      if (body && !LOOK) { const tops = [0.25, ...MAP.tiers.pagoda, (byId('pagoda-cap') || { h0: 16.6 }).h0 + 0.4];
        for (let k = 0; k + 1 < tops.length; k++) { const y0 = tops[k], y1 = tops[k + 1] - 0.4; if (y1 - y0 < 1) continue;
          for (let i = 0; i <= 3; i++) { const e = body.e0 + (body.e1 - body.e0) * i / 3, n = body.n0 + (body.n1 - body.n0) * i / 3;
            for (const [ce, cn, de, dn] of [[e, body.n0 - 0.06, 0, 1], [e, body.n1 + 0.06, 0, -1], [body.e0 - 0.06, n, 1, 0], [body.e1 + 0.06, n, -1, 0]]) {
              if ([-0.14, 0, 0.14].some(t => !blocked(ce + de * 0.3 + dn * t, cn + dn * 0.3 + de * t, y0 + 0.4, y0 + 1.8))) continue; // 12/05 v9：口・窓（胴をくり抜いた所）の前には立てない（すり抜けた）
              prism('post', ce - 0.13, ce + 0.13, cn - 0.13, cn + 0.13, y0, y1); } }
          prism('post', body.e0 - 0.1, body.e1 + 0.1, body.n0 - 0.1, body.n1 + 0.1, y1 - 0.26, y1); } }
      // v20 (2c') 五重塔：各層の縁の裏を濃い色に（下から見ると木の棚に見えた）、縁の外周の下に組物を 1.5 m おき、相輪に輪を 5 つと宝珠。
      if (body && !TV.has('plainwalls')) { for (const top of MAP.tiers.pagoda) { const rs = S.filter(r => r.kind === 'wood' && Math.abs(r.h1 - top) < 0.01 && r.e0 >= body.e0 - 4 && r.e1 <= body.e1 + 4 && r.n0 >= body.n0 - 4 && r.n1 <= body.n1 + 4);
          for (const r of rs) quad('ridge', V(r.e0, r.n0, r.h0 - 0.012), V(r.e1, r.n0, r.h0 - 0.012), V(r.e1, r.n1, r.h0 - 0.012), V(r.e0, r.n1, r.h0 - 0.012));
          if (!rs.length) continue; const rim = rs.filter(r => /^t\d-/.test(r.id)), rx = rim.length ? rim : rs; // 12/08：並べる線は縁の板だけで決める（三層は登廊の最後の段が東へ 0.48 m 出ていて、東の列が縁の外に並んでいた）
          const E0 = Math.min(...rx.map(r => r.e0)), E1 = Math.max(...rx.map(r => r.e1)), N0 = Math.min(...rx.map(r => r.n0)), N1 = Math.max(...rx.map(r => r.n1)), y = rx[0].h0;
          // 12/08：組物の四隅は、縁の床の下か、層の外形の外（角・外周で外へ 0.2 m 出るのは前から）。切り欠きの中には出さず、切り欠きの縁にまたがる物は縁の床の内側へ寄せる（両側がそろう）
          // ジップの綱（始点・終点の 2.3 m 上、太さ 0.025 m）が組物の中を通る所も避ける（三層の西の切り欠きの綱が四層の組物を 2〜3 cm かすめていた）
          const cable = (e, n) => MAP.zips.some(Z => { const A = [Z.a[0], Z.a[1], Z.a[2] + 2.3], B = [Z.b[0], Z.b[1], Z.b[2] + 2.3], L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.ceil(L / 0.05);
            if (Math.min(A[0], B[0]) > e + 0.25 || Math.max(A[0], B[0]) < e - 0.25 || Math.min(A[1], B[1]) > n + 0.25 || Math.max(A[1], B[1]) < n - 0.25) return false;
            for (let i = 0; i <= m; i++) { const t = i / m, ce = A[0] + (B[0] - A[0]) * t, cn = A[1] + (B[1] - A[1]) * t, ch = A[2] + (B[2] - A[2]) * t; if (Math.abs(ce - e) < 0.23 && Math.abs(cn - n) < 0.23 && ch > y - 0.36 && ch < y + 0.04) return true; } return false; });
          const fits = (e, n) => !cable(e, n) && [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].every(([de, dn]) => { const x = e + de, z = n + dn; return x < E0 || x > E1 || z < N0 || z > N1 || rx.some(r => x > r.e0 - 0.05 && x < r.e1 + 0.05 && z > r.n0 - 0.05 && z < r.n1 + 0.05); });
          for (const [a, b, fixed, ns] of [[E0, E1, N0 + 0.35, false], [E0, E1, N1 - 0.35, false], [N0, N1, E0 + 0.35, true], [N0, N1, E1 - 0.35, true]]) { const k = Math.round((b - a) / 1.5);
            for (let i = 0; i <= k; i++) { const t0 = a + (b - a) * i / k, t = [0, -0.1, 0.1, -0.2, 0.2, -0.3, 0.3, -0.4, 0.4].map(d => t0 + d).find(t => ns ? fits(fixed, t) : fits(t, fixed)); if (t === undefined) continue; const [e, n] = ns ? [fixed, t] : [t, fixed];
              if ([[0, 0], [-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].some(([de, dn]) => standBelow(e + de, n + dn, y - 0.32 - 1.9, y - 0.32))) continue; // 12/04：下を階段が通る所は出さない（階段を上る人の頭が組物に埋まった）
              if (SURF && !TV.has('onebracket')) { const he = ns ? 0.13 : 0.2, hn = ns ? 0.2 : 0.13; block1('wood', e - 0.11, e + 0.11, n - 0.11, n + 0.11, y - 0.32, y - 0.17); block1('wood', e - he, e + he, n - hn, n + hn, y - 0.17, y); } // 12/05（B2）：2 段（下に斗、上に縁に沿った肘木）
              else prism('wood', e - 0.2, e + 0.2, n - 0.2, n + 0.2, y - 0.32, y); } } }
        const cap2 = byId('pagoda-cap'); if (cap2) { const ce = (cap2.e0 + cap2.e1) / 2, cn = (cap2.n0 + cap2.n1) / 2; for (let i = 0; i < 5; i++) { const y = cap2.h1 + 3.0 + i * 0.62; prism('gold', ce - 0.46, ce + 0.46, cn - 0.46, cn + 0.46, y, y + 0.12); }
          pyramid('gold', ce - 0.34, ce + 0.34, cn - 0.34, cn + 0.34, cap2.h1 + 6.35, 0.55); pyramid('gold', ce - 0.34, ce + 0.34, cn - 0.34, cn + 0.34, cap2.h1 + 6.35, -0.3); } }
      // ── 12/09 試作 (2e) ?pagodaLook=1：五重塔を「建物の部材」で描き直す（見た目だけ。MAP.solids・取っ手・経路の網は同じ）。docs/TEMPLE_PAGODA_LOOK_2026-12-09.md ──
      //   足す物は全部、今ある描画のまとまり（temple-dress-post／wood／wall／gold／roof と陰の板）に三角形を足すだけ＝描画命令は増えない。
      //   体の入る所へ出さない：壁から 0.19 m 以内（今の柱と同じ）・床から 2.05 m より上・ぶら下がる面は 0.06 m（桁と組物だけ 0.12〜0.13 m。今の桁は 0.2 m）。
      if (body && LOOK) {
        const bx = (k, e0, e1, n0, n1, h0, h1) => { const q = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];   // 6 面の箱（材質は両面なので 1 枚ずつ）
          for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; quad(k, V(p[0], p[1], h0), V(r[0], r[1], h0), V(r[0], r[1], h1), V(p[0], p[1], h1)); }
          quad(k, V(e0, n0, h1), V(e0, n1, h1), V(e1, n1, h1), V(e1, n0, h1)); quad(k, V(e0, n0, h0), V(e1, n0, h0), V(e1, n1, h0), V(e0, n1, h0)); };
        // 壁の面の枠：t＝面に沿う座標、o＝面から外への距離（負は壁の中）。alongE＝面が東西に延びる（法線は南北）。
        const frame = (alongE, face, d) => ({ pt: (t, o) => alongE ? [t, face + d * o] : [face + d * o, t],
          box: (k, tA, tB, h0, h1, oA, oB) => { const a = face + d * oA, b = face + d * oB, lo = Math.min(a, b), hi = Math.max(a, b); if (tB - tA < 0.02) return; alongE ? bx(k, tA, tB, lo, hi, h0, h1) : bx(k, lo, hi, tA, tB, h0, h1); },
          shade: (tA, tB, h0, h1, s00, s10, s11, s01) => { if (!SHADE || tB - tA < 0.05 || h1 - h0 < 0.02) return; const P = (t, h) => alongE ? V(t, face + d * 0.014, h) : V(face + d * 0.014, t, h); shadeQuad(P(tA, h0), P(tB, h0), P(tB, h1), P(tA, h1), s00, s10, s11, s01); } });
        // 1 間の白壁の陰（ほかの堂の bay() と同じ：頭の下・柱の脇・足もと・腰長押の下）
        const bayShade = (F, tA, tB, lo, top, rail) => { const L = tB - tA, pw = Math.min(0.42, L * 0.22);
          F.shade(tA, tB, top - 1.0, top, 0, 0, 1, 1); F.shade(tA, tB, lo, lo + 0.35, 0.6, 0.6, 0, 0); if (rail != null) F.shade(tA, tB, rail - 0.28, rail, 0, 0, 0.6, 0.6);
          F.shade(tA, tA + pw, lo, top, 0.8, 0, 0, 0.8); F.shade(tB - pw, tB, lo, top, 0, 0.8, 0.8, 0); };
        const capS = byId('pagoda-cap'), tops = [0.25, ...MAP.tiers.pagoda, (capS || { h0: 16.6 }).h0 + 0.4];
        // (a) 胴：各層・各面に柱 4 本（角と 2 m おき）。前の (2c) は、柱の芯が胴をくり抜いた箱の継ぎ目（東経 65・67 など）に乗ると「壁が無い」と数え、角は胴の外 0.14 m を見ていて、80 本のうち 13 本しか立たなかった。
        //   継ぎ目を含めて壁を数え、口・窓に当たる柱は口の脇（方立）へ寄せ、口の上に鴨居を渡す。柱の間は地覆・腰長押（壁から 4 cm）と陰。
        //   頭の帯（縁の裏のすぐ下）は木の色・壁から 4 cm：登れない壁（上が縁の裏）に「跳ぶ高さの朱の横木」を残さない（取っ手の桁とそっくりだった）。
        const isBody = s => /^pagoda-body/.test(s.id), wallAt = (e, n, h) => S.some(s => isBody(s) && e >= s.e0 - 1e-6 && e <= s.e1 + 1e-6 && n >= s.n0 - 1e-6 && n <= s.n1 + 1e-6 && h > s.h0 && h < s.h1);
        const R2 = v => Math.round(v * 100) / 100;
        for (let k = 0; k + 1 < tops.length; k++) { const y0 = tops[k], yu = tops[k + 1] - 0.4; if (yu - y0 < 1) continue;
          for (const [ce, cn] of [[body.e0, body.n0], [body.e1, body.n0], [body.e1, body.n1], [body.e0, body.n1]]) { const se = ce === body.e0 ? -1 : 1, sn = cn === body.n0 ? -1 : 1;
            bx('post', Math.min(ce + se * 0.19, ce - se * 0.07), Math.max(ce + se * 0.19, ce - se * 0.07), Math.min(cn + sn * 0.19, cn - sn * 0.07), Math.max(cn + sn * 0.19, cn - sn * 0.07), y0, yu); }
          const p = LOOK_BAND_RED ? 0.1 : 0.04; prism(LOOK_BAND_RED ? 'post' : 'wood', body.e0 - p, body.e1 + p, body.n0 - p, body.n1 + p, yu - 0.26, yu);
          for (const [alongE, face, d] of [[true, body.n1, 1], [true, body.n0, -1], [false, body.e0, -1], [false, body.e1, 1]]) { const F = frame(alongE, face, d), lo = alongE ? body.e0 : body.n0, hi = alongE ? body.e1 : body.n1;
            const solid = t => { const [e, n] = F.pt(t, -0.25); return wallAt(e, n, y0 + 0.5) && wallAt(e, n, y0 + 1.5); };
            const opens = []; let a = null; const m = Math.round((hi - lo) / 0.05);
            for (let i = 0; i <= m; i++) { const t = lo + 0.025 + i * 0.05, s = i < m ? solid(t) : true; if (!s && a == null) a = R2(t - 0.025); if (s && a != null) { const b = R2(t - 0.025), [me, mn] = F.pt((a + b) / 2, -0.25); let top = y0 + 0.5; while (top < yu && !wallAt(me, mn, top)) top += 0.05; opens.push([a, b, R2(top)]); a = null; } }
            const n = Math.max(1, Math.round((hi - lo) / 2)), mids = [];
            for (let i = 1; i < n; i++) { let t = lo + (hi - lo) * i / n; for (const [oa, ob] of opens) if (t > oa - 0.14 && t < ob + 0.14) t = (t - (oa - 0.13) <= (ob + 0.13) - t) ? oa - 0.13 : ob + 0.13;
              if (t > lo + 0.4 && t < hi - 0.4 && !mids.some(u => Math.abs(u - t) < 0.3)) mids.push(t); }
            mids.sort((u, v) => u - v); for (const t of mids) F.box('post', t - 0.13, t + 0.13, y0, yu, -0.07, 0.19);
            const edges = [lo + 0.07, ...mids.flatMap(t => [t - 0.13, t + 0.13]), hi - 0.07];
            for (let i = 0; i < edges.length; i += 2) { const tA = edges[i], tB = edges[i + 1], op = opens.find(o => o[1] > tA + 0.05 && o[0] < tB - 0.05);
              if (op) { if (op[2] + 0.14 < yu - 0.26) F.box('wood', tA, tB, op[2], op[2] + 0.14, 0, 0.05);                                  // 口・窓の上の鴨居（木の色：頭より上の朱の横木は、つかめる桁だけにする）
                for (const [u, v] of [[tA, Math.min(tB, op[0])], [Math.max(tA, op[1]), tB]]) if (v - u > 0.2) F.box('post', u, v, y0, y0 + 0.14, 0, 0.04); continue; }
              F.box('post', tA, tB, y0, y0 + 0.14, 0, 0.04); F.box('post', tA, tB, y0 + 0.94, y0 + 1.06, 0, 0.04);                             // 地覆・腰長押
              if (yu - y0 > 3.6) F.box('wood', tA, tB, y0 + 2.75, y0 + 2.89, 0, 0.04);                                                       // 初層（高さ 4 m）だけ、口の鴨居の高さに内法長押
              bayShade(F, tA, tB, y0 + 0.14, yu - 0.26, y0 + 0.94); } } }
        // (b) 腰壁（登る面）3 枚：胴と同じ 2 m の割りで柱 4 本・地覆・腰長押・頭貫。頭貫は両端で胴の角の柱へ返す（裏の通路が「囲われた廊」に見える）。
        //   柱の頭（と間の中ほど）に木の組物 2 段、その上に縁の框（朱の桁＝つかむ材。(c) が描く）。桁の下に陰の線。
        const screens = S.filter(r => /^pagoda-wall-\d+$/.test(r.id));
        for (const r of screens) { const alongE = (r.e1 - r.e0) > (r.n1 - r.n0), c = alongE ? (r.n0 + r.n1) / 2 : (r.e0 + r.e1) / 2, d = c > (alongE ? (body.n0 + body.n1) / 2 : (body.e0 + body.e1) / 2) ? 1 : -1;
          const face = alongE ? (d > 0 ? r.n1 : r.n0) : (d > 0 ? r.e1 : r.e0), T = alongE ? r.n1 - r.n0 : r.e1 - r.e0, t0 = alongE ? r.e0 : r.n0, t1 = alongE ? r.e1 : r.n1, y0 = r.h0, yu = r.h1, F = frame(alongE, face, d);
          const bodyFace = alongE ? (d > 0 ? body.n1 : body.n0) : (d > 0 ? body.e1 : body.e0), gap = Math.abs(face - bodyFace) - T, n = Math.max(1, Math.round((t1 - t0) / 2)), ps = Array.from({ length: n + 1 }, (_, i) => t0 + (t1 - t0) * i / n);
          for (const t of ps) F.box('post', t - 0.13, t + 0.13, y0, yu - 0.52, -T - 0.05, 0.06);
          F.box('wood', t0 - 0.13, t1 + 0.13, yu - 0.52, yu - 0.30, -T - 0.05, 0.06);                                                         // 頭貫（木の色：つかむ高さの朱の横木は取っ手の桁だけ。12/09）
          for (let i = 0; i < n; i++) { const tA = ps[i] + 0.13, tB = ps[i + 1] - 0.13; F.box('post', tA, tB, y0, y0 + 0.16, -T - 0.04, 0.05); F.box('post', tA, tB, y0 + 0.94, y0 + 1.06, -T - 0.03, 0.04);
            bayShade(F, tA, tB, y0 + 0.16, yu - 0.52, y0 + 0.94); }
          for (const t of [t0, t1]) F.box('wood', t - 0.10, t + 0.10, yu - 0.52, yu - 0.30, -T - gap - 0.02, -T - 0.05);                            // 頭貫の返し（胴の角の柱へ）
          const nb = Math.max(1, Math.round(t1 - t0)); for (let i = 0; i <= nb; i++) { const t = t0 + (t1 - t0) * i / nb;                           // 組物：柱の頭と間の中ほど（1 m おき）
            F.box('wood', Math.max(t - 0.11, t0 - 0.13), Math.min(t + 0.11, t1 + 0.13), yu - 0.30, yu - 0.16, 0, 0.10); F.box('wood', Math.max(t - 0.28, t0 - 0.13), Math.min(t + 0.28, t1 + 0.13), yu - 0.16, yu, 0, 0.13); }
          F.shade(t0, t1, yu - 0.30, yu, 0.35, 0.35, 1, 1); }
        // (c) 縁の框：各層の縁（t<層>-…と四層の張り出し）の外形の小口を、全部、建物の朱の材にする（今は素木の板の小口）。
        //   軒の瓦が掛かる外周は瓦の下に 5 cm、切り欠きの 3 辺と張り出しは上面まで。腰壁の真上（＝取っ手の線）だけ 12 cm 出して、下の組物が受ける。
        //   「朱の桁がある所＝道」ではなく「届く所＝登れる」にする（縁の小口は、届けばどこでもつかめる）。
        for (const top of MAP.tiers.pagoda) { const rs = S.filter(r => /^t\d-/.test(r.id) && Math.abs(r.h1 - top) < 0.01); if (!rs.length) continue;
          const ring = rs.filter(r => !/wing/.test(r.id)), E0 = Math.min(...ring.map(r => r.e0)), E1 = Math.max(...ring.map(r => r.e1)), N0 = Math.min(...ring.map(r => r.n0)), N1 = Math.max(...ring.map(r => r.n1));
          const uniq = a => [...new Set(a.map(R2))].sort((u, v) => u - v), es = uniq(rs.flatMap(r => [r.e0, r.e1])), ns = uniq(rs.flatMap(r => [r.n0, r.n1]));
          const cov = (e, n) => rs.some(r => inside(r, e, n)) || inside(body, e, n);
          const abut = (e, n) => S.some(s => !/^t\d-/.test(s.id) && s.kind !== 'void' && s.h1 > top - 0.3 && s.h0 < top + 0.3 && inside(s, e, n));
          const hold = (e, n) => screens.some(s => Math.abs(s.h1 - (top - 0.4)) < 0.01 && e > s.e0 - 0.05 && e < s.e1 + 0.05 && n > s.n0 - 0.05 && n < s.n1 + 0.05);
          for (let i = 0; i + 1 < es.length; i++) for (let j = 0; j + 1 < ns.length; j++) { const ce = (es[i] + es[i + 1]) / 2, cn = (ns[j] + ns[j + 1]) / 2; if (!rs.some(r => inside(r, ce, cn))) continue;
            for (const [alongE, face, d] of [[false, es[i], -1], [false, es[i + 1], 1], [true, ns[j], -1], [true, ns[j + 1], 1]]) { const F = frame(alongE, face, d), a = alongE ? es[i] : ns[j], b = alongE ? es[i + 1] : ns[j + 1], mid = (a + b) / 2;
              if (cov(...F.pt(mid, 0.05))) continue; const inRing = alongE ? (mid > E0 && mid < E1) : (mid > N0 && mid < N1), skirted = inRing && Math.abs(face - (alongE ? (d < 0 ? N0 : N1) : (d < 0 ? E0 : E1))) < 1e-6;
              const k = Math.max(1, Math.round((b - a) / 0.5)); let s0 = -1;
              for (let s = 0; s <= k; s++) { const ok = s < k && !abut(...F.pt(a + (b - a) * (s + 0.5) / k, 0.15)); if (ok && s0 < 0) s0 = s; if (!ok && s0 >= 0) { const tA = a + (b - a) * s0 / k, tB = a + (b - a) * s / k; s0 = -1;
                if (CLIMB) F.box('wood', tA, tB, top - 0.4, skirted ? top - 0.09 : top, 0, skirted ? 0.05 : 0.06);   // 塔の登り：朱は取っ手（入口の框・架木）だけ。ほかの縁の小口は木の色（届く高さの朱の帯＝登れる、と読めるので）
                else if (skirted) F.box('post', tA, tB, top - 0.4, top - 0.09, 0, 0.05); else F.box('post', tA, tB, top - 0.4, top, 0, hold(...F.pt(mid, -0.1)) ? 0.12 : 0.06); } } } } }
        // 塔の登り：入口の縁の框（取っ手の 1 間）だけ朱で 0.12 m 出す（下の組物が受ける）。
        for (const [e0, e1, n0, n1, h, dir] of CLIMB_RIMS) { const E0 = e0 + 50, E1 = e1 + 50, alongE = dir[0] === 'N', c = alongE ? (n0 + n1) / 2 : (E0 + E1) / 2, d = dir[1] === '+' ? 1 : -1;
          const F = frame(alongE, c, d); alongE ? F.box('post', E0, E1, h - 0.4, h, -0.02, 0.12) : F.box('post', n0, n1, h - 0.4, h, -0.02, 0.12); }
        // 12/11 登り始めの印（既定。?climbEntry=0 で外す）：登り始めの柱の間の両脇に橙の垂れ布（幅 0.42 m・框の下から 1.65 m、上に木の竿。壁から 0.02〜0.04 m＝ぶら下がる体の外）。
        for (const [floor, face, at, d, c] of ENTRY_BAYS) { const alongE = face === 'N', C = alongE ? c + 50 : c, F = frame(alongE, alongE ? at : at + 50, d), h = floor + 3.0;
          F.box('stone', C - 0.95, C + 0.95, floor + 0.012, floor + 0.04, 0.0, 1.15);   // 床の敷石の縁（明るい石。当たり無し）
          F.box('ridge', C - 0.78, C + 0.78, floor + 0.04, floor + 0.058, 0.12, 1.0);   // 敷石（黒っぽい石。跳ぶ所＝框の真下）
          F.box('vermil', C - 0.9, C + 0.9, h - 0.52, h + 0.02, -0.04, 0.18);          // 登り始めの框の 1 間だけ、朱を太く・明るく（ほかの縁は 'post' の 0.4 m）
          for (const t of [C - 1.1, C + 1.1]) { F.box('mark', t - 0.21, t + 0.21, h - 2.1, h - 0.45, 0.02, 0.04); F.box('wood', t - 0.25, t + 0.25, h - 0.5, h - 0.42, 0.015, 0.05); } }
        // (d) 四層の柱（pagoda-corner）を 1 間の壁に：柱 4 本・白壁・地覆・腰長押・頭貫・西の面に組物。朱の塊の箱は隠す（当たりは同じ）。
        //   最上の軒：四方とも軒先に木の色の板（茅負）。つかめる所（柱の幅）だけ朱の桁にして、下の 3 つと同じ「柱・組物・朱の桁・上は空」にする。
        const pier = byId('pagoda-corner');
        if (capS) { const y0 = capS.h0 + 0.02, y1 = capS.h1 - 0.02, o = 0.05, cut = pier ? [pier.n0 - 0.1, pier.n1 + 0.1] : null;
          bx('wood', capS.e0, capS.e1, capS.n0 - o, capS.n0, y0, y1); bx('wood', capS.e0, capS.e1, capS.n1, capS.n1 + o, y0, y1); bx('wood', capS.e1, capS.e1 + o, capS.n0 - o, capS.n1 + o, y0, y1);
          if (cut) { bx('wood', capS.e0 - o, capS.e0, capS.n0 - o, cut[0], y0, y1); bx('wood', capS.e0 - o, capS.e0, cut[1], capS.n1 + o, y0, y1); bx('post', capS.e0 - 0.12, capS.e0, cut[0], cut[1], capS.h0, capS.h1); }
          else bx('wood', capS.e0 - o, capS.e0, capS.n0 - o, capS.n1 + o, y0, y1); }
        if (pier && capS) { if (pier.block && pier.block.mesh) pier.block.mesh.visible = false; const { e0, e1, n0, n1, h0, h1 } = pier, q = 0.03;
          prism('wall', e0, e1, n0, n1, h0, h1);
          for (const [ce, se] of [[e0, 1], [e1, -1]]) for (const [cn, sn] of [[n0, 1], [n1, -1]]) bx('post', Math.min(ce - se * q, ce + se * 0.23), Math.max(ce - se * q, ce + se * 0.23), Math.min(cn - sn * q, cn + sn * 0.23), Math.max(cn - sn * q, cn + sn * 0.23), h0, h1 - 0.52);
          prism(CLIMB ? 'wood' : 'post', e0 - q, e1 + q, n0 - q, n1 + q, h1 - 0.52, h1 - 0.30);   // 頭貫：塔の登りでは木の色（つかむ高さの朱は取っ手だけ。登れない柱に朱の横木を残さない） prism('post', e0 - 0.025, e1 + 0.025, n0 - 0.025, n1 + 0.025, h0, h0 + 0.16); prism('post', e0 - 0.02, e1 + 0.02, n0 - 0.02, n1 + 0.02, h0 + 0.94, h0 + 1.06);
          for (const n of [n0 + 0.1, (n0 + n1) / 2, n1 - 0.1]) { bx('wood', e0 - 0.10, e0, Math.max(n - 0.11, n0 - q), Math.min(n + 0.11, n1 + q), h1 - 0.30, h1 - 0.16); bx('wood', e0 - 0.13, e0, Math.max(n - 0.28, n0 - q), Math.min(n + 0.28, n1 + q), h1 - 0.16, h1); }
          const F = frame(false, e0, -1); bayShade(F, n0 + 0.23, n1 - 0.23, h0 + 0.16, h1 - 0.52, h0 + 0.94); F.shade(n0, n1, h1 - 0.30, h1, 0.35, 0.35, 1, 1); }
        // (e) 張り出し（t4-wing）を舞台に：縁の小口の下に受けの桁、そこから根太 4 本、根太ごとに 2 段の持ち送り（方杖の代わり。下に柱が無い＝斜めの材を受ける所が無い）。
        const wing = byId('t4-wing');
        if (wing) { const xe = wing.e1, y = wing.h0; bx('post', xe - 0.09, xe + 0.09, wing.n0 + 0.05, wing.n1 - 0.05, y - 0.46, y);
          const nj = 4; for (let i = 0; i < nj; i++) { const n = wing.n0 + 0.3 + (wing.n1 - wing.n0 - 0.6) * i / (nj - 1);
            bx('wood', wing.e0 + 0.08, xe - 0.09, n - 0.08, n + 0.08, y - 0.16, y); bx('wood', xe - 0.7, xe - 0.09, n - 0.07, n + 0.07, y - 0.30, y - 0.16); bx('wood', xe - 0.4, xe - 0.09, n - 0.07, n + 0.07, y - 0.44, y - 0.30); } }
        // (g) 塔の登り（?pagodaClimb=1）：切り欠きの縁の高欄。地覆・平桁・束（0.9 m おき）・両端の親柱（擬宝珠）。架木は取っ手なら朱、そうでなければ木の色。
        //   当たりは MAP.solids の pagoda-rail-*（高さ 1.1 m・厚さ 0.10〜0.12 m・rail）。見た目は当たりの箱の中（架木だけ外へ 1 cm）。
        for (const r of S.filter(r => r.rail)) { const alongE = r.e1 - r.e0 > r.n1 - r.n0, t0 = alongE ? r.e0 : r.n0, t1 = alongE ? r.e1 : r.n1, a0 = alongE ? r.n0 : r.e0, a1 = alongE ? r.n1 : r.e1;
          const B = (k, ta, tb, aa, ab, h0, h1) => alongE ? bx(k, ta, tb, aa, ab, h0, h1) : bx(k, aa, ab, ta, tb, h0, h1), y0 = r.h0, y1 = r.rail.top ?? r.h1, m = (a0 + a1) / 2;
          B('wood', t0, t1, a0 + 0.01, a1 - 0.01, y0, y0 + 0.12);                                   // 地覆
          B('wood', t0, t1, m - 0.035, m + 0.035, y0 + 0.5, y0 + 0.58);                             // 平桁
          B(r.rail.hold ? 'post' : 'wood', t0, t1, a0 - 0.01, a1 + 0.01, y1 - 0.09, y1);           // 架木（取っ手）
          const k = Math.max(1, Math.round((t1 - t0) / 0.9)); for (let i = 1; i < k; i++) { const t = t0 + (t1 - t0) * i / k; B('wood', t - 0.04, t + 0.04, m - 0.04, m + 0.04, y0 + 0.12, y1 - 0.09); }
          for (const t of [t0 + 0.08, t1 - 0.08]) { B('wood', t - 0.08, t + 0.08, m - 0.07, m + 0.07, y0, y1 + 0.16); B('gold', t - 0.06, t + 0.06, m - 0.05, m + 0.05, y1 + 0.16, y1 + 0.26); } }   // 親柱と擬宝珠
        // (f) 相輪の足もとに露盤（四角い台）。相輪の当たり（0.92 m 角）から 0.16 m 以内＝体は届かない。
        if (capS) { const ce = (capS.e0 + capS.e1) / 2, cn = (capS.n0 + capS.n1) / 2; bx('gold', ce - 0.62, ce + 0.62, cn - 0.62, cn + 0.62, capS.h1 + 2.56, capS.h1 + 2.74); }
      }
      // (2d) 鳥居の列：当たりは笠木の高さの板 1 枚。柱に当たりは無い。
      //   v14：1.2 m おきの鳥居（v13 は 0.85 m おきで、笠木が上面で黒くつながり「赤い棚」に見えた）。上面は焦げ茶の板の道に、朱の笠木が横切る形。
      //   笠木は道の両側へ 0.55 m はみ出し、先が少し反る。柱は細め（0.22 m）で足もとが黒（根巻）。貫は柱の外へ少し出る。
      for (const r of MAP.solids) if (/^(torii-\d+-post-|gate-pond-post-)/.test(r.id) && r.block && r.block.mesh) r.block.mesh.visible = false; // 柱の当たりの箱は隠す（見た目は下の柱）
      for (const g of MAP.torii || []) { const r = byId(g.id); if (r && r.block && r.block.mesh) r.block.mesh.visible = false; const E = g.axis === 'E', l0 = E ? g.e0 : g.n0, l1 = E ? g.e1 : g.n1, a0 = E ? g.n0 : g.e0, a1 = E ? g.n1 : g.e1, n = Math.max(1, Math.round((l1 - l0) / 1.2)), w = (l1 - l0) / n;
        const B = (k, la, lb, aa, ab, h0, h1) => { const [e0, e1, n0, n1] = E ? [la, lb, aa, ab] : [aa, ab, la, lb]; prism(k, e0, e1, n0, n1, h0, h1); };
        const T = (k, la, lb, aa, ab, h) => { const [e0, e1, n0, n1] = E ? [la, lb, aa, ab] : [aa, ab, la, lb]; quad(k, V(e0, n0, h), V(e0, n1, h), V(e1, n1, h), V(e1, n0, h)); };
        const top = g.top, OUT = 0.55;
        T(SURF ? 'deck' : 'wood', l0, l1, a0, a1, top + 0.006); B(SURF ? 'deck' : 'wood', l0, l1, a0 + 0.05, a1 - 0.05, top - 0.12, top);                      // 板の道（12/04：素木の色だと仮の足場に見えたので、鳥居の笠木と同じ黒っぽい漆の板に）
        for (let i = 0; i < n; i++) { const c = l0 + w * (i + 0.5), [ce, cn] = E ? [c, (a0 + a1) / 2] : [(a0 + a1) / 2, c], base = Math.max(-0.05, topUnder(ce, cn, top - 1.2));
          if (!TV.has('polish11') && base > 1.0) continue; // 12/06：柱が塀の上（人が走る笠の道）に立つ鳥居は描かない（北の塀の上を走る体が柱と根巻を抜けた。板の道はそのまま）
          B('post', c - 0.16, c + 0.16, a0 - OUT, a1 + OUT, top - 0.2, top + 0.02); T('post', c - 0.16, c + 0.16, a0 - OUT, a1 + OUT, top + 0.032);   // 笠木
          B('post', c - 0.16, c + 0.16, a0 - OUT - 0.18, a0 - OUT, top - 0.12, top + 0.12); B('post', c - 0.16, c + 0.16, a1 + OUT, a1 + OUT + 0.18, top - 0.12, top + 0.12); // 反り
          B('post', c - 0.12, c + 0.12, a0 - 0.05, a1 + 0.05, top - 0.42, top - 0.2);                                             // 島木
          B('post', c - 0.08, c + 0.08, a0 - 0.32, a1 + 0.32, top - 1.0, top - 0.82);                                             // 貫
          if (i !== g.skip) for (const a of [a0 + 0.12, a1 - 0.34].slice(0, g.side ? 1 : 2)) { B('post', c - 0.11, c + 0.11, a, a + 0.22, base + 0.32, top - 0.42); B('ridge', c - 0.14, c + 0.14, a - 0.03, a + 0.25, base, base + 0.32); } } } // 柱と根巻
      // 鐘楼の鐘と撞木（見た目だけ）。
      { const bb = byId('bell-base'); if (bb && MAP.ropes.some(r => r.id === 101)) { const ce = (bb.e0 + bb.e1) / 2, cn = (bb.n0 + bb.n1) / 2; if (!(root.SKY_CROSS && root.SKY_CROSS.on)) { /* 12/28 から、揺れる丸い鐘（temple-cross.js）。?cross=0 で前の箱 */ prism('ridge', ce - 0.7, ce + 0.7, cn - 0.7, cn + 0.7, 6.55, 7.7); pyramid('ridge', ce - 0.7, ce + 0.7, cn - 0.7, cn + 0.7, 7.7, 0.3); quad('ridge', V(ce - 0.7, cn - 0.7, 6.55), V(ce + 0.7, cn - 0.7, 6.55), V(ce + 0.7, cn + 0.7, 6.55), V(ce - 0.7, cn + 0.7, 6.55)); }
        prism('wood', ce - 3.3, ce - 0.9, cn - 0.16, cn + 0.16, 6.95, 7.27); }
        const gp = byId('gate-pond'); if (gp) { for (const e of (TV.has('pondpost') || TV.has('polish11')) ? [gp.e0 + 0.2, (gp.e0 + gp.e1) / 2 - 1.2, gp.e1 - 0.5] : [gp.e0 + 0.2, gp.e1 - (CORNER ? 0.86 : 0.6)]) for (const n of [gp.n0 + 0.2, gp.n1 - 0.5]) if (!blocked(e + 0.15, n + 0.15, 0.3, 2.8) || MAP.solids.some(q => /^gate-pond-post-/.test(q.id) && Math.abs(q.e0 - e) < 0.01 && Math.abs(q.n0 - n) < 0.01)) prism('post', e, e + 0.3, n, n + 0.3, -0.05, gp.h0); skirt(true, gp.e0, -1, gp.n0 - OUT, gp.n1 + OUT, gp.h1); skirt(true, gp.e1, 1, gp.n0 - OUT, gp.n1 + OUT, gp.h1); skirt(false, gp.n0, -1, gp.e0, gp.e1, gp.h1); skirt(false, gp.n1, 1, gp.e0, gp.e1, gp.h1); } }
      // (2e) v16 本線の目印（見た目だけ・当たりなし）。次に向かう見せ場が遠くから見えるように。?tv=plainlook で無し。
      if (!TV.has('plainlook')) {
        const ring = (k, ce, cn, r, h0, h1, n = 8) => { for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2; quad(k, V(ce + Math.cos(a0) * r, cn + Math.sin(a0) * r, h0), V(ce + Math.cos(a1) * r, cn + Math.sin(a1) * r, h0), V(ce + Math.cos(a1) * r, cn + Math.sin(a1) * r, h1), V(ce + Math.cos(a0) * r, cn + Math.sin(a0) * r, h1)); } };
        // 12/05（A4）：灯りの下の床に暖かい照り返し（poolAt）。灯りの底から 3.2 m 以内の床だけ。円の縁まで同じ高さの床が続く大きさにする（縁から宙に出ない）。
        //   16 方向それぞれ、床が同じ高さで続く所までの扇（基壇の縁などで切れる）。
        const pool = (e, n, yb) => { const f = topUnder(e, n, yb - 0.05); if (f < -1.9 || yb - f > 3.2) return;
          const rs = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; let r = 0; for (let d = 0.25; d <= 2.0001; d += 0.25) { const g = topUnder(e + Math.cos(a) * d, n + Math.sin(a) * d, f + 0.3); if (Math.abs(g - f) > 0.06) break; r = d; } return r; });
          if (rs.filter(r => r >= 0.75).length >= 6) poolAt.push([e, n, f, rs, Math.max(0.35, 1 - (yb - f) / 4)]); };
        const lamp = (e, n, h, w = 0.36, t = 0.55) => { glowAt.push([e, n, h - t / 2, Math.min(1.4, Math.max(1.0, w * 3))]); if (SURF && !TV.has('nopool')) pool(e, n, h - t); ring('lamp', e, n, w / 2, h - t, h, 8); ring('ridge', e, n, w / 2 + 0.03, h, h + 0.07, 8); ring('ridge', e, n, w / 2 + 0.03, h - t - 0.07, h - t, 8); };
        // 12/05 v7：堂の中（金堂・講堂）。天井に垂木（瓦の材質の下向きの面＝軒裏と同じ模様）、床に板、壁の腰板と朱の柱、須弥壇の上の本尊、吊り灯籠 2 つ。当たりは変えない。
        //   柱は壁ぎわ（0.12 m 内側）で、口（壁の無い所）には立てない。白い箱の部屋に見えた（12/05 撮影）。
        if (TV.has('in8')) for (const fp of MAP.footprint || []) if (fp.room && fp.step === 3) { const [e0, e1, n0, n1] = fp.room, kondo = fp.what === '金堂の中', fl = kondo ? 1.2 : 0, ce = kondo ? 4.6 : 3.4;
          quad('roof', V(e0, n0, ce - 0.015), V(e1, n0, ce - 0.015), V(e1, n1, ce - 0.015), V(e0, n1, ce - 0.015));
          quad('deck', V(e0, n0, fl + 0.012), V(e0, n1, fl + 0.012), V(e1, n1, fl + 0.012), V(e1, n0, fl + 0.012));
          const wallAt = (e, n) => blocked(e, n, fl + 0.5, ce - 0.3);
          for (const [a, b, fixed, ns, dir] of [[e0, e1, n0, false, 1], [e0, e1, n1, false, -1], [n0, n1, e0, true, 1], [n0, n1, e1, true, -1]]) {
            const k = Math.max(1, Math.round((b - a) / 2.4));
            for (let i = 0; i < k; i++) { const t0 = a + (b - a) * i / k, t1 = a + (b - a) * (i + 1) / k, m = (t0 + t1) / 2, out = fixed - dir * 0.2, [we, wn] = ns ? [out, m] : [m, out]; if (!wallAt(we, wn)) continue;
              const P = (t, h) => ns ? V(fixed + dir * 0.03, t, h) : V(t, fixed + dir * 0.03, h); quad('wains', P(t0, fl), P(t1, fl), P(t1, fl + 0.9), P(t0, fl + 0.9)); quad('post', P(t0, ce - 0.55), P(t1, ce - 0.55), P(t1, ce - 0.4), P(t0, ce - 0.4)); }
            for (let i = 0; i <= k; i++) { const t = a + (b - a) * i / k, [pe, pn] = ns ? [fixed + dir * 0.15, t] : [t, fixed + dir * 0.15], out = fixed - dir * 0.2, [we, wn] = ns ? [out, t] : [t, out];
              if (!wallAt(we, wn) || blocked(pe, pn, fl + 0.3, fl + 2)) continue; prism('post', pe - 0.15, pe + 0.15, pn - 0.15, pn + 0.15, fl, ce); } }
          // 本尊：蓮の台・体・頭・肉髻と、背の光（縦の八角の板）。当たりは本尊の箱（金堂）または無し（講堂）。
          const bud = MAP.solids.find(s => s.id === (kondo ? 'kondo-buddha' : 'kodo-buddha')); if (bud && bud.block && bud.block.mesh) bud.block.mesh.visible = false;
          const be = kondo ? 36 : 36, bn = kondo ? 32 : 55.6, bh = kondo ? 2.2 : 1.0, sc = kondo ? 1 : 0.8;
          block1('gold', be - 1.3 * sc, be + 1.3 * sc, bn - 0.85 * sc, bn + 0.85 * sc, bh, bh + 0.3 * sc); block1('gold', be - 0.75 * sc, be + 0.75 * sc, bn - 0.55 * sc, bn + 0.55 * sc, bh + 0.3 * sc, bh + 1.05 * sc);
          block1('gold', be - 0.32 * sc, be + 0.32 * sc, bn - 0.3 * sc, bn + 0.3 * sc, bh + 1.05 * sc, bh + 1.5 * sc); pyramid('gold', be - 0.18 * sc, be + 0.18 * sc, bn - 0.18 * sc, bn + 0.18 * sc, bh + 1.5 * sc, 0.2 * sc);
          { const hn = bn + 0.62 * sc, hc = bh + 1.2 * sc, r = 0.8 * sc; for (let i = 0; i < 8; i++) { const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2; tri('gold', V(be, hn, hc), V(be + Math.cos(a0) * r, hn, hc + Math.sin(a0) * r), V(be + Math.cos(a1) * r, hn, hc + Math.sin(a1) * r)); } }
          for (const de of [-3, 3]) lamp(be + de, bn - (kondo ? 2.2 : 1.6), ce - 0.35, 0.34, 0.5); }
        // ── v9（12/05 夕）：堂の中を寺に見せる。白い漆喰の箱に朱の柱だけだった（本人「お寺感ない」）。当たりは変えない。?tv=in8 で v7 の飾り。
        //   板壁と長押・腰板、格天井（黒い格子に板）、化粧垂木、虹梁、黒漆に金の縁の須弥壇、座った本尊（蓮台・組んだ脚・体・頭・肉髻・舟形の光背）、
        //   脇侍、天蓋と瓔珞、幡、吊り灯籠。人が通る所（須弥壇の上の東西・高窓の前・天井裏の床の上 1.9 m）には何も下げない。
        if (!TV.has('in8')) {
          const IN11 = !TV.has('look10'), UPW = IN11 ? 'inwall' : 'wood', CEIL = IN11 ? 'ceil' : 'wood', GILT = IN11 ? 'gilt' : 'gold', LAC = IN11 ? 'urushi' : 'ridge'; // 12/06 仕上げ：上の壁は生成りの土壁、天井板は明るい板、仏は灯明に照らされた金（?tv=look10 で前）
          const FP = w => (MAP.footprint || []).find(f => f.what === w);
          const H = (k, e0, e1, n0, n1, h) => quad(k, V(e0, n0, h), V(e1, n0, h), V(e1, n1, h), V(e0, n1, h));          // 水平の板
          const WE = (k, e, n0, n1, h0, h1) => quad(k, V(e, n0, h0), V(e, n1, h0), V(e, n1, h1), V(e, n0, h1));          // 東西を向く壁の板（e 一定）
          const WN = (k, n, e0, e1, h0, h1) => quad(k, V(e0, n, h0), V(e1, n, h0), V(e1, n, h1), V(e0, n, h1));          // 南北を向く壁の板（n 一定）
          const cyl = (k, ce, cn, r0, r1, h0, h1, m = 8, sx = 1) => { for (let i = 0; i < m; i++) { const a0 = i / m * Math.PI * 2, a1 = (i + 1) / m * Math.PI * 2, P = (a, r, h) => V(ce + Math.cos(a) * r * sx, cn + Math.sin(a) * r, h);
            quad(k, P(a0, r0, h0), P(a1, r0, h0), P(a1, r1, h1), P(a0, r1, h1)); } if (r1 > 0.001) for (let i = 0; i < m; i++) { const a0 = i / m * Math.PI * 2, a1 = (i + 1) / m * Math.PI * 2; tri(k, V(ce, cn, h1), V(ce + Math.cos(a0) * r1 * sx, cn + Math.sin(a0) * r1, h1), V(ce + Math.cos(a1) * r1 * sx, cn + Math.sin(a1) * r1, h1)); } };
          // 壁：腰板（床から 0.9 m）・板壁・長押（2 本）・柱。wallAt で壁がある所だけ（口・窓には付けない）。
          const walls = (e0, e1, n0, n1, fl, ce, { posts = true, step = 2.3, upper = UPW } = {}) => {
            const wallAt = (e, n) => blocked(e, n, fl + 0.5, Math.min(ce - 0.3, fl + 2.4));
            for (const [a, b, fixed, ns, dir] of [[e0, e1, n0, false, 1], [e0, e1, n1, false, -1], [n0, n1, e0, true, 1], [n0, n1, e1, true, -1]]) {
              const k = Math.max(1, Math.round((b - a) / step)), F = fixed + dir * 0.03, W = (kk, t0, t1, h0, h1) => ns ? WE(kk, F, t0, t1, h0, h1) : WN(kk, F, t0, t1, h0, h1);
              // 壁のある所だけを 0.25 m 刻みで続け書き（2.3 m の区切りごとに判定すると、口の縁にかかる区切りが口の一部をふさいで、そこを体が抜けた）。
              const out = fixed - dir * 0.2, at = t => wallAt(...(ns ? [out, t] : [t, out])), m8 = Math.max(1, Math.round((b - a) / 0.25)), runs = [];
              for (let i = 0; i < m8; i++) { const t0 = a + (b - a) * i / m8, t1 = a + (b - a) * (i + 1) / m8; if (!at((t0 + t1) / 2)) continue; const L = runs[runs.length - 1]; if (L && Math.abs(L[1] - t0) < 1e-6) L[1] = t1; else runs.push([t0, t1]); }
              for (const [t0, t1] of runs) {
                W('wains', t0, t1, fl, fl + 0.9); W(upper, t0, t1, fl + 0.9, ce); W('ridge', t0, t1, fl + 0.88, fl + 0.96);
                const F2 = fixed + dir * 0.06, W2 = (kk, h0, h1) => ns ? WE(kk, F2, t0, t1, h0, h1) : WN(kk, F2, t0, t1, h0, h1); W2('post', ce - 0.42, ce - 0.28); if (ce - fl > 3.2) W2('post', fl + 2.15, fl + 2.3); }
              if (posts) for (let i = 0; i <= k; i++) { const t = a + (b - a) * i / k, [pe, pn] = ns ? [fixed + dir * 0.13, t] : [t, fixed + dir * 0.13], out = fixed - dir * 0.2, [we, wn] = ns ? [out, t] : [t, out];
                if (!wallAt(we, wn) || blocked(pe, pn, fl + 0.3, fl + 2)) continue; prism('vermil', pe - 0.13, pe + 0.13, pn - 0.13, pn + 0.13, fl, ce); } } };
          // 格天井：板に黒い格子（間隔 0.9 m 前後）と、格子の交わりに金の小さな座。hole の四角は抜く。
          const coffer = (e0, e1, n0, n1, h, pitch = 0.9, hole = null) => {
            const holes = !hole ? [] : Array.isArray(hole[0]) ? hole : [hole], inHole = (e, n) => holes.some(q => e > q[0] && e < q[1] && n > q[2] && n < q[3]);
            const ke = Math.max(1, Math.round((e1 - e0) / pitch)), kn = Math.max(1, Math.round((n1 - n0) / pitch)), de = (e1 - e0) / ke, dn = (n1 - n0) / kn;
            for (let i = 0; i < ke; i++) for (let j = 0; j < kn; j++) { const a = e0 + de * i, b = a + de, c = n0 + dn * j, d = c + dn; if (inHole((a + b) / 2, (c + d) / 2)) continue; H(CEIL, a, b, c, d, h); }
            const w = 0.045; for (let i = 0; i <= ke; i++) { const e = e0 + de * i; for (let j = 0; j < kn; j++) { const c = n0 + dn * j, d = c + dn; if (inHole(e + 0.01, (c + d) / 2) && inHole(e - 0.01, (c + d) / 2)) continue; prism('ridge', e - w, e + w, c, d, h - 0.07, h - 0.005); } }
            for (let j = 0; j <= kn; j++) { const n = n0 + dn * j; for (let i = 0; i < ke; i++) { const a = e0 + de * i, b = a + de; if (inHole((a + b) / 2, n + 0.01) && inHole((a + b) / 2, n - 0.01)) continue; prism('ridge', a, b, n - w, n + w, h - 0.07, h - 0.005); } }
            for (let i = 1; i < ke; i++) for (let j = 1; j < kn; j++) { const e = e0 + de * i, n = n0 + dn * j; if (!inHole(e, n)) H('gold', e - 0.07, e + 0.07, n - 0.07, n + 0.07, h - 0.075); } };
          // 化粧垂木：板の天井に、壁から直角の細い濃い線（間隔 0.45 m）。along は線の並ぶ向き（'e' なら東西に並ぶ＝線は南北）。
          const rafters = (e0, e1, n0, n1, h, along) => { H(CEIL, e0, e1, n0, n1, h); const L = along === 'e' ? [e0, e1] : [n0, n1], k = Math.max(1, Math.round((L[1] - L[0]) / 0.45));
            for (let i = 0; i <= k; i++) { const t = L[0] + (L[1] - L[0]) * i / k; if (along === 'e') prism('bark', t - 0.035, t + 0.035, n0, n1, h - 0.08, h - 0.005); else prism('bark', e0, e1, t - 0.035, t + 0.035, h - 0.08, h - 0.005); } };
          // 須弥壇：黒漆の箱に金の縁（上・下）と格狭間（金の縁取りの窓形）。当たりの箱の 0.012 m 外。
          const dais = (e0, e1, n0, n1, h0, h1) => { const o = 0.012; prism(LAC, e0 - o, e1 + o, n0 - o, n1 + o, h0, h1); H(LAC, e0 - o, e1 + o, n0 - o, n1 + o, h1 + 0.004);
            prism('gold', e0 - o - 0.02, e1 + o + 0.02, n0 - o - 0.02, n1 + o + 0.02, h1 - 0.09, h1); prism('gold', e0 - o - 0.03, e1 + o + 0.03, n0 - o - 0.03, n1 + o + 0.03, h0, h0 + 0.12);
            const g = (h1 - h0) - 0.35; if (g > 0.25) for (const [a, b, fixed, ns] of [[e0, e1, n0 - o - 0.025, false], [e0, e1, n1 + o + 0.025, false], [n0, n1, e0 - o - 0.025, true], [n0, n1, e1 + o + 0.025, true]]) {
              const k = Math.max(1, Math.round((b - a) / 1.3)); for (let i = 0; i < k; i++) { const t0 = a + (b - a) * i / k + 0.18, t1 = a + (b - a) * (i + 1) / k - 0.18, y0 = h0 + 0.2, y1 = h1 - 0.17, w = 0.035;
                for (const [p0, p1, q0, q1] of [[t0, t1, y0, y0 + w], [t0, t1, y1 - w, y1], [t0, t0 + w, y0, y1], [t1 - w, t1, y0, y1]]) ns ? WE('gold', fixed, p0, p1, q0, q1) : WN('gold', fixed, p0, p1, q0, q1); } } };
          // 本尊（座像）：蓮台（框・反花・蓮弁）、組んだ脚、体（下が広い）、肩、頭、肉髻、舟形の光背と頭光。南を向く（光背は北＝back m 奥）。
          const seated = (be, bn, bh, sc, back = 0.7) => {
            cyl(GILT, be, bn, 1.05 * sc, 1.05 * sc, bh, bh + 0.16 * sc, 8); cyl(GILT, be, bn, 0.95 * sc, 0.8 * sc, bh + 0.16 * sc, bh + 0.3 * sc, 8);
            for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, a0 = a - 0.27, a1 = a + 0.27, r0 = 0.72 * sc, r1 = 1.12 * sc, y0 = bh + 0.3 * sc, y1 = bh + 0.62 * sc;
              tri(GILT, V(be + Math.cos(a0) * r0, bn + Math.sin(a0) * r0, y0), V(be + Math.cos(a1) * r0, bn + Math.sin(a1) * r0, y0), V(be + Math.cos(a) * r1, bn + Math.sin(a) * r1, y1)); }
            cyl(GILT, be, bn, 0.78 * sc, 0.82 * sc, bh + 0.3 * sc, bh + 0.58 * sc, 12);
            cyl(GILT, be, bn - 0.05 * sc, 0.62 * sc, 0.6 * sc, bh + 0.58 * sc, bh + 0.86 * sc, 10, 1.25);            // 組んだ脚（東西に長い）
            cyl(GILT, be, bn + 0.08 * sc, 0.46 * sc, 0.36 * sc, bh + 0.86 * sc, bh + 1.46 * sc, 8, 1.15);            // 体
            cyl(GILT, be, bn + 0.08 * sc, 0.36 * sc, 0.16 * sc, bh + 1.46 * sc, bh + 1.6 * sc, 8, 1.2);             // 肩
            cyl(GILT, be, bn + 0.06 * sc, 0.1 * sc, 0.1 * sc, bh + 1.58 * sc, bh + 1.66 * sc, 6);                   // 首
            cyl(GILT, be, bn + 0.06 * sc, 0.2 * sc, 0.21 * sc, bh + 1.66 * sc, bh + 1.86 * sc, 8); cyl(GILT, be, bn + 0.06 * sc, 0.21 * sc, 0.12 * sc, bh + 1.86 * sc, bh + 2.0 * sc, 8);
            cyl(GILT, be, bn + 0.06 * sc, 0.11 * sc, 0, bh + 2.0 * sc, bh + 2.16 * sc, 8);                        // 肉髻
            for (const de of [-1, 1]) cyl(GILT, be + de * 0.3 * sc, bn - 0.12 * sc, 0.09 * sc, 0.08 * sc, bh + 0.86 * sc, bh + 1.2 * sc, 6);   // 腕（膝の上で組んだ手へ）
            const hn = bn + back * sc, hc = bh + 1.8 * sc; // 光背：頭光（円）と、体を包む舟形（下が丸く上が尖る）。
            for (let i = 0; i < 12; i++) { const a0 = i / 12 * Math.PI * 2, a1 = (i + 1) / 12 * Math.PI * 2, r = 0.42 * sc; tri(GILT, V(be, hn - 0.02, hc), V(be + Math.cos(a0) * r, hn - 0.02, hc + Math.sin(a0) * r), V(be + Math.cos(a1) * r, hn - 0.02, hc + Math.sin(a1) * r)); }
            const boat = []; for (let i = 0; i <= 16; i++) { const t = i / 16, a = Math.PI * (1 + t); boat.push([Math.cos(a) * 0.95 * sc, bh + 0.75 * sc + Math.sin(a) * 0.3 * sc]); }
            const top = [0, bh + 2.75 * sc], pts = [...boat, [0.82 * sc, bh + 1.6 * sc], [0.5 * sc, bh + 2.3 * sc], top, [-0.5 * sc, bh + 2.3 * sc], [-0.82 * sc, bh + 1.6 * sc]];
            const cy = bh + 1.5 * sc; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; tri(GILT, V(be, hn, cy), V(be + p[0], hn, p[1]), V(be + q[0], hn, q[1])); }
            prism('ridge', be - 0.04, be + 0.04, hn + 0.02, hn + 0.12, bh + 0.3 * sc, bh + 1.4 * sc); };
          // 脇侍（立像）：小さな蓮台・細い体・頭・頭光。
          const standing = (be, bn, bh, sc) => { cyl(GILT, be, bn, 0.38 * sc, 0.32 * sc, bh, bh + 0.2 * sc, 8); cyl(GILT, be, bn, 0.2 * sc, 0.24 * sc, bh + 0.2 * sc, bh + 0.95 * sc, 8);
            cyl(GILT, be, bn, 0.24 * sc, 0.2 * sc, bh + 0.95 * sc, bh + 1.55 * sc, 8); cyl(GILT, be, bn, 0.2 * sc, 0.08 * sc, bh + 1.55 * sc, bh + 1.62 * sc, 8);
            cyl(GILT, be, bn, 0.13 * sc, 0.13 * sc, bh + 1.62 * sc, bh + 1.86 * sc, 8); cyl(GILT, be, bn, 0.13 * sc, 0, bh + 1.86 * sc, bh + 2.02 * sc, 8);
            for (let i = 0; i < 10; i++) { const a0 = i / 10 * Math.PI * 2, a1 = (i + 1) / 10 * Math.PI * 2, r = 0.3 * sc, hn = bn + 0.22 * sc, hc = bh + 1.76 * sc; tri(GILT, V(be, hn, hc), V(be + Math.cos(a0) * r, hn, hc + Math.sin(a0) * r), V(be + Math.cos(a1) * r, hn, hc + Math.sin(a1) * r)); } };
          // 天蓋：四角い枠と布、四辺から下がる瓔珞（金の細い帯）。天井から吊る鎖。
          const canopy = (ce, cn, w, h, ceil) => { const a = w / 2; H('cloth', ce - a, ce + a, cn - a, cn + a, h); prism('gold', ce - a, ce + a, cn - a, cn + a, h - 0.12, h + 0.04);
            for (const [de, dn] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) prism('ridge', ce + de * a * 0.8 - 0.02, ce + de * a * 0.8 + 0.02, cn + dn * a * 0.8 - 0.02, cn + dn * a * 0.8 + 0.02, h + 0.04, ceil);
            const k = Math.round(w / 0.3); for (let i = 0; i <= k; i++) { const t = -a + w * i / k, L = 0.35 + 0.25 * (i % 2); for (const [e, n] of [[ce + t, cn - a], [ce + t, cn + a], [ce - a, cn + t], [ce + a, cn + t]]) prism('gold', e - 0.02, e + 0.02, n - 0.02, n + 0.02, h - 0.12 - L, h - 0.12); } };
          // 幡：天井近くから下がる細長い布（朱）と金の頭。
          const banner = (e, n, top, len, alongE = true) => { const w = 0.22; if (alongE) { WN('cloth', n, e - w, e + w, top - len, top); prism('gold', e - w - 0.03, e + w + 0.03, n - 0.03, n + 0.03, top - 0.12, top); }
            else { WE('cloth', e, n - w, n + w, top - len, top); prism('gold', e - 0.03, e + 0.03, n - w - 0.03, n + w + 0.03, top - 0.12, top); } };
          // 石敷き：灰の板に目地（0.9 m 角、45°ではなく通し目地）。
          const tiles = (e0, e1, n0, n1, h, pitch = 0.9) => { H('stone', e0, e1, n0, n1, h); const ke = Math.round((e1 - e0) / pitch), kn = Math.round((n1 - n0) / pitch);
            for (let i = 1; i < ke; i++) { const e = e0 + (e1 - e0) * i / ke; H('pathline', e - 0.02, e + 0.02, n0, n1, h + 0.003); } for (let j = 1; j < kn; j++) { const n = n0 + (n1 - n0) * j / kn; H('pathline', e0, e1, n - 0.02, n + 0.02, h + 0.003); } };

          // 口・窓・抜け道の中（壁を抜いた所）：白い漆喰の切り口が見えていた。両側を腰板と板、天井を板に。axis 'N' は南北に抜ける（壁は東西の面）。
          const tunnel = (e0, e1, n0, n1, h0, h1, axis) => { const o = 0.012;
            if (axis === 'N') for (const [e, d] of [[e0, 1], [e1, -1]]) { WE('wains', e + d * o, n0, n1, h0, h0 + 0.9); WE('wood', e + d * o, n0, n1, h0 + 0.9, h1); WE('ridge', e + d * o * 2, n0, n1, h0 + 0.88, h0 + 0.95); }
            else for (const [n, d] of [[n0, 1], [n1, -1]]) { WN('wains', n + d * o, e0, e1, h0, h0 + 0.9); WN('wood', n + d * o, e0, e1, h0 + 0.9, h1); WN('ridge', n + d * o * 2, e0, e1, h0 + 0.88, h0 + 0.95); }
            H('wood', e0, e1, n0, n1, h1 - o); };
          // 口の目印：口の上に紫の幕（白い一文字の帯）。外から「入れる所」に見せる（幕は鴨居から 0.45 m だけ。頭より上）。
          const maku = (e0, e1, n0, n1, top, axis, out) => { const L = axis === 'N' ? [e0, e1] : [n0, n1], F = out, y0 = top - 0.45;
            for (const [k, a, b] of [['maku', y0, top], ['sand', top - 0.3, top - 0.24]]) axis === 'N' ? WN(k, F, L[0], L[1], a, b) : WE(k, F, L[0], L[1], a, b);
            const m = Math.round((L[1] - L[0]) / 0.75); for (let i = 1; i < m; i++) { const t = L[0] + (L[1] - L[0]) * i / m; axis === 'N' ? WN('ridge', F + (F > 0 ? 0 : 0), t - 0.015, t + 0.015, y0, top) : WE('ridge', F, t - 0.015, t + 0.015, y0, top); } };
          if (FP('金堂の中') && !TV.has('in8')) { maku(34.5, 37.5, 0, 0, 3.9, 'N', 24.97); maku(31.5, 34.5, 0, 0, 3.9, 'N', 39.03); maku(0, 0, 28, 30.8, 3.9, 'E', 46.03); if (CORNER) for (const [e, a, b] of [[25.97, 28, 30.8], [25.97, 33.2, 36], [46.03, 33.2, 36]]) maku(0, 0, a, b, 3.9, 'E', e); }
          if (FP('講堂の中') && !TV.has('in8')) { maku(34.5, 37.5, 0, 0, 3.4, 'N', 44.97); maku(0, 0, 53.6, CORNER ? 56.5 : 56.4, 3.0, 'E', 23.97); if (CORNER) maku(0, 0, 48.5, 51, 3.0, 'E', 23.97); maku(0, 0, CORNER ? 48.5 : 51.5, CORNER ? 56.5 : 54.5, 3.0, 'E', 48.03); }
          // 角：広げた口の上に、朱の鴨居と、その上の束（白い壁だけの大きな面が残ると、建物に見えない）。体の届かない高さだけ＝当たりは無い
          if (CORNER && !TV.has('in8')) { const kamoi = (axis, F, d, a, b, y, top, step = 2.4) => { const P = (t0, t1, h0, h1, o) => axis === 'N' ? prism('post', t0, t1, Math.min(F, F + d * o), Math.max(F, F + d * o), h0, h1) : prism('post', Math.min(F, F + d * o), Math.max(F, F + d * o), t0, t1, h0, h1);
              P(a - 0.1, b + 0.1, y, y + 0.22, 0.09); if (top - y > 0.9) { P(a - 0.1, b + 0.1, top - 0.75, top - 0.6, 0.07); const k = Math.max(1, Math.round((b - a) / step)); for (let i = 0; i <= k; i++) { const t = a + (b - a) * i / k; P(t - 0.13, t + 0.13, y + 0.22, top - 0.05, 0.12); } } };
            kamoi('E', 48, 1, 48.9, 56.5, 3.02, 5.9); kamoi('E', 24, -1, 48.5, 51, 3.02, 5.9); kamoi('N', 35, 1, 63.5, 68.5, 3.02, 3.4); kamoi('N', 29, -1, 63.5, 68.5, 3.02, 3.4); kamoi('E', 63, -1, 32.2, 34.5, 3.02, 3.4);
            for (const [e, d] of [[26, -1], [46, 1]]) for (const [a, b] of [[28, 30.8], [33.2, 36]]) kamoi('E', e, d, a, b, 3.92, 4.1); }
          if (FP('五重塔の中')) for (const n of [35.03, 28.97]) maku(CORNER ? 63.5 : 65, CORNER ? 68.5 : 67, 0, 0, 3.0, 'N', n); if (CORNER) maku(0, 0, 32.2, 34.5, 3.0, 'E', 62.97);
          if (FP('金堂の中')) { tunnel(34.5, 37.5, 25, 28, 1.2, 3.9, 'N'); tunnel(31.5, 34.5, 36, 39, 1.2, 3.9, 'N'); tunnel(43, 46, 28, 30.8, 1.2, 3.9, 'E'); if (CORNER) for (const q of [[26, 29, 28, 30.8], [26, 29, 33.2, 36], [43, 46, 33.2, 36]]) tunnel(...q, 1.2, 3.9, 'E'); }
          if (FP('金堂の吹き抜けと高窓')) { tunnel(29, 30.5, 30.8, 33.2, R, 6.9, 'E'); tunnel(41.5, 43, 30.8, 33.2, R, 6.9, 'E'); }
          if (FP('講堂の中')) { tunnel(34.5, 37.5, 45, 48.5, 0, 3.4, 'N'); for (const q of CORNER ? [[24, 25.5, 53.6, 56.5], [24, 25.5, 48.5, 51], [46.5, 48, 48.5, 56.5]] : [[24, 25.5, 53.6, 56.4], [46.5, 48, 51.5, 54.5]]) tunnel(...q, 0, 3.0, 'E'); }
          if (FP('講堂の天井裏')) for (const a of [27.4, 41.4]) tunnel(a, a + 3.2, 47, 48.5, 3.6, 5.79, 'N');
          if (FP('五重塔の初層の中')) { tunnel(65, 67, 29, 30, 0.25, 3.0, 'N'); tunnel(65, 67, 34, 35, 0.25, 3.0, 'N'); tunnel(...FP('五重塔の初層の中').window, 'E'); }

          // 厨子：当たりの箱をそのまま見た目に（箱の面は隠し、板・柱・前の格子・屋根を描く）。前は金の格子越しに中の本尊が見える。
          const zushi = (id, sc, back) => { const z = MAP.solids.find(q => q.id === id); if (!z) return; if (z.block && z.block.mesh) z.block.mesh.visible = false;
            const { e0, e1, n0, n1, h0, h1 } = z, o = 0.012, cE = (e0 + e1) / 2;
            WN(LAC, n1 + o, e0, e1, h0, h1); WE(LAC, e0 - o, n0, n1, h0, h1); WE(LAC, e1 + o, n0, n1, h0, h1);           // 外：黒漆の背と脇
            if (L15) { // 12/14 その 3（6）：金の背に金の像で、格子越しに像が見えなかった。背は黒漆にして、像の後ろだけ金の光背（舟形）。
              WN(LAC, n1 - o, e0, e1, h0, h1); const hw = Math.min((e1 - e0) / 2 - 0.3, 1.05 * sc), hb = h0 + 0.2 * sc, ht = Math.min(h1 - 0.2, h0 + 2.75 * sc), k = 10, yn = n1 - o * 3;
              for (let i = 0; i < k; i++) { const t0 = i / k, t1 = (i + 1) / k, w = t => hw * Math.sqrt(Math.max(0, 1 - Math.pow(t * 1.02 - 0.32, 2) / 0.5)) * (t > 0.32 ? 1 - 0.55 * Math.pow((t - 0.32) / 0.68, 2.2) : 1);
                quad(GILT, V(cE - w(t0), yn, hb + (ht - hb) * t0), V(cE + w(t0), yn, hb + (ht - hb) * t0), V(cE + w(t1), yn, hb + (ht - hb) * t1), V(cE - w(t1), yn, hb + (ht - hb) * t1)); } }
            else WN(GILT, n1 - o, e0, e1, h0, h1);                                                                               // 中：金の背（光背が浮いて見える）
            for (const [a, b] of [[e0, e0 + 0.14], [e1 - 0.14, e1]]) for (const [c, d] of [[n0, n0 + 0.14], [n1 - 0.14, n1]]) prism(LAC, a, b, c, d, h0, h1);   // 4 本の柱
            for (const [ee, dir] of [[e0 - o * 2, -1], [e1 + o * 2, 1]]) { for (const t of [n0 + 0.35, (n0 + n1) / 2, n1 - 0.35]) WE('gold', ee, t - 0.02, t + 0.02, h0 + 0.3, h1 - 0.25); WE('gold', ee, n0 + 0.14, n1 - 0.14, h1 - 0.3, h1 - 0.24); WE('gold', ee, n0 + 0.14, n1 - 0.14, h0 + 0.24, h0 + 0.3); }
            const k = Math.round((e1 - e0) / 0.22); for (let i = 1; i < k; i++) { const e = e0 + (e1 - e0) * i / k; WN('gold', n0 - o, e - 0.018, e + 0.018, h0 + 0.12, h1 - 0.1); }   // 前の格子（縦）
            for (let y = h0 + 0.12; y < h1 - 0.05; y += 0.44) WN('gold', n0 - o, e0, e1, y, y + 0.035); WN(LAC, n0 - o * 2, e0, e1, h1 - 0.12, h1); WN(LAC, n0 - o * 2, e0, e1, h0, h0 + 0.12);
            H('roof', e0, e1, n0, n1, h1 + 0.006); prism(LAC, e0 - 0.06, e1 + 0.06, n0 - 0.06, n1 + 0.06, h1 - 0.1, h1 + 0.004);   // 屋根（上は乗れる平ら）と縁
            seated(cE, (n0 + n1) / 2 + 0.05, h0, sc, back); };
          // (1) 金堂：外陣（床 1.2・天井 4.6）と吹き抜け（天井 6.9）。
          const KI = FP('金堂の中'), KV = FP('金堂の吹き抜けと高窓');
          if (KI) { const [e0, e1, n0, n1] = KI.room, fl = 1.2, ce = 4.6;
            tiles(e0, e1, n0, n1, fl + 0.012);
            walls(e0, e1, n0, n1, fl, ce);
            for (const bud of MAP.solids.filter(s => /^kondo-(buddha|waki-)/.test(s.id))) if (bud.block && bud.block.mesh) bud.block.mesh.visible = false;
            const dz = MAP.solids.find(s => s.id === 'kondo-dais'); if (dz) dais(dz.e0, dz.e1, dz.n0, dz.n1, dz.h0, dz.h1);
            const wk = MAP.solids.find(s => s.id === 'kondo-wakidan'); if (wk) dais(wk.e0, wk.e1, wk.n0, wk.n1, wk.h0, wk.h1);
            if (KV) { const [a0, a1, b0, b1] = KV.room, top = 6.9;
              // 外陣の天井（吹き抜けのまわり 1.5 m の帯）は化粧垂木。高窓の敷居の下は飾らない（敷居の箱が見える）。
              if (IN11) { coffer(e0, a0, n0, n1, ce - 0.015, 0.75); coffer(a1, e1, n0, n1, ce - 0.015, 0.75); coffer(a0, a1, n0, b0, ce - 0.015, 0.75); coffer(a0, a1, b1, n1, ce - 0.015, 0.75); } // 12/06：外陣の天井も格天井（垂木の濃い縞が天井一面の縞に見えた）
              else { rafters(e0, a0, n0, n1, ce - 0.015, 'n'); rafters(a1, e1, n0, n1, ce - 0.015, 'n'); rafters(a0, a1, n0, b0, ce - 0.015, 'e'); rafters(a0, a1, b1, n1, ce - 0.015, 'e'); }
              coffer(a0, a1, b0, b1, top - 0.015, 0.92);
              // 吹き抜けの四方の壁（4.6〜6.9）：板壁に柱と長押。高窓の所は抜く。
              for (const [fixed, ns, dir, l0, l1] of [[a0, true, 1, b0, b1], [a1, true, -1, b0, b1], [b0, false, 1, a0, a1], [b1, false, -1, a0, a1]]) {
                const F = fixed + dir * 0.03, segs = ns ? [[l0, 30.8], [33.2, l1]] : [[l0, l1]];
                for (const [s0, s1] of segs) { if (s1 - s0 < 0.05) continue; const W = (k, h0, h1, f = F) => ns ? WE(k, f, s0, s1, h0, h1) : WN(k, f, s0, s1, h0, h1); W(UPW, ce, top); W('post', ce + 0.05, ce + 0.3, fixed + dir * 0.06); W('post', top - 0.45, top - 0.3, fixed + dir * 0.06);
                  const k = Math.max(1, Math.round((s1 - s0) / 2.75)); for (let i = 0; i <= k; i++) { const t = s0 + (s1 - s0) * i / k, [pe, pn] = ns ? [fixed + dir * 0.1, t] : [t, fixed + dir * 0.1]; prism('vermil', pe - 0.1, pe + 0.1, pn - 0.1, pn + 0.1, ce, top); } }
                if (ns) { WE('ridge', F, 30.8, 33.2, top - 0.3, top); for (const t of [30.8, 33.2]) prism('vermil', fixed + dir * 0.02 - 0.12, fixed + dir * 0.02 + 0.12, t - 0.12, t + 0.12, ce, top); } }
              // 虹梁：吹き抜けの縁（4.6 m）の下に朱の太い梁。南北の縁は通し、東西の縁は高窓の前を抜く。
              prism('vermil', a0, a1, b0 - 0.18, b0 + 0.18, ce - 0.32, ce + 0.06); prism('vermil', a0, a1, b1 - 0.18, b1 + 0.18, ce - 0.32, ce + 0.06);
              for (const fixed of [a0, a1]) for (const [s0, s1] of [[b0, 30.6], [33.4, b1]]) prism('vermil', fixed - 0.18, fixed + 0.18, s0, s1, ce - 0.32, ce + 0.06);
              // 高窓：外の枠（朱の柱と、上の黒い框）。格子は付けない（抜けられるのが見える）。
              for (const [w0, w1, out] of [[29, 30.5, 29], [41.5, 43, 43]]) { const oe = out === 29 ? -1 : 1; for (const t of [30.8 - 0.12, 33.2 + 0.12]) prism('vermil', out + oe * 0.12 - 0.12, out + oe * 0.12 + 0.12, t - 0.12, t + 0.12, R + 0.45, 6.9); prism('ridge', out + oe * 0.12 - 0.12, out + oe * 0.12 + 0.12, 30.56, 33.44, 6.75, 6.95); } // 枠は口の外側（中に出ると窓を通る体が柱を抜けた）
              // 天蓋・幡・灯籠
              if (TV.has('zushi0')) canopy(36, 32.1, 2.6, 6.0, top);
              for (const [e, n] of [[31.2, b0 + 0.2], [40.8, b0 + 0.2], [31.2, b1 - 0.2], [40.8, b1 - 0.2]]) banner(e, n, top - 0.25, 1.3, true);
              for (const [e, n] of root.SKY_HALL && root.SKY_HALL.on ? [[38.8, 30.2]] /* 西の 1 つは、つかまって揺れる灯籠（temple-hall.js） */ : [[33.2, 30.2], [38.8, 30.2]]) lamp(e, n, 6.3, 0.34, 0.5); }
            // 本尊（須弥壇のまんなか。東西の端 2 m は空ける：高窓へ跳ぶ踏み切り）
            if (TV.has('zushi0')) seated(36, 32.0, 2.2, 1.0, 0.75); else zushi('kondo-zushi', 0.88, 0.55);
            // 灯明（本尊の前の両脇）
            if (TV.has('zushi0')) for (const de of [-1.22, 1.22]) { cyl('gold', 36 + de, 31.02, 0.1, 0.06, 2.2, 2.85, 6); cyl('lamp', 36 + de, 31.02, 0.07, 0.05, 2.85, 2.95, 6); } // 灯明は本尊の当たりの中（須弥壇の前を走る人が抜けない）
            for (const [e, n] of [[31, 29], [41, 29], [31, 35], [41, 35]]) lamp(e, n, ce - 0.3, 0.32, 0.46); }

          // (2) 講堂：板の間（床 0・天井 3.4）、須弥壇と来迎壁、天井板の外れた穴。天井裏（床 3.6・天井 6.0）は小屋組の梁と板。
          const DI = FP('講堂の中'), DA = FP('講堂の天井裏');
          if (DI) { const [e0, e1, n0, n1] = DI.room, fl = 0, ce = 3.4;
            H('deck', e0, e1, n0, n1, fl + 0.012); { const k = Math.round((e1 - e0) / 0.3); for (let i = 1; i < k; i++) { const e = e0 + (e1 - e0) * i / k; H('wains', e - 0.008, e + 0.008, n0, n1, fl + 0.014); } }
            walls(e0, e1, n0, n1, fl, ce);
            const hole = DA ? DA.hatch : null; coffer(e0, e1, n0, n1, ce - 0.015, 0.95, DA ? [DA.hatch, ...(kodoVent ? ventGaps : []), ...(DA.gaps || []).map(([g0, g1]) => [g0, g1, DA.attic[2], DA.gapN || DA.hatch[2]])] : null);
            for (const [g0, g1] of (DA && DA.gaps) || []) for (const [a, b, d] of [[g0, g0 + 0.6, 1], [g1 - 0.7, g1, -1]]) for (const n of [49.6, 52.4]) quad('wood', V(a, n, ce - 0.02), V(a, n + 0.9, ce - 0.02), V(a + d * 0.15 + (d > 0 ? 0 : 0), n + 0.85, ce - 0.32), V(b, n + 0.05, ce - 0.3)); // 抜けた所の縁に割れた天井板（頭の上 3.1 m で止める）
            for (const bud of MAP.solids.filter(q => q.id === 'kodo-zushi')) zushi('kodo-zushi', 0.6, 0.3);
            const bud = MAP.solids.find(s => s.id === 'kodo-buddha'); if (bud && bud.block && bud.block.mesh) bud.block.mesh.visible = false;
            const dz = MAP.solids.find(s => s.id === 'kodo-dais'); if (dz) dais(dz.e0, dz.e1, dz.n0, dz.n1, dz.h0, dz.h1);
            if (DA && DA.raigo) { const [r0, r1, rn0] = DA.raigo, top = DA.attic[4];
              // 来迎壁：朱の框に板、上に金の帯。正面に本尊の光背が掛かる。
              WN(TV.has('polish11') ? 'wood' : LAC, rn0 - 0.012, r0, r1, 1.0, top); prism('vermil', r0, r1, rn0 - 0.08, rn0, top - 0.16, top); for (const t of [r0, r1]) prism('vermil', t - 0.1, t + 0.1, rn0 - 0.1, rn0 + 0.02, 1.0, top);
              if (!TV.has('polish11')) { const cE = (r0 + r1) / 2, cy = 2.55, R2 = Math.min(1.25, (r1 - r0) / 2 - 0.35); // 12/06：来迎壁に金の大きな光の輪（本尊の後ろ・天井の穴から見上げると見える）。壁の面から 2 cm（登る手は壁の面に掛かる）
                for (let i = 0; i < 24; i++) { const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2; for (const [ri, ro] of [[R2 - 0.09, R2], [R2 * 0.55 - 0.06, R2 * 0.55]]) quad(GILT, V(cE + Math.cos(a0) * ri, rn0 - 0.025, cy + Math.sin(a0) * ri), V(cE + Math.cos(a1) * ri, rn0 - 0.025, cy + Math.sin(a1) * ri), V(cE + Math.cos(a1) * ro, rn0 - 0.025, cy + Math.sin(a1) * ro), V(cE + Math.cos(a0) * ro, rn0 - 0.025, cy + Math.sin(a0) * ro));
                  if (i % 2 === 0) { const a = (a0 + a1) / 2; quad(GILT, V(cE + Math.cos(a) * R2 * 0.6 - 0.02, rn0 - 0.024, cy + Math.sin(a) * R2 * 0.6), V(cE + Math.cos(a) * R2 * 0.6 + 0.02, rn0 - 0.024, cy + Math.sin(a) * R2 * 0.6), V(cE + Math.cos(a) * (R2 - 0.1) + 0.02, rn0 - 0.024, cy + Math.sin(a) * (R2 - 0.1)), V(cE + Math.cos(a) * (R2 - 0.1) - 0.02, rn0 - 0.024, cy + Math.sin(a) * (R2 - 0.1))); } } }
              WN('gold', rn0 - 0.02, r0 + 0.2, r1 - 0.2, top - 0.3, top - 0.24);
              // 穴の縁：割れた天井板 2 枚（斜めに垂れる）。登る所（来迎壁の前）には掛からない南の縁だけ。
              const [h0, h1, hn0] = hole; for (const [a, b] of [[h0 + 0.3, h0 + 1.0], [h1 - 1.1, h1 - 0.5]]) quad('wood', V(a, hn0, ce - 0.02), V(b, hn0, ce - 0.02), V(b - 0.05, hn0 + 0.2, ce - 0.25), V(a + 0.05, hn0 + 0.2, ce - 0.25)); // 須弥壇に立つ人の頭（2.75 m）より上で止める
              if (!MAP.solids.some(q => q.id === 'kodo-zushi')) seated(36, 55.3, 1.0, 0.72, 0.45); }
            for (const [e, n] of [[30, 52.4], [42, 52.4]]) lamp(e, n, ce - 0.3, 0.32, 0.46);
            if (!TV.has('polish11')) for (const [n, out] of [[n0 + 0.05, n0 - 0.2], [n1 - 0.05, n1 + 0.2]]) for (let e = e0 + 2.2; e < e1 - 1.5; e += 3.6) { // 12/06：南北の壁に幡（朱の布・金の頭。壁ぎわ 5 cm・床から 2.3 m より上＝走る頭に掛からない）
              if (!blocked(e, out, fl + 0.5, ce - 0.3) || [-0.3, 0.3].some(d => !blocked(e + d, out, fl + 0.5, ce - 0.3))) continue; banner(e, n, ce - 0.06, Math.min(1.0, ce - 0.06 - (fl + 2.3)), true); } }
          if (DA) { const [e0, e1, n0, n1, fl, ce] = DA.attic;
            // 床（荒い板）・天井（垂木）・梁（南北に渡す 3 m おき、床から 1.9 m より上）・壁（板）。
            // 床：穴（来迎壁の前）は抜く（床の板が穴の上まで続いていて、板の上で落ちた）。来迎壁の上も床と同じ板。
            const [hx0, hx1, hy0, hy1] = DA.hatch, floorRects = [[e0, e1, n0, hy0], [e0, hx0, hy0, n1], [hx1, e1, hy0, n1], [hx0, hx1, hy1, n1]];
            for (const L of MAP.solids.filter(q => /^kodo-attic/.test(q.id))) { const [a, b, c, d] = [L.e0, L.e1, L.n0, L.n1]; H('bark', a, b, c, d, fl + 0.012); const k = Math.max(1, Math.round((b - a) / 0.4)); for (let i = 1; i < k; i++) { const e = a + (b - a) * i / k; H('wains', e - 0.01, e + 0.01, c, d, fl + 0.014); } }
            // 12/13：鉄棒の上は天井を上げた（KODO_ROOM。当たりと同じ 7.1／6.75 m）。上げた所は垂木の天井を高く張り、縁に板の壁、梁は渡さない（振る体が梁を抜けない）。
            const RM = KODO_ROOM && kodoVent ? [26.0, 46.3, 53.35, 54.8, 55.7] : null;
            if (RM) {
              const [a0, a1, b0, bm, b1] = RM, T1 = 7.1, T2 = 6.75;
              rafters(e0, e1, n0, b0, ce - 0.015, 'e'); rafters(e0, e1, b1, n1, ce - 0.015, 'e'); rafters(e0, a0, b0, b1, ce - 0.015, 'e'); rafters(a1, e1, b0, b1, ce - 0.015, 'e');
              rafters(a0, a1, b0, bm, T1 - 0.015, 'e'); rafters(a0, a1, bm, b1, T2 - 0.015, 'e');
              // 縁の板は両面（中から見ても外の天井裏から見ても抜けない）
              for (const [x, y] of [[a0, a1], [a1, a0]]) { WN('bark', b0, x, y, ce - 0.02, T1); WN('bark', bm, x, y, T2 - 0.02, T1); WN('bark', b1, x, y, ce - 0.02, T2); }
              for (const a of [a0, a1]) for (const [p, q, r] of [[b0, bm, b1], [bm, b0, b1]]) { WE('bark', a, p, q, ce - 0.02, T1); WE('bark', a, q === b0 ? b1 : bm, q === b0 ? bm : b1, ce - 0.02, T2); }
              for (let e = e0 + 1.5; e < e1 - 0.5; e += 3) for (const [c, d] of [[n0, b0], [b1, n1]]) prism('bark', e - 0.14, e + 0.14, c, d, ce - 0.2, ce - 0.01);
            } else {
            rafters(e0, e1, n0, n1, ce - 0.015, 'e');
            for (let e = e0 + 1.5; e < e1 - 0.5; e += 3) prism('bark', e - 0.14, e + 0.14, n0, n1, ce - 0.2, ce - 0.01); // 梁は天井に付ける（跳ぶと頭が梁を抜けた）
            }
            prism('bark', e0, e1, (n0 + n1) / 2 - 0.15, (n0 + n1) / 2 + 0.15, ce - 0.2, ce - 0.01);
            for (const [fixed, ns, dir, l0, l1] of [[e0, true, 1, n0, n1], [e1, true, -1, n0, n1], [n1, false, -1, e0, e1]]) { const F = fixed + dir * 0.03; if (kodoVent && ns && fixed === e0) {
                WE('bark', F, l0, 54.32, fl, ce); WE('bark', F, 55.68, l1, fl, ce);
                WE('bark', F, 54.32, 55.68, 4.33, ce);
                // Line the cut through the plaster with timber. The battens frame the daylight at the far end.
                for (const [a, b, c, d] of [[24.12, 25.5, 54.32, 55.68], [24.12, 25.48, 55.68, 58]]) {
                  H('wood', a, b, c, d, 3.49); H('bark', a, b, c, d, 4.32);
                }
                WE('wains', 24.13, 54.32, 58, 3.49, 4.32);
                WE('bark', 25.47, 55.68, 58, 3.49, 4.32);
                WN('bark', 54.33, 24.13, 25.5, 3.49, 4.32);
                for (const n of [55.8, 56.7, 57.6]) prism('wood', 24.15, 25.45, n, n + .06, 4.28, 4.32);
                // The worn sill and the rubbed edge of the broken floor line up with the grip.
                for (const h of [4.35, 4.48, 4.61]) prism('wains', F, F + .1, 54.25, 55.75, h, h + .055);
                prism('wood', F, F + .12, 54.28, 55.72, 3.39, 3.48);
                prism('wood', F, F + .12, 54.28, 55.72, 4.33, 4.40);
                for (const n of [54.26, 55.68]) prism('wood', F, F + .10, n, n + .06, 3.48, 4.33);
                H('wood', swingGap[1], swingGap[1] + .16, gripN - .43, gripN + .48, fl + .017);
                for (const n of [gripN - .71, gripN + .71]) prism('bark', gripE - .06, gripE + .06, n - .055, n + .055, 4.63, ce);
                for (const [n0, n1] of [[-.76, -.48], [-.22, .22], [.48, .76]]) {
                  prism('wood', gripE - .072, gripE + .072, gripN + n0, gripN + n1, 4.568, 4.712);
                }
                continue;
              }
              ns ? WE('bark', F, l0, l1, fl, ce) : WN('bark', F, l0, l1, fl, ce); }
            for (const [a, b] of [[e0, 27.4], [30.6, 41.4], [44.6, e1]]) WN('bark', n0 + 0.03, a, b, fl, ce); // 南の壁（切り欠きへの口 2 つを除く）
             }

          // (3) 五重塔の初層の中：石敷き、四隅の朱の柱、板壁、心柱の礎石と金の帯、層ごとの棚の仏（北の壁。西ははしご）。
          const PI = FP('五重塔の初層の中');
          if (PI) { const [e0, e1, n0, n1] = PI.room, fl = PI.floor, top = PI.ceil;
            tiles(e0, e1, n0, n1, fl + 0.012, 1.0);
            walls(e0, e1, n0, n1, fl, 4.4, { posts: false, step: 2 });
            for (const [e, n] of [[e0 + 0.13, n0 + 0.13], [e1 - 0.13, n0 + 0.13], [e1 - 0.13, n1 - 0.13], [e0 + 0.13, n1 - 0.13]]) prism('vermil', e - 0.13, e + 0.13, n - 0.13, n + 0.13, fl, top);
            // 上の板壁：三層の窓（踊り場の高さ）の所は抜く（板が窓をふさいで、中からは壁に見えたまま抜けられた）。
            const wins = [PI.window, ...(PI.extra || [])], PT9 = PI.window[4], PT9b = PI.window[5];
            for (const [fixed, ns, dir, l0, l1] of [[e1, true, -1, n0, n1], [n0, false, 1, e0, e1], [n1, false, -1, e0, e1], [e0, true, 1, n0, n1]]) { const F = fixed + dir * 0.03, W = (a, b, h0, h1) => ns ? WE('wood', F, a, b, h0, h1) : WN('wood', F, a, b, h0, h1);
              W(l0, l1, 4.4, PT9); if (top > PT9b + 0.01) W(l0, l1, PT9b, top);
              const gaps = wins.filter(w => ns ? (Math.abs(w[0] - fixed) < 1.01 || Math.abs(w[1] - fixed) < 1.01) && w[1] - w[0] < 1.5 : (Math.abs(w[2] - fixed) < 1.01 || Math.abs(w[3] - fixed) < 1.01) && w[3] - w[2] < 1.5).map(w => ns ? [w[2], w[3]] : [w[0], w[1]]).sort((p, q) => p[0] - q[0]);
              let t = l0; for (const [g0, g1] of gaps) { if (g0 > t) W(t, g0, PT9, PT9b); t = Math.max(t, g1); } if (t < l1) W(t, l1, PT9, PT9b); }
            cyl('stone', 66, 32, 0.62, 0.55, fl, fl + 0.22, 8); for (const h of [2.6, 5.6, 8.6, 11.6]) prism('gold', 65.58, 66.42, 31.58, 32.42, h, h + 0.1);
            for (const h of [4.4, 7.4, 10.4]) { // 層の高さ：組物の梁（西の壁は除く）と、棚に座る仏
              prism('vermil', e1 - 0.3, e1, n0, n1, h - 0.25, h); prism('vermil', e0, e1, n0, n0 + 0.3, h - 0.25, h); prism('vermil', e0, e1, n1 - 0.3, n1, h - 0.25, h);
              if (h < 10) { H('wood', 65.2, 66.8, n1 - 0.55, n1, h + 0.01); seated(66, n1 - 0.36, h + 0.01, 0.3, 0.22); } }
            for (const L of MAP.solids.filter(q => q.id.split('#')[0] === 'pagoda-landing')) { H('deck', L.e0, L.e1, L.n0, L.n1, L.h1 + 0.012); H('wood', L.e0, L.e1, L.n0, L.n1, L.h0 - 0.012); }
            for (const c of (MAP.footprint.find(f => f.what === '五重塔の初層の中').extra || [])) tunnel(...c);
            for (const [e, n] of [[67.4, 30.6], [67.4, 33.4]]) lamp(e, n, 3.2, 0.3, 0.42); }
          // (3') v10 五重塔の中（5 × 5 m・跳んで登る）：石敷き、四隅の朱の柱、腰板と板壁（口・窓は抜く）、心柱の礎石と金の帯、踊り場と台（上は板・下は濃い板・縁は朱）、西の壁の棚の仏。
          const PV = FP('五重塔の中');
          if (PV) { const [e0, e1, n0, n1] = PV.room, fl = PV.floor, top = PV.ceil, wins = PV.windows;
            tiles(e0, e1, n0, n1, fl + 0.012, 1.0);
            walls(e0, e1, n0, n1, fl, 3.6, { posts: false, step: 2 });
            for (const [e, n] of [[e0 + 0.12, n0 + 0.12], [e1 - 0.12, n0 + 0.12], [e1 - 0.12, n1 - 0.12], [e0 + 0.12, n1 - 0.12]]) prism('vermil', e - 0.12, e + 0.12, n - 0.12, n + 0.12, fl, top);
            for (const [fixed, ns, dir, l0, l1] of [[e1, true, -1, n0, n1], [n0, false, 1, e0, e1], [n1, false, -1, e0, e1], [e0, true, 1, n0, n1]]) {
              const PW = TV.has('polish11') ? 'wood' : UPW; // 12/06：上の壁も土壁（木目の縦縞が吹き抜けを見上げると乱れて見えた）
              const F = fixed + dir * 0.03, W = (a, b, h0, h1) => { if (b - a > 0.02 && h1 - h0 > 0.02) ns ? WE(PW, F, a, b, h0, h1) : WN(PW, F, a, b, h0, h1); };
              const mine = wins.filter(w => ns ? Math.min(Math.abs(w[0] - fixed), Math.abs(w[1] - fixed)) < 0.6 && w[1] - w[0] < 1.0 : Math.min(Math.abs(w[2] - fixed), Math.abs(w[3] - fixed)) < 0.6 && w[3] - w[2] < 1.0);
              const hs = [...new Set([3.6, top, ...mine.flatMap(w => [w[4], w[5]])])].filter(h => h >= 3.6 && h <= top).sort((a, b) => a - b);   // 高さの帯ごとに、窓の幅だけ抜く
              for (let i = 0; i + 1 < hs.length; i++) { const y0 = hs[i], y1 = hs[i + 1], gaps = mine.filter(w => w[4] < y1 - 0.01 && w[5] > y0 + 0.01).map(w => ns ? [w[2], w[3]] : [w[0], w[1]]).sort((a, b) => a[0] - b[0]);
                let t = l0; for (const [g0, g1] of gaps) { W(t, Math.max(t, g0), y0, y1); t = Math.max(t, g1); } W(t, l1, y0, y1); } }
            cyl('stone', 66, 32, 0.5, 0.45, fl, fl + 0.2, 8); for (const h of [2.6, 5.6, 8.6, 11.6]) prism('gold', 65.58, 66.42, 31.58, 32.42, h, h + 0.1);
            if (!TV.has('polish11')) for (const h of [3.6, 6.6, 9.6]) if (h < top - 0.4) for (const [fixed, ns, dir] of [[e0, true, 1], [e1, true, -1], [n0, false, 1], [n1, false, -1]]) { // 12/06：層ごとの朱の長押（壁に沿う 4 cm の帯。窓の所は抜かない＝窓の上下の縁にかからない高さ）
              const F = fixed + dir * 0.05, wn = wins.some(w => w[4] < h + 0.2 && w[5] > h - 0.05 && (ns ? Math.min(Math.abs(w[0] - fixed), Math.abs(w[1] - fixed)) < 0.6 : Math.min(Math.abs(w[2] - fixed), Math.abs(w[3] - fixed)) < 0.6)); if (wn) continue;
              ns ? WE('vermil', F, n0, n1, h - 0.16, h) : WN('vermil', F, e0, e1, h - 0.16, h); }
            for (const L of MAP.solids.filter(q => /^pagoda-landing-/.test(q.id))) { H('deck', L.e0, L.e1, L.n0, L.n1, L.h1 + 0.012); H('wains', L.e0, L.e1, L.n0, L.n1, L.h0 - 0.012);
              for (const [a, b, c, d] of [[L.e0, L.e1, L.n0, L.n0 + 0.02], [L.e0, L.e1, L.n1 - 0.02, L.n1], [L.e0, L.e0 + 0.02, L.n0, L.n1], [L.e1 - 0.02, L.e1, L.n0, L.n1]]) prism('vermil', a, b, c, d, L.h0, L.h1); }
            { const sh = [64.0, 65.6, 29.5, 30.1], y = 7.9; H('wood', sh[0], sh[1], sh[2], sh[3], y); prism('vermil', sh[0], sh[1], sh[2], sh[3], y - 0.12, y); seated(64.8, 29.88, y + 0.005, 0.3, -0.6); } // 南の壁の棚の仏（北を向く）
            for (const w of wins) tunnel(w[0], w[1], w[2], w[3], w[4], w[5], w[1] - w[0] < 1.0 ? 'E' : 'N');
            for (const q of [[34.5, 35], [29, 29.5]]) tunnel(CORNER ? 63.5 : 65, CORNER ? 68.5 : 67, ...q, fl, 3.0, 'N'); if (CORNER) tunnel(63, 63.5, 32.2, 34.5, fl, 3.0, 'E');
            for (const [e, n] of [[68.0, 30.0], [68.0, 34.0]]) lamp(e, n, 3.3, 0.3, 0.42); }
        }
        // 12/26 鉄棒と滑る坂の見た目（当たりは上の「鉄棒と滑る坂」の節。鉄の棒そのものは parkour-swing.js が描き、ここでは横木を棒のすぐ上に重ねる＝つかむ印（橙）は下と横から見える）
        { const has = id => S.some(r => r.id === id), hide = re => { for (const r of S) if (re.test(r.id) && r.block && r.block.mesh) r.block.mesh.visible = false; };
          const rnd = (() => { let q = 20261; return () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; })();
          // 斜めの角材：a → b（どちらも [E, N, H]）、幅 w・厚み t
          const beam = (k, a, b, w, t) => { const de = b[0] - a[0], dn = b[1] - a[1], l = Math.hypot(de, dn) || 1, u = -dn / l * w / 2, v = de / l * w / 2, P = (q, sg, up) => V(q[0] + u * sg, q[1] + v * sg, q[2] + up);
            const A = [P(a, -1, 0), P(a, 1, 0), P(a, 1, t), P(a, -1, t)], B = [P(b, -1, 0), P(b, 1, 0), P(b, 1, t), P(b, -1, t)]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(k, A[i], A[j], B[j], B[i]); } quad(k, ...A); quad(k, ...B); };
          // 大きな鳥居（棒は貫のすぐ下）。u＝棒に沿う向き。柱は軸に沿った角材のまま（当たりと同じ）、横木だけ棒の向きに合わせる。
          const bigTorii = (id, Y) => { if (!MAP.bars.some(b => b.id === id)) return; hide(new RegExp('^' + id.split('-')[0] + '-post-')); const top = Y.h + 2.15, uE = -Y.dN, uN = Y.dE, at2 = (a, h) => [Y.e + uE * a, Y.n + uN * a, h];
            for (const [d, i] of [[1, 0], [-1, 1]]) { const e = Y.e + d * uE * Y.half, n = Y.n + d * uN * Y.half, f = Y.foot[i]; prism('vermil', e - 0.2, e + 0.2, n - 0.2, n + 0.2, f + 0.5, top - 0.3); prism('ridge', e - 0.27, e + 0.27, n - 0.27, n + 0.27, f, f + 0.5); }
            beam('vermil', at2(-Y.half - 0.55, Y.h + 0.08), at2(Y.half + 0.55, Y.h + 0.08), 0.18, 0.26);                                                                                          // 貫
            beam('vermil', at2(-Y.half - 0.8, top - 0.1), at2(0, top - 0.3), 0.34, 0.26); beam('vermil', at2(0, top - 0.3), at2(Y.half + 0.8, top - 0.1), 0.34, 0.26);                               // 島木と笠木：両端がわずかに反る
            beam('ridge', at2(-Y.half - 1.05, top + 0.2), at2(0, top - 0.03), 0.52, 0.16); beam('ridge', at2(0, top - 0.03), at2(Y.half + 1.05, top + 0.2), 0.52, 0.16);
            beam('ridge', at2(-0.24, Y.h + 0.6), at2(0.24, Y.h + 0.6), 0.14, top - 0.96 - Y.h); beam('gold', at2(-0.17, Y.h + 0.7), at2(0.17, Y.h + 0.7), 0.17, top - 1.16 - Y.h); };               // 額束
          bigTorii('yama-torii', YAMA); bigTorii('taki-torii', TAKITORII); bigTorii('ita-torii', ITATORII);
          // ④ 滑り板：磨いた板 1 枚と縁の桟、塔から伸びる方杖
          // 12/27 からは 3 枚（塔・講堂の大屋根・西僧房の屋根）が同じ作り。脚は feet(p) の高さの屋根へ下ろす（塔だけは方杖）
          const slab = (id, L, o) => { if (!has(id + '-10-2')) return; hide(new RegExp('^' + id + '-\\d')); const F = p => L.h - L.grade * p + 0.012, P = (p, o, h) => V(L.e + L.dE * p - L.dN * o, L.n + L.dN * p + L.dE * o, h), Q = (p, o, h) => [L.e + L.dE * p - L.dN * o, L.n + L.dN * p + L.dE * o, h], p0 = o.p0, w = L.w / 2, k = 5, bw = L.w / k;
            for (let i = 0; i < k; i++) { const a = -w + i * bw + 0.012, b = a + bw - 0.024; quad('deck', P(p0, a, F(p0)), P(L.len, a, F(L.len)), P(L.len, b, F(L.len)), P(p0, b, F(p0))); }
            quad('bark', P(p0, -w, F(p0) - 0.12), P(L.len, -w, F(L.len) - 0.12), P(L.len, w, F(L.len) - 0.12), P(p0, w, F(p0) - 0.12)); quad('bark', P(L.len, -w, F(L.len)), P(L.len, w, F(L.len)), P(L.len, w, F(L.len) - 0.12), P(L.len, -w, F(L.len) - 0.12));
            for (const d of [-1, 1]) { beam(o.rail, Q(p0, d * (w + 0.05), F(p0) - 0.3), Q(L.len + 0.12, d * (w + 0.05), F(L.len + 0.12) - 0.3), 0.12, 0.34); if (o.brace) o.brace(d, Q, F, w); }
            for (const p of o.cross) { beam('bark', Q(p, -w - 0.1, F(p) - 0.36), Q(p, w + 0.1, F(p) - 0.36), 0.16, 0.18); if (o.feet) for (const d of [-1, 1]) { const [e, n] = Q(p, d * (w - 0.12), 0), f = o.feet(e, n, p); if (F(p) - 0.36 - f > 0.05) prism('bark', e - 0.08, e + 0.08, n - 0.08, n + 0.08, f, F(p) - 0.3); } } };
          slab('ita', ITA, { p0: 0.35, rail: 'vermil', cross: [1.6, 3.6, 5.6], brace: (d, Q, F, w) => beam('bark', [71.9 - (d > 0 ? 1.1 : 0), 37.95, 7.5], Q(3.6, d * (w - 0.2), F(3.6) - 0.5), 0.16, 0.18) });
          slab('kawara', KAWARA, { p0: 0.05, rail: 'vermil', cross: [2.4, 3.6, 4.7], feet: e => 8.8 - (28.9 - e) * 0.531 });
          slab('sobo', SOBO, { p0: 0.05, rail: 'bark', cross: [2.0, 3.6], feet: e => e > -5.4 ? 5.9 + (e + 2.8) * 0.52 : 4.4 });
          slab('tsuri', TSURI, { p0: 0.05, rail: 'vermil', cross: [1.2, 2.3, 3.4], feet: () => -1.8 });                                    // 弁天堂：池の上へ張り出す釣殿の床
          slab('chuban', CHUMON, { p0: 0.05, rail: 'vermil', cross: [1.2, 2.4], feet: (e, n) => 4.6 + (n - 14) * 0.67 });
          bigTorii('ike-torii', IKETORII);
          // 越屋根：大屋根の棟にのる小さな煙出し。連子の腰に、東西の棟の瓦屋根（まんなかの高さが当たりの上の面）
          if (has('koshiyane')) { hide(/^koshiyane$/); const K = KOSHI, m = (K.n0 + K.n1) / 2, a = K.n0 + 0.22, b = K.n1 - 0.22, h = K.h - 0.42; prism('wall', K.e0 + 0.1, K.e1 - 0.1, a, b, 8.4, h);
            for (const e of [K.e0 + 0.1, K.e1 - 0.1]) { const d = e < 33.8 ? -1 : 1; for (let i = 0; i <= 5; i++) { const n = a + (b - a) * i / 5; prism('vermil', e - 0.03 + d * 0.02, e + 0.03 + d * 0.02, n - 0.045, n + 0.045, 8.5, h); } tri('wall', V(e, a, h), V(e, b, h), V(e, m, K.h - 0.02)); }
            for (const d of [-1, 1]) { const n = d < 0 ? K.n0 - 0.12 : K.n1 + 0.12, y = K.h - 0.36; quad('roof', V(K.e0 - 0.1, m, K.h), V(K.e1 + 0.1, m, K.h), V(K.e1 + 0.1, n, y), V(K.e0 - 0.1, n, y)); quad('ridge', V(K.e0 - 0.1, n, y), V(K.e1 + 0.1, n, y), V(K.e1 + 0.1, n, y - 0.1), V(K.e0 - 0.1, n, y - 0.1)); for (const e of [K.e0 - 0.1, K.e1 + 0.1]) quad('ridge', V(e, m, K.h), V(e, n, y), V(e, n, y - 0.1), V(e, m, K.h - 0.1)); }
            beam('ridge', [K.e0 - 0.14, m, K.h - 0.04], [K.e1 + 0.14, m, K.h - 0.04], 0.2, 0.08); }
          // 幡竿：幡を外した 2 本の柱だけ（大車輪は棒の上を回るので、棒より上に横木を渡さない）
          const poles = (id, Y, k) => { if (!MAP.bars.some(b => b.id === id)) return; hide(new RegExp('^' + id.split('-')[0] + '-post-')); const top = Y.h + 1.72; for (const d of [-1, 1]) { const e = Y.e - d * Y.dN * Y.half, n = Y.n + d * Y.dE * Y.half; prism(k, e - 0.17, e + 0.17, n - 0.17, n + 0.17, 0.4, top); prism('ridge', e - 0.21, e + 0.21, n - 0.21, n + 0.21, top, top + 0.14); for (const h of [2.6, Y.h - 0.38]) prism('ridge', e - 0.19, e + 0.19, n - 0.19, n + 0.19, h, h + 0.12); prism('stone', e - 0.32, e + 0.32, n - 0.32, n + 0.32, -0.02, 0.45); } };
          poles('hata-sao', HATA, 'wood'); poles('sando-sao', SANDO, 'post');
          if (MAP.bars.some(b => b.id === 'rouka-1')) { hide(/^rouka-post-/); const L = ROUKA, H0 = L.h + 0.08, kt = H0 + 0.26, pl = 'bark';
            for (const [i, n] of L.posts.entries()) for (const d of [-1, 1]) { const e = L.e + d * L.half, broken = i === 2 && d > 0, h = broken ? 2.6 : i === 3 ? kt + L.up : kt; prism(pl, e - 0.14, e + 0.14, n - 0.14, n + 0.14, 0.18, h); prism('stone', e - 0.24, e + 0.24, n - 0.24, n + 0.24, -0.02, 0.2);
              if (broken) { tri(pl, V(e - 0.14, n - 0.14, h), V(e + 0.14, n - 0.14, h), V(e - 0.05, n + 0.05, h + 0.5)); tri(pl, V(e + 0.14, n - 0.14, h), V(e + 0.14, n + 0.14, h), V(e - 0.05, n + 0.05, h + 0.5)); tri(pl, V(e + 0.14, n + 0.14, h), V(e - 0.14, n + 0.14, h), V(e - 0.05, n + 0.05, h + 0.5)); tri(pl, V(e - 0.14, n + 0.14, h), V(e - 0.14, n - 0.14, h), V(e - 0.05, n + 0.05, h + 0.5)); } }
            // 梁（棒のすぐ上）。まんなかがわずかに反る虹梁。
            for (const [i, n] of L.bars.entries()) { const q = H0 + L.up * i; beam(pl, [L.e - L.half - 0.35, n, q], [L.e, n, q + 0.07], 0.2, 0.24); beam(pl, [L.e, n, q + 0.07], [L.e + L.half + 0.35, n, q], 0.2, 0.24); }
            beam(pl, [L.e - L.half - 0.3, L.posts[0], H0], [L.e + L.half + 0.3, L.posts[0], H0], 0.2, 0.24);
            // 桁：西は北半分が残り、東は折れて短い。南の柱には切れ端だけ
            const kh = kt; beam(pl, [L.e - L.half, 38.75, kh], [L.e - L.half, 34.5, kh], 0.18, 0.2); beam(pl, [L.e + L.half, 38.75, kh], [L.e + L.half, 35.9, kh], 0.18, 0.2); beam(pl, [L.e - L.half, 31.4, kh + L.up - 0.09], [L.e - L.half, 29.7, kh + L.up], 0.18, 0.2); beam(pl, [L.e + L.half, 30.9, kh + L.up - 0.04], [L.e + L.half, 29.7, kh + L.up], 0.18, 0.2);
            // 残った垂木と瓦：桁の外へ流れる片側だけ（まんなかは空が見える＝人が跳ぶ所の上には何も無い）
            for (const d of [-1, 1]) { const m = d < 0 ? 7 : 4, x0 = L.e + d * (L.half - 0.75), x1 = L.e + d * (L.half + 0.95), hi = kh + 0.62, lo = kh - 0.02; for (let i = 0; i <= m; i++) { const n = 38.7 - i * 0.55, cut = i === m ? 0.45 : 1; beam(pl, [x0, n, hi], [x0 + (x1 - x0) * cut, n, hi + (lo - hi) * cut], 0.09, 0.1); }
              for (let i = 0; i < m - 1; i++) { const a = 38.7 - i * 0.55, b = a - 0.55, keep = 0.55 + 0.45 * rnd(), t = 0.13; const xa = x0 + (x1 - x0) * (1 - keep), ha = hi + (lo - hi) * (1 - keep) + t; quad('roof', V(xa, a, ha), V(x1 + d * 0.12, a, lo + t - 0.04), V(x1 + d * 0.12, b, lo + t - 0.04), V(xa, b, ha)); quad('ridge', V(x1 + d * 0.12, a, lo + t - 0.04), V(x1 + d * 0.12, b, lo + t - 0.04), V(x1 + d * 0.12, b, lo + t - 0.16), V(x1 + d * 0.12, a, lo + t - 0.16)); } }
          }
          if (has('sumi-10-2')) { hide(/^sumi-leg-/); slab('sumi', SUMI, { p0: 0.05, rail: 'vermil', cross: [1.6, 3.2, 4.4], feet: (e, n, p) => p > 4 ? 0 : 99 }); }   // 脚は先の 2 本だけ（当たりは sumi-leg-*）
          // 切った回廊の跡：礎石（地面に埋まった平らな石。乗る段は無い）
          if (has('sumi-10-2')) { const stone = (e, n) => { if (!inStream(e, n, 0.9)) prism('stone', e - 0.27, e + 0.27, n - 0.27, n + 0.27, -0.03, 0.035); };
            for (const n of [15.5, 18.5]) { for (let e = 43; e < 56; e += 2.9) stone(e, n); } for (const e of [52.5, 55.5]) for (let n = 21.4; n < 24; n += 2.9) stone(e, n); for (const e of [16.5, 19.5]) for (let n = 42.4; n < 49; n += 2.9) stone(e, n); }
          // 焼け残った回廊（中門の西）：柱 8 本のうち 3 本は折れ、梁と桁と、片側の垂木・瓦だけが残る。棒の上（飛ぶ所）には何も渡さない。
          if (MAP.bars.some(b => b.id === 'yake-1')) { hide(/^yake-post-/); const Y = YAKE, H0 = Y.h + 0.08, kt = H0 + 0.26, pl = 'vermil';
            for (const [e, ...cut] of Y.posts) for (const d of [-1, 1]) { const n = Y.n + d * Y.half, q = cut[(d + 1) / 2], h = q || kt; prism(pl, e - 0.14, e + 0.14, n - 0.14, n + 0.14, 0.18, h); prism('stone', e - 0.24, e + 0.24, n - 0.24, n + 0.24, -0.02, 0.2);
              if (q) { const C = [[-0.14, -0.14], [0.14, -0.14], [0.14, 0.14], [-0.14, 0.14]].map(([a, b]) => V(e + a, n + b, h)), top = V(e - 0.05, n + 0.05, h + 0.5); for (let i = 0; i < 4; i++) tri('bark', C[i], C[(i + 1) % 4], top); } }
            for (const e of Y.bars) /* 中門ぎわには柱も梁も置かない（桁は中門の軒で受ける）：ぶら下がる間のカメラの目の前に来て、画面が赤一色になる */ { beam(pl, [e, Y.n - Y.half - 0.35, H0], [e, Y.n, H0 + 0.07], 0.2, 0.24); beam(pl, [e, Y.n, H0 + 0.07], [e, Y.n + Y.half + 0.35, H0], 0.2, 0.24); }
            beam(pl, [30.95, Y.n + Y.half, kt], [25.7, Y.n + Y.half, kt], 0.18, 0.2); beam(pl, [30.95, Y.n - Y.half, kt], [28.9, Y.n - Y.half, kt], 0.18, 0.2); beam(pl, [27.1, Y.n - Y.half, kt], [25.5, Y.n - Y.half, kt], 0.18, 0.2);
            for (const d of [-1, 1]) { const m = d > 0 ? 6 : 3, x0 = Y.n + d * (Y.half - 0.75), x1 = Y.n + d * (Y.half + 0.95), hi = kt + 0.62, lo = kt - 0.02; for (let i = 0; i <= m; i++) { const e = 30.9 - i * 0.55, cut = i === m ? 0.45 : 1; beam(pl, [e, x0, hi], [e, x0 + (x1 - x0) * cut, hi + (lo - hi) * cut], 0.09, 0.1); }
              for (let i = 0; i < m - 1; i++) { const a = 30.9 - i * 0.55, b = a - 0.55, keep = 0.55 + 0.45 * rnd(), t = 0.13, xa = x0 + (x1 - x0) * (1 - keep), ha = hi + (lo - hi) * (1 - keep) + t, xe = x1 + d * 0.12; quad('roof', V(a, xa, ha), V(a, xe, lo + t - 0.04), V(b, xe, lo + t - 0.04), V(b, xa, ha)); quad('ridge', V(a, xe, lo + t - 0.04), V(b, xe, lo + t - 0.04), V(b, xe, lo + t - 0.16), V(a, xe, lo + t - 0.16)); } } }
          if (has('namedaki-1')) { hide(/^namedaki-/);   // 石段の箱は当たりだけ。岩・水・下の暗い面で全部隠れるので描かない（描くと滝の前が 3 割重い）
            const K = TAKI, line = e => K.h0 + (K.h1 - K.h0) * (e - K.e0) / (K.e1 - K.e0);
            // 岩：坂の両脇に半分埋まった丸い岩。壁の外へは 0.3 m まで（歩く人の体に掛からない）、坂の内側へは 0.28 m まで。
            const rock = (k, e, side, re, h1, inn) => { const n0 = side < 0 ? K.n0 - 0.3 : K.n1 - inn, n1 = side < 0 ? K.n0 + inn : K.n1 + 0.3, cn = (n0 + n1) / 2, rn = (n1 - n0) / 2, m = 7, ring = (f, h) => Array.from({ length: m }, (_, i) => { const a = (i + rnd() * 0.5) / m * 6.283; return V(e + Math.cos(a) * re * f, cn + Math.max(-1, Math.min(1, Math.sin(a) * 1.25)) * rn * Math.min(1, f + 0.12), h + (rnd() - 0.5) * 0.12); }), low = CORNER && e + re > CAVE.lo && e - re < CAVE.hi ? CAVE.h + 0.1 : -0.05;   // 抜け道の上の岩は宙に残す（口をふさがない）
              const A = ring(1, low), B = ring(1, low < 0 ? h1 * 0.62 : low + (h1 - low) * 0.6), C = ring(0.62, h1), top = V(e, cn, h1 + 0.05); for (const [p, q] of [[A, B], [B, C]]) for (let i = 0; i < m; i++) { const j = (i + 1) % m; quad(k, p[i], p[j], q[j], q[i]); } for (let i = 0; i < m; i++) tri(rnd() < 0.3 ? 'moss' : k, C[i], C[(i + 1) % m], top); };
            for (const side of [-1, 1]) for (let e = K.e0 + 0.2; e < K.e1 - 0.7;) { const re = 0.5 + rnd() * 0.55; rock(rnd() < 0.12 ? 'moss' : 'rockface', e + re, side, re, Math.max(0.35, line(e + re) + 0.1 + rnd() * 0.22), 0.12 + rnd() * 0.14); e += re * (1.45 + rnd() * 0.3); }
            // 湧き口：奥の院の基壇に埋めた石の樋（出っ張り 0.18 m）と、両脇の苔石
            { const n = (K.n0 + K.n1) / 2; prism('rockface', 81.8, 82, n - 0.55, n + 0.55, K.h1, K.h1 + 1.5); prism('ridge', 81.7, 82, n - 0.7, n + 0.7, K.h1 + 1.5, K.h1 + 1.62); prism('ridge', 81.68, 81.82, n - 0.4, n + 0.4, K.h1 + 1.2, K.h1 + 1.3); }
            // 坂の面：濡れた石（水の帯は temple-dress.js の cascade）
            const cave = CORNER ? CAVE : null, side = (n, a, b, h) => quad('crag', V(a, n, h), V(b, n, h), V(b, n, line(b)), V(a, n, line(a)));   // 岩のすき間の奥
            for (const n of [K.n0, K.n1]) if (!cave) side(n, K.e0, K.e1, -0.05); else { side(n, K.e0, cave.lo, -0.05); side(n, cave.lo, cave.hi, cave.h); side(n, cave.hi, K.e1, -0.05); }
            if (cave) { const { lo, hi, h } = cave; quad('rockface', V(lo, K.n0, -0.05), V(lo, K.n1, -0.05), V(lo, K.n1, h), V(lo, K.n0, h)); quad('rockface', V(hi, K.n1, -0.05), V(hi, K.n0, -0.05), V(hi, K.n0, h), V(hi, K.n1, h)); quad('rockface', V(lo, K.n1, h), V(hi, K.n1, h), V(hi, K.n0, h), V(lo, K.n0, h));
              for (const [n0, n1] of [[K.n0 - 0.3, K.n0 + 0.02], [K.n1 - 0.02, K.n1 + 0.3]]) { prism('rockface', lo - 0.75, lo, n0, n1, -0.05, h); prism('rockface', lo - 0.95, hi, n0, n1, h, h + 0.5); } }   // 抜け道の内側
            for (const [n0, n1] of [[K.n0, K.n0 + 0.36], [K.n1 - 0.36, K.n1]]) quad('crag', V(K.e0, n0, line(K.e0) + 0.005), V(K.e1, n0, line(K.e1) + 0.005), V(K.e1, n1, line(K.e1) + 0.005), V(K.e0, n1, line(K.e0) + 0.005));   // 水の下は描かない
            // 滝口：坂の先で切れた岩の壁（水の幕の両脇と、足元の滝壺の石）
            if (K.h0 > 1) { quad('crag', V(K.e0 + 0.02, K.n0, -0.05), V(K.e0 + 0.02, K.n1, -0.05), V(K.e0 + 0.02, K.n1, K.h0), V(K.e0 + 0.02, K.n0, K.h0));
              for (const [n, w, h] of [[K.n0 + 0.02, 0.3, 3.5], [K.n0 + 0.1, 0.42, 1.9], [K.n1 - 0.02, 0.3, 3.3], [K.n1 - 0.12, 0.44, 2.2]]) { const a = rnd() * 0.1; beam('rockface', [K.e0 + 0.12, n - w * 0.4, 0], [K.e0 + 0.12, n + w * 0.4, 0], 0.4 + a, h); }
              for (const [e, n, r] of [[63.7, 54.85, 0.27], [63.68, 57.08, 0.28]]) { const c = rnd() < 0.5 ? 'moss' : 'rockface', h = r * 0.9, A = Array.from({ length: 6 }, (_, i) => V(e + Math.cos(i * 1.047) * r, n + Math.sin(i * 1.047) * r, -0.02)), B = Array.from({ length: 6 }, (_, i) => V(e + Math.cos(i * 1.047 + 0.2) * r * 0.6, n + Math.sin(i * 1.047 + 0.2) * r * 0.6, h)); for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; quad(c, A[i], A[j], B[j], B[i]); tri(c, B[i], B[j], V(e, n, h + 0.03)); } } } }
          // ④ 登廊の滑る区間：磨かれた板を 1 枚の坂に張る（終わりの段は階段のまま＝そこから走り出す）
          { const st = S.filter(r => /^noboriro-/.test(r.id) && r.slide); if (st.length) { const e0 = Math.min(...st.map(r => r.e0)), e1 = Math.max(...st.map(r => r.e1)), hi = Math.max(...st.map(r => r.h1)), g = st[0].slide.grade, w0 = st[0].e1 - st[0].e0, F = e => hi - g * (e - e0 - w0) + 0.012, em = e0 + w0, q = 5, w = (37.6 - 36) / q;
            for (let i = 0; i < q; i++) { const a = 36 + i * w + 0.012, b = a + w - 0.024; quad('deck', V(em, a, F(em)), V(e1, a, F(e1)), V(e1, b, F(e1)), V(em, b, F(em))); }
            for (const n of [35.975, 37.625]) quad('bark', V(em - 0.2, n, F(em) + 0.03), V(e1, n, F(e1) + 0.03), V(e1, n, F(e1) - 0.42), V(em - 0.2, n, F(em) - 0.42)); } }
        }
        // 大鳥居：鳥居の列の入口（回廊の北東の角）。道の上 3 m に笠木。境内のどこからでも朱が見える。
        { const c = 58.8, a0 = 44.6, a1 = 49.4, top = TV.has('otorii9') ? 7.6 : 9.0, P = (e0, e1, n0, n1, h0, h1, k = 'vermil') => prism(k, e0, e1, n0, n1, h0, h1); // 12/06：笠木 7.6 → 9.0 m（下の鳥居の列 1 組目（4.2 m）を走る人の頭が貫と額に埋まった）
          for (const r of S) if (/^otorii-post-/.test(r.id) && r.block && r.block.mesh) r.block.mesh.visible = false;
          for (const a of [a0, a1]) { P(c - 0.32, c + 0.32, a - 0.32, a + 0.32, 0.5, top - 0.55); P(c - 0.4, c + 0.4, a - 0.4, a + 0.4, -0.05, 0.5, 'ridge'); }
          P(c - 0.3, c + 0.3, a0 - 1.2, a1 + 1.2, top - 0.35, top); quad('ridge', V(c - 0.3, a0 - 1.2, top + 0.012), V(c - 0.3, a1 + 1.2, top + 0.012), V(c + 0.3, a1 + 1.2, top + 0.012), V(c + 0.3, a0 - 1.2, top + 0.012));
          P(c - 0.3, c + 0.3, a0 - 1.55, a0 - 1.2, top - 0.2, top + 0.25); P(c - 0.3, c + 0.3, a1 + 1.2, a1 + 1.55, top - 0.2, top + 0.25);
          P(c - 0.22, c + 0.22, a0 - 0.4, a1 + 0.4, top - 0.85, top - 0.55); P(c - 0.16, c + 0.16, a0 - 0.7, a1 + 0.7, top - 1.9, top - 1.6); if (SURF) { const m = (a0 + a1) / 2; P(c - 0.12, c + 0.12, m - 0.38, m + 0.38, top - 1.62, top - 0.83); P(c - 0.13, c + 0.13, m - 0.29, m + 0.29, top - 1.52, top - 0.93, 'gold'); P(c - 0.145, c + 0.145, m - 0.25, m + 0.25, top - 1.48, top - 0.97, 'wains'); } // 額束：朱の枠に、金の縁の焦げ茶の額（12/05：黒い額は穴に見えた）
          else P(c - 0.12, c + 0.12, (a0 + a1) / 2 - 0.35, (a0 + a1) / 2 + 0.35, top - 1.6, top - 0.85, 'ridge'); }
        // 山頂：祠と幟 2 本（高さ 7 m。境内から見上げる目印）。
        for (const r of S) if (/^peak-(shrine|pole)/.test(r.id) && r.block && r.block.mesh) r.block.mesh.visible = false;
        { const h = 15.9; prism('wood', 90.0, 90.9, 59.6, 60.5, h, h + 1.0); pyramid('roof', 89.85, 91.05, 59.45, 60.65, h + 1.0, 0.55); TV.has('polish11') ? lamp(89.8, 59.6, h + 0.95, 0.3, 0.42) : lamp(90.45, 59.48, h + 0.95, 0.22, 0.36); // 12/06：提灯は祠の正面の軒の下（脇に下げると、横を通る体に掛かった）
          for (const [e, n, dn] of [[90.85, 57.45, 1], [87.65, 60.45, -1]]) { prism('wood', e - 0.07, e + 0.07, n - 0.07, n + 0.07, h, h + 7.2); prism('wood', e - 0.04, e + 0.04, n, n + dn * 1.25, h + 7.0, h + 7.08);
            const n0 = Math.min(n, n + dn * 1.2), n1 = Math.max(n, n + dn * 1.2);
            if (L15) { /* 12/14 その 3（11）：幟を 6 × 8 のますに割る（temple-dress.js が竿から遠いほど大きくはためかせる）。 */ const kx = 6, ky = 8; l15.poles.push(at(e, n, 0)); l15.flags++;
              for (let i = 0; i < kx; i++) for (let j = 0; j < ky; j++) { const a = n + dn * 1.2 * i / kx, b = n + dn * 1.2 * (i + 1) / kx, y0 = h + 2.6 + 4.4 * j / ky, y1 = h + 2.6 + 4.4 * (j + 1) / ky; quad('cloth', V(e, a, y0), V(e, b, y0), V(e, b, y1), V(e, a, y1)); } }
            else prism('cloth', e - 0.025, e + 0.025, n0, n1, h + 2.6, h + 7.0); } }
        // 綱に提灯（山頂 → 四層、四層 → 鐘楼）。綱は足もとの 2.3 m 上。
        for (const Z of MAP.zips) if (Z.id === 'zip-peak-pagoda' || Z.id === 'zip-pagoda-bell') { const L = Math.hypot(Z.b[0] - Z.a[0], Z.b[1] - Z.a[1]), n = Math.max(2, Math.round(L / 5.5));
          for (let i = 1; i < n; i++) { const t = i / n, e = Z.a[0] + (Z.b[0] - Z.a[0]) * t, nn = Z.a[1] + (Z.b[1] - Z.a[1]) * t, hh = Z.a[2] + (Z.b[2] - Z.a[2]) * t + 2.3 - 0.75; lamp(e, nn, hh); prism('ridge', e - 0.01, e + 0.01, nn - 0.01, nn + 0.01, hh, hh + 0.75); } }
        // 灯籠に灯（参道・北東の庭・中庭）と、鐘楼の四隅に吊り灯籠。
        for (const r of S) if (/^(lantern|toro|sekido)/.test(r.id)) { const ce = (r.e0 + r.e1) / 2, cn = (r.n0 + r.n1) / 2; lamp(ce, cn, r.h1 - 0.25, Math.min(0.7, (r.e1 - r.e0) * 0.6), 0.5); }
        { const bb = byId('bell-base'); if (bb) for (const [e, n] of [[bb.e0 + 0.3, bb.n0 + 0.3], [bb.e1 - 0.3, bb.n0 + 0.3], [bb.e1 - 0.3, bb.n1 - 0.3], [bb.e0 + 0.3, bb.n1 - 0.3]]) lamp(e, n, 7.7, 0.32, 0.5); }
        // 12/05：金堂の裳階と講堂の正面（南）の軒下に釣灯籠、金堂の裳階の正面に紫の幕と白い紋。当たりなし。
        //   下に人が立てる面が 2.1 m 以内にある所には吊るさない（走る人の頭に掛かる）。暖色の灯りは既存の灯籠と同じ色（新しい色は足さない）。
        if (SURF) { const hang = (e, n, yTop) => { const t = 0.42, bot = yTop - 0.2 - t; if (blocked(e, n, bot - 2.1, yTop) || blocked(e + 0.3, n, bot - 2.1, bot) || blocked(e - 0.3, n, bot - 2.1, bot)) return 0;
            prism('ridge', e - 0.012, e + 0.012, n - 0.012, n + 0.012, yTop - 0.2, yTop); lamp(e, n, yTop - 0.2, 0.3, t); return 1; };
          // 講堂の軒下は回廊の屋根（走れる面）が近いので吊るさない。金堂の裳階の南に 4 つ、東西に 2 つずつ。
          let hung = 0; const kl = byId('kondo-low'); if (kl) { for (const f of [0.17, 0.39, 0.61, 0.83]) hung += hang(kl.e0 + (kl.e1 - kl.e0) * f, kl.n0 - 0.5, kl.h1 - 0.25);
            for (const f of [0.3, 0.7]) for (const e of [kl.e0 - 0.5, kl.e1 + 0.5]) hung += hang(e, kl.n0 + (kl.n1 - kl.n0) * f, kl.h1 - 0.25); }
          MAP.hungLamps = hung;
          if (kl) { const y0 = kl.h1 - 0.36, drop = 0.5, n = kl.n0 - 0.27, L = kl.e1 - kl.e0, bays = Math.max(1, Math.ceil(L / 2.4));
            if (![0.1, 0.3, 0.5, 0.7, 0.9].some(f => blocked(kl.e0 + L * f, n - 0.2, y0 - drop - 1.9, y0))) for (let b = 0; b < bays; b++) { const a0 = kl.e0 + L * b / bays, a1 = kl.e0 + L * (b + 1) / bays, m = 6;
              for (let i = 0; i < m; i++) { const u0 = i / m, u1 = (i + 1) / m, sag = u => drop + 0.1 * Math.sin(u * Math.PI), e0 = a0 + (a1 - a0) * u0, e1 = a0 + (a1 - a0) * u1;
                quad('maku', V(e0, n, y0), V(e1, n, y0), V(e1, n, y0 - sag(u1)), V(e0, n, y0 - sag(u0))); }
              const ce = (a0 + a1) / 2, cy = y0 - drop * 0.5, r = 0.15, k = 10; for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2, c = (i + 1) / k * Math.PI * 2; tri('wall', V(ce, n - 0.012, cy), V(ce + Math.cos(a) * r, n - 0.012, cy + Math.sin(a) * r), V(ce + Math.cos(c) * r, n - 0.012, cy + Math.sin(c) * r)); } } } }
        // 岩と苔：裏山・山頂の上面に苔。崖の上に杉の木立（円錐）。
        // 12/05：苔の縁を不規則に（0.15〜0.85 m 内側へ、0.6 m ごとに）。長方形の緑の板に見えた。中の穴は temple-dress.js。
        if (SURF) { for (const r of S) if (/^(hill-|peak)/.test(r.id) && !r.stair) { const c = V((r.e0 + r.e1) / 2, (r.n0 + r.n1) / 2, r.h1 + 0.015), pts = [], hz = (a, b) => { const x = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return x - Math.floor(x); };
          const cr = [[r.e0, r.n0], [r.e1, r.n0], [r.e1, r.n1], [r.e0, r.n1]], half = Math.min(r.e1 - r.e0, r.n1 - r.n0) / 2;
          for (let i = 0; i < 4; i++) { const a = cr[i], b = cr[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / 0.6));
            for (let j = 0; j < m; j++) { const t = j / m, e = a[0] + (b[0] - a[0]) * t, n = a[1] + (b[1] - a[1]) * t, d = Math.min(half * 0.6, 0.15 + 0.7 * hz(e, n)), me = (r.e0 + r.e1) / 2, mn = (r.n0 + r.n1) / 2, l = Math.hypot(me - e, mn - n) || 1;
              pts.push(V(e + (me - e) / l * d, n + (mn - n) / l * d, r.h1 + 0.015)); } }
          for (let i = 0; i < pts.length; i++) tri('moss', c, pts[i], pts[(i + 1) % pts.length]); } }
        else for (const r of S) if (/^(hill-|peak)/.test(r.id) && !r.stair) { const d = 0.25; quad('moss', V(r.e0 + d, r.n0 + d, r.h1 + 0.015), V(r.e0 + d, r.n1 - d, r.h1 + 0.015), V(r.e1 - d, r.n1 - d, r.h1 + 0.015), V(r.e1 - d, r.n0 + d, r.h1 + 0.015)); }
        let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const hsp = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
        // 12/05：杉を 3 段の枝の層に（1 本の円錐は「三角の紙」に見えた）。段ごとに縁をぎざぎざに・先を少しずらす。当たりなし（崖の外）。
        const tiers = (e, n, h0, r, ht) => { const k = 7, rot = hsp(e, n, 1) * 6.28; for (let t = 0; t < 3; t++) { const yb = h0 + ht * [0.1, 0.36, 0.6][t], yt = h0 + ht * [0.56, 0.8, 1.0][t], rr = r * [1.0, 0.74, 0.48][t];
          const tip = V(e + (hsp(e, n, t + 5) - 0.5) * 0.3 * r, n + (hsp(n, e, t + 5) - 0.5) * 0.3 * r, yt);
          const rim = Array.from({ length: k }, (_, i) => { const a = rot + i / k * Math.PI * 2 + t * 0.45, q = rr * (0.72 + 0.4 * hsp(e + i, n + t, 3)); return V(e + Math.cos(a) * q, n + Math.sin(a) * q, yb - hsp(e, n + i, t) * 0.08 * ht); });
          for (let i = 0; i < k; i++) tri('pine', rim[i], rim[(i + 1) % k], tip); } };
        const STAG = SURF && !TV.has('onerow'); // ?tv=onerow で 1 列（12/05 の前）
        // 12/10：区域の木立。西と北西＝竹（細い稈がしなり、上の半分に笹の葉）／中央の北と南＝紅葉（丸い樹冠・深い赤）を杉に混ぜる／北東＝杉の奥に高く暗い杉の列。
        //   どれも崖の外（人は入れない・見えない壁の向こう）。乱数の列（rnd）は引かない（前からある飾りの位置を変えない）。
        const D = MAP.districts, treeKind0 = (e, n) => !D ? 0 : (e < -7 || (n > 38 && e < 15.5)) ? 1 : ((n > 60 && e > 19 && e < 54) || (n < 4 && e > 24 && e < 48)) ? 2 : (n > 39 && e > 56) ? 3 : 0;
        // 木を混ぜる帯：境（前の線）を中心に 16〜20 m で、竹・紅葉・深い杉の割合を 0 → 1 に上げる。1 本ごとに、その割合で種類を引く（杉の間に竹が 1 本、2 本と混じり始める）。
        const up = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a))), treeKind = (e, n) => { if (!D || !DFADE) return treeKind0(e, n);
          const wB = Math.max(1 - up(e, -17, 3), n > 38 ? 1 - up(e, 5, 25) : 0), wM = n > 60 ? Math.min(up(e, 11, 27), 1 - up(e, 46, 62)) : n < 4 ? Math.max(Math.min(up(e, 12, 20), 1 - up(e, 24, 31)), Math.min(up(e, 41, 48), 1 - up(e, 52, 60))) : 0, /* 南の崖は山門の両脇だけ（中央 E 31〜41 は開幕の降下の軸。真っ赤な塊が手前で寺を隠していた） */ wD = n > 60 ? up(e, 48, 64) : e > 56 ? up(n, 31, 47) : 0;
          const r = hsp(e, n, 41); return r < wB ? 1 : r < wB + wM ? 2 : r < wB + wM + wD ? 3 : 0; };
        const CULM = [0x7a9447, 0x6c8a3f, 0x8ea552].map(lin), SASA = [0x7f9c4a, 0x729042, 0x8dab55, 0x66853c].map(lin), MOMIJI = [0x8e2f2a, 0x9d3a2e, 0x7a2a28, 0x93332c, 0x6b2426].map(lin), BARKC = lin(0x4a3a2e), DEEPC = lin(0x36513c);
        const bamboo = (e, n, h0, sd, inE, inN, tall = 1) => { const m = 2 + Math.floor(hsp(e, n, sd) * 2.6);
          for (let i = 0; i < m; i++) { const a = hsp(e + i, n, sd + 1) * 6.283, rr = 0.25 + hsp(e, n + i, sd + 2) * 1.2, be = e + Math.cos(a) * rr, bn = n + Math.sin(a) * rr;
            const H = (7.5 + 5.5 * hsp(be, bn, sd + 3)) * tall, la = hsp(bn, be, sd + 4) * 6.283, ld = 0.5 + 1.5 * hsp(be, bn, sd + 5), le = Math.cos(la) * ld * 0.6 + inE * ld * 0.8, ln = Math.sin(la) * ld * 0.6 + inN * ld * 0.8;
            const P = t => [be + le * t * t, bn + ln * t * t, h0 + H * t], cc = CULM[Math.floor(hsp(be, bn, sd + 10) * 3)], ts = [0, 0.55, 1], rad = [0.095, 0.07, 0.016];
            const ring = j => { const p = P(ts[j]); return [0, 1, 2].map(q => V(p[0] + Math.cos(q * 2.094 + a) * rad[j], p[1] + Math.sin(q * 2.094 + a) * rad[j], p[2])); };
            for (let j = 0; j < 2; j++) { const r0 = ring(j), r1 = ring(j + 1); for (let q = 0; q < 3; q++) cquad(cc, r0[q], r0[(q + 1) % 3], r1[(q + 1) % 3], r1[q], [1.0, 0.8, 0.9][q]); }
            const nl = 5; // 12/10 夜 3：葉を小さく（前は長さ 1.2〜3.4 m・幅 4 割の板 4 枚で、紙吹雪や凧に見えた）・数を 5 枚に
            for (let j = 0; j < nl; j++) { const t = 0.42 + 0.58 * (j + hsp(be + j, bn, sd + 7)) / nl, p = P(t), az = hsp(be, bn + j, sd + 8) * 6.283, L = (0.85 + 0.6 * hsp(be + j, bn + j, sd + 9)) * (1.3 - 0.5 * t), w = L * 0.24, dx = Math.cos(az), dy = Math.sin(az);
              const lc = SASA[Math.floor(hsp(be + j, bn - j, sd + 11) * 4)], root = V(p[0], p[1], p[2]), tip = V(p[0] + dx * L, p[1] + dy * L, p[2] - 0.3 * L), ma = V(p[0] + dx * L * 0.5 - dy * w, p[1] + dy * L * 0.5 + dx * w, p[2] + 0.08 * L), mb = V(p[0] + dx * L * 0.5 + dy * w, p[1] + dy * L * 0.5 - dx * w, p[2] + 0.08 * L);
              ctri(lc, root, ma, tip, 1.05); ctri(lc, root, tip, mb, 0.85); } } };
        // 12/14 その 5：葉むらを丸く（前は縁 1 周＋上下の頂点＝平たいひし形で「赤い板・傘」に見えた）→ 縁を上下 2 周にしてドーム形・上の面を明るく。
        const dome = (c, e, n, h, r, ry, sd) => { const k = 5, top = V(e, n, h + ry * 1.15), bot = V(e, n, h - ry * 0.55); l17.domes++;
          const ring = (q0, y, o) => i => { const a = (i % k) / k * 6.283 + sd + o, q = r * q0 * (0.82 + 0.3 * hsp(e + (i % k), n + o, sd)); return V(e + Math.cos(a) * q, n + Math.sin(a) * q, h + y * ry + (hsp(e, n + (i % k), sd + o) - 0.5) * ry * 0.25); };
          const up = ring(0.66, 0.72, 0.5), lo = ring(1, -0.05, 0);
          for (let i = 0; i < k; i++) { ctri(c, up(i), up(i + 1), top, 1.12 + 0.12 * hsp(i, sd, e)); cquad(c, lo(i), lo(i + 1), up(i + 1), up(i), 0.9 + 0.14 * hsp(i + 7, sd, e)); ctri(c, lo(i + 1), lo(i), bot, 0.6); } };
        const blob = (c, e, n, h, r, ry, sd) => { if (L17) return dome(c, e, n, h, r * 0.92, ry * 1.2, sd); const k = 7, top = V(e, n, h + ry), bot = V(e, n, h - ry * 0.7), rim = i => { const a = (i % k) / k * 6.283 + sd, q = r * (0.8 + 0.35 * hsp(e + (i % k), n, sd)); return V(e + Math.cos(a) * q, n + Math.sin(a) * q, h + (hsp(e, n + (i % k), sd) - 0.5) * ry * 0.5); };
          for (let i = 0; i < k; i++) { ctri(c, rim(i), rim(i + 1), top, 0.94 + 0.16 * hsp(i, sd, e)); ctri(c, rim(i + 1), rim(i), bot, 0.66); } };
        // 紅葉 1 本（12/10 夜 3：前は平たい塊 3 つで「赤い傘・きのこ」に見えた）：幹と枝 2 本、その上に丸い葉むらを 6 つ（中央に 1・まわりに 5。高さと大きさをずらす）。
        const maple = (e, n, h0, s, sd) => { const a = hsp(e, n, sd + 21) * 6.283, pick = i => MOMIJI[Math.floor(hsp(e + i, n, sd + 20) * 5)];
          cbox(BARKC, e - 0.14, e + 0.14, n - 0.14, n + 0.14, h0 - 0.6, h0 + 2.1 * s);
          for (const d of [0.6, 3.5]) { const be = e + Math.cos(a + d) * 0.7 * s, bn = n + Math.sin(a + d) * 0.7 * s; cbox(BARKC, be - 0.07, be + 0.07, bn - 0.07, bn + 0.07, h0 + 1.5 * s, h0 + 2.5 * s, 0.85); }
          blob(pick(0), e, n, h0 + 3.55 * s, 1.25 * s, 0.95 * s, 1);
          /* 12/14 その 5：丸い葉むらは三角形が増えるので、まわりは 5 → 4 つ（少し大きく）。飾りの上限 16,000 を守る */ for (let i = 0, m = L17 ? 4 : 5; i < m; i++) { const b = a + i * (6.283 / m) + (hsp(e, n + i, sd + 22) - 0.5) * 0.5, d = (1.15 + 0.35 * hsp(e + i, n, sd + 23)) * s, r = (0.85 + 0.3 * hsp(n, e + i, sd + 24)) * s * (L17 ? 1.1 : 1);
            blob(pick(i + 1), e + Math.cos(b) * d, n + Math.sin(b) * d, h0 + (2.55 + 0.55 * hsp(e + i, n + i, sd + 25)) * s, r, r * 0.78, i + 2); } };
        const ctiers = (c, e, n, h0, r, ht) => { const k = 7, rot = hsp(e, n, 1) * 6.28; for (let t = 0; t < 3; t++) { const yb = h0 + ht * [0.1, 0.36, 0.6][t], yt = h0 + ht * [0.56, 0.8, 1.0][t], rr = r * [1.0, 0.74, 0.48][t];
          const tip = V(e + (hsp(e, n, t + 5) - 0.5) * 0.3 * r, n + (hsp(n, e, t + 5) - 0.5) * 0.3 * r, yt);
          const rim = Array.from({ length: k }, (_, i) => { const a = rot + i / k * Math.PI * 2 + t * 0.45, q = rr * (0.72 + 0.4 * hsp(e + i, n + t, 3)); return V(e + Math.cos(a) * q, n + Math.sin(a) * q, yb - hsp(e, n + i, t) * 0.08 * ht); });
          for (let i = 0; i < k; i++) ctri(c, rim[i], rim[(i + 1) % k], tip, 0.85 + 0.3 * hsp(i, t, e)); } };
        // 12/14 その 5（7 の残り）：杉。3 段の円錐は同じ形・同じ高さの「クリスマスツリーの列」に見えた → 細く高く（幅 0.62 倍・高さ 1.25〜2.1 倍）・枝の段を 5 つ（縁は垂れる）・下 2 割は幹を見せる・1 本ごとに高さを変える。
        //   南の山門の正面（E 26〜46・N<4＝開幕の滑空の軸）は高くしない。当たりなし（崖の外）。
        const sugi = (e, n, h0, r, ht, trunk) => { const south = n < 4 && e > 26 && e < 46, hv0 = south ? 1 : 1.25 + 0.85 * Math.pow(hsp(e, n, 51), 2), /* 高さの上限 13 m・北（日の出の側）は 9.5 m＝前の一番高い杉と同じ */ H = Math.max(ht, Math.min(ht * hv0, n > 58 ? 9.5 : 13)), hv = H / ht, R = r * 0.62 * (0.9 + 0.25 * hsp(n, e, 52)), k = 6, rot = hsp(e, n, 1) * 6.28;
          const le = (hsp(e, n, 53) - 0.5) * 0.07 * H, ln = (hsp(n, e, 54) - 0.5) * 0.07 * H; l17.sugi++; if (hv > 1.7) l17.tall++;
          if (trunk) { const w = 0.11 + 0.02 * hv; prism('bark', e - w, e + w, n - w, n + w, h0 - 0.5, h0 + H * 0.3); }
          for (let t = 0; t < 5; t++) { const f0 = [0.2, 0.36, 0.52, 0.67, 0.81][t], f1 = [0.52, 0.66, 0.8, 0.92, 1][t], rr = R * [1, 0.88, 0.72, 0.54, 0.36][t], ce = e + le * f0, cn = n + ln * f0;
            const tip = V(e + le * f1, n + ln * f1, h0 + H * f1);
            const rim = Array.from({ length: k }, (_, i) => { const a = rot + i / k * Math.PI * 2 + t * 0.52, q = rr * (0.74 + 0.4 * hsp(e + i, n + t, 3)); return V(ce + Math.cos(a) * q, cn + Math.sin(a) * q, h0 + H * f0 - (0.03 + 0.05 * hsp(e, n + i, t)) * H); });
            for (let i = 0; i < k; i++) tri('pine', rim[i], rim[(i + 1) % k], tip); } };
        // 並び：等間隔の 1 列が「お盆の縁」に見えた → 9 m ほどの波で、木立のかたまりと切れ目（雲が見える）を作る。
        const grove = (e, n) => 0.5 + 0.5 * Math.sin(e * 0.21 + Math.sin(n * 0.13) * 1.7) * Math.cos(n * 0.19 + Math.sin(e * 0.11) * 1.3);
        const cone = (e, n, h0, r, ht, trunk) => { if (L17) return sugi(e, n, h0, r, ht, trunk); if (SURF) return tiers(e, n, h0, r, ht); const k = 7; for (let i = 0; i < k; i++) { const a0 = i / k * Math.PI * 2, a1 = (i + 1) / k * Math.PI * 2; tri('pine', V(e + Math.cos(a0) * r, n + Math.sin(a0) * r, h0), V(e + Math.cos(a1) * r, n + Math.sin(a1) * r, h0), V(e, n, h0 + ht)); } };
        for (const r of S) if (/^cliff/.test(r.id) && !r.hidden) { const long = r.e1 - r.e0 > r.n1 - r.n0, L = long ? r.e1 - r.e0 : r.n1 - r.n0, n = Math.floor(L / 3.2);
          for (let i = 0; i < n; i++) { const t = (i + 0.5 + (rnd() - 0.5) * 0.5) / n, e = long ? r.e0 + L * t : (r.e0 + r.e1) / 2, nn = long ? (r.n0 + r.n1) / 2 : r.n0 + L * t;
            const out = long ? (r.n0 < 10 ? -1.6 : 1.6) : (r.e0 < 0 ? -1.6 : 1.6), sz = 0.8 + rnd() * 0.6;
            // 12/05（B4）：手前の列に切れ目（2 割）と大きさのばらつき。乱数の列（rnd）は前と同じ回数だけ引く（後の飾りの位置を変えない）。
            const gv = L17 ? grove(e, nn) : 1, gap = STAG && (hsp(e, nn, 11) < 0.2 || (gv < 0.3 && treeKind(e, nn) === 0)), s1 = STAG ? sz * (0.85 + 0.35 * hsp(nn, e, 12)) : sz;
            const tk = treeKind(e, nn), inE = long ? 0 : -Math.sign(out), inN = long ? -Math.sign(out) : 0, fe = long ? e : e + out, fn = long ? nn + out : nn;
            if (tk === 1) { bamboo(fe, fn, r.h1 - 0.3, 1, inE, inN); if (hsp(e, nn, 37) < 0.5) bamboo(fe - inE * 1.5 + inN * 1.6, fn - inN * 1.5 + inE * 1.6, r.h1 - 0.5, 4, inE, inN); }
            else if (tk === 2 && !gap && hsp(e, nn, 31) < 0.62) maple(fe, fn, r.h1 - 0.3, 0.8 + 0.4 * hsp(nn, e, 32), 5);
            else
            if (L17 && gap) l17.gaps++;
            if (!gap && L17) { const o2 = out * (1 + 0.9 * hsp(nn, e, 55)); cone(long ? e : e + o2 - out, long ? nn + o2 : nn, r.h1 - 0.4, 1.6 * s1, 5.5 * s1, true); }
            else if (!gap) { cone(long ? e : e + out, long ? nn + out : nn, r.h1 - 0.4, 1.6 * s1, 5.5 * s1); prism(SURF ? 'bark' : 'wood', (long ? e : e + out) - 0.15, (long ? e : e + out) + 0.15, (long ? nn + out : nn) - 0.15, (long ? nn + out : nn) + 0.15, r.h1 - 0.5, r.h1 + 0.6); }
            if (STAG) { // 奥の列：半分ずらして 3.4〜5.2 m 外、根もとを下げて（斜面を下る木立に見せる・根は霧に沈む）。ときどき 6.5 m 外に高い杉。幹は葉に隠れるので作らない。
              const sg = Math.sign(out), t2 = t + 0.5 / n, e2 = long ? r.e0 + L * t2 : e, n2 = long ? nn : r.n0 + L * t2, d2 = 3.4 + 1.8 * hsp(e2, n2, 13), s2 = 0.9 + 0.7 * hsp(n2, e2, 14);
              if (tk === 1) { if (t2 < 1) bamboo(long ? e2 : e2 + sg * d2, long ? n2 + sg * d2 : n2, r.h1 - 0.6 - 0.25 * d2, 2, inE, inN, 1.15); if (hsp(e, nn, 16) < 0.35) bamboo(long ? e : e + sg * 6.5, long ? nn + sg * 6.5 : nn, r.h1 - 2.2, 3, inE, inN, 1.35); }
              else {
              if (t2 < 1 && hsp(e2, n2, 15) > (L17 ? 0.12 + 0.5 * Math.max(0, 0.45 - gv) : 0.12)) cone(long ? e2 : e2 + sg * d2, long ? n2 + sg * d2 : n2, r.h1 - 0.6 - 0.25 * d2, 1.6 * s2, 5.5 * s2);
              if (hsp(e, nn, 16) < (L17 ? 0.1 + 0.4 * gv : 0.22)) { const s3 = 1.5 + 0.4 * hsp(e, nn, 17); cone(long ? e : e + sg * 6.5, long ? nn + sg * 6.5 : nn, r.h1 - 2.2, 1.5 * s3, 5.5 * s3); }
              if (tk === 2 && hsp(nn, e, 33) < 0.3) maple(long ? e2 : e2 + sg * (d2 + 2.6), long ? n2 + sg * (d2 + 2.6) : n2, r.h1 - 1.6, 1.0 + 0.4 * hsp(e2, n2, 34), 6);
              if (tk === 3) { const s4 = 1.9 + 0.7 * hsp(e, nn, 35), d4 = 8.2 + 2.2 * hsp(nn, e, 36); ctiers(DEEPC, long ? e2 : e2 + sg * d4, long ? n2 + sg * d4 : n2, r.h1 - 2.6, 1.55 * s4, 5.6 * s4); } } } } }
      }
      // 地面の上の薄い絵（白砂・石畳・砂紋）を、遣水（と縁石）の所だけ抜く
      const dry = (e0, e1, n0, n1, put) => { let list = [[e0, e1, n0, n1]]; for (const [id, a, b, c, d] of STREAMS) { const ew = !/^(east|west|monk|court-[we])/.test(id), A = ew ? a - 0.55 : a, B = ew ? b + 0.55 : b, C = ew ? c : c - 0.55, D = ew ? d : d + 0.55;
          list = list.flatMap(([p, q, r, s]) => { if (q <= A || p >= B || s <= C || r >= D) return [[p, q, r, s]]; const x0 = Math.max(p, A), x1 = Math.min(q, B); return [[p, A, r, s], [B, q, r, s], [x0, x1, r, C], [x0, x1, D, s]].filter(([p, q, r, s]) => q - p > 0.01 && s - r > 0.01); }); }
        for (const q of list) put(...q); };
      // 遣水に面した建物の足もと（地面より下の壁）は石積みに（漆喰の壁が水の中まで続いて見えた）。見た目だけ・壁から 0.24 m（柱の足もとまで）。
      for (const [, a0, a1, b0, b1] of STREAMS) for (const r of S) { if (r.kind !== 'wall' || r.hidden || r.h0 > -1 || r.h1 < 0.3) continue; const T = 0.24, x0 = Math.max(a0, r.e0), x1 = Math.min(a1, r.e1), y0 = Math.max(b0, r.n0), y1 = Math.min(b1, r.n1);
        if (x1 - x0 > 0.05) { if (Math.abs(r.n0 - b1) < 0.03) prism('stone', x0, x1, b1 - T, b1, POND, 0.02); if (Math.abs(r.n1 - b0) < 0.03) prism('stone', x0, x1, b0, b0 + T, POND, 0.02); }
        if (y1 - y0 > 0.05) { if (Math.abs(r.e0 - a1) < 0.03) prism('stone', a1 - T, a1, y0, y1, POND, 0.02); if (Math.abs(r.e1 - a0) < 0.03) prism('stone', a0, a0 + T, y0, y1, POND, 0.02); } }
      // (2f) v17 中庭の白砂と石畳（見た目だけ）。回廊の内側を白砂、山門 → 中門 → 金堂の軸と、回廊の潜り門へ石畳。
      if (!TV.has('plainlook')) { const G = (k, e0, e1, n0, n1, h = 0.012) => dry(e0, e1, n0, n1, (a, b, c, d) => quad(k, V(a, c, h), V(a, d, h), V(b, d, h), V(b, c, h)));
        G('sand', 20, 52, 19, 45); G('path', 34.6, 37.4, 9, 14, 0.02); G('path', 34.6, 37.4, 19, 25.5, 0.02); G('path', 20, 34.6, 31.3, 32.7, 0.02); G('path', 37.4, 52, 31.3, 32.7, 0.02);
        if (!SURF) { for (let n = 19.6; n < 25.5; n += 0.9) G('pathline', 34.6, 37.4, n, n + 0.05, 0.024); for (let n = 9.4; n < 14; n += 0.9) G('pathline', 34.6, 37.4, n, n + 0.05, 0.024); } } // 12/04：石畳の目地は temple-dress.js が塗る
      // v21 (2g) 中庭：白砂に砂紋（東西の線 0.7 m おき、灯籠・石幢のまわりは輪）と、四隅寄りに丸い刈り込み 6 つ（高さ 0.75 m・当たりなし）。
      //   計画では参道の両脇に灯籠 4 対だったが、当たりの無い灯籠は「乗れそうで乗れない」物になる（AGENTS.md：物を置く基準）ので、低い刈り込みと砂紋に替えた。?tv=plaincourt で v20。
      if (!TV.has('plainlook') && !TV.has('plaincourt')) { const G = (k, e0, e1, n0, n1, h) => dry(e0, e1, n0, n1, (a, b, c, d) => quad(k, V(a, c, h), V(a, d, h), V(b, d, h), V(b, c, h)));
        const paths = [[34.6, 37.4, 19, 25.5], [20, 34.6, 31.3, 32.7], [37.4, 52, 31.3, 32.7]], rings = S.filter(r => /^(sekido|lantern)/.test(r.id) && r.e0 > 20 && r.e1 < 52 && r.n0 > 19 && r.n1 < 45);
        const free = (e, n) => !paths.some(([a, b, c, d]) => e > a - 0.2 && e < b + 0.2 && n > c - 0.2 && n < d + 0.2) && !S.some(r => r.h1 > 0.05 && r.h0 < 0.5 && e > r.e0 - 0.3 && e < r.e1 + 0.3 && n > r.n0 - 0.3 && n < r.n1 + 0.3)
          && !rings.some(r => Math.hypot(e - (r.e0 + r.e1) / 2, n - (r.n0 + r.n1) / 2) < 3.6);
        for (let n = 19.5; n < 44.8; n += 0.7) { let a = null; for (let e = 20.2; e <= 51.85; e += 0.25) { const f = free(e, n) && e < 51.7; if (f && a === null) a = e; if ((!f || e + 0.25 > 51.85) && a !== null) { if (e - a > 0.6) G('pathline', a, e, n, n + 0.06, 0.017); a = null; } } }
        for (const r of rings) { const ce = (r.e0 + r.e1) / 2, cn = (r.n0 + r.n1) / 2; for (const R of [1.7, 2.3, 2.9, 3.5]) for (let i = 0; i < 28; i++) { const a0 = i / 28 * Math.PI * 2, a1 = (i + 1) / 28 * Math.PI * 2, p0 = [ce + Math.cos(a0) * R, cn + Math.sin(a0) * R], p1 = [ce + Math.cos(a1) * R, cn + Math.sin(a1) * R];
          if (inStream(p0[0], p0[1], 0.6) || inStream(p1[0], p1[1], 0.6) || p0[0] < 20.2 || p0[0] > 51.8 || p0[1] < 19.3 || p0[1] > 44.8 || S.some(q => q.h1 > 0.05 && q.h0 < 0.5 && p0[0] > q.e0 - 0.1 && p0[0] < q.e1 + 0.1 && p0[1] > q.n0 - 0.1 && p0[1] < q.n1 + 0.1) || paths.some(([a, b, c, d]) => p0[0] > a - 0.1 && p0[0] < b + 0.1 && p0[1] > c - 0.1 && p0[1] < d + 0.1)) continue;
          quad('pathline', V(p0[0], p0[1], 0.017), V(p1[0], p1[1], 0.017), V(ce + Math.cos(a1) * (R + 0.06), cn + Math.sin(a1) * (R + 0.06), 0.017), V(ce + Math.cos(a0) * (R + 0.06), cn + Math.sin(a0) * (R + 0.06), 0.017)); } }
        const bush = (ce, cn, r) => { const ring = (rad, h) => Array.from({ length: 8 }, (_, i) => [ce + Math.cos(i * Math.PI / 4 + 0.2) * rad, cn + Math.sin(i * Math.PI / 4 + 0.2) * rad, h]);
          const L = [ring(r * 0.95, 0.0), ring(r * 1.05, 0.32), ring(r * 0.7, 0.62)], top = [ce, cn, 0.76];
          for (let k = 0; k + 1 < L.length; k++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; quad('pine', V(...L[k][i]), V(...L[k][j]), V(...L[k + 1][j]), V(...L[k + 1][i])); }
          for (let i = 0; i < 8; i++) tri('pine', V(...L[2][i]), V(...L[2][(i + 1) % 8]), V(...top)); };
        const moss = (ce, cn, r) => { const ring = (rad, h) => Array.from({ length: 10 }, (_, i) => [ce + Math.cos(i * Math.PI / 5 + 0.3) * rad * (1 + 0.12 * Math.sin(i * 2.1)), cn + Math.sin(i * Math.PI / 5 + 0.3) * rad, h]); const L = [ring(r, 0.0), ring(r * 0.75, TV.has('polish11') ? 0.07 : 0.03)], top = [ce, cn, TV.has('polish11') ? 0.1 : 0.04]; // 12/06：0.1 → 0.04 m（足が苔に埋まって見えた）
          for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; quad('moss', V(...L[0][i]), V(...L[0][j]), V(...L[1][j]), V(...L[1][i])); tri('moss', V(...L[1][i]), V(...L[1][j]), V(...top)); } };
        // 12/06：刈り込み（高さ 0.76 m・当たり無し）は、走る人の体が抜けた → 苔の低い盛り（0.1 m）に。?tv=bush9 で前。
        for (const [e, n, r] of [[22.2, 21.4, 1.0], [49.8, 21.4, 1.0], ...(STREAMS.length ? [[21.9, 24.6, 0.8], [50.1, 24.6, 0.8]] : [[21.9, 27.2, 0.8], [50.1, 27.2, 0.8]]), [21.9, 37.4, 0.9], [50.1, 36.4, 0.9]]) TV.has('bush9') ? bush(e, n, r) : moss(e, n, r); }
      // v21 (2h) 岩：山頂の岩 3 つと崖（内側を向く面だけ）に、でこぼこの殻をかぶせる。1.6 m の網の頂点を外へ 0.12〜0.5 m（上の縁は 0.06〜0.18 m）ずらす。
      //   上面と当たりは箱のまま。殻は面の外にしか出ないので、立てる所は変わらない。角は 0.45 m 延ばして重ね、すき間を隠す。?tv=plainrock で v20。
      if (!TV.has('plainrock')) { const hsh = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); }; let fid = 0;
        const inMap = (e, n) => e > MAP.bounds.e[0] + 2.2 && e < MAP.bounds.e[1] - 2.2 && n > MAP.bounds.n[0] + 2.2 && n < MAP.bounds.n[1] - 2.2;
        for (const r of S) if (r.kind === 'rock') for (const [ns, edge, dir, a0, a1] of [[true, r.e0, -1, r.n0, r.n1], [true, r.e1, 1, r.n0, r.n1], [false, r.n0, -1, r.e0, r.e1], [false, r.n1, 1, r.e0, r.e1]]) { fid++;
          const P = (along, out, y) => ns ? V(edge + dir * out, along, y) : V(along, edge + dir * out, y), pt = (along, out) => ns ? [edge + dir * out, along] : [along, edge + dir * out];
          if (!inMap(...pt((a0 + a1) / 2, 0.6))) continue;
          const A0 = a0 - 0.45, A1 = a1 + 0.45, nc = Math.max(1, Math.ceil((A1 - A0) / 1.6)), top = r.h1;
          const base = Array.from({ length: nc + 1 }, (_, i) => { const al = Math.min(a1 - 0.05, Math.max(a0 + 0.05, A0 + (A1 - A0) * i / nc)); return Math.max(-1.8, topUnder(...pt(al, ACCENT && /^cliff-/.test(r.id) ? 0.3 : 0.7), top - 0.3)); /* 12/27：崖の面に付いた塀（厚さ 0.5 m）の庇から上だけに岩の殻をかぶせる（0.7 m 先を見ると地面が基準になり、岩の角が塀を突き抜けた） */ });
          const lo = Math.min(...base); if (top - lo < 0.8) continue; const nr = Math.max(1, Math.ceil((top - lo) / 1.6));
          const vx = (i, j) => { const h = hsh(fid, i, j), al = A0 + (A1 - A0) * i / nc + (i > 0 && i < nc ? (hsh(fid, i, j + 50) - 0.5) * 0.5 : 0), b = base[i], y = j === nr ? top - 0.04 : b + (top - b) * j / nr + (j > 0 ? (hsh(fid, i + 70, j) - 0.5) * 0.5 : -0.1);
            let out = j === nr ? 0.06 + 0.12 * h : j === 0 ? 0.3 + 0.2 * h : 0.12 + 0.38 * h;
            if (b > -1.75 && y < b + 1.9) out = Math.min(out, 0.14); // 12/04：足もとに立てる面（走れる築地塀の笠など）がある所は、体の高さまで 0.14 m しか出さない。人は面から 0.32 m で止まるので、0.5 m 出すと塀ぎわを走る脚が岩に埋まった
            return P(al, out, y); };
          for (let i = 0; i < nc; i++) { const m = A0 + (A1 - A0) * (i + 0.5) / nc; for (let j = 0; j < nr; j++) { const ym = base[i] + (top - base[i]) * (j + 0.5) / nr;
              if (blocked(...pt(m, 0.45), ym - 0.2, ym + 0.2)) continue; quad('rockface', vx(i, j), vx(i + 1, j), vx(i + 1, j + 1), vx(i, j + 1)); }
            if (!blocked(...pt(m, 0.3), top - 0.3, top + 0.3)) quad('rockface', P(A0 + (A1 - A0) * i / nc, 0, top + 0.01), P(A0 + (A1 - A0) * (i + 1) / nc, 0, top + 0.01), vx(i + 1, nr), vx(i, nr)); } } }
      // (3) 石柱・石幢・灯籠：四角い柱を隠して、台・細い竿・笠・頭の石に描き分ける（当たりは 1.2 m 角の柱のまま）。
      for (const r of S) if (/^(pillar-|sekido-|toro)/.test(r.id) && r.h1 > 1) { if (r.block && r.block.mesh) r.block.mesh.visible = false; const ce = (r.e0 + r.e1) / 2, cn = (r.n0 + r.n1) / 2, t = r.h1, g0 = Math.max(0, topUnder(ce, cn, t - 0.5));
        const blockAt = (hw, h0, h1) => { prism('stone', ce - hw, ce + hw, cn - hw, cn + hw, h0, h1); quad('stone', V(ce - hw, cn - hw, h1), V(ce - hw, cn + hw, h1), V(ce + hw, cn + hw, h1), V(ce + hw, cn - hw, h1)); };
        if (TV.has('pillar9')) { blockAt(0.62, g0, g0 + 0.3); blockAt(0.3, g0 + 0.3, t - 0.5); blockAt(0.72, t - 0.5, t - 0.22); blockAt(0.6, t - 0.22, t); continue; }
        // 12/06：竿を 0.6 m 角 → 1.1 m 角に（当たりは 1.2 m 角のまま。細い竿のまわり 0.3 m が見えない壁で、体が宙で止まった：ghost-check）。灯籠・石幢は上の方に火袋（暗い窓）。
        blockAt(0.62, g0, g0 + 0.3); blockAt(0.56, g0 + 0.3, t - 0.5); blockAt(0.72, t - 0.5, t - 0.22); blockAt(0.6, t - 0.22, t);
        const lamp9 = /^(sekido-|toro)/.test(r.id), y0 = Math.max(g0 + 0.5, t - 1.25), y1 = t - 0.62; if (lamp9 && y1 - y0 > 0.3) for (const [fe, fn, ax] of [[ce - 0.565, cn, 'e'], [ce + 0.565, cn, 'e'], [ce, cn - 0.565, 'n'], [ce, cn + 0.565, 'n']])
          ax === 'e' ? quad('ridge', V(fe, fn - 0.26, y0), V(fe, fn + 0.26, y0), V(fe, fn + 0.26, y1), V(fe, fn - 0.26, y1)) : quad('ridge', V(fe - 0.26, fn, y0), V(fe + 0.26, fn, y0), V(fe + 0.26, fn, y1), V(fe - 0.26, fn, y1));
        else for (const y of [g0 + 0.3 + (t - 0.8 - g0) * 0.5]) prism('pathline', ce - 0.57, ce + 0.57, cn - 0.57, cn + 0.57, y, y + 0.05); }
      // (4) 五重塔：各層の床（木の色の板）を瓦の色に。階段はそのまま。
      //   12/04：縁の箱ごとに塗る。前は層の外周の四角を 1 枚で塗っていて、階段の通る穴までふさいでいた（階段を上る人が、上の層の床に腰まで埋まって見えた）。
      if (body) for (const top of MAP.tiers.pagoda) for (const r of S) if (r.kind === 'wood' && !r.stair && !/^pagoda-landing/.test(r.id) && Math.abs(r.h1 - top) < 0.01 && r.e0 >= body.e0 - 4 && r.e1 <= body.e1 + 4 && r.n0 >= body.n0 - 4 && r.n1 <= body.n1 + 4)
        quad('roof', V(r.e0, r.n0, top + 0.012), V(r.e0, r.n1, top + 0.012), V(r.e1, r.n1, top + 0.012), V(r.e1, r.n0, top + 0.012));
    }
    // 12/10：区域の小物（当たりなし）。置くのは「壁から 0.3 m 以内（体の中心が入れない＝clip-check の壁ぎわ）」か「下に 2.1 m 以上の空き（頭に掛からない）」だけ。
    //   蝋燭＝中央（中門の通り抜け・金堂の基壇の足もとと縁・須弥壇の前）と墓前。炎は灯籠と同じ暖色（lamp）、丸い光は夜だけ（朝焼けで消える）。
    //   金＝軒の角の風鐸と、金堂の幕の竿・紋の輪。墓＝裏山の段の石垣に沿って 3 列（和型・五輪塔・自然石・卒塔婆・地蔵）。
    if (MAP.districts) { const S2 = MAP.solids.filter(q => !q.hidden), ins = (q, e, n) => e > q.e0 && e < q.e1 && n > q.n0 && n < q.n1;
      const blk = (e, n, lo, hi) => S2.some(q => q.h1 > lo && q.h0 < hi && ins(q, e, n)), floorAt = (e, n, lim) => { let h = -99; for (const q of S2) if (q.h1 <= lim && q.h1 > h && ins(q, e, n)) h = q.h1; return h; };
      const dh = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
      const WAX = lin(0xe6dfcc), GOLD = lin(0xa3853f), GOLD2 = lin(0xbc9f58), BRONZE = lin(0x4f4a3c), BRONZE2 = lin(0x625b48), STONES = [0x7d7b77, 0x86837e, 0x6f706b, 0x6f7763, 0x8b877f].map(lin), SOTOBA = lin(0xa08c68), BIB = lin(0xb0342a), stat = { candles: 0, bells: 0, graves: 0, lanterns: 0, gold: gstat };
      // 蝋燭 1 本：蝋の四角柱＋炎（灯りの色の小さな四角錐）。
      // 12/11（本人「限界なら無理に深追いはしない。できるならやって」）：走っていると見えなかったので、太さ 1.45 倍・高さ 1.7 倍（15〜43 cm）・炎を倍に（三角形は同じ）。?districtMore=0 で前。
      const CANDLE_BIG = DMORE;
      const candle = (e, n, f, h0) => { const h = CANDLE_BIG ? h0 * 1.7 : h0, w = CANDLE_BIG ? 0.052 : 0.036, P3 = (r, y) => [0, 1, 2].map(i => V(e + Math.cos(i * 2.094 + 0.5) * r, n + Math.sin(i * 2.094 + 0.5) * r, y)), b = P3(w, f), u = P3(w, f + h), q = P3(CANDLE_BIG ? 0.04 : 0.024, f + h + 0.012), t = V(e, n, f + h + (CANDLE_BIG ? 0.16 : 0.085));
        for (let i = 0; i < 3; i++) { cquad(WAX, b[i], b[(i + 1) % 3], u[(i + 1) % 3], u[i], [1.0, 0.86, 0.93][i]); tri('lamp', q[i], q[(i + 1) % 3], t); } ctri(WAX, u[0], u[1], u[2], 1.05); stat.candles++; };
      // 蝋燭のかたまり：壁（wE, wN の向きに 0.3 m 以内に面）の足もとに 2〜4 本。光は 1 つ。
      const cluster = (e, n, lim, wE, wN, sd, glow = true) => { const f = floorAt(e, n, lim); if (f < -1 || !blk(e + wE * 0.3, n + wN * 0.3, f + 0.1, f + 0.7) || blk(e, n, f + 0.02, f + 0.6)) return 0;
        const m = 2 + Math.floor(dh(e, n, sd) * 2); for (let i = 0; i < m; i++) { const along = (i - (m - 1) / 2) * (CANDLE_BIG ? 0.15 : 0.11) + (dh(e + i, n, sd + 1) - 0.5) * 0.04, back = (dh(e, n + i, sd + 2) - 0.5) * 0.08;
          candle(e - wN * along + wE * back, n + wE * along + wN * back, f, 0.09 + 0.16 * dh(e + i, n + i, sd + 3)); }
        if (glow) glowAt.push([e, n, f + 0.3, 0.42]); return 1; };
      const row = (e0, n0, e1, n1, lim, wE, wN, step, sd) => { const L = Math.hypot(e1 - e0, n1 - n0), k = Math.max(1, Math.round(L / step)); for (let i = 0; i <= k; i++) cluster(e0 + (e1 - e0) * i / k, n0 + (n1 - n0) * i / k, lim, wE, wN, sd + i, i % 2 === 0); };
      // 中門の通り抜け（参道から見える灯の列）：両側の壁の足もと。
      for (let n = 14.6; n <= 19.6; n += 1.25) { cluster(34.66, n, 0.5, -1, 0, 3); cluster(37.34, n, 0.5, 1, 0, 4); }
      // 金堂の基壇：南の面の足もと（石段の両脇）と、縁の上の壁ぎわ。
      { const kb = MAP.solids.find(q => q.id === 'kondo-plinth') || { e0: 25, e1: 47, n0: 24, n1: 40, h1: 1.2 }, st = [33, 39];
        row(kb.e0 + 0.7, kb.n0 - 0.14, st[0] - 0.5, kb.n0 - 0.14, 0.5, 0, 1, 1.3, 10); row(st[1] + 0.5, kb.n0 - 0.14, kb.e1 - 0.7, kb.n0 - 0.14, 0.5, 0, 1, 1.3, 30);
        row(kb.e0 + 1.6, kb.n0 + 0.86, st[0] - 0.6, kb.n0 + 0.86, kb.h1 + 0.1, 0, 1, 1.5, 50); row(st[1] + 0.6, kb.n0 + 0.86, kb.e1 - 1.6, kb.n0 + 0.86, kb.h1 + 0.1, 0, 1, 1.5, 70);
        row(kb.e0 - 0.14, kb.n0 + 1.2, kb.e0 - 0.14, kb.n1 - 1.2, 0.5, 1, 0, 1.9, 90); row(kb.e1 + 0.14, kb.n0 + 1.2, kb.e1 + 0.14, kb.n1 - 1.2, 0.5, -1, 0, 1.9, 110); }
      // 須弥壇の前（金堂・講堂）：壇の南の面の足もと。
      for (const id of ['kondo-dais', 'kodo-dais']) { const al = MAP.solids.find(q => q.id === id); if (al) row(al.e0 + 0.4, al.n0 - 0.13, al.e1 - 0.4, al.n0 - 0.13, al.h1 - 0.3, 0, 1, 1.15, 130); }
      // 12/10 夜 2：蝋燭の密度の坂。金堂のまわり（上）は密、回廊の内側の壁の足もとは 3.2 m おきの 6 割、回廊の外側は 6.5 m おきの半分（光なし）。その先には置かない。
      if (DFADE) { const sparse = (e0, n0, e1, n1, wE, wN, step, sd, keep, glow) => { const L = Math.hypot(e1 - e0, n1 - n0), k = Math.round(L / step);
          for (let i = 0; i <= k; i++) { const e = e0 + (e1 - e0) * i / k + (dh(i, sd, 5) - 0.5) * 0.8 * Math.abs(wN), n = n0 + (n1 - n0) * i / k + (dh(i, sd, 6) - 0.5) * 0.8 * Math.abs(wE); if (dh(e, n, sd) < keep) stat.far += cluster(e, n, 0.5, wE, wN, sd + i, glow && dh(n, e, sd + 1) < 0.3); } };
        stat.far = 0; sparse(20.14, 20.5, 20.14, 43.5, -1, 0, 3.2, 150, 0.6, true); sparse(51.86, 20.5, 51.86, 43.5, 1, 0, 3.2, 170, 0.6, true); sparse(21.5, 19.14, 50.5, 19.14, 0, -1, 3.2, 190, 0.6, true); sparse(21.5, 44.86, 50.5, 44.86, 0, 1, 3.2, 210, 0.6, true);
        sparse(15.86, 20, 15.86, 48, 1, 0, 6.5, 230, 0.5, false); sparse(56.14, 20, 56.14, 48, -1, 0, 6.5, 250, 0.5, false); }
      // 風鐸（軒の角の金の鈴）：鎖＋鈴＋短冊。下に 2.1 m の空きがある角だけ。
      // 12/11：鈴は軽い作りに（鎖＝十字の板・笠＝四角錐・胴＝筒・短冊＝板 1 枚。60 → 20 三角形）、大きさ s。五重塔の各層の軒の角にも s 1.5 で吊る（塔が区域の外に見えていた）。
      const bell = (e, n, yTop, s = 1) => { const bot = yTop - 0.72 * s, g = 0.25 * s; if (blk(e, n, bot - 2.1, yTop - 0.02) || blk(e + g, n, bot - 2.1, bot) || blk(e - g, n, bot - 2.1, bot) || blk(e, n + g, bot - 2.1, bot) || blk(e, n - g, bot - 2.1, bot)) return;
        if (!DMORE) { cbox(GOLD, e - 0.012, e + 0.012, n - 0.012, n + 0.012, yTop - 0.3, yTop, 0.7); cbox(GOLD, e - 0.07, e + 0.07, n - 0.07, n + 0.07, yTop - 0.36, yTop - 0.3); cbox(GOLD2, e - 0.095, e + 0.095, n - 0.095, n + 0.095, yTop - 0.52, yTop - 0.36);
          cbox(GOLD, e - 0.008, e + 0.008, n - 0.008, n + 0.008, yTop - 0.62, yTop - 0.52, 0.7); cbox(GOLD2, e - 0.055, e + 0.055, n - 0.006, n + 0.006, yTop - 0.72, yTop - 0.6); stat.bells++; return; }
        const c = 0.014 * s, r = 0.095 * s, y1 = yTop - 0.3 * s, y2 = yTop - 0.36 * s, y3 = yTop - 0.52 * s, y4 = yTop - 0.6 * s;
        cquad(BRONZE2, V(e - c, n, y1), V(e + c, n, y1), V(e + c, n, yTop), V(e - c, n, yTop), 0.9); cquad(BRONZE2, V(e, n - c, y1), V(e, n + c, y1), V(e, n + c, yTop), V(e, n - c, yTop), 0.8);
        { const q = [[e - r, n - r], [e + r, n - r], [e + r, n + r], [e - r, n + r]], ap = V(e, n, y1); for (let i = 0; i < 4; i++) ctri(GOLD, V(...q[i], y2), V(...q[(i + 1) % 4], y2), ap, [0.82, 1, 0.9, 1.06][i]); }
        cband(GOLD2, e - r, e + r, n - r, n + r, y3, y2); cquad(GOLD, V(e - 0.008 * s, n, y4), V(e + 0.008 * s, n, y4), V(e + 0.008 * s, n, y3), V(e - 0.008 * s, n, y3), 0.7);
        cquad(GOLD2, V(e - 0.055 * s, n, bot), V(e + 0.055 * s, n, bot), V(e + 0.055 * s, n, y4), V(e - 0.055 * s, n, y4)); stat.bells++; };
      for (const [id, out] of [['kondo-low', 0.45], ['kondo', 0.45], ['kodo', 0.45], ['chumon', 0.4], ['gate-upper', 0.4], ['gate', 0.35]]) { const b = (MAP.whole || {})[id] || MAP.solids.find(q => q.id === id) || MAP.gables.find(q => q.id === id) || (MAP.hips || []).find(q => q.id === id); if (!b) continue;
        const top = (b.eave ?? b.h1) - 0.25; for (const [e, n] of [[b.e0 - out, b.n0 - out], [b.e1 + out, b.n0 - out], [b.e1 + out, b.n1 + out], [b.e0 - out, b.n1 + out]]) bell(e, n, top); }
      if (DMORE) { const bd = body, tiers = (MAP.tiers && MAP.tiers.pagoda) || []; stat.pagodaBells = 0;
        if (bd) for (const top of tiers) for (const e of [bd.e0 - 3.55, bd.e1 + 3.55]) for (const n of [bd.n0 - 3.55, bd.n1 + 3.55]) { const k = stat.bells; bell(e, n, top - 0.54, 1.5); stat.pagodaBells += stat.bells - k; } }
      // 釣灯籠（金の笠と枠・灯りの面）：金堂の下の屋根の軒下（正面と両脇）と、講堂の正面、中門の通り抜けの天井。下に 2.1 m の空きがある所だけ。
      const lantern = (e, n, yTop, glow) => { const bot = yTop - 0.56; if (blk(e, n, bot - 2.1, yTop - 0.03) || [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].some(([a, b]) => blk(e + a, n + b, bot - 2.1, bot + 0.05))) return 0;
        cquad(BRONZE, V(e - 0.012, n, yTop - 0.16), V(e + 0.012, n, yTop - 0.16), V(e + 0.012, n, yTop), V(e - 0.012, n, yTop), 0.7); cquad(BRONZE, V(e, n - 0.012, yTop - 0.16), V(e, n + 0.012, yTop - 0.16), V(e, n + 0.012, yTop), V(e, n - 0.012, yTop), 0.7);
        const y1 = yTop - 0.16, q = [[e - 0.16, n - 0.16], [e + 0.16, n - 0.16], [e + 0.16, n + 0.16], [e - 0.16, n + 0.16]], ap = V(e, n, y1);
        for (let i = 0; i < 4; i++) ctri(BRONZE2, V(...q[i], y1 - 0.1), V(...q[(i + 1) % 4], y1 - 0.1), ap, [0.8, 0.95, 1.05, 0.9][i]);
        const b0 = y1 - 0.34, b1 = y1 - 0.1, r = 0.1; for (const [a0, a1, c0, c1] of [[e - r, e + r, n - r, n - r], [e + r, e + r, n - r, n + r], [e + r, e - r, n + r, n + r], [e - r, e - r, n + r, n - r]]) quad('lamp', V(a0, c0, b0), V(a1, c1, b0), V(a1, c1, b1), V(a0, c0, b1));
        for (const [de, dn] of [[-r, -r], [r, -r], [r, r], [-r, r]]) cquad(BRONZE, V(e + de - 0.02 * Math.sign(de), n + dn, b0), V(e + de, n + dn - 0.02 * Math.sign(dn), b0), V(e + de, n + dn - 0.02 * Math.sign(dn), b1), V(e + de - 0.02 * Math.sign(de), n + dn, b1), 0.85); // 四隅の枠
        cband(BRONZE, e - 0.125, e + 0.125, n - 0.125, n + 0.125, b0 - 0.04, b0); cband(GOLD2, e - 0.03, e + 0.03, n - 0.03, n + 0.03, bot, b0 - 0.04); if (glow) glowAt.push([e, n, y1 - 0.22, 0.5]); stat.lanterns++; return 1; };
      { const kl = (MAP.whole || {})['kondo-low'] || MAP.solids.find(q => q.id === 'kondo-low'); if (kl) { const y = kl.h1 - 0.25, k = Math.round((kl.e1 - kl.e0) / 2.4);
          for (let i = 0; i < k; i++) { const e = kl.e0 + (kl.e1 - kl.e0) * (i + 0.5) / k; lantern(e, kl.n0 - 0.55, y, i % 2 === 0); lantern(e, kl.n1 + 0.55, y, false); }
          const kn = Math.round((kl.n1 - kl.n0) / 2.4); for (let i = 0; i < kn; i++) { const n = kl.n0 + (kl.n1 - kl.n0) * (i + 0.5) / kn; lantern(kl.e0 - 0.55, n, y, i % 3 === 1); lantern(kl.e1 + 0.55, n, y, i % 3 === 1); } }
        const kd = (MAP.hips || []).find(q => q.id === 'kodo'); if (kd) { const k = Math.round((kd.e1 - kd.e0) / 2.4); for (let i = 0; i < k; i++) lantern(kd.e0 + (kd.e1 - kd.e0) * (i + 0.5) / k, kd.n0 - 0.55, kd.eave - 0.25, i % 2 === 0); }
        for (let n = 15.2; n <= 19.0; n += 1.25) { let top = 99; for (const q of S2) if (q.h0 > 1.5 && q.h0 < top && ins(q, 36, n)) top = q.h0; if (top < 20) lantern(36, n, top - 0.02, false); } }
      // 金堂の幕：上の竿を金に、白い紋のまわりに金の輪。
      { const kl = (MAP.whole || {})['kondo-low'] || MAP.solids.find(q => q.id === 'kondo-low'); if (kl && SURF) { const y0 = kl.h1 - 0.36, n = kl.n0 - 0.285, L = kl.e1 - kl.e0, bays = Math.max(1, Math.ceil(L / 2.4));
          if (![0.1, 0.3, 0.5, 0.7, 0.9].some(f => blk(kl.e0 + L * f, n - 0.2, y0 - 0.5 - 1.9, y0))) { cquad(GOLD, V(kl.e0, n, y0 - 0.03), V(kl.e1, n, y0 - 0.03), V(kl.e1, n, y0 + 0.045), V(kl.e0, n, y0 + 0.045));
            for (let b = 0; b < bays; b++) { const ce = kl.e0 + L * (b + 0.5) / bays, cy = y0 - 0.25, k = 12; for (let i = 0; i < k; i++) { const a = i / k * 6.283, c = (i + 1) / k * 6.283;
              cquad(GOLD2, V(ce + Math.cos(a) * 0.165, n + 0.002, cy + Math.sin(a) * 0.165), V(ce + Math.cos(c) * 0.165, n + 0.002, cy + Math.sin(c) * 0.165), V(ce + Math.cos(c) * 0.215, n + 0.002, cy + Math.sin(c) * 0.215), V(ce + Math.cos(a) * 0.215, n + 0.002, cy + Math.sin(a) * 0.215)); } } } } }
      const up2 = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
      // 墓：石垣の面（北が壁）に沿って、0.8 m おきに 1 基。奥行きは壁から 0.27 m まで。
      const V0 = V, candle0 = candle;
      const grave = (e, n, f, sd, sw = false) => { /* sw：壁が東（e＝北、n＝東の面。箱と点の東西・南北を入れ替える） */ const cbox = (c, a0, a1, b0, b1, h0, h1, k = 1) => { /* 壁の側の面は描かない（見えない。1 箱 10 → 8 三角形） */ cquad(c, V(a0, b0, h0), V(a1, b0, h0), V(a1, b0, h1), V(a0, b0, h1), k * 0.86); cquad(c, V(a1, b0, h0), V(a1, b1, h0), V(a1, b1, h1), V(a1, b0, h1), k * 0.94); cquad(c, V(a0, b1, h0), V(a0, b0, h0), V(a0, b0, h1), V(a0, b1, h1), k * 0.9); cquad(c, V(a0, b0, h1), V(a0, b1, h1), V(a1, b1, h1), V(a1, b0, h1), k * 1.06); }, V = sw ? (a, b2, h) => V0(b2, a, h) : V0, candle = sw ? (a, b2, ...r) => candle0(b2, a, ...r) : candle0; const t = dh(e, n, sd), c = STONES[Math.floor(dh(n, e, sd + 1) * 5)], k = 0.85 + 0.3 * dh(e, f, sd + 2), d = 0.27; if (t < 0.16) return; stat.graves++;
        if (t < 0.52) { const hh = 0.55 + 0.35 * dh(e, n, sd + 3); cbox(c, e - 0.27, e + 0.27, n - d, n, f, f + 0.15, k * 0.92); cbox(c, e - 0.2, e + 0.2, n - 0.23, n, f + 0.15, f + 0.28, k); cbox(c, e - 0.13, e + 0.13, n - 0.19, n - 0.02, f + 0.28, f + 0.28 + hh, k * 1.05); }      // 和型
        else if (t < 0.7) { cbox(c, e - 0.19, e + 0.19, n - 0.26, n, f, f + 0.3, k); cbox(c, e - 0.14, e + 0.14, n - 0.23, n - 0.03, f + 0.3, f + 0.52, k * 1.06); const y = f + 0.52, q = [[e - 0.21, n - 0.27], [e + 0.21, n - 0.27], [e + 0.21, n], [e - 0.21, n]], ap = V(e, n - 0.13, y + 0.2);
          for (let i = 0; i < 4; i++) ctri(c, V(...q[i], y), V(...q[(i + 1) % 4], y), ap, k * [0.86, 0.95, 1, 0.9][i]); cbox(c, e - 0.05, e + 0.05, n - 0.18, n - 0.08, y + 0.14, y + 0.34, k * 1.08); }                                                         // 五輪塔
        else if (t < 0.86) { const w = 0.16 + 0.1 * dh(e, n, sd + 4), hh = 0.4 + 0.35 * dh(n, e, sd + 5); cbox(c, e - w, e + w, n - 0.17, n - 0.02, f, f + hh, k); }                                                                              // 自然石
        else { for (let i = 0; i < 3; i++) { const x = e - 0.3 + i * 0.3, hh = 0.34 + 0.06 * dh(x, n, sd + 6); cbox(c, x - 0.09, x + 0.09, n - 0.2, n - 0.04, f, f + hh, k); cbox(c, x - 0.075, x + 0.075, n - 0.19, n - 0.05, f + hh, f + hh + 0.15, k * 1.08);
            cquad(BIB, V(x - 0.085, n - 0.205, f + hh - 0.13), V(x + 0.085, n - 0.205, f + hh - 0.13), V(x + 0.085, n - 0.205, f + hh), V(x - 0.085, n - 0.205, f + hh)); } }                                                                         // 地蔵 3 体（赤い前掛け）
        if (t < 0.7 && dh(e, n, sd + 7) < 0.45) for (let i = 0; i < 1 + Math.floor(dh(n, e, sd + 8) * 3); i++) { const x = e - 0.2 + i * 0.13 + 0.3 * (dh(e, i, sd) - 0.5), hh = 1.35 + 0.55 * dh(x, n, sd + 9); cbox(SOTOBA, x - 0.04, x + 0.04, n - 0.02, n - 0.002, f, f + hh, 0.8 + 0.3 * dh(x, f, sd)); } // 卒塔婆
        if (t < 0.7 && dh(n, e, sd + 10) < 0.3) { const x = e + (dh(e, n, sd + 11) < 0.5 ? -0.21 : 0.21); candle(x, n - 0.22, f + 0.15, 0.08 + 0.08 * dh(x, n, sd)); glowAt.push(sw ? [n - 0.22, x, f + 0.4, 0.4] : [x, n - 0.22, f + 0.4, 0.4]); } };
      for (const [id, e0, e1] of [['hill-1', 77.2, 90.6], ['hill-2', 76.8, 93.0], ['hill-3', 76.8, 93.0]]) { const hb = MAP.solids.find(q => q.id === id); if (!hb) continue; const n = hb.n0;
        for (let e = e0, i = 0; e <= e1; e += 0.8, i++) { const ee = e + (dh(e, n, 1) - 0.5) * 0.16, f = floorAt(ee, n - 0.15, hb.h1 - 0.5); if (f < -1 || blk(ee, n - 0.15, f + 0.02, f + 1.2) || blk(ee - 0.25, n - 0.15, f + 0.02, f + 1.2) || blk(ee + 0.25, n - 0.15, f + 0.02, f + 1.2)) continue;
          if (DFADE && dh(e, n, 77) > 0.3 + 0.7 * up2(e, e0, e0 + 6)) continue; // 墓は段の西の端からまばらに始まり、6 m で元の密度に
          grave(ee, n, f, 40 + i); } }
      // 12/11：墓が壁ぎわの 1 列だけだった → 段を囲む崖にも沿わせて「コの字」に（東の崖＝3 段とも・北の崖＝上の段の西側）。同じ壁ぎわ 0.27 m の決まり。?districtMore=0 で前。
      if (DMORE) { stat.graves2 = 0; const k0 = stat.graves, ce = MAP.solids.find(q => q.id === 'cliff-e-hill'), cn = MAP.solids.find(q => q.id === 'cliff-n-hill');
        if (ce) for (const [id, pad0, pad1] of [['hill-1', 0.5, 0.75], ['hill-2', 0.5, 0.75], ['hill-3', 0.5, 0.9]]) { const hb = MAP.solids.find(q => q.id === id); if (!hb) continue; const E = ce.e0;
          for (let n = hb.n0 + pad0, i = 0; n <= Math.min(hb.n1, ce.n1 - 0.6) - pad1; n += 1.0, i++) { const nn = n + (dh(n, E, 2) - 0.5) * 0.16, f = floorAt(E - 0.15, nn, hb.h1 + 0.1); if (Math.abs(f - hb.h1) > 0.01 || [0, -0.25, 0.25].some(d => blk(E - 0.15, nn + d, f + 0.02, f + 1.2))) continue; grave(nn, E, f, 140 + i, true); } }
        if (cn) { const hb = MAP.solids.find(q => q.id === 'hill-3'), N = cn.n0; if (hb) for (let e = 77.0, i = 0; e <= 93.0; e += 1.0, i++) { if (e > 81.5 && e < 91.5) continue; /* 奥の院の裏のすき間には置かない */ const ee = e + (dh(e, N, 3) - 0.5) * 0.16, f = floorAt(ee, N - 0.15, hb.h1 + 0.1); if (Math.abs(f - hb.h1) > 0.01 || [0, -0.25, 0.25].some(d => blk(ee + d, N - 0.15, f + 0.02, f + 1.2))) continue; grave(ee, N, f, 180 + i); } }
        stat.graves2 = stat.graves - k0; }
      MAP.districtStat = stat;
    }
    // 12/10 夜（本人「プレイ中重くなってる気がする」）：前は寺ぜんたいの飾りが 1 メッシュで、画面の外の竹や墓も毎回描いていた。
    //   三角形の中心で 6 つの区画（東西 3 × 南北 2）に分け、見えない区画は描かない。材質は 1 つ・名前も同じ（temple-dress-district）。
    if (dz.pos.length) { const mat = new Standard({ color: 0xffffff, roughness: 1, side: 2, flatShading: true, vertexColors: true }), cell = new Map();
      for (let i = 0; i < dz.pos.length; i += 9) { const x = (dz.pos[i] + dz.pos[i + 3] + dz.pos[i + 6]) / 3, z = (dz.pos[i + 2] + dz.pos[i + 5] + dz.pos[i + 8]) / 3, k = (x < -14 ? 0 : x < 14 ? 1 : 2) + (z < 0 ? 0 : 3);
        let c = cell.get(k); if (!c) cell.set(k, c = { pos: [], nor: [], col: [] }); for (let j = i; j < i + 9; j++) { c.pos.push(dz.pos[j]); c.nor.push(dz.nor[j]); c.col.push(dz.col[j]); } }
      for (const c of cell.values()) { const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(c.pos), 3)); geo.setAttribute('normal', new Float32Attribute(new Float32Array(c.nor), 3)); geo.setAttribute('color', new Float32Attribute(new Float32Array(c.col), 3));
        const mesh = new Mesh(geo, mat); mesh.name = 'temple-dress-district'; game.ue.add(mesh); }
      MAP.districtTris = dz.pos.length / 9; MAP.districtCells = cell.size; }
    // ── 12/14 その 4（本人「7 と 10 直す」）：崖の外の地形と雲。?tv=look16 で前。docs/TEMPLE_LOOK_2026-12-14.md の 9 章 ──
    //   7「お盆の縁」＝まっすぐな崖の上に、同じ高さの木が一列。→ (a) 崖の上端をぎざぎざの岩にする（高さ 0〜約 2 m）(b) 崖の外に岩山を 5 つ（西・南西・南東・東・北西。高さ 15〜24 m・杉が生える）。
    //     日の昇る北〜北東と、開幕の滑空の正面（南の E 26〜46＝参道の谷）は空けておく。
    //   10「雲海が見えない」＝雲海は崖より低く、塀の中からは空しか見えなかった。→ (c) 崖の外を、崖の上端の高さ（9.9 m）の雲の床でぐるりと埋め、(d) その上に雲の峰（丸い塊 36 か所・頂 11.5〜17 m）。
    //     塀の中からは崖と木立の上に雲の峰がのぞき、屋根の上からは雲海が遠くの山まで続いて見える。寺は雲海に空いた窪みになる。
    //   全部が崖（当たり 10 m 以上・その上は 40 m まで見えない壁）の外＝行けない所。当たり・経路は足していない。雲は 1 メッシュ（描画 +1）、岩と杉は今あるまとまりに足す。
    const L16 = L15 && !TV.has('look16'), l16 = { crags: 0, massifs: 0, trees: 0, clouds: 0 }; let cloudBuf = null;
    if (L16) { const h3 = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
      const sm = (a, b, c) => { const i = Math.floor(a), f = a - i, u = f * f * (3 - 2 * f); return h3(i, b, c) * (1 - u) + h3(i + 1, b, c) * u; };   // 1 次元のなめらかな乱数
      const B = MAP.bounds, IE0 = B.e[0] + 2, IE1 = B.e[1] - 2, IN0 = B.n[0] + 2, IN1 = B.n[1] - 2;                                                      // 崖の外の面（-24・94・2・62）
      const outside = (e, n) => Math.max(IE0 - e, e - IE1, IN0 - n, n - IN1);                                                                         // 崖の外の面からの距離（内側は負）
      // (a) 崖の上端の岩：崖の箱の厚み（0.6 m）の中ほどから外へ 1.6 m の間に、ぎざぎざの稜線。内側の面より内へは出さない。
      for (const r of MAP.solids) if (/^cliff/.test(r.id) && !r.hidden) { const long = r.e1 - r.e0 > r.n1 - r.n0, a0 = long ? r.e0 : r.n0, a1 = long ? r.e1 : r.n1, mid = long ? (r.n0 + r.n1) / 2 : (r.e0 + r.e1) / 2;
        const sg = long ? (mid < 32 ? -1 : 1) : (mid < 36 ? -1 : 1), k = Math.max(2, Math.round((a1 - a0) / 1.7)), top = r.h1, sd = Math.round(mid * 7 + top);
        const P = (al, out, y) => long ? V(al, mid + sg * out, y) : V(mid + sg * out, al, y);
        const hgt = i => { const t = a0 + (a1 - a0) * i / k, edge = Math.min(1, Math.min(i, k - i) / 2), gate = long && sg < 0 && t > 27 && t < 45 ? 0.35 : 1; // 南の参道の正面は低く（開幕の滑空の正面）
          return edge * gate * 0.7 * Math.max(0, 2.9 * sm(t * 0.21, sd, 1) + 1.1 * sm(t * 0.83, sd, 2) - 1.25 + (h3(i, sd, 3) > 0.86 ? 0.7 : 0)); }; // ×0.7：崖の石の塗りは画素の計算が重い。岩の面積を減らす（西の視点の描画 +10〜12% の主因）
        for (let i = 0; i < k; i++) { const t0 = a0 + (a1 - a0) * i / k, t1 = a0 + (a1 - a0) * (i + 1) / k, h0 = hgt(i), h1 = hgt(i + 1); if (h0 + h1 < 0.05) continue;
          const j0 = (h3(i, sd, 4) - 0.5) * 0.5, j1 = (h3(i + 1, sd, 4) - 0.5) * 0.5;
          quad('rockface', P(t0, 0, top - 0.05), P(t1, 0, top - 0.05), P(t1, 0.35 + j1, top + h1), P(t0, 0.35 + j0, top + h0));                              // 内側の斜面
          quad('rockface', P(t0, 0.35 + j0, top + h0), P(t1, 0.35 + j1, top + h1), P(t1, 1.7, top - 0.3), P(t0, 1.7, top - 0.3)); l16.crags++; } }           // 外側の斜面
      cloudBuf = { pos: [], col: [] }; const cv3 = (p, c) => { cloudBuf.pos.push(p[0], p[1], p[2]); if (Array.isArray(c)) cloudBuf.col.push(c[0], c[1], c[2]); else cloudBuf.col.push(c, c, c); }, ctri3 = (a, b, c, ca, cb, cc) => { cv3(a, ca); cv3(b, cb); cv3(c, cc); };
      // 岩山の面は、崖の石の塗り（画素ごとの計算が重い）ではなく、雲と同じ軽いメッシュに焼いた色で描く（遠景の山と同じ作り）：1 回めは崖の塗りで描いて、西の視点の描画が +14〜16% になった。
      const rockTri = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const lit = 0.5 + 0.5 * Math.max(0, (nx * 0.35 + ny * 0.8 + nz * -0.48) / l), tone = 0.86 + 0.28 * h3(a[0], a[2], 31), k = lit * tone, col = [0.4 * k, 0.345 * k, 0.33 * k]; cv3(a, col); cv3(b, col); cv3(c, col); };
      // (b) 岩山：[中心 E, N, 半径 E, N, 高さ, 種]。崖の外 7 m より先だけ（手前の木立と霧の後ろ）。6 m のます。裾は雲の床（9.9 m）の下へ沈める。
      const MASS = [[-50, 30, 20, 34, 24, 1], [-2, -24, 27, 17, 20, 2], [72, -23, 29, 17, 23, 3], [116, 18, 17, 24, 19, 4], [-14, 88, 22, 15, 15, 5]];
      const cedar = (e, n, h0, r, ht) => { const k = 6, rot = h3(e, n, 1) * 6.28; for (let t = 0; t < 3; t++) { const yb = h0 + ht * [0.1, 0.36, 0.6][t], yt = h0 + ht * [0.56, 0.8, 1.0][t], rr = r * [1.0, 0.74, 0.48][t], tip = V(e, n, yt);
          const rim = Array.from({ length: k }, (_, i) => { const a = rot + i / k * Math.PI * 2 + t * 0.45, q = rr * (0.74 + 0.4 * h3(e + i, n + t, 3)); return V(e + Math.cos(a) * q, n + Math.sin(a) * q, yb); });
          /* 岩山の杉も軽いメッシュに焼いた色で（針葉の塗りと揺れは掛けない。遠いので差は見えない。1 回めは杉の塗りで西の視点が +11% のままだった） */ for (let i = 0; i < k; i++) { const sh2 = (0.72 + 0.4 * h3(i, t, e)) * (0.85 + 0.12 * t), c2 = [0.15 * sh2, 0.235 * sh2, 0.16 * sh2]; cv3(rim[i], c2); cv3(rim[(i + 1) % k], c2); cv3(tip, [c2[0] * 1.15, c2[1] * 1.15, c2[2] * 1.15]); } } l16.trees++; };
      for (const [ce, cn, re, rn, pk, sd] of MASS) { const C = 6, hAt = (e, n) => { const de = (e - ce) / re, dn = (n - cn) / rn, d2 = de * de + dn * dn; if (d2 > 2.4) return 0;
            const ridge = 0.72 + 0.5 * sm(e * 0.09 + 3, sd, 7) * sm(n * 0.09 + 5, sd, 8) + 0.22 * sm((e + n) * 0.21, sd, 9); return 6.5 + (pk - 6.5) * Math.exp(-d2 * 1.5) * ridge; };
        for (let e = ce - re * 1.5; e < ce + re * 1.5; e += C) for (let n = cn - rn * 1.5; n < cn + rn * 1.5; n += C) { const q = [[e, n], [e + C, n], [e + C, n + C], [e, n + C]];
          if (q.some(([a, b]) => outside(a, b) < 7)) continue; const hs = q.map(([a, b]) => hAt(a, b)); if (Math.max(...hs) < 10.2) continue;
          const p = q.map(([a, b], i) => V(a, b, hs[i])); rockTri(p[0], p[2], p[1]); rockTri(p[0], p[3], p[2]);
          const te = e + C * (0.2 + 0.6 * h3(e, n, sd)), tn = n + C * (0.2 + 0.6 * h3(n, e, sd)), th = hAt(te, tn); if (th > 11 && h3(e, n, sd + 20) < 0.62) cedar(te, tn, th - 0.6, 1.7 + 1.2 * h3(e, n, sd + 21), 5.5 + 4.5 * h3(n, e, sd + 22)); }
        l16.massifs++; }
      // (c)(d) 雲の床と雲の峰（1 メッシュ・頂点ごとの濃淡。色は毎フレーム霧の色から＝夜は藍・夜明けは桃）。
      { const FY = 9.9, rings = [0.3, 28, 70, 125], R = d => [[IE0 - d, IN0 - d], [IE1 + d, IN0 - d], [IE1 + d, IN1 + d], [IE0 - d, IN1 + d]], sh = [0.8, 0.86, 0.92, 1.0];
        for (let r = 0; r + 1 < rings.length; r++) { const a = R(rings[r]), b = R(rings[r + 1]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, A = V(a[i][0], a[i][1], FY), Bq = V(a[j][0], a[j][1], FY), Cq = V(b[j][0], b[j][1], FY - [0.6, 3, 11][r]), D = V(b[i][0], b[i][1], FY - [0.6, 3, 11][r]); /* 外へ行くほど沈める（端を線に見せない。その先は遠景の雲海） */
            { const Aa = V(a[i][0], a[i][1], FY - [0, 0.6, 3][r]), Ba = V(a[j][0], a[j][1], FY - [0, 0.6, 3][r]); ctri3(Aa, Cq, Ba, sh[r], sh[r + 1], sh[r]); ctri3(Aa, D, Cq, sh[r], sh[r + 1], sh[r + 1]); } } } }
      const puff = (e, n, y0, rx, rz, ht, tall) => { const k = 8, up = i => { const a = (i + 0.5) / k * Math.PI * 2; return V(e + Math.cos(a) * rx * 0.46, n + Math.sin(a) * rz * 0.46, y0 + ht * 0.9); }, mid = i => { const a = i / k * Math.PI * 2; return V(e + Math.cos(a) * rx * 0.78, n + Math.sin(a) * rz * 0.78, y0 + ht * 0.62); }, low = i => { const a = i / k * Math.PI * 2; return V(e + Math.cos(a) * rx, n + Math.sin(a) * rz, y0); }, top = V(e, n, y0 + ht);
        for (let i = 0; i < k; i++) { const j = (i + 1) % k; ctri3(low(i), mid(j), low(j), 0.8, 0.95, 0.8); ctri3(low(i), mid(i), mid(j), 0.8, 0.95, 0.95);
          if (tall) { ctri3(mid(i), up(i), mid(j), 0.95, 1.04, 0.95); ctri3(mid(j), up(i), up(j), 0.95, 1.04, 1.04); ctri3(up(i), top, up(j), 1.04, 1.1, 1.04); } else ctri3(mid(i), top, mid(j), 0.95, 1.06, 0.95); } };
      // 雲の塔：木立（頂 15〜19 m）より高く（頂 27〜43 m）、地面からも崖と木立の上にのぞく。[E, N, 幅, 高さ]。北（日の出の側）と南の参道の正面は低いまま。
      for (const [te, tn, w, h] of [[120, 52, 19, 34], [132, 30, 14, 22], [114, -10, 17, 30], [40, -30, 13, 12], [-32, -14, 18, 30], [-60, 66, 17, 30], [-46, 6, 12, 18], [64, 92, 13, 9], [10, 96, 12, 8]]) {
        puff(te, tn, 9.2, w, w * 0.85, h * 0.55, true); puff(te + w * 0.28, tn - w * 0.2, 9.2 + h * 0.3, w * 0.62, w * 0.55, h * 0.7, true); puff(te - w * 0.4, tn + w * 0.25, 9.2, w * 0.7, w * 0.6, h * 0.42, true); l16.clouds++; }
      for (let i = 0; i < 400 && l16.clouds < 36; i++) { const a = h3(i, 1, 61) * Math.PI * 2, d = 12 + 62 * h3(i, 2, 62), ce = 35 + Math.cos(a) * (59 + d + 14) * 1.0, cn = 32 + Math.sin(a) * (30 + d + 10);
        const o = outside(ce, cn); if (o < 11 || o > 85) continue; if (MASS.some(([me, mn, re, rn]) => Math.pow((ce - me) / re, 2) + Math.pow((cn - mn) / rn, 2) < 0.9)) continue;
        const north = cn > IN1, s = 0.8 + 0.7 * h3(i, 3, 63), ht = (north ? 2.2 : 3.2) * s + 0.02 * o;                                                       // 北（日の昇る側）は低く
        puff(ce, cn, 9.4, 7.5 * s, 6 * s, ht); puff(ce + 5.5 * s * (h3(i, 4, 64) - 0.5) * 2, cn + 4.5 * s * (h3(i, 5, 65) - 0.5) * 2, 9.4, 5 * s, 4.4 * s, ht * 0.72); puff(ce - 4 * s, cn + 3 * s * (h3(i, 6, 66) - 0.5), 9.4, 4.2 * s, 3.8 * s, ht * 0.55); l16.clouds++; } }
    MAP.look16 = L16 ? l16 : null; MAP.look17 = L17 ? l17 : null;
    const gold = new Standard({ color: 0xc9a23c, roughness: 0.5, metalness: 0.4 });
    for (const [k, mat] of [['sand', new Standard({ color: 0xd9d4c8, roughness: 1 })], ['crag', new Standard({ color: 0x3f4140, roughness: 1, side: 2 })], ['path', new Standard({ color: 0x9a948a, roughness: 0.95 })], ['pathline', new Standard({ color: 0x6f6a62, roughness: 1 })], ['lamp', new game.Geom.Basic({ color: 0xffb35c, side: 2 })], ['cloth', new Standard({ color: 0xb02a22, roughness: 0.9, side: 2 })], ['mark', new Standard({ color: 0xffa21f, roughness: 0.9, side: 2 })], ['ventmark', new game.Geom.Basic({ color: 0xffa21f, side: 2 })], ['moss', new Standard({ color: 0x5d7343, roughness: 1, side: 2 })], ['pine', new Standard({ color: 0x3f5a3c, roughness: 1, side: 2, flatShading: true })], ['vermil', new Standard({ color: 0xc8402a, roughness: 0.8, side: 2 })], ['roof', mats.roof], ['wall', mats.wall], ['gold', gold], ['ridge', new Standard({ color: SKIN ? 0x2f2c2a : 0x8c96a2, roughness: 0.8, side: 2 })], ['post', new Standard({ color: 0x8a3524, roughness: 0.9, side: 2 })], ['stone', new Standard({ color: COLORS.stone, roughness: 0.95, side: 2 })], ['leaf', new Standard(SURF ? { color: 0x46613f, roughness: 1, side: 2, flatShading: true } : { color: 0x64805c, roughness: 0.95, side: 2 })], ['deck', new Standard({ color: 0x5a3e2e, roughness: 0.8, side: 2 })], ['bark', new Standard({ color: 0x5b4636, roughness: 1, side: 2 })], ['maku', new Standard({ color: 0x4b2f5e, roughness: 0.95, side: 2 })], ['rope', new Standard({ color: 0x9c8458, roughness: 1, side: 2, flatShading: true })], ['wood', new Standard({ color: 0x8a6a48, roughness: 0.9, side: 2 })], ['wains', new Standard({ color: 0x4a3a2c, roughness: 0.95, side: 2 })], ['renji', new Standard({ color: 0x587a62, roughness: 0.9, side: 2 })], ['inwall', new Standard({ color: 0xa08465, roughness: 0.95, side: 2, emissive: 0x160f08 })], ['urushi', new Standard({ color: 0x3c1a14, roughness: 0.32, metalness: 0.1, side: 2 })], ['ceil', new Standard({ color: 0x8f7050, roughness: 0.9, side: 2, emissive: 0x1a120a })], ['gilt', new Standard({ color: 0xd2a842, roughness: 0.45, metalness: 0.35, emissive: 0x4a3410 })], ['rockface', new Standard({ color: COLORS.rock, roughness: 1, side: 2, flatShading: true })]]) { if (!buf[k].pos.length) continue;
      if (!buf[k].pos.length) continue; const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(buf[k].pos), 3)); geo.setAttribute('normal', new Float32Attribute(new Float32Array(buf[k].nor), 3));
      const m = k === 'roof' ? new Standard({ color: COLORS.roof, roughness: 0.85, side: 2 }) : k === 'wall' ? new Standard({ color: COLORS.wall, roughness: 0.95, side: 2 }) : mat;
      const mesh = new Mesh(geo, m); mesh.name = 'temple-dress-' + k; game.ue.add(mesh); }
    MAP.look14 = L14 ? l14 : null; if (L15) { for (const f of MAP.footprint || []) if (f.room && /の中$/.test(f.what || '')) l15.indoor.push(f.room.slice(0, 4)); } MAP.look15 = L15 ? l15 : null;
    if (cloudBuf && cloudBuf.pos.length) { const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(cloudBuf.pos), 3)); geo.setAttribute('color', new Float32Attribute(new Float32Array(cloudBuf.col), 3));
      const mat = new game.Geom.Basic({ vertexColors: true, side: 2 }), mesh = new Mesh(geo, mat); mesh.name = 'temple-clouds'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false;
      // 色は霧（＝空の地平）の色を少し明るくしたもの。暗い夜は藍、夜明けは桃。値が変わったときだけ書く。
      let last = -1; mesh.onBeforeRender = () => { const f = game.ue.fog && game.ue.fog.color; if (!f) return; const key = f.r + f.g * 7 + f.b * 49; if (key === last) return; last = key; { const l = (f.r + f.g + f.b) / 3 * 1.22; mat.color.setRGB(Math.min(1, f.r * 0.6 + l * 0.4 * 0.98 + 0.02), Math.min(1, f.g * 0.6 + l * 0.4 * 0.97 + 0.02), Math.min(1, f.b * 0.6 + l * 0.4 * 1.1 + 0.03)); } }; // 霧の色を 4 割だけ白っぽい藤色へ（空の地平と遠景の山の色に寄せる）
      game.ue.add(mesh); MAP.cloudTris = cloudBuf.pos.length / 9; }
    if (shadeBuf.pos.length) { const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(shadeBuf.pos), 3)); geo.setAttribute('aShade', new Float32Attribute(new Float32Array(shadeBuf.s), 1));
      const mat = new game.Geom.Basic({ color: 0x3b2c2a, transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aShade; varying float vShade;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = aShade;');
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vShade;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= ' + (L14 ? '0.8 * pow(vShade, 1.15)' : '0.6 * pow(vShade, 1.4)') + ';'); };
      mat.customProgramCacheKey = () => 'temple-wallshade-v' + (L14 ? 2 : 1);
      const mesh = new Mesh(geo, mat); mesh.name = 'temple-wall-shade'; mesh.renderOrder = 1; mesh.castShadow = mesh.receiveShadow = false; game.ue.add(mesh); }
    // 12/30：絵（Float32Array）に写し終えた組み立て用の配列を空にする。まわりの関数がつかんでいて、ページを開いている間ずっと約 20 MB 残っていた（docs/PAGE_MEMORY_2026-12-30.md）
    if (!/[?&]release=0(&|$)/.test(root.location?.search || '')) for (const box of [...Object.values(buf), dz, shadeBuf, cloudBuf]) for (const k in box || {}) if (Array.isArray(box[k])) box[k] = [];
    // v18：夜の灯り。提灯・灯籠のまわりに柔らかい光の輪（縦 2 枚・横 1 枚の板を十字に組んだもの。全部で 1 回の描画）。
    //   明るさは空に見えている夜の進み（dawn-clock.js の progress）で決める：夜は強く、朝焼けで消える。時計が無いとき（ホーム・?tv=nodawn）は出さない。
    if (glowAt.length && game.Geom.CanvasTexture && !TV.has('noglow')) {
      const size = 64, cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      const OLDG = TV.has('oldsurface'); /* 12/04：丸い光は芯を抑えて橙に寄せる（白く飛ばない） */
      for (const [t, c] of OLDG ? [[0, 'rgba(255,214,150,1)'], [0.18, 'rgba(255,170,90,0.55)'], [0.5, 'rgba(255,140,60,0.14)'], [1, 'rgba(255,120,40,0)']] : [[0, 'rgba(255,184,104,0.8)'], [0.2, 'rgba(255,146,64,0.42)'], [0.5, 'rgba(240,110,40,0.12)'], [1, 'rgba(230,90,30,0)']]) gr.addColorStop(t, c); cx.fillStyle = gr; cx.fillRect(0, 0, size, size);
      const P = [], U = [], C = [];
      // 12/04：カメラに向く 1 枚の板（丸い光）。十字の 3 枚だと、斜めから見ると板の縁が筋になり「きらめき」に見えた。?tv=oldsurface で前。
      if (!TV.has('oldsurface')) for (const [e, n, h, r] of glowAt) { const [x, y, z] = at(e, n, h);
        for (const k of [0, 1, 2, 0, 2, 3]) { const u = k === 1 || k === 2 ? 1 : 0, v = k >= 2 ? 1 : 0; P.push(x, y, z); U.push(u, v); C.push((u * 2 - 1) * r * 1.25, (v * 2 - 1) * r * 1.25); } }
      else for (const [e, n, h, r] of glowAt) { const [x, y, z] = at(e, n, h);
        for (const [ax, ay, az, bx, by, bz] of [[r, 0, 0, 0, r, 0], [0, 0, r, 0, r, 0], [r, 0, 0, 0, 0, r]]) {
          const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + ax * u + bx * v, y + ay * u + by * v, z + az * u + bz * v]);
          for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...q[k]); U.push(k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0); } } }
      const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(P), 3)); geo.setAttribute('uv', new Float32Attribute(new Float32Array(U), 2));
      const tex = new game.Geom.CanvasTexture(cv); if (C.length) tex.colorSpace = 'srgb'; /* 12/04：色を sRGB として読む（線形のままだと白っぽい光になった） */
      const mat = new game.Geom.Basic({ map: tex, transparent: true, depthWrite: false, side: 2 }); mat.blending = 2; mat.fog = false; mat.opacity = 0;
      if (C.length) { geo.setAttribute('aCorner', new Float32Attribute(new Float32Array(C), 2));
        mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec2 aCorner;\nvoid main() {')
          .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); mvPosition.xyz *= max(0.0, 1.0 - 0.3 / length(mvPosition.xyz)); mvPosition.xy += aCorner * smoothstep(0.7, 2.8, length(mvPosition.xyz)); gl_Position = projectionMatrix * mvPosition;'); };
        // 12/26：カメラのすぐ前の灯りは光を小さくする（かわしのカメラが吊り灯籠の横を通ると、画面が白く飛んだ）
        mat.customProgramCacheKey = () => 'temple-glow-billboard-v2'; mat.side = 0; }
      const glow = new Mesh(geo, mat); glow.name = 'temple-lamp-glow'; glow.renderOrder = 2; glow.frustumCulled = false; glow.castShadow = glow.receiveShadow = false;
      const level = () => { const c = root.skyDawnClock, p = c && c.progress ? c.progress() : null; if (p == null) return 0; /* 空に見えている夜の進み（dawn-clock.js） */ const k = Math.min(1, Math.max(0, (p - 0.35) / 0.55)); return 0.95 * (1 - k * k * (3 - 2 * k)); };
      glow.onBeforeRender = () => { mat.opacity = level(); };
      game.ue.add(glow); MAP.glowCount = glowAt.length;
      // 12/05（A4）：灯りの下の床の照り返し（橙の円・加算・1 メッシュ・1 回の描画）。明るさは丸い光と同じ（夜は出て、朝焼けで消える）。床から 7 cm 上（基壇の上は石の飾りの面が少し上にある）。
      //   色は灯りと同じ暖色のまま（本人の判断：提灯は暖色）、芯でも足すのは少し。暗くはしない（加算）。?tv=nopool で無し。
      if (poolAt.length) { const pc = document.createElement('canvas'); pc.width = pc.height = 64; const px = pc.getContext('2d'), pg = px.createRadialGradient(32, 32, 0, 32, 32, 32);
        for (const [t, c] of [[0, 'rgba(255,150,70,0.85)'], [0.3, 'rgba(245,130,58,0.5)'], [0.65, 'rgba(225,105,45,0.16)'], [1, 'rgba(200,90,40,0)']]) pg.addColorStop(t, c); px.fillStyle = pg; px.fillRect(0, 0, 64, 64);
        const PP = [], PU = [], PA = [];
        for (const [e, n, f, rs, a] of poolAt) { const c = at(e, n, f + 0.07), pt = i => { const t = (i % 16) * Math.PI / 8, r = rs[i % 16]; return [at(e + Math.cos(t) * r, n + Math.sin(t) * r, f + 0.07), 0.5 + 0.25 * Math.cos(t) * r, 0.5 + 0.25 * Math.sin(t) * r]; };
          for (let i = 0; i < 16; i++) { const p0 = pt(i), p1 = pt(i + 1); if (!rs[i] && !rs[(i + 1) % 16]) continue; PP.push(...c, ...p1[0], ...p0[0]); PU.push(0.5, 0.5, p1[1], p1[2], p0[1], p0[2]); PA.push(a, a, a); } }
        const pgeo = new BufferGeometry(); pgeo.setAttribute('position', new Float32Attribute(new Float32Array(PP), 3)); pgeo.setAttribute('uv', new Float32Attribute(new Float32Array(PU), 2)); pgeo.setAttribute('aPool', new Float32Attribute(new Float32Array(PA), 1));
        const ptex = new game.Geom.CanvasTexture(pc); ptex.colorSpace = 'srgb';
        const pmat = new game.Geom.Basic({ map: ptex, transparent: true, depthWrite: false, side: 2 }); pmat.blending = 2; pmat.fog = false; pmat.opacity = 0; pmat.polygonOffset = true; pmat.polygonOffsetFactor = -2; pmat.polygonOffsetUnits = -2;
        pmat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aPool; varying float vPool;\nvoid main() { vPool = aPool;');
          sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vPool;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor *= vPool;'); };
        pmat.customProgramCacheKey = () => 'temple-lamp-pool';
        const pools = new Mesh(pgeo, pmat); pools.name = 'temple-lamp-pool'; pools.renderOrder = 1; pools.castShadow = pools.receiveShadow = false;
        pools.onBeforeRender = () => { pmat.opacity = level(); };
        game.ue.add(pools); MAP.poolCount = poolAt.length; MAP.poolAt = poolAt.map(([e, n, f]) => [e, n, f]); } }
    // 12/05：谷の霧。崖（高さ 10〜18 m）の外に、ゆっくり流れる薄い霧の層を 2 枚（高さ 10.4 m・12 m。当たりなし・崖の外は入れない）。
    //   崖の上の杉の木立の根もとが霧に沈む（奥行き）。崖より低いと、どこから見ても崖に隠れて見えなかった。境内の中には出さない。?tv=nomist で無し。
    if (SURF && !TV.has('nomist')) { const E0 = MAP.bounds.e[0] + 2, E1 = MAP.bounds.e[1] - 2, N0 = MAP.bounds.n[0] + 2, N1 = MAP.bounds.n[1] - 2, P = [], A = [], Uv = [];
      const R = d => [[E0 - d, N0 - d], [E1 + d, N0 - d], [E1 + d, N1 + d], [E0 - d, N1 + d]], rings = [[3, 0], [12, 1], [55, 1], [95, 0]];
      for (const [y, op] of [[10.4, 1], [12.0, 0.55]]) for (let r = 0; r + 1 < rings.length; r++) { const a = R(rings[r][0]), b = R(rings[r + 1][0]);
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = [[a[i], rings[r][1]], [a[j], rings[r][1]], [b[j], rings[r + 1][1]], [b[i], rings[r + 1][1]]];
          for (const k of [0, 1, 2, 0, 2, 3]) { const [[e, n], al] = q[k]; P.push(...at(e, n, y)); A.push(al * op); Uv.push(e / 46, n / 46 + y); } } }
      // 12/14 その 3（10）：塀の中から雲海が見えなかった。崖の上の霧を、崖の縁から内側へこぼれさせる（滝雲）：崖の内側の面の 1.3 m 手前に、上端 10.5 m から 2.9 m 下へ消えていく幕。
      //   同じ材質・同じ 1 回の描画に足すだけ。幕の下端は 7.6 m＝走れる築地塀の上（3.5 m）の頭より上。
      if (L15) { const a = R(-1.9), b = R(1.5), yT = 10.5, yB = 7.6, push = (e, n, y, al) => { P.push(...at(e, n, y)); A.push(al); Uv.push((e + n) / 30, y / 9 + (e - n) / 46); };
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, len = Math.hypot(a[j][0] - a[i][0], a[j][1] - a[i][1]), k = Math.max(1, Math.round(len / 6));
          for (let q = 0; q < k; q++) { const L = t => [a[i][0] + (a[j][0] - a[i][0]) * t, a[i][1] + (a[j][1] - a[i][1]) * t], M = t => [b[i][0] + (b[j][0] - b[i][0]) * t, b[i][1] + (b[j][1] - b[i][1]) * t], t0 = q / k, t1 = (q + 1) / k;
            const w0 = 0.55 + 0.45 * Math.sin(q * 1.7 + i * 2.1), w1 = 0.55 + 0.45 * Math.sin((q + 1) * 1.7 + i * 2.1); // 幕の濃さを 6 m ごとに変える（一様な帯にしない）
            for (const [pt, y, al] of [[L(t0), yB, 0], [L(t1), yB, 0], [L(t1), yT, 0.8 * w1], [L(t0), yB, 0], [L(t1), yT, 0.8 * w1], [L(t0), yT, 0.8 * w0],
              [L(t0), yT, 0.8 * w0], [L(t1), yT, 0.8 * w1], [M(t1), yT + 0.3, 0.9], [L(t0), yT, 0.8 * w0], [M(t1), yT + 0.3, 0.9], [M(t0), yT + 0.3, 0.9]]) push(pt[0], pt[1], y, al); l15.spill++; } } }
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, 128, 128); cx.globalCompositeOperation = 'lighter'; /* alphaMap は緑の値を読む */ let sd = 11; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 70; i++) { const x = rn() * 128, y = rn() * 128, r = 10 + rn() * 26, a = 0.08 + rn() * 0.14; for (const ox of [-128, 0, 128]) for (const oy of [-128, 0, 128]) {
        const g = cx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = g; cx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } }
      const tex = new game.Geom.CanvasTexture(cv); tex.wrapS = tex.wrapT = 1000;
      const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(P), 3)); geo.setAttribute('uv', new Float32Attribute(new Float32Array(Uv), 2)); geo.setAttribute('aMist', new Float32Attribute(new Float32Array(A), 1));
      geo.setAttribute('normal', new Float32Attribute(new Float32Array(P.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
      const mat = new Standard({ color: 0xdfe4ee, roughness: 1, transparent: true, depthWrite: false, side: 2, alphaMap: tex }); const U = { uMistT: { value: 0 } };
      mat.onBeforeCompile = sh => { sh.uniforms.uMistT = U.uMistT; sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aMist; varying float vMist; uniform float uMistT;\nvoid main() {').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMist = aMist;\n#ifdef USE_ALPHAMAP\n vAlphaMapUv += vec2(uMistT * ' + (L15 ? '0.012, uMistT * 0.007' : '0.006, uMistT * 0.002') + ');\n#endif');
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vMist;\nvoid main() {').replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n diffuseColor.a *= vMist * 2.3;'); };
      mat.customProgramCacheKey = () => 'temple-mist-v' + (L15 ? 2 : 1);
      mat.forceSinglePass = false;   // 12/24：両面＋半透明を 2 回に分けて描く、前からの見え方のまま（three-core.js の既定は 1 回にした。霧だけは絵が変わる）
      const mist = new Mesh(geo, mat); mist.name = 'temple-mist'; mist.renderOrder = 1; mist.frustumCulled = false; mist.castShadow = mist.receiveShadow = false;
      mist.onBeforeRender = () => { U.uMistT.value = performance.now() / 1000 % 10000; }; game.ue.add(mist); MAP.mist = P.length / 9; }
  }

  // v19：鐘の見せ方。撞いた瞬間、鐘楼の床から輪が 0.5 秒で 10 m まで広がる。次に撞けるときは鐘のまわりが暖かく光る（撞いた後の 60 秒は消える）。
  //   どちらも 1 枚ずつの加算合成。昼でも見える（夜の灯りとは別）。
  function bellFx(game) {
    const B = MAP.bell, bell = root.skyTempleBell, G = game.Geom; if (!B || !bell || !G.Torus || !G.CanvasTexture) return;
    const [cx, , cz] = at(B.e, B.n, 0);
    const wm = new G.Basic({ color: 0xfff0d0, transparent: true, depthWrite: false }); wm.blending = 2; wm.fog = false; wm.opacity = 0;
    const wave = new G.Mesh(new G.Torus(1, 0.08, 6, 64), wm); wave.name = 'temple-bell-wave'; wave.rotation.x = Math.PI / 2; wave.position.set(cx, B.h + 0.25, cz); wave.visible = false; wave.frustumCulled = false; wave.renderOrder = 3;
    let t0 = 0; wave.onBeforeRender = () => { const k = (performance.now() - t0) / 700; if (k >= 1) { wave.visible = false; return; } const r = 1 + (B.radius - 1) * Math.min(1, k / 0.72); wave.scale.set(r, r, 1 + 4 * k); wm.opacity = 0.95 * (1 - k); };
    game.ue.add(wave);
    const size = 64, cv = document.createElement('canvas'); cv.width = cv.height = size; const c2 = cv.getContext('2d'), gr = c2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, 'rgba(255,226,170,1)'); gr.addColorStop(0.3, 'rgba(255,180,100,0.5)'); gr.addColorStop(1, 'rgba(255,140,60,0)'); c2.fillStyle = gr; c2.fillRect(0, 0, size, size);
    const glow = new G.Sprite(new G.SpriteMaterial({ map: new G.CanvasTexture(cv), transparent: true, depthWrite: false, blending: 2, fog: false }));
    glow.name = 'temple-bell-ready'; glow.position.set(cx, 7.1, cz); glow.scale.set(4.2, 4.2, 1); glow.renderOrder = 3;
    glow.onBeforeRender = () => { const on = bell.ready(); glow.material.opacity = on ? 0.62 + 0.18 * Math.sin(performance.now() / 320) : 0; };
    game.ue.add(glow);
    bell.fx = { wave() { t0 = performance.now(); wave.visible = true; }, mesh: wave, glow };
  }

  function finish(game) {
    const mats = {};
    for (const kind in COLORS) mats[kind] = new game.Geom.Standard({ color: COLORS[kind], roughness: kind === 'roof' ? 0.85 : 0.95 });
    for (const block of game.jn) {
      const mat = mats[block.templeKind];
      if (mat && block.mesh) block.mesh.traverse(o => { if (o.isMesh) o.material = mat; });
      if (block.templeHidden && block.mesh) block.mesh.visible = false; // 崖の上の見えない壁
    }
    // 12/06 仕上げ：築地塀を「筋塀」に（土の色の塀に白い定規筋 5 本・石の足もと。模様は temple-dress.js の suji）。白い漆喰の長い塀が境内を白く見せていた。
    //   色と模様だけ（kind は wall のまま。当たり・道・壁蹴りの判定は変わらない）。塀の高さごとに材質を分ける（筋の高さを塀の上から測る）。?tv=look10 で前。
    if (!TV.has('look10') && !TV.has('plainlook')) { const ids = new Set(MAP.solids.filter(s => s.tsuiji).map(s => s.tsuiji)), suji = new Map();
      for (const s of MAP.solids) if (s.kind === 'wall' && ids.has(s.id.split('#')[0]) && s.block && s.block.mesh) { const top = +s.h1.toFixed(2);
        if (!suji.has(top)) { const m = new game.Geom.Standard({ color: 0xc9b38e, roughness: 0.95 }); m.userData.pgTop = top; suji.set(top, m); }
        const m = suji.get(top); s.block.mesh.traverse(o => { if (o.isMesh) o.material = m; }); s.block.templeLook = 'suji'; } }
    // 12/04：御神木の幹は樹皮の色（素木の板と同じ色で、角材に見えた）。?tv=oldsurface で前。
    if (!TV.has('oldsurface')) { const tr = MAP.solids.find(r => r.id === 'shinboku'); if (tr && tr.block && tr.block.mesh) { const bark = new game.Geom.Standard({ color: 0x5b4636, roughness: 1 }); tr.block.mesh.traverse(o => { if (o.isMesh) o.material = bark; }); } }
    dressRoofs(game, mats);
    bellFx(game);
    // v16：空と霧を朝焼けに（旧市街と同じ mood.js の色）。光の向き・色は mood.js が変える。
    if (!TV.has('plainlook')) { let tries = 0; const t = setInterval(() => { const M = root.skyMood; if (++tries > 100 || M === null) return clearInterval(t); if (!M) return; clearInterval(t);
      const scene = game.ue, cam = game.Se; scene.background?.set?.(M.haze); scene.fog?.color.set(M.haze); if (scene.fog) { scene.fog.near = 30; scene.fog.far = 260; }
      for (const ch of cam?.children || []) { const col = ch.geometry?.attributes?.color, pos = ch.geometry?.attributes?.position; if (!col || !pos) continue;
        const hz = ch.material.color.clone().set(M.haze), top = hz.clone().set(M.skyTop), low = hz.clone().set(M.skyLow), mid = hz.clone().set(M.skyMid), mix = hz.clone();
        for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 500; mix.copy(hz); if (y > 0) { const k = Math.pow(y, 0.5); if (k < 0.5) mix.lerp(mid, k * 2); else { mix.copy(mid); mix.lerp(top, (k - 0.5) * 2); } } else mix.lerp(low, Math.min(1, -y * 2)); col.setXYZ(i, mix.r, mix.g, mix.b); }
        col.needsUpdate = true; } }, 100); }
    // v14：五重塔の上（三層より上）に立っているときだけ、通常の追手が湧く条件を緩める（このページだけ。spawn-reach.js は触らない）。
    //   決まり（道のり 60 以下・直線の 1.6 倍＋8 以下）のままだと、四層ではどこから歩いても遠すぎて湧く点が 0、三層は 1.6% だった（tools/temple/spawn-gate.cjs）。
    //   最初の追手が 45 秒前後に別の決まりで出るまで来ず、止まって撃つと 2 分もつことがあった。?tv=strictspawn で元の決まり。
    const reach = root.skySpawnReach, body = MAP.solids.find(r => r.id === 'pagoda-body') || (MAP.whole || {})['pagoda-body']; // 12/05 v9：初層の中をくり抜いたので、元の外形（whole）も見る（無いと緩める決まりが外れ、三層へ追手が来なくなった）
    if (reach && body && !TV.has('strictspawn')) { const strict = reach.allows, L = { cost: 85, ratio: 1.6, slack: 30 }, M = 2.5;
      reach.allows = (point, kind, g = root.__game) => { const p = g && g.P && g.P.pos; if (!p) return strict(point, kind, g);
        const e = p.x + MAP.origin.e, n = MAP.origin.n - p.z, high = (p.y > MAP.tiers.pagoda[1] - 0.5 && e > body.e0 - M && e < body.e1 + M && n > body.n0 - M && n < body.n1 + M) || (p.y > 11 && e > 85 && n > 53.5); // 五重塔の二層より上、または山頂の岩の段
        if (!high || !['', 'drop', 'surge'].includes(kind || '') || !g.FIELD || !(g.FIELD[g.P.node] < Infinity)) return strict(point, kind, g);
        const node = g.nodeAt(point.x, point.y + 0.1, point.z); if (!(node >= 0)) return false; const c = g.FIELD[node], d = Math.hypot(point.x - p.x, point.z - p.z);
        const cap = p.y > 16 && !TV.has('capclimb0'); /* 12/05：最上の屋根の上は、四層から更によじ登り 1 回ぶん遠いので、道のりの上限を 85 → 120（登れるようにしても、湧く点が無く追手が来なかった） */
        return Number.isFinite(c) && c <= (cap ? 120 : L.cost) && c <= L.ratio * d + (cap ? 45 : L.slack); };
      reach.templeRelaxed = L; }
    document.body.dataset.mapId = 'temple_v1';
    const missions = document.querySelector('#ovStart .missions');
    if (missions) missions.hidden = true;
  }

  const start = (() => { const s = MAP.starts.find(p => p.default); const [x, y, z] = at(...s.at); const f = at(s.face[0], s.face[1], 0);
    return { x, y, z, yaw: Math.atan2(-(f[0] - x), -(f[2] - z)) }; })();

  // 開始位置：既定は山門の楼。SKY_TEMPLE.startAt = 設計の点 [E, N, H] を入れると、次の開始だけそこから始まる（測定用）。
  const startPose = (p, face = [MAP.origin.e, MAP.origin.n]) => { const [x, y, z] = at(...snap(p)), f = at(face[0], face[1], 0); return { x, y, z, yaw: Math.atan2(-(f[0] - x), -(f[2] - z)) }; };
  // 測定用：設計の点 [E, N, H] を、その場所の歩ける面の高さへ合わせる（H の −0.6〜+1.7 m の範囲でいちばん高い面）。屋根を切妻にしても、検査の点の高さを書き直さずに済む。
  const snap = p => { let best = null; for (const s of MAP.solids) if (s.type !== 'mono' && p[0] > s.e0 && p[0] < s.e1 && p[1] > s.n0 && p[1] < s.n1 && s.h1 >= p[2] - 0.6 && s.h1 <= p[2] + 1.7) best = Math.max(best ?? -99, s.h1); return [p[0], p[1], best ?? p[2]]; };
  const api = { MAP, at, snap, build, finish, start, COLORS, startAt: null, startPose };
  // 12/06：人だけ縁をつかめない所（追手の経路は変えない）。下の屋根・床から一段上の屋根へ、全周どこからでもよじ登れた 2 か所
  //   （tools/temple/roof-climb-scan.cjs：金堂の上の屋根 24/26 点・講堂の北の軒 14/14 点）。上がる道は、金堂＝参道の正面（南面の中央）と裏の石段、講堂＝北回廊の屋根から南の軒。
  //   つかむ先（設計の座標）の範囲と、つかむ瞬間の体の高さ（跳んだ頂点は床 +1.3 m）で断る：below より低い／先より drop 以上低い。?tv=grabfree で前。
  const NO_GRAB = TV.has('grabfree') ? [] : [
    ...(ISLES ? [{ id: 'yake-post', e0: 24, e1: 29.4, n0: 14.6, n1: 19.4, h0: 5.5, h1: 8, drop: 0 }] : []),   // 焼け残りの柱の頭（7.3 m）：棒をつかみ損ねた人がよじ登って立てた
    { id: 'kondo-top', e0: 28.9, e1: 43.1, n0: 27.9, n1: 36.1, h0: 6.9, h1: 9.9, drop: 0.5, open: [34, 38, 27.9, 29.6] }, // open：参道の正面（南面の中央 4 m）は設計の登り口（links7「金堂の下の屋根 → 上の屋根」）
    { id: 'kodo-north', e0: 23.9, e1: 48.1, n0: 56.4, n1: 58.1, h0: 6.1, h1: 6.3, below: 5.0 },
    // 12/09 塔の登り（?pagodaClimb=1）：切り欠きの縁（高欄の下・切れ目・両端の角の板）は、下の層から直にはつかめない（縁の框 → 架木の取っ手で上がる。追手の経路は変えない）。
    //   範囲は縁より 0.8 m 広い（よじ登りの着く点は縁の奥。12/09 の実測：切り欠きの端の角の板に、着く点が範囲の外へ出て登れた）。
    //   below は上の層の床の高さ（12/10 夜。前は床 −0.6 m）：架木にぶら下がって横・前へ跳ぶと体が 7.1〜7.3 m まで上がり、ふつうの乗り越えで
    //   高欄の中を抜けて上の床に立てた（初層、審査の railjump）。上の床より低い体からは、縁を一切つかまない（連なりの越える弧はエンジンのつかみを通らない）。
    ...(CLIMB ? [
      { id: 'climb-1', e0: 61.6, e1: 70.4, n0: 34.1, n1: 38.9, h0: 7.5, h1: 7.7, below: 7.6 },
      { id: 'climb-2', e0: 58.8, e1: 63.9, n0: 27.6, n1: 36.4, h0: 10.5, h1: 10.7, below: 10.6 },
      { id: 'climb-3', e0: 61.6, e1: 70.4, n0: 25.1, n1: 29.9, h0: 13.5, h1: 13.7, below: 13.6 },
      // 12/10 夜：登廊（東僧房 → 三層）の塔の側の端は、二層の床（7.6 m）の北東の角の真上 2.5〜3.0 m にあり、1 回跳んで乗り越えると三層へ歩いて上がれた
      //   （二層 → 三層の連なりを飛ばす。旗なしの今の塔でも同じ）。二層の床から跳んだ体（頂点 8.9 m）では、この端をつかまない。登廊を歩いて来る人・追手は変わらない。
      { id: 'climb-2-noboriro', e0: 71.5, e1: 75.0, n0: 35.2, n1: 38.4, h0: 9.4, h1: 10.8, below: 9.2 },
    ] : []),
  ];
  api.NO_GRAB = NO_GRAB;
  // 12/06：人がよじ登れるのは 3.2 m まで（AGENTS.md）。普通に跳んだだけ（つかむ瞬間の体が最後に立った床の 1.5 m 以内）で
  //   床から 3.25 m より高い縁はつかめない。3.5 m の塀の笠・門の屋根・回廊の切り欠きの底（3.4 m）に庭から登れていた（roof-climb-scan.cjs）。
  //   樽・ジャンプガン・綱・フックで高く上がってからつかむのは、体が床より 1.5 m 以上高いので断らない。?tv=grabfree で前。
  const MAX_UP = 3.25;
  api.noGrab = (x, y, z, fromY, floorY) => { const e = x + MAP.origin.e, n = MAP.origin.n - z;
    if (!TV.has('grabfree') && floorY != null && y - floorY > MAX_UP && fromY - floorY < 1.5) return true;
    return NO_GRAB.some(g => e > g.e0 && e < g.e1 && n > g.n0 && n < g.n1 && y > g.h0 && y < g.h1 && !(g.open && e > g.open[0] && e < g.open[1] && n > g.open[2] && n < g.open[3]) && (g.below != null ? fromY < g.below : fromY < y - g.drop)); };
  root.skyTempleStart = () => {
    if (api.startAt) return startPose(api.startAt);
    if (pagodaVent && previewPagodaVent) return startPose([70.75, towerBar.n, towerFloor], [towerBar.e, towerBar.n]);
    return kodoVent && previewKodoVent ? startPose([swingGap[1] + 1.25, gripN, 3.6], [24, gripN]) : null;
  };
  function makeVent(pagodaVent, secondFloor) {
    // Point at the lip before turning. Keep the body clear at every movement step.
    const barId = pagodaVent ? towerBar.id : gripId, dir = pagodaVent ? 1 : -1;
    const waypoints = (pagodaVent ? [
      [85.7, 31.05, 3.26], [86.76, 31.05, 3.26], [87.08, 31.15, 3.26], [87.25, 31.39, 3.26],
      [87.3, 31.76, 3.26], [87.3, 39, 3.26], [87.3, 40.58, 3.26]
    ] : [[26.1, 55, 3.51], [25.15, 55, 3.51], [24.90, 55.10, 3.51], [24.8, 55.35, 3.51], [24.8, 58.38, 3.51],
      // Curl around the eave before standing and kicking off the lip of the north wall.
      [24.55, 58.98, 3.57], [24.24, 59.52, 3.58], [23.75, 59.87, 3.57], [22.2, 59.94, 3.56]]).map(p => at(...p));
    const tucked = .74, launchLeg = waypoints.length - 1;
    // 12/13 動きの見直し（本人「抜け穴のモーションが不自然」。?ventPose=0 で前）：前宙は 0.5 s で回り切り、その後は
    //   進む向きへ頭から飛び込む姿勢 → 風抜きの中は腹ばいで頭から滑る（横向きのスライディングにしない）→ 出口で体を
    //   丸める。滑る速さは入った速さから出口の速さへなめらかに落とす（前は 15.5 m/s のまま進み、出口で 11.4 に落ちた）。
    //   姿勢は見た目だけ（human-view.js が pose() を読む）。位置・当たり・時間の作りは同じ。
    const POSE = LOOKQ('ventPose') !== '0';
    const exitSpeed = pagodaVent ? (secondFloor ? 11.4 : 7.7) : 8.8, exitHold = pagodaVent ? .7 : .26;
    let held = false, flight = null, leg = -1, speed = 0, duct = null, exitAge = -1;
    const pathLeft = from => { let d = Math.hypot(...waypoints[from].map((v, k) => v - root.__skyInternals.c.pos.toArray()[k]));
      for (let i = from + 1; i < waypoints.length; i++) d += Math.hypot(...waypoints[i].map((v, k) => v - waypoints[i - 1][k])); return d; };
    const smooth01 = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
    return {
      // One forward pass. The colour cue and release consume the same pendulum sample.
      timing: secondFloor ? {
        canGrab: (c, s) => Math.abs(c.pos.z - s.pz) <= .75 && c.pos.x >= s.px - .1 && c.pos.x <= s.px + 1.5 &&
          c.vel.x > 0 && Math.abs(c.lastGround?.y - towerFloor) < .2,
        ready: (th, w) => th >= .035 && th <= .31 && w > .85,
        missed: (th, w) => th >= .39 || w <= 0,
        release(ok) {
          const { c, Tt, U } = root.__skyInternals;
          if (!ok) {
            c.vel.set(5.4, Math.min(0, c.vel.y), 0);
            c.edgeJump = false;
            return;
          }
          const start = c.pos.clone();
          // Convert the upswing to a rising leap, then dive through the slot.
          const rise = Math.min(9, c.vel.y + 5);
          const duration = (rise + Math.sqrt(rise * rise + 2 * U.gravity * (start.y - waypoints[0][1]))) / U.gravity;
          // Carry the rope's speed along the passage and skim over the gap to the first terrace.
          speed = Math.min(15.5, Math.max(14, c.vel.x));
          flight = { start, elapsed: 0, duration, rise };
          c.swingFlight = { age: 0, angle: 0, direction: [1,0], perfect: true, flipDuration: POSE ? Math.min(.5, duration * .45) : duration * .84 };
          Tt.jump();
        }
      } : null,
      get eyeHeight() { return leg >= 0 ? .43 : null; },
      reset() { held = false; flight = null; leg = -1; duct = null; exitAge = -1; },
      // 見た目の姿勢（human-view.js）：clip 'swing0'＝腕を前へ伸ばした飛び込み／'tuck'＝体を丸める。pitch は前へ倒す角度。
      pose() {
        if (!POSE) return null;
        const { c } = root.__skyInternals, sp = Math.hypot(c.vel.x, c.vel.z), yaw = sp > .5 ? Math.atan2(c.vel.x, c.vel.z) : c.yaw + Math.PI;
        if (flight) {
          const f = c.swingFlight?.flipDuration || 0;
          if (flight.elapsed < f) return null;                                   // 前宙の間は前宙のまま
          const down = Math.atan2(-c.vel.y, Math.max(.5, sp));                    // 進む向きの下向きの角度
          const into = smooth01((flight.elapsed - f) / .18);
          return { clip: 'swing0', pitch: Math.max(.55, Math.min(1.9, 1.0 + down * .8)) * (.6 + .4 * into), drop: 0, yaw };
        }
        if (leg >= 0 && c.state === 'slide') return { clip: 'swing0', pitch: 1.12, drop: .6, yaw };
        if (exitAge >= 0 && exitAge < exitHold && !c.onGround && c.state === 'normal') {
          const k = exitAge / exitHold;
          return pagodaVent ? { clip: 'tuck', tuck: .35 + .5 * smooth01(k / .4), pitch: 1.0 - .75 * smooth01(k / .5), drop: .25 * (1 - smooth01(k / .4)), yaw }
            : { clip: 'tuck', tuck: .55 * (1 - smooth01(k)), pitch: .9 * (1 - smooth01(k)), drop: .3 * (1 - smooth01(k / .6)), yaw };
        }
        return null;
      },
      step(dt) {
        const { c, oe, Tt, U } = root.__skyInternals;
        if (exitAge >= 0) { exitAge += dt; if (c.onGround || c.state !== 'normal' || exitAge > 1.5) exitAge = -1; }
        if (!flight && leg < 0) {
          if (secondFloor && root.skyRopeStations?.current?.()?.id === towerRopeId) {
            c.pitch += (gripPitch - c.pitch) * Math.min(1, dt * 5);
            return false;
          }
          const released = held && c.state === 'normal';
          const launched = released && c.swingFlight?.perfect && c.swingFlight.direction[0] * dir > .9;
          held = c.swing?.bar?.id === barId && c.state === 'swing';
          if (pagodaVent && held) c.pitch += (gripPitch - c.pitch) * Math.min(1, dt * 5);
          // A mistimed kick loses its boost. Normal gravity and steering take over above the alley.
          if (pagodaVent && released && !launched && c.swingFlight?.direction[0] > .9) {
            c.vel.x = Math.min(5.4, c.vel.x);
            c.vel.y = Math.min(1, c.vel.y);
          }
          if (!launched) return false;
          speed = pagodaVent ? Math.min(8.3, Math.max(7, c.vel.x * .74)) : Math.min(11.8, Math.max(8.7, -c.vel.x));
          const start = c.pos.clone();
          flight = { start, elapsed: 0, duration: (waypoints[0][0] - start.x) * dir / speed };
          // Time the flip to the guided arc instead of the original ballistic ceiling contact.
          c.swingFlight.flipDuration = POSE ? Math.min(.5, flight.duration * .5) : flight.duration * .90;
        }
        if (flight) {
          // Stay full height across the hall. Only fold into the dive just in front of the sill.
          if (c.state !== 'normal' || c.onGround) { this.reset(); return false; }
          const { start, duration } = flight, [x, y, z] = waypoints[0];
          flight.elapsed += dt;
          const t = Math.min(1, flight.elapsed / duration);
          // The ceiling is at 5.8 m. Leave 5 cm above the standing body even on a late release.
          const lift = kodoFlightCeil - Math.max(start.y, y);
          const nx = start.x + (x - start.x) * t, nz = start.z + (z - start.z) * t;
          // A short rise, then a dive which levels out before the low lintel.
          let ny;
          if (secondFloor) {
            const time = duration * t;
            ny = start.y + flight.rise * time - .5 * U.gravity * time * time;
          } else if (pagodaVent) ny = start.y + (y - start.y) * t*t*(3 - 2*t) + 6*t*(1-t)*(1-t);
          else ny = start.y + (y - start.y) * t + 4 * lift * t * (1 - t);
          if (pagodaVent) {
            if (secondFloor) {
              const dive = Math.min(1, t / .8);
              c.pitch = gripPitch - .49 * dive * dive + .67 * Math.max(0, (t - .8) / .2);
            } else {
              const level = Math.max(0, Math.min(1, (t - .66) / .32));
              c.pitch = gripPitch - .4 * Math.sin(Math.PI * t) + (-.08 - gripPitch) * level;
            }
          }
          if (!oe(nx, ny, nz, c.r, c.h)) { this.reset(); return false; }
          c.vel.set((nx - c.pos.x) / dt, (ny - c.pos.y) / dt, (nz - c.pos.z) / dt);
          c.pos.set(nx, ny, nz); c.airT += dt; c.jumpBuf = 0;
          if (c.swingFlight) c.swingFlight.age += dt;
          if (t === 1) {
            flight = null; leg = 1; c.swingFlight = null; c.state = 'slide'; c.h = tucked;
          }
          return true;
        }
        if (c.state !== 'slide') { this.reset(); return false; }
        if (pagodaVent) c.pitch += (-.02 - c.pitch) * Math.min(1, dt * 16);
        const [x, y, z] = waypoints[leg], dx = x - c.pos.x, dy = y - c.pos.y, dz = z - c.pos.z;
        // 入った速さから出口の速さへ、残りの道のりに応じて落とす（POSE のとき）。
        if (POSE && !duct) duct = { total: Math.max(.5, pathLeft(leg)), from: speed };
        const ductSpeed = POSE ? duct.from + (exitSpeed - duct.from) * smooth01(1 - pathLeft(leg) / duct.total) : leg === launchLeg ? 12.5 : speed;
        const distance = Math.hypot(dx, dy, dz), f = Math.min(1, ductSpeed * dt / Math.max(.001, distance));
        const next = [c.pos.x + dx*f, c.pos.y + dy*f, c.pos.z + dz*f];
        if (!oe(...next, c.r, tucked)) {
          this.reset(); c.state = 'normal'; c.vel.set(0, 0, 0); return false;
        }
        c.vel.set(dx*f/dt, dy*f/dt, dz*f/dt); c.pos.set(...next);
        const turn = Math.atan2(-dx, -dz) - c.yaw;
        c.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
        c.onGround = false; c.jumpBuf = 0;
        if (f === 1 && ++leg === waypoints.length) {
          this.reset(); c.state = 'normal';
          if (oe(c.pos.x, c.pos.y, c.pos.z, c.r, 1.75)) c.h = 1.75;
          if (secondFloor) c.vel.set(0, 1.2, -11.4);
          else if (pagodaVent) c.vel.set(0, 3.8, -7.7);
          else c.vel.set(-8.8, U.jumpVel, 0);
          c.yaw = pagodaVent ? 0 : Math.PI / 2; c.coyote = 0; c.airT = 0; c.edgeJump = false; c.slideT = 0;
          if (POSE) exitAge = 0;   // 出口で丸まる（塔は着地の先がすぐ段の壁なので前転はさせない）
          Tt.jump();
        }
        return true;
      }
    };
  }
  const hallVent = kodoVent ? makeVent(false, false) : null;
  const towerVent = pagodaVent ? makeVent(true, secondFloor) : null;
  root.skyTempleRankedVents = standardVents && kodoVent && pagodaVent;
  root.skyTempleVentVariant = !root.skyTempleRankedVents;
  if (hallVent || towerVent) {
    root.skyKodoVent = {
      timing: towerVent?.timing,
      get eyeHeight() { return hallVent?.eyeHeight ?? towerVent?.eyeHeight; },
      pose() { return hallVent?.pose() || towerVent?.pose() || null; },
      reset() { hallVent?.reset(); towerVent?.reset(); },
      step(dt) { return hallVent?.step(dt) || towerVent?.step(dt) || false; }
    };
  }
  // 12/04：旧市街と同じ開幕（輸送機→パラグライダー→着地。paraglider-opening.js）。走者は輸送機から降り、着く場所を選ぶ。
  //   追手の最初の配置と開幕の木箱は、これまでの開始位置（山門の楼）から決める（追手の来方は今までと同じ）。投下点は境内の真ん中の上。
  //   滑空の範囲は歩ける点の外枠から 2 m 内側（崖の外へ出ない）。?paraglider=0 で外せる（従来どおり山門の楼から始まる）。
  root.SKY_PARAGLIDER = { config: { center: { x: 0, z: 0 }, boundsMargin: 2, clearY: 41, clearSpeed: 22 /* 崖の上の見えない壁（cliff の '-sky'、上端 40 m）より上。範囲の外にいる間はこの高さで待つ */ }, spots: { choose: () => ({ id: 'sanmon', ...(api.startAt ? startPose(api.startAt) : start) }) } };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SKY_TEMPLE_MAP = MAP; root.SKY_TEMPLE = api; root.skyNoGrab = api.noGrab; if (!TV.has('plainlook')) root.SKY_FAR_SCENERY = { noBuilt: true }; if (!TV.has('plainlook') && !TV.has('nodawn')) root.SKY_DAWN_CLOCK = true; /* v17：夜明けまでの 2 分（dawn.js・dawn-clock.js）。30 秒ごとに鐘が鳴り、空が朝に近づく */ /* v16：far-scenery.js（雲海と山並み）をこのページでも描く */ root.buildSkyTemple = build; root.finishSkyTemple = finish;
    // 振り子のロープの置き場所（rope-stations.js がこのあと読む）。L = 8.5 m・手は足の 1.9 m 上・跳ぶ位置では足が床の 1.5 m 上（rope-stations.js と同じ数字）。
    root.SKY_ROPE_STATION_LIST = MAP.ropes.map(r => { const [px, , pz] = at(r.park[0], r.park[1], 0), k = Math.hypot(r.dE, r.dN), dx = r.dE / k, dz = -r.dN / k, a = r.alpha * Math.PI / 180, [mx, , mz] = at(r.mast[0], r.mast[1], 0);
      return { id: r.id, ...(r.id === towerRopeId ? { timing: root.skyKodoVent.timing } : {}), look: 'wood', px, pz, fs: r.park[2], dx, dz, alpha: r.alpha, pu: 8.5 * Math.sin(a), py: r.park[2] + 3.4 + 8.5 * Math.cos(a), mast: { x: mx, z: mz, base: r.mast[2] }, land: r.land, minGain: r.minGain, lead: r.lead, vMax: r.vMax, rough: r.rough }; });
    // 撞木をつかんだ瞬間に鐘を鳴らす（合成音・音声ファイルは足さない）。ゲームの音の出口（__game.Ut.master：音量の設定に従う）につなぐ。音量 0・一時停止中は鳴らさない。
    // v19：鐘を撞くと、鐘のまわり（10 m）の追手が吹き飛ぶ。扱いは HG の撃ち落としと同じ（当たった扱い・体力 1・気絶 0.6 秒・押し）。
    //   倒れるかどうかは落ちる高さで決まる（zombie-fall.js：押されて 4.5 m 以上落ちたら倒れる）。鐘楼の上にいる追手は近いほうの池（南か北）へ押す：
    //   東は回廊の屋根・西は石段で、まっすぐ外へ押しても落ちないため。次に効くまで 60 秒（v19e）。その間につかむと小さく鳴るだけ。
    if (MAP.ropes.length && root.requestAnimationFrame) { let was = false;
      const ring = (k = 1) => { const g = root.__skyInternals || root.__game, ctx = g && g.Ut && g.Ut.ctx, out = g && g.Ut && g.Ut.master; if (!ctx || !out || ctx.state !== 'running' || !(g.U.volume > 0) || root.document.hidden) return;
        const t = ctx.currentTime; for (const [f, v0, d] of [[98, .5, 4.5], [196.5, .26, 3.2], [247, .15, 2.4], [394, .07, 1.6]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; v.gain.setValueAtTime(v0 * .6 * k, t); v.gain.exponentialRampToValueAtTime(.0001, t + d * (k < 1 ? .5 : 1)); o.connect(v); v.connect(out); o.start(t); o.stop(t + d); o.onended = () => { o.disconnect(); v.disconnect(); }; } };
      const B = MAP.bell, plat = B && MAP.solids.find(s => s.id === B.base);
      const bell = root.skyTempleBell = { last: -1e9, strikes: 0, hits: 0, fx: null,
        now: () => { const z = root.__skyInternals && root.__skyInternals.z; return z ? z.t : 0; },
        ready() { if (!B) return false; const t = bell.now(); if (t < bell.last) bell.last = -1e9; /* 次のラン */ return t - bell.last >= B.cool; },
        strike() { const sky = root.__skyInternals; if (!B || !sky || !sky.Jt) { ring(); return 0; }
          const ok = bell.ready() && !sky.z.over; ring(ok ? 1 : 0.3); if (!ok) return 0;
          bell.last = sky.z.t; bell.strikes++;
          const [cx, , cz] = at(B.e, B.n, 0), cy = B.h + 1, [x0, , zS] = at(plat.e0, plat.n0, 0), [x1, , zN] = at(plat.e1, plat.n1, 0), km = sky.U && sky.U.gunKnock ? sky.U.gunKnock / 6.5 : 1; let n = 0;
          for (const zb of sky.Jt) { if (zb.dead || zb.remove || zb.spawnT > 0) continue;
            const dx = zb.pos.x - cx, dz = zb.pos.z - cz; if (Math.hypot(dx, zb.pos.y - cy, dz) > B.radius) continue;
            let ux, uz, knock = 7.8 * km, lift = 1.2;
            if (zb.pos.x > x0 - 0.3 && zb.pos.x < x1 + 0.3 && zb.pos.z > zN - 0.3 && zb.pos.z < zS + 0.3 && zb.pos.y > B.h - 0.6) {
              // 四隅の柱（0.5 m 角）に当たって止まらないよう、縁の先の点は柱から 1.5 m 内側に取る。1 m/s の押しで 0.24 m 滑る（zombie-fall.js の EDGE）
              const dN = zb.pos.z - zN, dS = zS - zb.pos.z, tz = dN < dS ? zN - 1.5 : zS + 1.5, tx = Math.min(x1 - 1.5, Math.max(x0 + 1.5, zb.pos.x)), L = Math.hypot(tx - zb.pos.x, tz - zb.pos.z) || 1;
              ux = (tx - zb.pos.x) / L; uz = (tz - zb.pos.z) / L; knock = Math.min(22, Math.max(knock, (Math.min(dN, dS) / Math.abs(uz) + 1.0) / 0.24)); lift = 3; }
            else { const h = Math.hypot(dx, dz) || 1; ux = dx / h; uz = dz / h; }
            zb.gunT = sky.z.t; zb.hurt(1, ux, uz, 0.6, knock); if (!zb.boss && !zb.stalker) zb.vel.y = Math.max(zb.vel.y, lift); n++; }
          bell.hits += n; if (bell.fx) bell.fx.wave(); const st = root.__game && root.__game.stats; if (st) { st.templeBells = (st.templeBells || 0) + 1; st.templeBellHits = (st.templeBellHits || 0) + n; } return n; } };
      // v19b：本線の着地点に待ち伏せ。周回が速く、追ってくる追手が着地点に間に合わないため（loop-chase：ノーマルでもハードでも、噛まれるのは開始直後だけ・鐘で落とせた追手は 0 体）。
      //   v19d：綱をつかんだ瞬間ではなく、綱の手前に着いた時点で出す（山頂に上がったら四層へ、四層に着いたら鐘楼へ）。綱に乗る前に、着く先で立ち上がる追手が見える。
      //   見えたら別の道を選べる：四層からは三層の綱で金堂へ、山頂からは岩の段を下りる。出す点は候補から毎周 2 つ選ぶ（覚えて済ませないように）。
      //   数は通常の上限の中（postAt が上限を守る）。上限がいっぱいなら、人から 12 m より遠く、着地点から 30 m より遠いか 8 m より下にいる追手（置いていかれて追いつけない追手）を、着地点から遠い順に消して空ける。
      //   v19e：出した追手は見張りにする（人が 12 m 以内に来るまで動かない）。動かすと、人が着く前に人の方へ歩いて着地点からいなくなり、鐘で落とす相手がいなかった（鐘で落とした 0 体）。
      //   同じ場所は 30 秒に 1 回。開始 6 秒までは出さない。着地点の 8 m 以内に生きた追手が 2 体以上いれば出さない。池の門（綱の着く先）は、着いた瞬間に噛まれて避けようがないのでやめた。?tv=noambush で無し。
      const AMB = TV.has('noambush') ? null : { cool: 30,
        sites: { pagoda4: { when: [[85.5, 91, 54, 60.6, 15.0]], at: [[61.2, 29.6, 13.6], [65.5, 37.0, 13.6], [61.0, 36.6, 13.6], [66.5, 27.9, 13.6]] },   // 山頂に上がったら（綱の始点まで 2〜3 秒）
          bell: { when: [[59.7, 72, 26, 38, 13.0]], at: [[11.0, 28.6, R], [14.5, 24.2, R], [10.6, 24.0, R], [14.6, 28.8, R]] } } };                        // 四層に着いたら（綱の始点まで 2〜3 秒）
      const amb = root.skyTempleAmbush = { last: {}, posted: 0, log: [],
        // 人の位置（設計の座標）で、出すかどうかを決める。ページでは毎フレーム、loop-chase.cjs は記録の点ごとに呼ぶ。
        watch(e, n, h) { if (!AMB) return; for (const [id, S2] of Object.entries(AMB.sites)) if (S2.when.some(([e0, e1, n0, n1, y]) => e > e0 && e < e1 && n > n0 && n < n1 && h > y)) amb.trigger(id); },
        trigger(id) { const S2 = AMB && AMB.sites[id], g = root.__game, sky = root.__skyInternals; if (!S2 || !g || !sky || !g.postAt || !g.NAV) return 0; const t = sky.z.t;
          if ((amb.last[id] ?? -1e9) > t) amb.last = {}; if (t < 6 || sky.z.over || t - (amb.last[id] ?? -1e9) < AMB.cool) return 0;
          const pick = S2.at.slice().sort(() => Math.random() - 0.5).reduce((a, p) => (a.length < 2 && a.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) >= 4.5) ? [...a, p] : a), []);
          const pts = pick.map(p => at(...p)), alive = sky.Jt.filter(z => !z.dead && !z.remove), c = g.P;
          if (alive.filter(z => pts.some(([x, y, zz]) => Math.hypot(z.pos.x - x, z.pos.y - y, z.pos.z - zz) < 8)).length >= 2) { amb.last[id] = t; amb.log.push([+t.toFixed(1), id, 'crowd']); return 0; }
          amb.last[id] = t; const cap = root.skyChallenge && root.skyChallenge.profile() ? root.skyChallenge.cap(0) : 99, ordinary = alive.filter(z => !z.boss && !z.stalker && !z.guard);
          let need = pts.length - Math.max(0, cap - ordinary.length);
          const far = z => Math.min(...pts.map(([x, y, zz]) => Math.hypot(z.pos.x - x, z.pos.y - y, z.pos.z - zz)));
          if (need > 0) for (const z of ordinary.filter(z => !z.act && Math.hypot(z.pos.x - c.pos.x, z.pos.y - c.pos.y, z.pos.z - c.pos.z) > 12 && (far(z) > 30 || Math.min(...pts.map(p => Math.abs(z.pos.y - p[1]))) > 8)).sort((a, b) => far(b) - far(a))) { if (need <= 0) break; z.dead = true; z.remove = true; sky.ue.remove(z.m.root); if (z.pool) sky.ue.remove(z.pool); const k = sky.Jt.indexOf(z); if (k >= 0) sky.Jt.splice(k, 1); need--; } // 枠を空けるには Jt から抜く（challenge-difficulty.js の reserve と同じ）
          const before = sky.Jt.filter(z => z.born === 'temple-ambush').length; for (const [x, y, zz] of pts) { const id2 = g.nodeAt(x, y + 0.1, zz), node = id2 >= 0 && g.NAV.nodes[id2]; if (node) g.postAt(node, 1, g.MARK ? g.MARK.i + 1 : 0, 'temple-ambush'); } // 見張り（guard）：人が 12 m 以内に来るか撃たれるまで、その場で人の方を向いて待つ（エンジンの見張りと同じ）
          const n = Math.max(0, sky.Jt.filter(z => z.born === 'temple-ambush').length - before); amb.posted += n; amb.log.push([+t.toFixed(1), id, n]); return n; } };
      const tick = () => { const on = root.skyRopeStations?.current?.()?.id === 101; if (on && !was) bell.strike(); was = on;
        const P = root.__game && root.__game.P; if (P && root.__game.mode === 'play') amb.watch(P.pos.x + MAP.origin.e, MAP.origin.n - P.pos.z, P.pos.y);
        root.requestAnimationFrame(tick); }; root.requestAnimationFrame(tick); } }
})(typeof globalThis !== 'undefined' ? globalThis : this);
