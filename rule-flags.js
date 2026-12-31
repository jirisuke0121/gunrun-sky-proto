// 遊びの決まりを変える URL の切り替え（?campRush=0 など）を付けて遊んだランは、ランキングに混ぜない（2026-12-13）。
// 本人のプレイの洗い出しで、?hangChase=0 を付けて取っ手にぶら下がるだけでノーマル 2 分持った（付けないと 37 秒前後）。
// 居座りの対策・はしごの撤去・袋小路の階段なども URL で外せて、記録にもサーバーにも残らなかった。
// 決まり：URL に RULE の名前が 1 つでもあれば、記録を channel:'dev' にする（Worker のランキングは channel:dev を除く）。
//   LOOK … 見た目・音・カメラ・案内・言語・計測だけで、遊びの決まり（当たり・経路・追手・道具・点）を変えない切り替え。
//   RULE … それ以外。迷ったら RULE に入れる（ランキングから外れるだけで、遊べなくはならない）。
//   どちらにも無い名前（公開先が足す ?tag= など、コードが読まない物）は数えない。
// 切り替えを足したら `node tools/rule-flags-scan.cjs --new` で漏れを見て、どちらかに入れる（`bench/rule-flags.test.cjs` が落ちる）。
(function (root) {
  const LOOK = Object.freeze([
    'runCapture', // 12/31 記録した人の走りの形（human-run-capture.js、docs/RUN_CAPTURE_2026-12-31.md。絵と足音の間隔だけ）
    'aimPose',   // 12/28 銃を構えて狙いへ向くのは撃つ時だけ（human-view.js、docs/SNAG_PASS_2026-12-28.md）
    'firstNight', // 12/28 最初の 1 回だけの始まり方（12/29 から既定、0 で前。本番の 2 分は同じ物。first-night.js、docs/FIRST_NIGHT_2026-12-28.md）
    'runWarm',   // 12/30 追手の登り口などの前計算をプレイ中も少しずつ進める（home-warm.js。答えは同じ・いつ計算するかだけ）
    'release',   // 12/30 移るときに前のページを手放す・送り終えた姿勢の元データを捨てる（page-release.js・three-core.js、docs/PAGE_MEMORY_2026-12-30.md。メモリだけ）
    'gapShow',   // 12/24 跳び移りの縁の光（gap-show.js、docs/GAP_LEAP_2026-12-24.md）
    // 12/15 夜 2 横でんぐり返しの体を床へ下ろす（見た目だけ）
    'sideRollLow',
    // 行き先・言語・開発用タブ
    'touchAlign', // 12/25 iPhone のタップ位置のずれの補正（touch-align.js。押した場所を見えている場所に合わせるだけ）
    'nearTap', // 12/29 円を少し外れた指も、いちばん近いボタンの物にする（touch-rescue.js。押せる範囲だけ）
    'camRoom', // 12/29 カメラの居場所：細い物は通す・空いている側へ・なめらかに寄る（camera-room.js。絵だけ）
    'climbView', 'turnEase', // 12/29 よじ登り・縁つかみ・乗り越え・はしご・技の間、体の絵とカメラを 1 コマで飛ばさない（human-view.js・flow-smooth.js。絵だけ）
    'slopeSides', // 12/29 東西の坂の側面の壁が見えなかった（enhancements.js。絵だけ・当たりは同じ、docs/TRAP_SPOTS_2026-12-29.md の 8 章）
    'lowPath', // 12/29 町の下の通路に、当たりの無い石の壁を立てない（town-foundation.js。絵だけ、同じ文書の 10-4）
    'lang', 'go', 'mapGo', 'dev', 'unlock', // unlock: difficulty-unlock.js（all＝全部開く・reset＝消す。選べる難易度だけ）
    // 音
    'bgm', 'snd', 'snd_debug', 'speedSfx', 'impactSfx', 'nearVoice', // nearVoice: 12/25 近づく声（near-voice-sfx.js。既定、=0 で前）
    'slowSfx', 'srSfx', 'heliSfx', 'planeHum', 'waterSfx',
    // 空・光・遠景・塗り（当たりは同じ）
    'world',   // 12/23 旧市街の景色のおまけ（scenery-option.js・town-worlds.js、docs/TOWN_WORLDS_2026-12-23.md。色・塗り・遠景・壁の飾りだけ）
    'climb',   // 12/25 試作：難易度ごとに場所が変わる（town-climb.js・climb-scene.js、docs/TOWN_CLIMB_2026-12-25.md。絵と、ランの時計が動く前の輸送機の場面だけ）
    'farLands', 'farClouds', 'moon', // 12/24 旧市街の外の景色の作り直し（far-lands.js、docs/FAR_LANDS_2026-12-24.md）
    'mood', 'motes', 'scenery', 'sea', 'townLook', 'wallMark', 'town19', 'lowerTown', 'townLife', 'townGrain', 'farLights', 'foundation', 'look', 'walls', 'texture', 'ambient', 'sunlit', 'nosunlit',
    'nowater', 'stars', 'smoke', 'dawn', 'clock', 'seal', 'clearScene', 'hoist', 'pickup', 'supplyPlane', 'guidedLook',
    'markerFade', 'bgDecor', 'wallReadability', 'deckFrame', 'districts', 'districtFade', 'districtMore',
    'oldsurface', 'plainlook', 'look10', 'look14', 'look15', 'look16', 'look17', 'norenji', 'polish11', 'roofFeet',
    // 人・追手の見た目と動きの絵（位置・秒数・当たりは同じ）
    'chars', 'charOutline', 'zombieLife', 'zombieWear', 'footShadow', 'townFull', 'headKeep', 'outline', 'contact', 'dress',
    'hookShow', // 12/26 フックの見せ方：投げる・振られる・綱・離れ際・カメラの横ずれ（hook-show.js、docs/HOOK_SHOW_2026-12-26.md）
    'gripPose', 'bodyFeel', 'mantleStyle', 'unarmedPose', 'ventPose', 'stumblePose', 'parryCue', 'parryPose', 'biteAim',
    'bigLook', // 12/25 大物の体・塗り・腕の太さ（character-look.js の dressBig、docs/BIG_ZOMBIE_2026-12-25.md）
    'kickUp', 'dodgeMirror', 'dodgeStyle', 'dodgePoses', 'layerCap', 'dodgeShow', 'dodgeCount',
    'strikeLook', // 12/25 一撃の使い込みの見た目と音の下見（strike-view.js、docs/STRIKE_2026-12-25.md 9 章。当たり・回数は同じ）
    // 画面の演出
    'flowSmooth', // 12/28 技のつなぎ目の体とカメラをなめらかに（flow-smooth.js、docs/TOWN_LINE_2026-12-27.md の 12 章。絵とカメラだけ）
    'slideRide', // 12/28 滑っている間も体を動かす（fling-show.js の ride・human-dodge.js の RD_KEYS。絵だけ）
    'flingShow', // 12/27 滑って飛ぶ通しの姿勢とカメラ（fling-show.js、寺だけ）
    'rush', 'scarf', // 12/23 疾走感のカメラと足の運び・走者の首巻き（rush-feel.js・runner-scarf.js、docs/RUSH_FEEL_2026-12-23.md）
    'openingHud', 'eaveLights', 'shakeMoment', 'flowFeel', 'flowTag', 'flowEdge', 'flowTrail', 'threatHud', 'windFx', 'windLook', 'vignette',
    // カメラ（固定カメラは公開の遊び方）
    'cam', 'camera', 'cameraTrial', 'hangCam', 'fixedDistance', 'fixedPitch', 'fixedYaw',
    // 案内・初回・計測
    'nightSteps', // 12/23 イージー・ノーマルの段階の目標（言葉だけ。night-steps.js、docs/FIRST_THREE_2026-12-23.md）
    'entry', 'nextHint', // 12/23 初回カードの後の行き先・負けた直後の一手（entry-flow.js・next-hint.js、docs/ENTRY_STEP_2026-12-23.md）
    'nudge', // 12/30 操作に迷っている人への合図（control-nudge.js、docs/CONTROL_NUDGE_2026-12-30.md。言葉と光だけ）
    'controlsGuide', 'onboarding', 'firstGuide', 'firstLevel', 'skillSpot', 'skillPick', 'namegate', 'guidedEntry', 'learned', 'redWhy',
    'zombiePose', 'domQuiet', 'leapMemo', 'hiddenMatrix', 'probe', // 12/24 端末ごとのコマ数（同じ結果を少ない計算で。docs/DEVICE_FPS_2026-12-24.md）
    'shaderLoad', // 12/25 読み込み中は描かず、シェーダーを裏でまとめて組む（shader-load.js、docs/ENTRY_SMOOTH_2026-12-25.md）
    'perf', 'renderIdle', 'lateBatch', 'drawBatch', 'nomerge', 'homeWarm', 'homePrime', 'morphBuffers', 'autoQuality', 'coplanar',
  ]);
  const RULE = Object.freeze([
    'keepPress',   // 12/29 体が動けない間の押しを覚える（press-keep.js、docs/PRESS_KEEP_2026-12-29.md）
    'edgeHold',   // 12/29 縁ぎりぎりに降りても動けるように（edge-assist.js、docs/TRAP_SPOTS_2026-12-29.md 2 章）
    'doorEarly', 'ladderPress', 'zipAway',   // zipAway は 12/30（背を向けた人のジャンプでジップをつかまない）。ほかは 12/29 戸は体が届く前に開き始める（indoor-feedback.js）・はしごに付いた直後のジャンプで後ろへ離れない（escape-routes.js。同じ設計書の 12 章）
    'trap',   // 12/29 追い詰められて詰みやすい所の直し（trap-spots.js、docs/TRAP_SPOTS_2026-12-29.md）
    'ways',   // 12/29 無駄な穴・行き止まりを潰した 2 回め（trap-spots.js、docs/OPEN_WAYS_2026-12-29.md）
    'hookLow',   // 12/29 軒の下の的で、頭が上の床に当たって綱が外れても奈落へ投げ出さない（hook-landing.js、同じ文書の 7 章）
    'dropRun',   // 12/29 走って下の床へ降りるとき、宙で遅くならない（gap-trick.js の planRun、同じ文書の 9 章）
    'windowTrick',   // 12/29 窓への飛び込みの決め技（flow-vault.js の toWindow、docs/WINDOW_TRICK_2026-12-29.md）
    'wallCatch', 'wallLeave', 'wallBrink', 'windowAim',   // 12/29 壁走りの角・蹴り・届かない壁で落ちない・壁を走り終えた先に床が無いときだけ手前の床へ降ろす・奈落へ落ちるときだけ、浅い角度でも手の届く縁をつかむ（wall-catch.js）・窓の前の台から窓へ寄せる（window-dive.js、同じ文書の 6 章）
    'ease',   // 12/29 イージーを逃げ切るまで、覚えた技の所で 1 回だけゆっくりに（first-ease.js、docs/FIRST_NIGHT_2026-12-28.md 13 章）
    'stopGuide',   // 12/31 初めての技で画面を止めて押してもらう（時計も追手も止まる。stop-guide.js、同じ文書の 7 章）
    'moveGuide',   // 12/31 ふつうのパルクール技の案内（技ごとに 1 回だけゆっくり。move-guide.js、同じ文書の 6 章）
    'trickGuide',   // 12/30 特別な技の案内（縮む輪の間だけ、技ごとに 1 回できるまでゆっくり。trick-guide.js、docs/TRICK_GUIDE_2026-12-30.md）
    'taki',   // 12/28 滝をさかのぼる道（寺だけ、既定。temple-taki.js、docs/TEMPLE_TAKI_2026-12-28.md）
    'hall',   // 12/28 堂の中を抜ける道（寺だけ、既定。temple-hall.js、docs/TEMPLE_HALL_2026-12-28.md）
    'cross',   // 12/28 境内を横切る道（寺だけ、既定。temple-cross.js、docs/TEMPLE_CROSS_2026-12-28.md）
    'ascent',   // 12/28 塔へ登る道（寺だけ、既定。temple-ascent.js、docs/TEMPLE_ASCENT_2026-12-28.md）
    'flingFoe', 'pack', // 12/27 滑って飛ぶ通しに追手を絡ませる（fling-foe.js・temple-world.js の待ち伏せ、寺だけ）
    'climbDemo', // 12/25 昇る場面の確認用：降りて 5 秒で夜明けの直前まで時計を進める（climb-scene.js）
    'strike',  // 12/25・12/26 回し蹴り（既定。?strike=0 で出ない。strike.js、docs/STRIKE_2026-12-25.md）
    'strikeSet',  // 12/25 回し蹴りのたまり方を測る指定（start-max-need）
    'bigPunch', 'bigThrow', // 12/25 大物の殴り飛ばし・ゾンビ投げ（big-attack.js、docs/BIG_ZOMBIE_2026-12-25.md）
    // 旧市街の地形の足し引き
    'awnings', 'boxCut', 'c1Bridge', 'deadEnds', 'facade', 'gantryBase', 'hangWalls', 'ladderCut', 'links', 'prune', 'ropes', 'street',
    'oldtown_swing', 'swing_route', 'swingCourse',
    'kickNow', 'kickEven', 'wallAgain',   // 12/31 始め方をどの壁でもそろえる・壁に付いてからの押しは、その場で蹴る・走り切った後 0.35 秒まで蹴れる（wall-kicks.js・line-moves.js、docs/WALL_KICKS_2026-12-28.md 15 章）
    'kickHold',   // 12/30 壁を蹴って着いた後、跳び移る縁へ走っている間は輪を消さない・窓の壁の蹴りの受付 0.35 秒（wall-kicks.js、docs/WALL_KICKS_2026-12-28.md 13 章）
    'valleyBack',   // 12/30 谷の壁を、東から西へも走れる（wall-kicks.js、同 14 章）
    'stairFoot',   // 12/30 急な階段の足もとで「よじ登り」に化けない・登録の無かった階段を登録（stair-walk.js・map-links.js、docs/TRAP_SPOTS_2026-12-29.md 15 章）
    'kickFoot',   // 12/29 壁を 1 回蹴る道：帯の根もとで押しても出る（既定。0 で前。wall-kicks.js、docs/WALL_KICKS_2026-12-28.md 10 章）
    'kicks',   // 12/28 今ある壁を 1 回蹴る道（既定。0 で前。wall-kicks.js、docs/WALL_KICKS_2026-12-28.md）
    'east',   // 12/28 登る道の試作（中央屋上 → 東の鉄棒 3 本 → フックで塔。line-moves.js、docs/EAST_LINE_2026-12-28.md）
    'valley', // 12/29 谷くぐり（既定。0 で前。壁を 5 回つなぐ道。wall-kicks.js の VALLEY、docs/VALLEY_2026-12-29.md）
    'front',   // 12/29 お寺の表を抜ける道（12/30 から既定。0 で前。倒れる大杉・大竹・大太鼓。temple-front.js、docs/TEMPLE_FRONT_2026-12-29.md）
    'south',   // 12/29 南回り（12/30 から既定。0 で前。中央屋上 → 南の家並み → 大きな綱 → 中央屋上。south-line.js、docs/SOUTH_LINE_2026-12-29.md）
    'eastlap',   // 12/30 東回り（12/30 から既定。0 で前。line-kit.js・east-line.js、docs/LAP_LINES_2026-12-30.md）
    'frames', // 12/28 骨組み屋根の試作（中央屋上 → 東の町の奈落の上に、瓦の落ちた塔の屋根 2 つ。frame-roofs.js、docs/FRAME_ROOFS_2026-12-28.md）
    'lineFree',   // 12/30 つながる道は、指を離していても間合いが合えば技が出る（別の方へ倒した時だけ、ふつうのジャンプ。line-moves.js、docs/TOWN_LINE_2026-12-27.md 17 章）・南回りも（south-line.js、docs/SOUTH_LINE_2026-12-29.md 8 章）・谷くぐりと壁を蹴る技も（wall-kicks.js、docs/VALLEY_2026-12-29.md 8 章）・登る道／東回り／お寺の表／塔へ登る道も（docs/EAST_LINE_2026-12-28.md 8 章）
    'lineHand',   // 12/29 つながる道は自分で押して決める（早い押し・連打は空振り・次へ倒していること。line-moves.js、docs/TOWN_LINE_2026-12-27.md 16 章）
    'wallWide',   // 12/30 壁のすぐ横から走り出す範囲を 2.7 m・外へ 27° に広げた（wall-catch.js、docs/WALL_KICKS_2026-12-28.md 12 章）
    'barLean', 'kickAny', 'wallNear',   // 12/29 鉄棒は壁へ倒して離した時だけ壁の技／壁走り中はどこでも蹴れる／壁のすぐ横は外へ 20° まで走り出す（wall-kicks.js・line-moves.js・wall-jump-spots.js・wall-catch.js、docs/WALL_KICKS_2026-12-28.md 11 章）
    'wallAim', 'kickKeep',   // 12/29 西の壁：壁へ倒せば駆け上がり・沿えば横走り／蹴った後の線を保つ（wall-kicks.js・wall-catch.js、docs/WALL_KICKS_2026-12-28.md 9 章）
    'lineCue',   // 12/29 つながる道の押しどき（着いて 0.9 秒は受け付ける・始める所の輪と点線。line-moves.js・gap-show.js、docs/TOWN_LINE_2026-12-27.md 15 章）
    'farAuto',   // 12/29 滑り台から筒に入れば、押さなくても大飛び（既定。0 で前。town-line.js、docs/TOWN_LINE_2026-12-27.md 14 章）
    'line',   // 12/27 つながる道（東の塔 → 西の塔 → 中央屋上。town-line.js、docs/TOWN_LINE_2026-12-27.md）
    'cueYield',   // 12/30 かわしにならない押し（合図が出た直後・連打・着く所が無い）は、壁の技・決め技に渡す（parry.js の takes、docs/TRAP_SPOTS_2026-12-29.md）
    'cornerSlip', 'snagMap', 'cornerMap', 'stairHop', 'slipThrough',   // 12/28 物の角で止まらず脇を抜ける・物と物の間のすき間（corner-slip.js・map-prune.js、docs/SNAG_PASS_2026-12-28.md）
    'bumpStun',   // 12/28 壁に挟んだ追手のよろけを延ばさない（bite-shove.js の skyBumpStun、docs/BUMP_STUN_2026-12-28.md）
    'combo',  // 12/18 連続技の試作（北の通りの下屋。combo-links.js、docs/COMBO_PLAN_2026-12-17.md 8 章）
    'roofs',  // 12/22 屋根の町の試作（中央屋上の屋根裏 3 つ・町の切妻 4 軒。roof-town.js、docs/ROOF_TOWN_2026-12-22.md）
    'crown',  // 12/23 中央屋上の鐘楼（既定。?crown=0 で前。roof-crown.js、docs/ROOF_CROWN_2026-12-23.md）
    'roofBowl', 'jumpAim', 'jumpDrops', 'jumpKeep',  // 12/22 屋根から滑ってなぎ倒す・ジャンプ弾の着地点・置き場（docs/ROOF_SLIDE_2026-12-22.md）
    'flow',   // 12/17 連続性の直し（東の橋の溝。flow-links.js、docs/FLOW_BRIDGE_2026-12-17.md）
    // 寺の地形・経路（tv= の値の名前も含む。URL の名前としては来ないが、来ても決まりの側）
    'tv', 'templeRoutes', 'templeVents', 'pagodaClimb', 'pagodaLook', 'pagodaBand', 'pagodaHall', 'pagodaVent', 'pondSkim',
    'climbEntry', 'templeHook', 'kodoRoom', 'kodoVent', 'railGuard', 'ventFloor', 'ventMark', 'cornerLo',
    'attic9', 'bell25', 'bell7', 'bellclimb0', 'bellhook61', 'bellpyramid', 'boxroof', 'bush9', 'capclimb0', 'cappyramid', 'ceil13', 'cornerlo0',
    'drop33', 'eave44', 'finial9', 'flatall', 'flatkondo', 'flatring', 'gableroof', 'gatebox', 'gatepost24', 'gatestrip', 'grabfree', 'hall44',
    'holeup', 'in8', 'kodostaire', 'kondohook265', 'lantern2', 'lowcliff', 'lowroof', 'narrowbell', 'noambush', 'nobell', 'nochozu',
    'nodawn', 'nogatepost', 'noglow', 'noinside', 'nokodostairw', 'nolongzip', 'nolows', 'nomist', 'nopeak', 'nopool', 'noroofwalk',
    'bellgroove', 'noaccent', 'noisles', 'nocorner', 'nofling', 'nolong', 'nosouth', 'nofords', 'nogim', 'noyama', 'notaki', 'norouka', 'noslide4', 'noskin', 'nostreams', 'nosutrapillar', 'notoro', 'notree', 'nowesthooks', 'onebracket', 'onerow', 'otorii9', 'pg9', 'pgeast', 'pgwin1',
    'pillar9', 'plaincourt', 'plainrock', 'plainwalls', 'pondpost', 'pondpost0', 'ringbump', 'sekido36', 'shrine12', 'shrine9',
    'shumokubar', 'slabbase', 'smallhalls', 'stairs', 'startpagoda', 'strictspawn', 'toripost9', 'toro3', 'v7', 'wallne', 'wide', 'zushi0',
    // 人の動き・取っ手・着地
    'hang', 'hangChase', 'hangLatch', 'hangNext', 'hangAuto', 'hangUp', 'kickCap', 'landAssist', 'airTrick', 'autoJump', 'zombieVault',
    'hookAround', 'fallSave',   // 12/22 正面に無ければまわりのフックへ・町の外へ落ちたら 1 回だけ引き戻す（docs/FEEL_PASS_2026-12-22.md）
    'hookTapAny',   // 12/19 印が出ている間は、どこをタップしてもその支点へ掛ける（docs/PERF_CONTROLS_2026-12-19.md）
    // 追手・出現・出来事
    'firstGift',   // 12/23 最初の 1 回でスキルを 1 つ渡す（first-gift.js、docs/FIRST_THREE_2026-12-23.md）
    'gapRush',   // 12/25 決め技の後、上限の速さが続く秒数（flow-vault.js、docs/GAP_TRICK_2026-12-24.md の 24 章）
    'gapTurn', 'gapEarly',  // 12/24 決め技の向きの許し・早めの押しの持ち越し（flow-vault.js、設計書 21 章）
    'gapWish',  // 12/25 決め技は、曲がる前の向きへ飛ばず、倒している方へ（flow-vault.js、設計書 23 章）
    'gapAuto',   // 12/24 走るだけの跳び（12/25 から既定。gap-auto.js、docs/GAP_LEAP_2026-12-24.md）
    'gapFar',  // 12/26 広い隙間・高台からの決め技の試作（gap-trick.js の planFar・planPlunge、docs/GAP_FAR_2026-12-26.md）
    'gapTrick',  // 12/24 跳び移りの決め技（gap-trick.js、docs/GAP_TRICK_2026-12-24.md）
    'vault',  // 12/24 乗り越えの技の試作（タイミングよく押すと跳び箱・飛び込み前転・前宙。flow-vault.js、docs/FLOW_VAULT_2026-12-24.md）
    'help',   // 12/23 イージーの補助（easy-help.js、docs/EASY_HELP_2026-12-23.md）
    'step',   // 12/23 イージー → ノーマルの段差の試作（step-trial.js、docs/ENTRY_STEP_2026-12-23.md）
    'campRush', 'returnRush', 'loopRush', 'bigLap', 'loopTry', 'bossFall', 'spawnValve', 'zombieGaps', 'zombieFooting', 'squeezeAim', 'boss', 'dogModel', 'random_start', 'start', 'start_spot', 'paraglider',
    // かわし
    'parry', 'parryCamp', 'parryCool', 'parryPre', 'parryRed', 'parryRedCool', 'parryRedCoolAir', 'parryWindup',
    'autoDodge', 'dodgeAuto', 'dodgeDemo', 'dodgePlan', 'dodgeSkim', 'dodgeSlow', 'dodgeBig', 'respiteKind',
    'redBig', 'redClimb', 'redFar', 'redFine', 'redOrder', 'redOver', 'bigTop',
    'bigLeap',   // 12/26 犬の大跳びと、壁・箱を蹴って返り討ち（試作。big-leap.js、docs/BIG_LEAP_2026-12-26.md）
    'dogPounce', 'sideRoll', 'dogStep',   // 12/15 犬の飛びつき・横でんぐり返し・宙の犬の背中を踏む（docs/DOG_POUNCE_2026-12-15.md）
    // 道具・武器
    'decoyBite', 'rescue2', 'rescueAuto', 'rescueUrge', 'rescueTrap' /* 12/29 逃げ道が無いときも緊急退避のボタンを光らせる */, 'return', 'blastKnife', 'blastSteer', 'drops', 'srDrop', 'startGun', 'dryBare', 'manualFire',
    'skills', 'sp',   // 12/20 スキルツリー（skill-tree.js。skills=0 効果なし・all 全部・reset 消す、sp=数 SP を置く）
    'autoFireGate', 'sniper', 'srGuard', 'srNear', 'srQuick', 'srSlow', 'srSnap', 'srHead', 'srLock', 'srPierce',
    // 開発・検査・別の遊び方（もともとランキングに載らない物も、念のため）
    'challengeDebug', 'channel', 'clockAt', 'learn', 'practice', 'section', 'replay', 'ownerReplay', 'qa',
  ]);
  const rule = new Set(RULE);
  // URL の検索部分（'?a=1&b=2'）から、遊びの決まりを変える名前だけを返す
  function inSearch(search) {
    let params;
    try { params = new URLSearchParams(search || ''); } catch { return []; }
    const out = [];
    // strike=1 は 12/25 から既定と同じ（試作の間の URL を覚えている端末の記録を、順位から外さない）
    for (const [key, value] of params) if (rule.has(key) && !(key === 'strike' && value === '1') && !out.includes(key)) out.push(key);
    return out;
  }
  const api = Object.freeze({ LOOK, RULE, inSearch });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.skyRuleFlags = api;
})(globalThis);
