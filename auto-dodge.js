// 自動のかわし（2026-12-06）。噛まれる瞬間に、クールダウンが溜まっていれば噛まれる代わりに自動でかわす。
// 本人：「リアルタイムでかわすのは難しい。自動で演出が展開される方が易しいし俺カッケーになる。決まったら距離を取れる」→ 制限は案A（クールダウン）。
//
// 出る瞬間：各ページの Dd（ゾンビの攻撃が当たってライフが減る所）の入口。噛まれる場面と同じ数だけ出番がある。
// 技は状況で自動に選ぶ（ボタン不要）：
//   crowd 周り 2.5 m に 3 体以上 → 一度体を後ろへ倒し、いちばん空いている向きへ群れの頭上を前宙で越える（4 m）
//   over  正面から          → 相手の頭上を前宙で越えて、背後 3 m に降りる
//   spin  横から            → 体を1回転ひねりながら、相手と反対の斜め前へ 3 m
//   roll  後ろから          → 前へ飛び込んで前転、3.2 m
// 決まりごと：
//   - 着地点に同じ高さの床があり、通り道が空いていて、着地点の 1.3 m 以内に追手がいないときだけ出す（ほかの向きも試す）。
//     出せないときは従来どおり噛まれる（bite-shove.js の押し返し）。
//   - 横の速さは 3.8〜5.5 m/s で、走りの速さ（6 m/s）を超えない（技で速くしない）。時間も遅くしない。
//   - 相手は 1 s よろける（群れ越えは周りも 1 s）。かわしている間と着地後 0.4 s は無敵。
//   - 大物（ボス boss-zombie.js）は、ほかの追手と同じに合わせられるが、倒れない・押されない（のけぞる／沈むだけ。12/11、設計書 27.10、
//     AUTO_DODGE.big・solid()。`?redBig=0` で前＝ほかの追手と同じに倒れる）。踏む高さは見た目の頭 big.top（`?bigTop=0` で前）。
//     今は出していない追跡者（stalker）は、床から赤で押したときだけ技になる（オレンジ・空中・自動は出ない。`?redBig=0` で前＝かわさない）。
//     地上（通常・スライディング）にいるときだけ。
//   - クールダウンは難易度ごと（イージー 6 s・ノーマル 8 s・ハード 12 s・超ベリーハード 16 s）。ランの最初は溜まっている。
//   - かわしている間は軌道を固定する（lockInput）。走っている人はスティックを倒したままなので、空中の操作を効かせると
//     安全を確かめた着地点から最大 5.2 m ずれた（12/06 実測）。移動・ジャンプ・スライド・フックの入力は着地まで受け付けない。
//   - 操作の決まり（docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md の 5 章）：
//     O3 かわしの間〜着地後 0.3 s はカメラの向きを回さない（follow-camera.js が holdView を読む）。かんたん操作では進む向きも保つ。
//     O4 倒しているスティックの向き ±60° に安全な候補があれば、その中でいちばん近いものを選ぶ。
//     O8 その人の最初の1回だけ「自動でかわした」。O9 溜まり具合はスキル欄の左の細いゲージ（ボタンに見せない・押すと「自動で出ます」）。
//     12/08 から既定の判定「合わせて押す」（parry.js）では、O8 は「合図に合わせてかわした」・O9 はゲージ「かわし」で押すと「合図に合わせてジャンプ」。
//     O10 出た回数・溜まっていたのに噛まれた回数をプレイ記録（diagnostics.perf.autoDodge）へ。O11 一人称では出さない。
//     O12 動きを減らす設定では回転なしの横っ跳び。
//   - 頭上が低くて跳ぶ技が出せないときは、スライディングで相手の脇を抜ける（C）。
//   - STEP 3（12/06）：技を設計書 2 章の並びに。壁が近ければ A 壁キック宙返り（全方向で最優先）、横から B 相手を蹴って後方宙返り、
//     逃げ道へ抜けるときは飛び込み前転（水平ひねりはやめた）。体は技の向きへ向ける（zombie-vault.js の playMove。カメラは動かさない）。
//     1つの技は段（phases）で進む：寄る → 登る → 宙返り のように。段の切り替わりで速さを決め直す（どの段も横は 6 m/s 以下）。
//   - 12/06 夜 2（docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 15 章）：囲まれ（crowd）は群れの頭上越えではなく「頭を踏む」連続に。
//     周り 2.5 m に噛みに来た相手＋もう 1 体で出る。どの技でも着地点に追手がいれば、その頭を踏んで次へ（chain：頭は最大 2 つ、
//     ハード・超ベリーハードは 1 つ、全体 2.2 s 以内、最後は安全な床）。相手のよろけは「技の時間＋1 s」（上の「1 s」は古い）。
//     蹴りは 8 m/s で約 2 m 飛ばす。見せ方（カメラ・相手の反応・×2 の表示）は dodge-show.js、噛まれにいく入口は dodge-demo.js（?dodgeDemo=1）。
// `?autoDodge=0` で外す（従来の噛まれ→押し返しだけ）。
import { RESPITE, reach, pick as pickByRespite } from './dodge-respite.js?v=20261207-dodge-dive-v1';
import { PARRY } from './parry.js?v=20270102-guide3';
const TAU = Math.PI * 2;

export const AUTO_DODGE = Object.freeze({
  cooldown: Object.freeze({ easy: 6, normal: 8, hard: 12, extreme: 16 }),
  // 12/06 夜：囲まれ＝頭を踏む連続（下の chain）。3 体がそろうことはめったに無かったので、噛みに来た相手＋もう 1 体で出す。
  crowdCount: 2, crowdRadius: 2.5,
  kinds: Object.freeze({
    // 囲まれ：床 → 頭（chain.leap）→ 床か次の頭。dist・time は候補の目安（実際の軌道は safeCrowd）。
    crowd: { dist: 3, time: .55 },
    // 倒立越え：0.405 s で相手の真上（足 1.9 m。逆さの手が相手の頭〜肩に来る高さ。動画で合わせた）へ前へ上がり、残り 0.495 s で 2.9 m 先へ（5.9 m/s）。
    over: { beyond: 2.9, time: .9, plant: .405, top: 1.9 },
    spin: { dist: 3, time: .55 },
    roll: { dist: 3.2, time: .6 },
    // 12/15 横でんぐり返し（犬にオレンジで合わせたとき。docs/DOG_POUNCE_2026-12-15.md 2 章）：犬の進む線に直角へ dist m を time s（4.8 m/s）。
    // 体は低いまま（腰 0.45 m・頭上は room m あれば出せる）。hop：浮く速さ（m/s。前半 hop で上がり、後半 hop × fall で下がる＝最大 hop × time / 2 m。
    // 下りを少し遅くして、床に着くのを転がり切る時刻に合わせる＝床に吸い付く分だけ早く着いて 2.4 m に届かなかった）。
    // enough：この余裕（s）があれば今の技の選び方より先に決める。leapOver・leapClear：飛びつき中の犬が人のいた所を越えて滑る距離・着地点へ近づける距離。
    // 12/15 夜 2（設計書 6.8。本人「人が犬の下をくぐる」）：押したらすぐ低く沈み、始めの slow s は slowSpeed m/s でゆっくり横へ（犬が頭上を越える間、
    // 犬の通り道の斜め下にいる）、そのあと残りを転がり抜ける（time 0.7 s・どの段も 6 m/s 以下）。体を床へ下ろすのは見た目（zombie-vault.js の sideRoll）。
    sideRoll: { dist: 2.4, time: .5, hop: .8, fall: .6, room: 1.0, enough: 1.0, lateral: .3, leapOver: 1.5, leapClear: 1.7, slow: .1, slowSpeed: 3 },   // 12/16：沈む 0.1 s → 1 回転がる（5.3 m/s）
    slide: { dist: 3.2, time: .55, side: .7 },
    // A：壁まで最大 1.5 m 寄り（6 m/s）、壁に 2 歩（0.22 s で 1.2 m 上がる）、蹴って 0.7 s の宙返りで 4.05 m 先（壁から約 4.5 m）。
    wall: { reach: 2.0, near: .4, runMax: 1.5, runSpeed: 6, climb: .22, rise: 1.2, flip: .7, dist: 4.05, minTop: 2.0, stun: 1.5 },
    // B：膝を引いて蹴る 0.18 s（小さく浮く）→ 反動で相手と反対へ 3.5 m、0.6 s の後方宙返り（5.8 m/s）。相手は後ろへ飛び 1.2 s、その後ろ 1 m の追手も 0.6 s。
    // 12/06 夜：相手が飛ぶのが見えるように 5 → 8 m/s（よろけ中は exp(-3.5 t) で止まるので約 2.3 m 飛んで倒れる）。
    // 12/06 夜 4（巻き込む）：飛ばした相手の後ろ bowl m・幅 ±bowlWidth m にいる追手も倒れる（よろけは相手と同じ＝技の残り＋1 s、bowlPush m/s で押す）。
    // fly＝飛ばされた相手が進む道のり（余裕の見積もり用。8 m/s・exp(-3.5 t) で約 2.3 m）。前（?dodgePlan=old）は真後ろ 1 m の 1 体を 0.6 s。
    kick: { windup: .18, hop: 2.2, dist: 3.5, time: .6, push: 8, stun: 1.2, behind: 1, behindStun: .6, bowl: 4.2, bowlWidth: 1, bowlPush: 5, fly: 2.3 },
  }),
  // 12/06 夜 4（地形で離す）：着地点の床の高さの許容（技ごと。前はどれも +0.4／−0.6 m）。壁キックは向かいの屋根へ、蹴りの宙返りは一段上へ、
  // 前転・蹴り・壁キックは 1.6 m までの段を飛び降りる。高さの違う着地点は、追手の経路の点がある所（＝追手も来られる。安全地帯にしない）で、
  // 進む向きの inset m 先にも同じ床が続く所だけ（勢いで縁から落ちない）。wallDist：壁キックの宙返りの距離（狭い路地用に短い方も）。
  // trip：壁キックで、壁へ突っ込んだ相手の trip m 以内の追手がつまずく（技の残り＋tripStun s）。
  edge: Object.freeze({ up: Object.freeze({ wall: 2.6, kick: 1.2 }), down: Object.freeze({ wall: 1.6, kick: 1.6, roll: 1.6 }),
    inset: .45, wallDist: Object.freeze([4.05, 3]), trip: 1.6, tripStun: .5,
    // 空振りの巻き込み：かわした瞬間、飛びかかれる距離（lunge m）にいた追手は、人が元いた所へ飛びかかって空振りする（技の時間＋lungeStun s）。
    // 測って決めた（tools/dodge-respite.cjs）：技は 0.6〜0.9 s かかり、その間に 3〜5 m 先の追手が着地点まで走ってくる
    // （着地した瞬間に次の 1 体が 1.1 m 以内＝余裕の中央値 0 s）。距離（3〜4 m・走りより速くしない）だけでは差が付かない。
    lunge: 4.5, lungeStun: 1.7,
    // 飛びかかり（12/07。本人「違和感なくよろける形に。勢い余ってなのか、転ぶのか。近くに物があれば利用」）：巻き込まれた追手はその場で固まらず、
    // 人がいた所へ飛びかかり、勢い余って前へ転ぶ。行き先に壁・物があればぶつかる（よろけ ＋lungeWall s）。床の端・着地点の手前では止まる。
    // lungeSpeed：飛びかかる速さの上限（追手の走りと同じくらい）。よろけている間の速さは exp(-lungeDrag t) で落ちる（エンジンと同じ値）＝滑るのは 速さ÷lungeDrag m。
    // lungeOver：人がいた所を行き過ぎる距離。lungeClear：着地点へはこれより近づかない（噛みに来た相手は lungeClearBiter＝着地で 3 m 近く離れる決まりを保つ）。lungeNear：蹴りの溜め（その場に 0.18 s いる）の間は、これより近い追手は動かさない。
    // stunAfter：噛みに来た相手・踏んだ頭・蹴りで倒した列のよろけ（技の時間＋この秒数。前は 1 s）。
    stunAfter: 1.7,
    lungeSpeed: 7, lungeDrag: 3.5, lungeOver: .8, lungeClear: 1.8, lungeClearBiter: 2.85, lungeNear: 1.2, lungeWall: .4 }),
  // 足がかりの連続（設計書 4 章、12/06 夜）。着地しようとした所に追手がいたら、その頭（床 +1.8 m）を踏んで次へ。
  //   床→頭 leap 0.55 s（上へ約 8.8 m/s）、頭→頭 hop 0.5 s（上へ 5 m/s）、頭→床 down 0.6 s（上へ 3 m/s）。横はどれも 5.8 m/s 以下。
  //   頭は 2 つまで（ハード・超ベリーハードは 1 つ）、合計 2.2 s 以内。最後は必ず安全な床。踏む相手は技の始めにその場で止める
  //   （設計書の「踏む直前に組み直す」の代わり：相手が動かないので最初に決めた道のまま）。大物・犬・登り／落ちている最中は踏まない。
  chain: Object.freeze({ leap: .55, hop: .5, down: .6, maxSpeed: 5.8, reach: 3.2, headMin: 1.4, headMax: 2.9, headDy: .6,
    floorDist: Object.freeze([3, 2.5]), turns: Object.freeze([0, Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3]),
    steps: 2, hardSteps: 1, maxTotal: 2.2,
    touch: .8 }),   // 頭へ跳ぶ段のこの割合で足が頭に着き、踏まれた相手が沈み始める（12/08、見た目だけ）
  // よろけは「技の時間＋1 s」（12/06 夜、引き継ぎ書 4 章の 4）。前は 1 s 固定で、着地ごろに切れて 1.7〜2.2 s で噛まれ直した。
  stunAfter: 1,
  wishCone: Math.PI / 3, // ±60°：スティックの向きに近い候補を優先する範囲（設計書 O4）
  viewHold: .3,          // s 着地のあともカメラの向きを回さない時間（O3）
  slideHeight: .85, standHeight: 1.7,
  bodyHeight: 1.8,       // m 跳ぶ技の通り道を確かめる体の高さ（人の当たりは 1.75 m。1.5 だと高い所で頭を梁にぶつけて早く落ちた）
  gravity: 20,
  // down：高い面へは、頂点が着地の高さより down m 以上うえを越えて、下りながら着く弧だけ（頂点ちょうどで着く弧は、縁の壁に当たって床へ落ちた。12/11 夜）。
  skim: Object.freeze({ gap: .2, ends: .8, down: .1 }),   // m 弧の足の下に空ける高さ・出だしと着地の手前で見ない距離（?dodgeSkim=0 で前）
  // 大物（ボス。今は出ない追跡者も）：技の踏み台にはなるが、倒れない（12/11 夜、設計書 27.10。本人「折衷案：踏めるが倒れない」）。
  // stun：蹴られた・手をつかれた・踏まれた瞬間から、この秒数だけ足が止まる（倒れない・飛ばされない）。top：踏む高さ（見た目の頭）m。
  // `?redBig=0` で前（ボスはほかの追手と同じに倒れる・追跡者はかわせない）。top は `?bigTop=0` で前（当たりの高さ）。
  // punch：12/25 から大物は殴る（big-attack.js）。大きく空振りするので、足が止まるのは 1.2 秒（`?bigPunch=0` で前の .5 秒）。
  big: Object.freeze({ stun: .5, punch: 1.2, top: 2.4 }),
  landClear: 1.3,      // m 着地点のまわりに追手がいない
  stepUp: .4, stepDown: .6, // m 着地点の床の高さの許容（同じ高さ）
  stun: 1, crowdStun: 1, afterInvuln: .4,
  demoCooldown: 1.5,   // s ?dodgeDemo=1（噛まれにいく確認用）のときだけ
  // 空中キック（12/08、設計書 25 章。本人「空中キック使うと自ら交わしゲージを消費してゾンビキックで相手を退かせて、近くに障害物あればそこに着地とかどう？それもマトリックスで」）。
  // 判定「合わせて押す」のとき、空中で押すと：ゲージが満ちていて、前（動く向き・なければ体の向きの ±60°）reach m 以内に追手がいれば、
  // 宙で一瞬止まって（hang s）蹴り、相手をどかして、近くの乗れる物（床より obstacle m 以上高い・追手の経路の点がある＝追手も来られる）へ着地。
  // 無ければ同じ高さの床（これも経路の点がある所）。どの向きも塞がっていれば出さない（ふつうの空中の技）。横の速さは maxSpeed 以下。
  // 着地の高さは、跳ぶ前の床から up m（よじ登れる 3.2 m より低い）・下へ down m まで。
  air: Object.freeze({ reach: 2.5, cone: .5, hang: .18, dist: Object.freeze([3.2, 2.6, 2]),
    turns: Object.freeze([0, Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2]),
    up: 2.6, rise: 1.4, down: 1.6, obstacle: .45, maxSpeed: 6, time: .6,
    // 2 段の合図の赤で押した（12/10、設計書 27 章、parry.js）：乗れる物を redDist まで広く探す（旧市街で、乗れる物に届く場面 14% → 19%。
    // ±120° まで広げると追手の側へ回り込むので広げない）。床で押したときは、lift m を liftTime s で跳び上がってから蹴る（床の上で宙に止まらない）。
    // 物の上は、余裕（dodge-respite.js）が床の最良より 0.3 s 以上悪くなければ選ぶ（追手の真ん中へ降りない）。
    // 12/10 の続き（本人「近くに建物があるのに乗れない。ゾンビを蹴った勢いで乗れるようにしたい」→ 4.0 m）：赤の蹴りは、跳ぶ前の床から redUp m まで
    // 上がれる（蹴った所から redRise m 上まで）。前は 2.2 m で、町の屋根はたいてい外れていた。乗れる物に届く場面 旧市街 19% → 27%。
    // 高い屋根は、ふつうの弧だと頂点のあたりで着いて縁に当たるので、頂点が着地より redArc m 上を越える弧（redMaxTime s まで）も試す。
    // よじ登れる 3.2 m より上の屋根は、蹴りでしか上がれない＝上で止まって撃つを測った（設計書 27.2）。
    redDist: Object.freeze([4.5, 4, 3.6, 3.2, 2.6, 2]), redUp: 4.0, redRise: 3.2, redArc: Object.freeze([.6, 1.0, 1.6]), redMaxTime: 1.4, redNo: Object.freeze({ town: Object.freeze([Object.freeze([-57, 9.2, 15, 3]), Object.freeze([-67.5, 4.4, 1, 3.5])]), temple: Object.freeze([]) }), lift: .8, liftTime: .2, upWorse: .3,
    // 12/11（設計書 27.7。本人「前にしか障害物ないなら前宙とかにした方がいいのでは」「移動アナログパッドの向きに応じて変えるのも一案」）：
    // 追手の側（追手の向きから ±60°）の乗れる物へは、蹴らずに、追手の肩に手をついて前宙で越えて乗る（kind over・床から赤で押したときだけ）。
    // 蹴ると追手は着地する側へ飛ぶので蹴らない（追手はその場で押されて倒れる）。物の上だけ（追手の向こうの床へは降りない）。
    // どの物へ行くかは、今までと同じくスティックの向き（±60°）を先に見て、余裕で選ぶ（pickKick）。`?redOver=0` で前（追手と反対の半円だけ）。
    overTurns: Object.freeze([0, Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3]), overDist: Object.freeze([4.5, 4, 3.6, 3.2, 2.6]),
    overPlant: .3, overTop: 1.9, overPass: 2.0, overTime: .5, overClear: 1.0,
    // 壁ぎわから真上へ伸び上がって乗る（groundKickPlan の climb。縁より over m 上まで上がってから time s 以上で台の上へ）。`?redClimb=0` で前。
    climb: Object.freeze({ over: .35, time: .3 }),
    // 12/11：赤の蹴りの探す点を細かく（7 向き × 6 距離 → 13 向き（15° おき）× 11 距離（0.25 m おき））。粗いと、1 つの物に点が 1〜2 個しか
    // 落ちず、その点が縁・壁ぎわで断られると物ごと外れていた（記録の「縁」「すき間」）。`?redFine=0` で前。
    redTurns: Object.freeze([0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90].map(a => a * Math.PI / 180)),
    redDistFine: Object.freeze([4.5, 4.25, 4, 3.75, 3.5, 3.25, 3, 2.75, 2.5, 2.25, 2]),
    // 12/11 夜（設計書 27.9。本人「近くに乗れる範囲で障害物がないなら、ゾンビの頭を蹴り上げてバク宙でより遠くに飛べたり、頭を踏み台に前宙して飛び乗れたり」）：
    // 近く（4.5 m まで）に乗れる物が無いときだけ、遠い物（min〜max m）へ。速さは今までと同じ 6 m/s 以下＝距離は滞空時間で伸ばす。
    //   追手と反対：頭を蹴り上げてバク宙（蹴りと同じ段。飛ぶ時間 maxTime s まで）。
    //   追手の向こう：頭を踏み台に前宙（床 → 頭 leap s 以上（横 5.8 m/s 以下）→ 頭から物の上へ stepTime s 以上。全体 total s まで）。
    // 踏む高さは追手ごと（犬は背中 dogTop m・ほかは体の高さ）。`?redFar=0` で前（近くの物だけ）。
    // 12/15 宙の犬（dog-pounce.js の飛びつき中）を赤で迎え撃つ（12/15 夜 2、設計書 6.8：口が届く前に）：押して dogKick s で、近づいてくる犬の胸
    // （体の中心から人の側へ dogChest m・高さは宙の高さ＋dogChestUp）を、体の前 dogFootFwd m・足元から dogFootUp m 上へ出した足で蹴り、その反動で前宙。
    // 物が無ければ犬の向こう dogFloor m の床へ。dogLeap は ?dogStep=0 でない古い計画用（使わない）。
    dogLeap: .2, dogKick: .08, dogChest: .25, dogChestUp: .5, dogFootFwd: .6, dogFootUp: .9, dogFloor: 3, dogSlam: 6, dogFloorTurns: Object.freeze([0, 15, -15].map(a => a * Math.PI / 180)),
    far: Object.freeze({ min: 4.5, max: 6.5, step: .25, maxTime: 1.6, leap: .45, stepTime: .5, total: 2.0, dogTop: .75,
      stepTurns: Object.freeze([0, 15, -15, 30, -30, 45, -45, 60, -60].map(a => a * Math.PI / 180)) }) }),
});

const norm = (x, z) => { const d = Math.hypot(x, z) || 1; return { x: x / d, z: z / d }; };

// 技の候補（優先順）。player:{x,y,z}、f:向き（単位）、attacker:{pos}、zombies:配列。
// wide（12/06 夜 4）：蹴りを相手の向きに関係なく候補に入れる（後ろから来た相手にも、振り向いて蹴り → 後方宙返りで進む向きへ。
// 選ぶのは余裕＝dodge-respite.js）。
export function plan(player, f, attacker, zombies, wish = null, wide = false) {
  const K = AUTO_DODGE.kinds, out = [];
  const ax = attacker.pos.x - player.x, az = attacker.pos.z - player.z, ad = Math.hypot(ax, az) || .01;
  const a = { x: ax / ad, z: az / ad }, dot = a.x * f.x + a.z * f.z;
  const crowd = zombies.filter(z => z && !z.dead && !z.stalker && z.pos && Math.abs(z.pos.y - player.y) < 1.2 &&
    Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < AUTO_DODGE.crowdRadius);
  // 16 方向を「いちばん近い追手からの角度」が大きい順に（空いている向き）。
  const open = [];
  for (let i = 0; i < 16; i++) {
    const ang = i / 16 * TAU, d = { x: Math.sin(ang), z: Math.cos(ang) };
    let gap = Math.PI;
    for (const z of crowd) {
      const zx = z.pos.x - player.x, zz = z.pos.z - player.z, zd = Math.hypot(zx, zz) || .01;
      gap = Math.min(gap, Math.acos(Math.max(-1, Math.min(1, (zx * d.x + zz * d.z) / zd))));
    }
    open.push({ d, gap });
  }
  open.sort((p, q) => q.gap - p.gap);
  // 囲まれ：周りの1体の頭を踏んで越える（足がかりの連続の1回目）。踏んだ先が空いている相手（ほかの追手との角度が大きい）から。
  if (crowd.length >= AUTO_DODGE.crowdCount) {
    const heads = crowd.map(z => {
      const d = norm(z.pos.x - player.x, z.pos.z - player.z);
      let gap = Math.PI;
      for (const o of crowd) if (o !== z) { const ox = o.pos.x - player.x, oz = o.pos.z - player.z, od = Math.hypot(ox, oz) || .01; gap = Math.min(gap, Math.acos(Math.max(-1, Math.min(1, (ox * d.x + oz * d.z) / od)))); }
      return { z, d, gap };
    }).sort((p, q) => q.gap - p.gap);
    for (const h of heads) out.push({ kind: 'crowd', dir: h.d, head: h.z, ...K.crowd });
  }
  // 段（tier）：2 = 囲まれ、3 = 相手の向きで決まる技と逃げ道。同じ段の中で O4（行きたい向き）が効く。壁キック（段 1）は wallPlan()。
  for (const c of out) c.tier = 2;
  // 蹴りは横から来た相手の技。wide（12/06 夜 4）：正面・後ろの相手にも候補に出す（extra＝余裕が増えるときだけ選ばれる。列を巻き込める）。
  const kick = extra => out.push({ kind: 'kick', dir: Math.abs(dot) <= .5 ? norm(-a.x + f.x * .35, -a.z + f.z * .35) : { x: -a.x, z: -a.z }, dist: K.kick.dist, time: K.kick.time, tier: 3, ...(extra ? { extra: true } : null) });
  if (dot > .5) { out.push({ kind: 'over', dir: a, dist: ad + K.over.beyond, time: K.over.time, tier: 3, target: attacker }); if (wide) kick(true); }
  else if (dot < -.5) { if (wide) kick(true); out.push({ kind: 'roll', dir: f, ...K.roll, tier: 3 }); }
  else kick(false);
  // 決めた向きが塞がっていたら、空いている向きへ飛び込み前転で抜ける（12/06 STEP 3：水平ひねりをやめた）。
  for (const o of open.slice(0, 8)) out.push({ kind: 'roll', dir: o.d, ...K.roll, tier: 3 });
  // 行きたい向き（O4）。その向きの候補も足しておく（囲まれなら群れ越え、それ以外は飛び込み前転）。
  if (wish) out.push({ kind: 'roll', dir: wish, ...K.roll, tier: 3 });
  return out;
}

// 頭上が低くて跳ぶ技が出せないときのスライディング（C）。相手の脇 0.7 m を抜ける向き・相手から離れる向き・行きたい向き・空いている向き。
export function slidePlan(player, f, attacker, wish) {
  const K = AUTO_DODGE.kinds.slide, out = [];
  const ax = attacker.pos.x - player.x, az = attacker.pos.z - player.z, ad = Math.hypot(ax, az) || .01;
  const a = { x: ax / ad, z: az / ad }, perp = { x: -a.z, z: a.x };
  for (const side of [1, -1]) out.push({ kind: 'slide', tier: 4, dir: norm(ax + perp.x * K.side * side, az + perp.z * K.side * side), dist: K.dist, time: K.time });
  out.push({ kind: 'slide', tier: 4, dir: { x: -a.x, z: -a.z }, dist: K.dist, time: K.time });
  if (wish) out.push({ kind: 'slide', tier: 4, dir: wish, dist: K.dist, time: K.time });
  for (let i = 0; i < 8; i++) { const g = i / 8 * TAU; out.push({ kind: 'slide', tier: 4, dir: { x: Math.sin(g), z: Math.cos(g) }, dist: K.dist, time: K.time }); }
  return out;
}

// 安全な候補から1つ選ぶ（O4）。wish があれば ±60° 以内でいちばん近いもの（同じなら先の候補）、なければ並びの最初。
// 段（tier）が小さい順に見て、安全な候補がある最初の段で決める（壁キック → 囲まれ → 相手の向きの技と逃げ道 → スライディング）。
export function choose(cands, check, wish) {
  const tiers = [...new Set(cands.map(c => c.tier ?? 3))].sort((a, b) => a - b);
  for (const tier of tiers) {
    let first = null, best = null, bestAng = Infinity;
    for (const cand of cands) {
      if ((cand.tier ?? 3) !== tier) continue;
      const move = check(cand);
      if (!move) continue;
      if (!first) first = { cand, move };
      if (!wish) break;
      const d = cand.wishDir || cand.dir;
      const ang = Math.acos(Math.max(-1, Math.min(1, d.x * wish.x + d.z * wish.z)));
      if (ang <= AUTO_DODGE.wishCone + 1e-6 && ang < bestAng - 1e-6) { best = { cand, move }; bestAng = ang; }
    }
    if (best || first) return best || first;
  }
  return null;
}

// A 壁キック：2.5 m 以内の壁（足もと 0.6 m 以下から 2.0 m 以上の高さまで続く面）を 16 方向で探す。近い順に2面まで。
// 跳ぶ向きは壁の法線から ±45°（5 通り）。free(x,y,z,r,h)：空間が空いている。
export function wallPlan(player, free, wide = false) {
  const W = AUTO_DODGE.kinds.wall, walls = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, u = { x: Math.sin(a), z: Math.cos(a) };
    for (let d = W.near + .05; d <= W.reach + 1e-6; d += .05) {
      const x = player.x + u.x * d, z = player.z + u.z * d;
      if (free(x, player.y + .3, z, .12, 1.6)) continue;
      if (!free(x, player.y + .05, z, .12, .5) && free(x + u.x * .25, player.y + W.minTop, z + u.z * .25, .1, .2)) break; // 低い段（上に立てる）
      if (free(x + u.x * .1, player.y + W.minTop - .2, z + u.z * .1, .1, .3)) break; // 2.0 m に届かない
      walls.push({ u, d });
      break;
    }
  }
  walls.sort((p, q) => p.d - q.d);
  // 同じ壁を斜めから見た方向は外す（いちばん近い＝壁にほぼ垂直な方向だけ残す）。45° 以内に近い壁があれば捨てる。
  const picked = [];
  for (const w of walls) if (picked.every(q => w.u.x * q.u.x + w.u.z * q.u.z < Math.cos(Math.PI / 4 + 1e-3))) picked.push(w);
  const out = [];
  for (const wall of picked.slice(0, 2)) {
    const run = Math.max(0, wall.d - W.near);
    if (run > W.runMax) continue;
    const base = Math.atan2(-wall.u.x, -wall.u.z);
    for (const k of [0, -1, 1, -2, 2]) {
      const g = base + k * Math.PI / 8;
      // wide（12/06 夜 4）：宙返りの距離を 2 通り（狭い路地の向かいの屋根へは短い方）。
      for (const dist of wide ? AUTO_DODGE.edge.wallDist : [W.dist]) out.push({ kind: 'wall', tier: 1, wall: wall.u, run, wallD: wall.d, dir: { x: Math.sin(g), z: Math.cos(g) }, dist, time: W.flip,
        total: run / W.runSpeed + W.climb + W.flip, wishDir: { x: Math.sin(g), z: Math.cos(g) }, ...(dist !== W.dist ? { extra: true } : null) });
    }
  }
  return out;
}

// 飛びかかりの行き先。from：人がいた所。land：人の着地点。kind：人の技。
// 戻り値：ux,uz 向き／dist 滑る距離／want 何も無ければ滑る距離／hit 'wall'（壁・物にぶつかる）'edge'（床の端）'land'（着地点の手前）／at ぶつかるまでの秒数。
export function lungeOf(z, from, land, kind, free, floorAt, clear = AUTO_DODGE.edge.lungeClear) {
  const E = AUTO_DODGE.edge, dx = from.x - z.pos.x, dz = from.z - z.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  if (kind === 'kick' && d < E.lungeNear) return { ux, uz, dist: 0, want: 0, hit: null, at: 0 };
  // 12/15：飛びつき中の犬（dog-pounce.js）を横でんぐり返しでかわした＝勢いのまま人のいた所を越えて滑る（着地点の横 2.4 m を通り過ぎる）
  const S = AUTO_DODGE.kinds.sideRoll, leap = kind === 'sideRoll' && !!z.skyPounce;
  if (leap) clear = Math.min(clear, S.leapClear);
  const want = leap ? d + S.leapOver : Math.min(d + E.lungeOver, E.lungeSpeed / E.lungeDrag);
  let dist = want, hit = null;
  for (let s = .25; s <= want + 1e-6; s += .25) {
    const x = z.pos.x + ux * s, zz = z.pos.z + uz * s;
    if (land && Math.hypot(x - land.x, zz - land.z) < clear) { dist = Math.max(0, s - .25); hit = 'land'; break; }
    if (floorAt(x, zz, z.pos.y, .3, .3) == null) { dist = Math.max(0, s - .5); hit = 'edge'; break; }
    if (!free(x, z.pos.y + .35, zz, .28, 1.2)) { dist = Math.max(0, s - .25); hit = 'wall'; break; }
  }
  const at = hit === 'wall' ? -Math.log(Math.max(.05, 1 - dist / want)) / E.lungeDrag : 0;
  return { ux, uz, dist, want, hit, at };
}
// 候補が安全か。free(x,y,z,r,h)：空間が空いている。floorAt(x,z,y)：その位置の、y 付近の床の高さ（無ければ null）。
// why（任意）：駄目だった理由。頭上だけが塞がっていた（低い体なら通れた）ときは why.low = true。
// 着地点に追手がいるときは、踏める相手ならその頭を足がかりにして先へつなぐ（設計書 4 章。踏む相手は move.heads）。
export function safe(player, cand, zombies, free, floorAt, why = null) {
  if (cand.kind === 'slide') return safeSlide(player, cand, zombies, free, floorAt);
  if (cand.kind === 'sideRoll') return safeSideRoll(player, cand, zombies, free, floorAt);
  const m = safeMove(player, cand, zombies, free, floorAt, why);
  // 群れ越えは頭上を越える技（囲まれて隙間が無いときこそ出す）、倒立越えは相手の肩に手を着く技なので、その相手は数えない。
  if (!m || cand.kind === 'crowd') return m;
  return bodiesClear(player, m.phases || [{ at: 0, vx: m.vx, vy: m.vy, vz: m.vz }], m.total ?? cand.time, zombies, [cand.target, ...(m.heads || [])]) ? m : null;
}
// 跳ぶ技の通り道が追手の体を突き抜けないか（12/06 動画で見つけた：壁キックの宙返りが相手の頭の高さを通り、ぶつかった相手を
// 着地点まで押して運んでいた）。足が頭より上なら越えてよい（倒立越え・群れ越え）。始めに隣にいる相手（噛みに来た相手）は、
// そこから近づく向きに入ったときだけ数える。追手はかわした瞬間の位置で見る（相手の横の速さは tryDodge で止める）。
// skip：数えない相手（1体か配列）。
export function bodiesClear(player, phases, total, zombies, skip = null) {
  const g = AUTO_DODGE.gravity, dt = .02, list = [], skipped = Array.isArray(skip) ? skip : [skip];
  for (const z of zombies || []) {
    if (!z || z.dead || !z.pos || skipped.includes(z)) continue;
    const r = .3 + (z.r || .35), d0 = Math.hypot(z.pos.x - player.x, z.pos.z - player.z);
    if (d0 < r + 2 * 6 * total) list.push({ z, r, d0, top: z.pos.y + (z.h || 1.8) });
  }
  if (!list.length) return true;
  let x = player.x, y = player.y, zz = player.z, vx = 0, vy = 0, vz = 0, k = -1;
  for (let t = 0; t < total - 1e-9; t += dt) {
    while (k + 1 < phases.length && phases[k + 1].at <= t + 1e-9) {
      const ph = phases[++k]; vx = ph.vx; vz = ph.vz;
      vy = ph.landY !== undefined ? (ph.landY - y + g * ph.T * ph.T / 2) / ph.T : ph.vy;
    }
    if (phases[k].hold) vy = phases[k].vy; else vy -= g * dt;
    x += vx * dt; y += vy * dt; zz += vz * dt;
    for (const b of list) {
      const d = Math.hypot(b.z.pos.x - x, b.z.pos.z - zz);
      if (d < b.r && d < b.d0 - .05 && y < b.top && y + 1.75 > b.z.pos.y) return false;
    }
  }
  return true;
}

// ---- 足がかりの連続（設計書 4 章） ----
// 踏める相手：普通の追手（大物・犬＝背が低い・登り／落ち／出てくる最中は不可）で、床の高さの差 0.6 m 以内。
export function steppable(z, baseY) {
  return !!z && !z.dead && !z.stalker && !!z.pos && !z.act && !z.fall && !z.rise && !z.biteHold && !((z.h || 1.8) < 1.2) &&
    Math.abs(z.pos.y - baseY) <= AUTO_DODGE.chain.headDy;
}
// 12/11 夜：犬は背中の高さ（当たりの箱は 1.8 m のままなので、前は犬の 1 m 上の宙を踏んでいた）。
// 倒れない相手（12/11、設計書 27.10。本人「折衷案：踏めるが倒れない」）：大物＝ボス（boss-zombie.js。ハードの体力 5 倍・1.4 倍の体）と、
// 今は出していない追跡者（stalker）。技の踏み台（蹴る・肩に手・頭を踏む）にはなるが、倒れない・飛ばない・周りの空振りにも巻き込まれない。
// 足が止まるのは、触れた瞬間から AUTO_DODGE.big.stun 秒だけ。踏む高さは見た目の頭（big.top m。当たりの高さ 2.2 m より上。`?bigTop=0` で前）。
// `?redBig=0` で前（ボスはほかの追手と同じに倒れる）。押し方の模型（ハード・逃げる人）では、噛まれる回数に差は見えなかった（設計書 27.10）。
const kickUpOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('kickUp') !== '0';   // ?kickUp=0：蹴り上げの見せ方なし
const SOLID_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('redBig') !== '0';
const TOP_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('bigTop') !== '0';
export const solid = z => !!z && !!(z.stalker || (SOLID_ON && z.boss));
const bigStun = z => z?.skyBig && globalThis.skyBigAttack?.on ? AUTO_DODGE.big.punch : AUTO_DODGE.big.stun;
const solidTop = z => TOP_ON && z.boss ? Math.max(z.h || 1.8, AUTO_DODGE.big.top) : (z.h || 1.8);
// 12/15：宙の犬（dog-pounce.js）の背中の高さ・踏み方を使うか（?dogStep=0 で前＝背中 0.75 m・ほかの追手と同じ跳び方）。
const DOG_STEP_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('dogStep') !== '0';
const dogAir = z => DOG_STEP_ON ? z.dogBody?.air || 0 : 0;
// 見た目の犬はエンジンの位置より後ろにいることがある（12/15 夜 2、dog-pounce.js の vis）。
const dogVis = z => DOG_STEP_ON && z.dog && globalThis.skyDogPounce?.vis ? globalThis.skyDogPounce.vis(z) : null;
export const headOf = z => { const v = dogVis(z); return { x: z.pos.x + (v?.dx || 0), y: z.pos.y + (z.dog ? AUTO_DODGE.air.far.dogTop + dogAir(z) : solidTop(z)), z: z.pos.z + (v?.dz || 0) }; };   // 犬は宙の高さも（12/15）
// 着地点の 1.3 m 以内にいる追手（いなければ null）。
function occupant(tx, tz, floor, zombies, skip = []) {
  for (const z of zombies || []) {
    if (!z || z.dead || !z.pos || skip.includes(z)) continue;
    if (Math.abs(z.pos.y - floor) < 1.5 && Math.hypot(z.pos.x - tx, z.pos.z - tz) < AUTO_DODGE.landClear) return z;
  }
  return null;
}
// a から b へ T 秒の放物線で、体の大きさで通れるか（0.15 m ごと）。
const skimOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('dodgeSkim') !== '0';
// 高い面へ着く弧は、下りながら着く（12/11 夜、設計書 27.10 の末尾）。dy m 上へ T 秒で着く放物線の頂点が、着地の高さより skim.down m 以上うえにあり、
// 着く前に頂点を過ぎていること。寺の (3, 0, -21)：2 m 先の 3.6 m の屋根へ 0.6 s の弧（頂点が着地の 1.4 cm 上）は、通り道の確認（足の下 5 cm の余裕）を
// 通るのに、1 コマごとの当たりでは縁の壁に当たって床へ落ちた（赤の合図の検査が 4 回中 2 回落ちた原因）。
export function arcDown(dy, T, g = AUTO_DODGE.gravity) {
  if (!skimOn || !(dy > 0)) return true;
  const vy = (dy + g * T * T / 2) / T;
  return vy - g * T < 0 && vy * vy / (2 * g) - dy >= AUTO_DODGE.skim.down - 1e-9;
}
function legClear(a, b, T, free, why, floorY) {
  const g = AUTO_DODGE.gravity, vy = (b.y - a.y + g * T * T / 2) / T, dist = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(6, Math.ceil(dist / .15)), K = skimOn ? AUTO_DODGE.skim : null;
  for (let i = 1; i <= n; i++) {
    const s = i / n, t = s * T, y = a.y + vy * t - g * t * t / 2;
    const px = a.x + (b.x - a.x) * s, pz = a.z + (b.z - a.z) * s;
    if (!free(px, Math.max(floorY + .05, y + .05), pz, .35, AUTO_DODGE.bodyHeight)) {
      if (why && free(px, floorY + .05, pz, .35, AUTO_DODGE.slideHeight)) why.low = true;
      return false;
    }
    // 12/11 夜（設計書 27.9）：足のすぐ下（skim m）に面がある所を通らない。ゲームの当たりは 1 コマごとなので、屋根の角を数 cm でかすめる弧は
    // その角に着地してしまう（寺の回廊：計画 3.4 m の床 → 屋根の 4.6 m の段に着いた）。出だしと着地の手前 skimEnds m・床すれすれの移動は見ない。
    if (K && s * dist > K.ends && dist - s * dist > K.ends && y > floorY + K.gap && !free(px, y + .05 - K.gap, pz, .35, K.gap)) return false;
  }
  return true;
}
// 頭の上 P から先：まっすぐ〜±60° の 2.5〜3 m に安全な床があればそこへ（0.6 s）。そこにも追手がいて、まだ踏めるなら
// その頭へ（0.5 s）跳んで、また先を探す。返すのは区間の並び [{x,y,z,T,head?}]（最後は床）。
export function continueFrom(P, floorY, dir, headsLeft, used, zombies, free, floorAt, why, timeLeft) {
  const C = AUTO_DODGE.chain;
  for (const turn of C.turns) {
    const cs = Math.cos(turn), sn = Math.sin(turn), d = { x: dir.x * cs - dir.z * sn, z: dir.x * sn + dir.z * cs };
    for (const dist of C.floorDist) {
      const tx = P.x + d.x * dist, tz = P.z + d.z * dist, floor = floorAt(tx, tz, floorY);
      if (floor === null || floor > floorY + AUTO_DODGE.stepUp || floor < floorY - AUTO_DODGE.stepDown) continue;
      const occ = occupant(tx, tz, floor, zombies, used);
      if (!occ) {
        const to = { x: tx, y: floor, z: tz };
        if (C.down > timeLeft + 1e-9 || dist / C.down > C.maxSpeed || !legClear(P, to, C.down, free, why, floorY)) continue;
        return [{ ...to, T: C.down }];
      }
      if (headsLeft <= 0 || !steppable(occ, floorY) || C.hop + C.down > timeLeft + 1e-9) continue;
      const H = headOf(occ), hd = Math.hypot(H.x - P.x, H.z - P.z);
      if (hd < C.headMin || hd > C.headMax || hd / C.hop > C.maxSpeed || !legClear(P, H, C.hop, free, why, floorY)) continue;
      const rest = continueFrom(H, floorY, norm(H.x - P.x, H.z - P.z), headsLeft - 1, [...used, occ], zombies, free, floorAt, why, timeLeft - C.hop);
      if (rest) return [{ ...H, T: C.hop, head: occ }, ...rest];
    }
  }
  return null;
}
// 区間の並びを段（phases）に。各段の始めに、前の頭を蹴る（stomp）。kind は zombie-vault.js の体の動き。
function legPhases(start, legs, at, firstHead) {
  const phases = [];
  let p = start, t = at, from = firstHead;
  for (const leg of legs) {
    phases.push({ at: t, vx: (leg.x - p.x) / leg.T, vy: 0, vz: (leg.z - p.z) / leg.T, landY: leg.y, T: leg.T, stomp: from, onto: leg.head || null,
      move: { kind: leg.head ? 'relay' : 'stomp', duration: leg.T } });
    from = leg.head || null; p = leg; t += leg.T;
  }
  return { phases, end: p, t, heads: legs.filter(l => l.head).map(l => l.head) };
}
const stepsOf = cand => cand.maxSteps ?? AUTO_DODGE.chain.steps;
// 技の最後の着地点 (tx,tz,floor) に追手がいるとき、その頭を足がかりにできるか。できれば { head, end:{x,y,z}, rest }。
function stepInstead(occ, player, dir, cand, skip, zombies, free, floorAt, why, timeUsed) {
  if (!steppable(occ, player.y) || stepsOf(cand) < 1) return null;
  const C = AUTO_DODGE.chain, end = headOf(occ);
  const rest = continueFrom(end, player.y, dir, stepsOf(cand) - 1, [occ, ...skip], zombies, free, floorAt, why, C.maxTotal - timeUsed);
  return rest ? { head: occ, end, rest } : null;
}

// 着地点の床（無い・高さが許容の外なら null）。許容は cand.up／cand.down（無ければ +0.4／−0.6 m）。
// 地形の候補（cand.terrain）は、高さの違う床だけ（同じ高さは、ふつうの候補が見る）。そのとき：立てる空間があり、
// 進む向きの inset m 先にも同じ床が続く（勢いで縁から落ちない）。
function landFloor(cand, tx, tz, y, free, floorAt) {
  const up = cand.up ?? AUTO_DODGE.stepUp, down = cand.down ?? AUTO_DODGE.stepDown;
  const floor = floorAt(tx, tz, y, up, down);
  if (floor === null || floor > y + up + 1e-9 || floor < y - down - 1e-9) return null;
  const level = floor <= y + AUTO_DODGE.stepUp && floor >= y - AUTO_DODGE.stepDown;
  if (cand.terrain && level) return null;
  if (!level) {
    if (!free(tx, floor + .05, tz, .35, AUTO_DODGE.standHeight)) return null;
    const E = AUTO_DODGE.edge, next = floorAt(tx + cand.dir.x * E.inset, tz + cand.dir.z * E.inset, floor, .3, .3);
    if (next === null || Math.abs(next - floor) > .3) return null;
  }
  return floor;
}

function safeMove(player, cand, zombies, free, floorAt, why) {
  if (cand.kind === 'wall') return safeWall(player, cand, zombies, free, floorAt, why);
  if (cand.kind === 'crowd') return safeCrowd(player, cand, zombies, free, floorAt, why);
  if (cand.kind === 'kick') {
    const m = safeJump(player, cand, zombies, free, floorAt, why, true);
    if (!m) return null;
    const K = AUTO_DODGE.kinds.kick;
    // 膝を引いて蹴る間は、その場で小さく浮く。蹴った瞬間から後方宙返り（着地点に追手がいれば、その頭へ）。
    const Tk = m.T || K.time;
    const tail = m.tail ? legPhases(m.end, m.tail.rest, K.windup + Tk, m.tail.head) : null;
    if (tail && tail.t > AUTO_DODGE.chain.maxTotal + 1e-9) return null;
    const lift = { x: player.x, y: player.y + K.hop * K.windup - AUTO_DODGE.gravity * K.windup * K.windup / 2, z: player.z };
    return { ...(tail ? { x: tail.end.x, y: tail.end.y, z: tail.end.z } : m), vx: (m.end.x - lift.x) / Tk, vy: m.vy, vz: (m.end.z - lift.z) / Tk,
      phases: [{ at: 0, vx: 0, vy: K.hop, vz: 0 }, { at: K.windup, vx: (m.end.x - lift.x) / Tk, vy: m.vy, vz: (m.end.z - lift.z) / Tk, kick: true, landY: m.end.y, T: Tk, onto: m.tail?.head || null },
        ...(tail ? tail.phases : [])],
      total: tail ? tail.t : K.windup + Tk, heads: tail ? [m.tail.head, ...tail.heads] : [], firstLeg: K.windup + Tk };
  }
  if (cand.kind === 'over') return safeOver(player, cand, zombies, free, floorAt, why);
  return safeJump(player, cand, zombies, free, floorAt, why);
}

// 空中キックの相手：前（動く向き、遅ければ体の向き f の ±60°）・水平 reach m 以内で、体の高さが届く 1 体（いちばん近い）。エンジンの空中キック（Ov）と同じ見方。
export function airTarget(player, vel, f, zombies, A = AUTO_DODGE.air) {
  const sp = Math.hypot(vel.x, vel.z), fx = sp > 1 ? vel.x / sp : f.x, fz = sp > 1 ? vel.z / sp : f.z;
  let best = null, bd = A.reach;
  for (const z of zombies || []) {
    if (!z || z.dead || z.remove || z.stalker || !z.pos || z.fall || z.rise || z.biteHold || z.spawnT > 0) continue;
    const dx = z.pos.x - player.x, dz = z.pos.z - player.z, d = Math.hypot(dx, dz);
    if (d > bd || player.y < z.pos.y - .6 || player.y > z.pos.y + 1.9) continue;
    if (d > .4 && (dx * fx + dz * fz) / d < A.cone) continue;
    best = z; bd = d;
  }
  return best;
}
// 空中キックの着地の候補（動かさない）。base：跳ぶ前の床の高さ。nodeOk(x, y, z)：追手の経路の点があるか。
// 返り値 [{ cand, move }]：cand.terrain＝乗れる物の上（床より obstacle m 以上高い）。move は技の段（宙で止まる → 蹴って放物線）。
// why（任意・計測用）：乗れる物の上（床より obstacle m 以上高い）の点を断った理由を why.rej に数える（redWhy の材料。動きは変えない）。
export function airKickPlan(player, target, base, zombies, free, floorAt, nodeOk, A = AUTO_DODGE.air, why = null) {
  const away = norm(player.x - target.pos.x, player.z - target.pos.z), out = [], g = AUTO_DODGE.gravity, E = AUTO_DODGE.edge;
  const hangY = player.y;   // 宙で止まる（hold：上下の速さ 0）
  for (const turn of A.turns) {
    const cs = Math.cos(turn), sn = Math.sin(turn), dir = { x: away.x * cs - away.z * sn, z: away.x * sn + away.z * cs };
    for (const dist of A.dist) {
      const tx = player.x + dir.x * dist, tz = player.z + dir.z * dist;
      const top = Math.min(base + A.up, player.y + A.rise), bottom = base - A.down;
      const floor = floorAt(tx, tz, top, 0, top - bottom);
      if (floor === null || floor > top + 1e-9 || floor < bottom - 1e-9) continue;
      const no = why && floor >= base + A.obstacle ? r => { why.rej[r] = (why.rej[r] || 0) + 1; } : () => {};
      if (!free(tx, floor + .05, tz, .35, AUTO_DODGE.standHeight)) { no('room'); continue; }
      // 赤の蹴りで乗せない所（上で止まって撃つと 2 分持った屋根。[x, y, z, 半径]。設計書 27.2）。
      if (A.no && A.no.some(p => Math.abs(floor - p[1]) < .3 && Math.hypot(tx - p[0], tz - p[2]) < p[3])) { no('redNo'); continue; }
      // 着地して勢いで縁から落ちない（進む向きの inset m 先も同じ床）。
      const next = floorAt(tx + dir.x * E.inset, tz + dir.z * E.inset, floor, .3, .3);
      if (next === null || Math.abs(next - floor) > .3) { no('edge'); continue; }
      if (!nodeOk(tx, floor, tz)) { no('nav'); continue; }   // 追手も来られる所だけ（安全地帯にしない）
      if (occupant(tx, tz, floor, zombies, [target])) { no('occupied'); continue; }
      // 飛ぶ時間：ふつうは T0。高い屋根（赤の蹴り）は、T0 の放物線が頂点のあたりで着くので縁・壁に当たる。
      // そのときだけ、頂点が着地の高さより arc m 上を越えて、下りながら屋根に着く長い弧（T）も試す。
      const T0 = Math.max(A.time, dist / A.maxSpeed), dy = floor - hangY, Ts = [T0];
      for (const c of (A.arc || [])) {
        if (dy + c <= 0) continue;
        const Tc = (Math.sqrt(2 * g * (dy + c)) + Math.sqrt(2 * g * c)) / g;
        if (Tc > T0 + .02 && Tc <= A.maxTime) Ts.push(Tc);
      }
      let T = null, phases = null, total = 0, cut = 'arc';
      for (const Tt of Ts) {
        const ph = [{ at: 0, vx: 0, vy: 0, vz: 0, hold: true }, { at: A.hang, vx: dir.x * dist / Tt, vy: (dy + g * Tt * Tt / 2) / Tt, vz: dir.z * dist / Tt, kick: true, landY: floor, T: Tt }];
        // 通り道：蹴った所から着地点への放物線（0.15 m ごと・体の大きさ。段ごとにたどると最後に床へ少しめり込んで、物の上を断ってしまう）。
        if (!arcDown(dy, Tt) || !legClear(player, { x: tx, y: floor, z: tz }, Tt, free, null, Math.min(player.y, floor))) continue;
        if (!bodiesClear(player, ph, A.hang + Tt, zombies, [target])) { cut = 'bodies'; continue; }
        T = Tt; phases = ph; total = A.hang + Tt; break;
      }
      // 12/11（本人「全然障害物にまだ乗らない」）：壁にくっついて立つと、その壁の上へ向かう弧は最初から壁に当たる（記録：西の通りの 2.6 m の台を
      // 0.3 m の所から、弧で全部断っていた）。床から赤で押したとき（climb）だけ、その場で真上へ伸び上がって縁を越え、上で台の上へ移る 2 段も試す。
      if (T === null && cut === 'arc' && A.climb) {
        const yPeak = floor + A.climb.over, h = yPeak - hangY;
        if (h > 0 && free(player.x, hangY + .05, player.z, .2, h + AUTO_DODGE.bodyHeight)) {
          const vyR = Math.sqrt(2 * g * h), tr = vyR / g, T2 = Math.max(A.climb.time, dist / A.maxSpeed);
          if (tr + T2 <= A.maxTime + 1e-9 && legClear({ x: player.x, y: yPeak, z: player.z }, { x: tx, y: floor, z: tz }, T2, free, null, floor)) {
            const ph = [{ at: 0, vx: 0, vy: 0, vz: 0, hold: true }, { at: A.hang, vx: 0, vy: vyR, vz: 0, kick: true },
              { at: A.hang + tr, vx: dir.x * dist / T2, vy: (floor - yPeak + g * T2 * T2 / 2) / T2, vz: dir.z * dist / T2, landY: floor, T: T2 }];
            if (bodiesClear(player, ph, A.hang + tr + T2, zombies, [target])) { T = tr + T2; phases = ph; total = A.hang + T; }
            else cut = 'bodies';
          }
        }
      }
      if (T === null) { no(cut); continue; }
      const vx = phases[phases.length - 1].vx, vz = phases[phases.length - 1].vz;
      out.push({ cand: { kind: 'kick', air: true, dir, dist, time: T, terrain: floor >= base + A.obstacle, extra: false, tier: 3, ...(phases.length > 2 ? { climb: true } : null) },
        move: { x: tx, y: floor, z: tz, vx, vy: phases[1].vy, vz, phases, total, heads: [], firstLeg: total, end: { x: tx, y: floor, z: tz } } });
    }
  }
  return out;
}

// 床から赤で押した（2 段の合図の赤、設計書 27 章）：lift m を liftTime s で跳び上がり（宙に止まる段の代わり）、そこから空中キックと同じに蹴って着地。
// 返り値は airKickPlan と同じ形（段の時刻を liftTime ずらす）。頭上が lift m 空いていなければ出さない。
// 今のマップで赤の蹴りが乗せない所（寺のページは SKY_TEMPLE_MAP がある）。
export function redNoHere(A = AUTO_DODGE.air) {
  return (typeof window !== 'undefined' && window.SKY_TEMPLE_MAP ? A.redNo?.temple : A.redNo?.town) || [];
}
// ?redClimb=0：壁ぎわから真上へ伸び上がって乗る 2 段を試さない（12/11 より前。見比べ用）。
const climbOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('redClimb') !== '0';
// ?redFine=0：赤の蹴りの探す点を前の粗さ（7 向き × 6 距離）に。
const fineOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('redFine') !== '0';
export const redGrid = (A = AUTO_DODGE.air) => fineOn ? { turns: A.redTurns, dist: A.redDistFine } : { turns: A.turns, dist: A.redDist };
export function groundKickPlan(player, target, zombies, free, floorAt, nodeOk, A = AUTO_DODGE.air, why = null, far = false) {
  if (!free(player.x, player.y + .05, player.z, .2, AUTO_DODGE.bodyHeight + A.lift)) { if (why) why.head = true; return []; }
  const up = { x: player.x, y: player.y + A.lift, z: player.z };
  // far：遠い物へ（頭を蹴り上げてバク宙、設計書 27.9）。探す距離と飛ぶ時間だけが違う。物の上だけ返す。
  const grid = far ? { turns: redGrid(A).turns, dist: farDist(A.far), maxTime: A.far.maxTime, climb: null } : { ...redGrid(A), maxTime: A.redMaxTime, climb: climbOn ? A.climb : null };
  return airKickPlan(up, target, player.y, zombies, free, floorAt, nodeOk, { ...A, hang: 0, up: A.redUp, rise: A.redRise, arc: A.redArc, no: redNoHere(A), ...grid }, why).filter(o => !far || o.cand.terrain).map(({ cand, move }) => {
    const phases = [{ at: 0, vx: 0, vy: A.lift / A.liftTime, vz: 0, hold: true }, ...move.phases.slice(1).map(ph => ({ ...ph, at: ph.at + A.liftTime }))];
    const total = move.total + A.liftTime;
    return { cand: { ...cand, ground: true, time: cand.time + A.liftTime, ...(far ? { far: true } : null) }, move: { ...move, phases, total, firstLeg: total } };
  });
}
// 遠い物を探す距離（max から min の手前まで step おき）。
export const farDist = F => { const out = []; for (let d = F.max; d > F.min + 1e-6; d -= F.step) out.push(+d.toFixed(2)); return out; };
// 踏む高さ：犬は背中（当たりの箱は人と同じ 1.8 m なので、絵の背の高さで）、ほかは体の高さ。
export const stepTop = (z, A = AUTO_DODGE.air) => z.pos.y + (z.dog ? A.far.dogTop + dogAir(z) : solidTop(z));   // headOf と同じ高さ（宙の犬は背中の今の高さ）

// 床から赤で押した・追手の向こうの遠い物へ（12/11 夜、設計書 27.9）：追手の頭を踏み台に、前宙でその先の物の上へ。
// 段：床 → 頭（onto。足が着いたら相手が沈む）→ 頭を蹴って（stomp）放物線で物の上へ。返り値は airKickPlan と同じ形（cand.kind は crowd＝頭へ跳ぶ動き）。
// mode（12/15、宙の犬の背中を踏む。docs/DOG_POUNCE_2026-12-15.md 1.4）：'far'＝今まで（遠い物）／'near'＝犬の側の近い物（② の肩に手をつく前宙の代わり）／
// 'floor'＝犬の向こう dogFloor m の床（⑤ の床への蹴りの代わり）。宙の犬（leap）へは最初の段を dogLeap s で（落ちてくる背中へすぐ届く）。
export function redStepPlan(player, target, zombies, free, floorAt, nodeOk, A = AUTO_DODGE.air, why = null, mode = 'far') {
  const g = AUTO_DODGE.gravity, E = AUTO_DODGE.edge, C = AUTO_DODGE.chain, F = A.far, out = [], base = player.y, no0 = A.no ?? redNoHere(A);
  const leap = !!(DOG_STEP_ON && target?.dog && target.skyPounce && (dogAir(target) > .05 || globalThis.skyDogPounce?.ahead));   // 12/16：赤の瞬間は踏み切ったばかり（高さ 0）
  if (!target?.pos || target.dead || target.act || target.fall || target.rise || Math.abs(target.pos.y - base) > C.headDy) return out;
  const H = { x: target.pos.x, y: stepTop(target, A), z: target.pos.z };
  // 12/15 夜 2：宙の犬は同じ速さで近づき続ける（dog-pounce.js の carry）。dogKick s 後の犬の胸を、体の前へ出した足で蹴る（口が届く前に）。
  const ahead = leap && DOG_STEP_ON && globalThis.skyDogPounce?.ahead;
  let kickAt = null;
  if (ahead) {
    const a = ahead(target, A.dogKick, player), cx = a.x + a.ux * A.dogChest, cz = a.z + a.uz * A.dogChest;
    kickAt = { x: cx, y: target.pos.y + a.h + A.dogChestUp, z: cz };
    H.x = cx + a.ux * A.dogFootFwd; H.z = cz + a.uz * A.dogFootFwd; H.y = Math.max(base, kickAt.y - A.dogFootUp);
  }
  const hd = Math.hypot(H.x - player.x, H.z - player.z);
  if ((ahead ? hd < 0 : hd < .2) || hd > C.reach) return out;
  const Th = ahead ? A.dogKick : Math.max(leap ? A.dogLeap : F.leap, hd / C.maxSpeed);
  const toward = hd > .05 ? norm(H.x - player.x, H.z - player.z) : kickAt ? norm(kickAt.x - player.x, kickAt.z - player.z) : norm(target.pos.x - player.x, target.pos.z - player.z);
  if (kickAt && Math.hypot(H.x - player.x, H.z - player.z) <= .05) { H.x = player.x; H.z = player.z; }
  if (!free(player.x, base + .05, player.z, .2, AUTO_DODGE.bodyHeight + A.lift)) { if (why) why.head = true; return out; }
  // 頭の上に立てる・床から頭への弧が通る（どちらも地形だけ。追手の体は下の bodiesClear）。
  if (!free(H.x, H.y + .05, H.z, .35, AUTO_DODGE.bodyHeight) || !legClear(player, H, Th, free, null, base)) return out;
  const first = { at: 0, vx: (H.x - player.x) / Th, vy: 0, vz: (H.z - player.z) / Th, landY: H.y, T: Th, onto: target, ...(kickAt ? { kickAt } : null) };
  const no = why ? r => { why.rej[r] = (why.rej[r] || 0) + 1; } : () => {};
  const turns = mode === 'floor' ? A.dogFloorTurns : mode === 'near' ? A.overTurns : F.stepTurns;
  const dists = mode === 'floor' ? [hd + A.dogFloor] : mode === 'near' ? A.overDist : farDist(F);
  for (const turn of turns) {
    const cs = Math.cos(turn), sn = Math.sin(turn), dir = { x: toward.x * cs - toward.z * sn, z: toward.x * sn + toward.z * cs };
    for (const dist of dists) {
      const tx = player.x + dir.x * dist, tz = player.z + dir.z * dist, top = base + A.redUp;
      const floor = mode === 'floor' ? floorAt(tx, tz, base, .3, .3) : floorAt(tx, tz, top, 0, top - base);
      if (mode === 'floor' ? floor === null : (floor === null || floor > top + 1e-9 || floor < base + A.obstacle)) continue;   // 物の上だけ（床へは同じ高さ）
      if (!free(tx, floor + .05, tz, .35, AUTO_DODGE.standHeight)) { no('room'); continue; }
      if (no0.some(p => Math.abs(floor - p[1]) < .3 && Math.hypot(tx - p[0], tz - p[2]) < p[3])) { no('redNo'); continue; }
      const lx = tx - H.x, lz = tz - H.z, d1 = Math.hypot(lx, lz), ld = { x: lx / d1, z: lz / d1 };
      const next = floorAt(tx + ld.x * E.inset, tz + ld.z * E.inset, floor, .3, .3);
      if (next === null || Math.abs(next - floor) > .3) { no('edge'); continue; }
      if (!nodeOk(tx, floor, tz)) { no('nav'); continue; }
      if (occupant(tx, tz, floor, zombies, [target])) { no('occupied'); continue; }
      const dy = floor - H.y, Ts = [Math.max(F.stepTime, d1 / A.maxSpeed)];
      for (const c of A.redArc) { if (dy + c <= 0) continue; const Tc = (Math.sqrt(2 * g * (dy + c)) + Math.sqrt(2 * g * c)) / g; if (Tc > Ts[0] + .02) Ts.push(Tc); }
      let hit = null, cut = 'arc';
      for (const T of Ts) {
        if (Th + T > F.total + 1e-9) continue;
        const phases = [first, { at: Th, vx: lx / T, vy: 0, vz: lz / T, landY: floor, T, stomp: target, move: { kind: 'stomp', duration: T } }];
        if (!arcDown(dy, T) || !legClear(H, { x: tx, y: floor, z: tz }, T, free, null, Math.min(H.y, floor))) continue;
        if (!bodiesClear(player, phases, Th + T, zombies, [target])) { cut = 'bodies'; continue; }
        hit = { T, phases }; break;
      }
      if (!hit) { no(cut); continue; }
      const total = Th + hit.T;
      out.push({ cand: { kind: 'crowd', red: true, air: true, ground: true, dir, dist, time: total, terrain: mode !== 'floor', extra: true, tier: 3, far: mode === 'far', step: true, head: target,
        ...(leap ? { dogStep: mode } : null) },
        move: { x: tx, y: floor, z: tz, vx: first.vx, vy: (H.y - base + g * Th * Th / 2) / Th, vz: first.vz, phases: hit.phases, total, heads: [target], firstLeg: Th, end: { x: tx, y: floor, z: tz } } });
    }
  }
  return out;
}

// 床から赤で押した・追手の側の乗れる物へ（12/11、設計書 27.7）：追手の肩に手をついて前宙で越え、その先の物の上へ。
// 段：追手の手前で伸び上がる（overPlant s で overTop m＝追手の頭より上）→ 肩に手をついて（press）追手の上を越え、放物線で物の上へ。
// 返り値は airKickPlan と同じ形（cand.kind は over。物の上だけ）。why.rej に断った理由を足す。
export function redOverPlan(player, target, zombies, free, floorAt, nodeOk, A = AUTO_DODGE.air, why = null) {
  const g = AUTO_DODGE.gravity, E = AUTO_DODGE.edge, out = [], base = player.y, no0 = A.no ?? redNoHere(A);
  const dA = Math.hypot(target.pos.x - player.x, target.pos.z - player.z);
  if (dA < .2 || Math.abs(target.pos.y - base) > .6) return out;   // 同じ床の追手だけ（肩に手が届く）
  const toward = norm(target.pos.x - player.x, target.pos.z - player.z), t0 = A.overPlant, vy0 = (A.overTop + g * t0 * t0 / 2) / t0;
  if (!free(player.x, base + .05, player.z, .2, AUTO_DODGE.bodyHeight + A.lift)) { if (why) why.head = true; return out; }
  for (const turn of A.overTurns) {
    const cs = Math.cos(turn), sn = Math.sin(turn), dir = { x: toward.x * cs - toward.z * sn, z: toward.x * sn + toward.z * cs };
    // 伸び上がる間に進む距離：追手の体の手前まで（そこで頭より高い。体の幅の所でまだ低いと、体で押して運ぶ＝safeOver の 12/06 の直しと同じ）。
    // 追手の上は次の段で越える（下の bodiesClear は追手も数える＝足が頭より上を通る弧だけ）。
    const x0 = Math.max(0, Math.min(A.overPass, dA * cs - (.3 + (target.r || .35)) - .05)),   // 追手がすぐそば（噛まれる距離 0.5〜0.8 m）なら、その場で伸び上がる
      p1 = { x: player.x + dir.x * x0, y: base + A.overTop, z: player.z + dir.z * x0 };
    if (x0 / t0 > A.maxSpeed + 1e-9) continue;
    let rise = true;   // 伸び上がりの通り道（体の大きさ）
    for (let i = 1; i <= 5 && rise; i++) { const t = t0 * i / 5; rise = free(player.x + dir.x * x0 * i / 5, base + vy0 * t - g * t * t / 2 + .05, player.z + dir.z * x0 * i / 5, .35, AUTO_DODGE.bodyHeight); }
    for (const dist of A.overDist) {
      if (dist < x0 + A.overClear) continue;
      const tx = player.x + dir.x * dist, tz = player.z + dir.z * dist, top = base + A.redUp;
      const floor = floorAt(tx, tz, top, 0, top - base);
      if (floor === null || floor > top + 1e-9 || floor < base + A.obstacle) continue;   // 物の上だけ
      const no = why ? r => { why.rej[r] = (why.rej[r] || 0) + 1; } : () => {};
      if (!free(tx, floor + .05, tz, .35, AUTO_DODGE.standHeight)) { no('room'); continue; }
      if (no0.some(p => Math.abs(floor - p[1]) < .3 && Math.hypot(tx - p[0], tz - p[2]) < p[3])) { no('redNo'); continue; }
      const next = floorAt(tx + dir.x * E.inset, tz + dir.z * E.inset, floor, .3, .3);
      if (next === null || Math.abs(next - floor) > .3) { no('edge'); continue; }
      if (!nodeOk(tx, floor, tz)) { no('nav'); continue; }
      if (occupant(tx, tz, floor, zombies, [target])) { no('occupied'); continue; }
      if (!rise) { no('arc'); continue; }
      const d1 = dist - x0, dy = floor - p1.y, Ts = [Math.max(A.overTime, d1 / A.maxSpeed)];
      for (const c of A.redArc) { if (dy + c <= 0) continue; const Tc = (Math.sqrt(2 * g * (dy + c)) + Math.sqrt(2 * g * c)) / g; if (Tc > Ts[0] + .02 && t0 + Tc <= A.redMaxTime + A.liftTime) Ts.push(Tc); }
      let hit = null, cut = 'arc';
      for (const T of Ts) {
        const phases = [{ at: 0, vx: dir.x * x0 / t0, vy: vy0, vz: dir.z * x0 / t0 },
          { at: t0, vx: dir.x * d1 / T, vy: (dy + g * T * T / 2) / T, vz: dir.z * d1 / T, landY: floor, T, press: target }];
        if (!arcDown(dy, T) || !legClear(p1, { x: tx, y: floor, z: tz }, T, free, null, Math.min(p1.y, floor))) continue;
        if (!bodiesClear(player, phases, t0 + T, zombies)) { cut = 'bodies'; continue; }
        hit = { T, phases }; break;
      }
      if (!hit) { no(cut); continue; }
      const total = t0 + hit.T;
      // extra：追手と反対へ蹴って乗れる物があって余裕が足りていれば、そちらを先に（追手の側へ越えるのは、スティックがその向きか、そのほうが余裕が大きいとき）。
      out.push({ cand: { kind: 'over', red: true, air: true, ground: true, dir, dist, time: total, terrain: true, extra: true, tier: 3, target },
        move: { x: tx, y: floor, z: tz, vx: hit.phases[1].vx, vy: vy0, vz: hit.phases[1].vz, phases: hit.phases, total, heads: [], firstLeg: total, end: { x: tx, y: floor, z: tz } } });
    }
  }
  return out;
}

// 赤で押したのに物の上へ行かなかった理由（計測用、12/10。本人「赤で決めても、障害物近くでも乗れないことがある」。設計書 27.3）。動きは変えない。
// redScan：押した所のまわり 4.5 m を 15° × 0.25 m ごとに調べ、乗れそうな物（床より obstacle m 以上高く、上に立てる面。高さは +6 m まで）を集める。
//   ang：追手と反対の向きから測った角度（°、0＝追手の真反対、±180＝追手の側）。蹴りが探すのは ±90°・redDist の 2〜4.5 m・+topDy m まで。
//   nodes（任意）：追手の経路の点。細い物（梁・柱の頭）は 15° の網の目を抜けるので、まわりの経路の点も物として数える。
export const RED_WHY_ORDER = Object.freeze(['room', 'redNo', 'edge', 'nav', 'occupied', 'bodies', 'arc']);   // 蹴りの候補を断る順（後ろほど「あと一歩」）
export function redScan(player, base, away, free, floorAt, nodeOk, A = AUTO_DODGE.air, nodes = null) {
  const span = A.redUp + 2, pts = [], maxD = A.redDist[0];
  const angOf = (dx, dz) => Math.round(Math.atan2(away.x * dz - away.z * dx, away.x * dx + away.z * dz) * 180 / Math.PI);
  for (const n of nodes || []) {
    const dx = n.x - player.x, dz = n.z - player.z, d = Math.hypot(dx, dz), dy = n.y - base;
    if (d > maxD + 1e-6 || d < .3 || dy < A.obstacle - 1e-6 || dy > span) continue;
    if (!free(n.x, n.y + .05, n.z, .2, AUTO_DODGE.standHeight)) continue;
    pts.push({ d: +d.toFixed(2), ang: angOf(dx, dz), dy: +dy.toFixed(2), nav: true });
  }
  for (let a = -165; a <= 180; a += 15) {
    const r = a * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), dx = away.x * cs - away.z * sn, dz = away.x * sn + away.z * cs;
    for (let d = .5; d <= A.redDist[0] + 1e-6; d += .25) {
      const x = player.x + dx * d, z = player.z + dz * d, f = floorAt(x, z, base + span, 0, span - A.obstacle);
      if (f === null || f < base + A.obstacle - 1e-6) continue;
      if (!free(x, f + .05, z, .35, AUTO_DODGE.standHeight)) continue;
      pts.push({ d: +d.toFixed(2), ang: a, dy: +(f - base).toFixed(2), nav: !!nodeOk(x, f, z) });
    }
  }
  return pts;
}
// 集めた物を、蹴りが探す範囲との関係で分ける。gap＝範囲の中に物があるのに、とびとびの探す点（7 向き × 6 距離）が拾わなかった（細い・斜め）。
export function redClass(pts, topDy, A = AUTO_DODGE.air) {
  const minD = Math.min(...A.redDist), maxD = Math.max(...A.redDist), cone = p => Math.abs(p.ang) <= 90 + 1e-6, low = p => p.dy <= topDy + 1e-6;
  const nearest = list => list.reduce((b, p) => !b || p.d < b.d ? p : b, null);
  const groups = [
    ['gap', pts.filter(p => low(p) && cone(p) && p.d >= minD - 1e-6 && p.d <= maxD + 1e-6)],
    ['near', pts.filter(p => low(p) && cone(p) && p.d < minD - 1e-6)],
    ['behind', pts.filter(p => low(p) && !cone(p))],
    ['high', pts.filter(p => !low(p) && cone(p))]];
  for (const [geo, list] of groups) if (list.length) return { geo, obj: nearest(list) };
  return { geo: 'none', obj: null };
}
// 理由を 1 つに：出せない姿勢 → 頭上 → 物の上へ着いた → 物の上の候補はあったが床を選んだ（余裕）→ 候補を断った理由（いちばん「あと一歩」の物）→ 物との位置。
export function redReason({ state = false, head = false, landedUp = false, upOk = false, rej = {}, geo = 'none' }) {
  if (state) return 'state';
  if (head) return 'head';
  if (landedUp) return 'ok';
  if (upOk) return 'respite';
  for (let i = RED_WHY_ORDER.length - 1; i >= 0; i--) if (rej[RED_WHY_ORDER[i]]) return RED_WHY_ORDER[i];
  return geo;
}
export const RED_WHY_TEXT = Object.freeze({ ok: '物の上へ', respite: '床のほうが安全', arc: '弧が軒・壁に当たる', bodies: '通り道に追手', occupied: '着く所に追手',
  nav: '追手の経路の点がない物', edge: '奥行きが足りない（縁）', redNo: '乗せない所', room: '上に立つ高さがない', gap: '探す点のすき間（細い・斜め）',
  near: '近すぎ（2 m より近い）', behind: '追手の側にある（越える道なし）', high: '高すぎ（4.0 m 超）', none: '近くに乗れる物なし', head: '頭上がふさがっている', state: '技を出せない姿勢' });

// 段ごとの速さで動きを 0.02 s ずつたどり、体の大きさで通れるか確かめる（段で速さが変わる技用）。
function pathClear(player, phases, total, free, why) {
  const g = AUTO_DODGE.gravity, dt = .02;
  let x = player.x, y = player.y, z = player.z, vx = 0, vy = 0, vz = 0, k = -1;
  for (let t = 0; t < total - 1e-9; t += dt) {
    while (k + 1 < phases.length && phases[k + 1].at <= t + 1e-9) {
      const ph = phases[++k]; vx = ph.vx; vz = ph.vz;
      vy = ph.landY !== undefined ? (ph.landY - y + g * ph.T * ph.T / 2) / ph.T : ph.vy;
    }
    const ph = phases[k];
    if (ph.hold) vy = ph.vy; else vy -= g * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    const h = Math.max(player.y + .05, y + .05);
    if (!free(x, h, z, .35, AUTO_DODGE.bodyHeight)) { if (why && free(x, player.y + .05, z, .35, AUTO_DODGE.slideHeight)) why.low = true; return false; }
  }
  return true;
}

// 囲まれ：周りの1体（cand.head）の頭へ跳び（0.55 s）、踏んで先へ（continueFrom）。
function safeCrowd(player, cand, zombies, free, floorAt, why) {
  const C = AUTO_DODGE.chain, Z = cand.head;
  if (!Z || !steppable(Z, player.y) || stepsOf(cand) < 1) return null;
  const H = headOf(Z), hd = Math.hypot(H.x - player.x, H.z - player.z);
  if (hd > C.reach || hd / C.leap > C.maxSpeed || !legClear(player, H, C.leap, free, why, player.y)) return null;
  const dir = hd > .3 ? norm(H.x - player.x, H.z - player.z) : cand.dir;
  const rest = continueFrom(H, player.y, dir, stepsOf(cand) - 1, [Z], zombies, free, floorAt, why, C.maxTotal - C.leap);
  if (!rest) return null;
  const first = { at: 0, vx: (H.x - player.x) / C.leap, vy: 0, vz: (H.z - player.z) / C.leap, landY: H.y, T: C.leap, onto: Z };
  const tail = legPhases(H, rest, C.leap, Z);
  return { x: tail.end.x, y: tail.end.y, z: tail.end.z, vx: first.vx, vy: (H.y - player.y + AUTO_DODGE.gravity * C.leap * C.leap / 2) / C.leap, vz: first.vz,
    phases: [first, ...tail.phases], total: tail.t, heads: [Z, ...tail.heads], firstLeg: C.leap };
}

// 正面の倒立越え：まず真上へ伸び上がり（0.22 s で 2.1 m）、相手の頭の上を越えてから背後へ下りる。
// 1 本の放物線だと、相手の体の幅のところでまだ低く、体で押して運んでしまった（12/06、ブラウザで 3.6 m 運んだ）。
function safeOver(player, cand, zombies, free, floorAt, why) {
  // 12/06 動画で確かめて直した：前は 0.22 s で真上へ 2.1 m 上がってから前へ出ていて、逆さになるのが相手を 0.6 m 過ぎてから
  // だった（手が肩に届かず、ただの高い宙返り）。今は相手の真上で逆さになる（zombie-vault.js の over は 0.45 で逆さ）。
  const O = AUTO_DODGE.kinds.over, g = AUTO_DODGE.gravity, T = cand.time, t0 = O.plant, top = O.top;
  const tx = player.x + cand.dir.x * cand.dist, tz = player.z + cand.dir.z * cand.dist;
  const floor = floorAt(tx, tz, player.y);
  if (floor === null || floor > player.y + AUTO_DODGE.stepUp || floor < player.y - AUTO_DODGE.stepDown) return null;
  const occ = occupant(tx, tz, floor, zombies, [cand.target]);
  const step = occ ? stepInstead(occ, player, cand.dir, cand, [cand.target], zombies, free, floorAt, why, T) : null;
  if (occ && !step) return null;
  const end = step ? step.end : { x: tx, y: floor, z: tz };
  const x0 = Math.max(0, cand.dist - O.beyond), px = player.x + cand.dir.x * x0, pz = player.z + cand.dir.z * x0;
  // 頭へ下りるときは、横が 5.8 m/s を超えないだけ下りの時間を延ばす（速くはしない）。
  const d1 = Math.hypot(end.x - px, end.z - pz), T1 = step ? Math.max(T - t0, d1 / AUTO_DODGE.chain.maxSpeed) : T - t0;
  const v0 = x0 / t0, vy0 = (top + g * t0 * t0 / 2) / t0, v1 = d1 / T1;
  if (v0 > 6 + 1e-9 || v1 > 6 + 1e-9) return null;
  const tail = step ? legPhases(end, step.rest, t0 + T1, step.head) : null;
  const phases = [{ at: 0, vx: cand.dir.x * v0, vy: vy0, vz: cand.dir.z * v0 },
    { at: t0, vx: (end.x - px) / T1, vy: 0, vz: (end.z - pz) / T1, landY: end.y, T: T1, press: cand.target, onto: step?.head || null },
    ...(tail ? tail.phases : [])];
  const total = tail ? tail.t : T;
  if (total > AUTO_DODGE.chain.maxTotal + 1e-9) return null;
  if (!pathClear(player, phases, total, free, why)) return null;
  const last = tail ? tail.end : end;
  return { x: last.x, y: last.y, z: last.z, vx: phases[1].vx, vy: vy0, vz: phases[1].vz, phases, total, heads: step ? [step.head, ...tail.heads] : [], firstLeg: t0 + T1 };
}
// 1 本の放物線（飛び込み前転・蹴りの宙返り）。allowHead：着地点の追手の頭を足がかりにしてよい（蹴りだけ。前転は低い技なので不可）。
function safeJump(player, cand, zombies, free, floorAt, why, allowHead = false) {
  const T = cand.time;
  const tx = player.x + cand.dir.x * cand.dist, tz = player.z + cand.dir.z * cand.dist;
  const floor = landFloor(cand, tx, tz, player.y, free, floorAt);
  if (floor === null) return null;
  // 着地点の床の高さへ T 秒で着く放物線（同じ高さなら g·T/2）。
  const vy = (floor - player.y + AUTO_DODGE.gravity * T * T / 2) / T, low = Math.min(player.y, floor);
  const occ = occupant(tx, tz, floor, zombies, [cand.target]);
  const step = occ && allowHead ? stepInstead(occ, player, cand.dir, cand, [], zombies, free, floorAt, why, (AUTO_DODGE.kinds.kick.windup || 0) + T) : null;
  if (occ && !step) return null;
  if (step) {
    // 頭へ：その高さへ T 秒で着く放物線で通り道を確かめる。
    const Th = Math.max(T, Math.hypot(step.end.x - player.x, step.end.z - player.z) / AUTO_DODGE.chain.maxSpeed);
    if (!legClear(player, step.end, Th, free, why, player.y)) return null;
    return { x: step.end.x, y: step.end.y, z: step.end.z, vx: (step.end.x - player.x) / Th, vy: (step.end.y - player.y + AUTO_DODGE.gravity * Th * Th / 2) / Th,
      vz: (step.end.z - player.z) / Th, end: step.end, tail: step, T: Th };
  }
  // 0.15 m ごとに体の大きさ（半径 0.35 m・高さ 1.8 m）で通り道を確かめる（薄い壁・低い柵も見逃さない）。
  const n = Math.max(6, Math.ceil(cand.dist / .15));
  for (let i = 1; i <= n; i++) {
    const s = i / n, t = s * T, h = vy * t - AUTO_DODGE.gravity * t * t / 2;
    const px = player.x + cand.dir.x * cand.dist * s, pz = player.z + cand.dir.z * cand.dist * s;
    // 下の段へ下りる途中は、いまの床より下も通る（そこに床が残っていれば届かない＝出さない）。
    if (!free(px, Math.max(low + .05, player.y + h) + .05, pz, .35, AUTO_DODGE.bodyHeight)) {
      if (why && free(px, player.y + .05, pz, .35, AUTO_DODGE.slideHeight)) why.low = true;
      return null;
    }
  }
  return { x: tx, y: floor, z: tz, vx: cand.dir.x * cand.dist / T, vy, vz: cand.dir.z * cand.dist / T, end: { x: tx, y: floor, z: tz } };
}

// A 壁キック：壁まで寄る道・壁ぎわで 1.2 m 登る空間・蹴ってからの放物線・着地点（追手がいれば、その頭を足がかりに）。
function safeWall(player, cand, zombies, free, floorAt, why) {
  const W = AUTO_DODGE.kinds.wall, g = AUTO_DODGE.gravity;
  const cx = player.x + cand.wall.x * cand.run, cz = player.z + cand.wall.z * cand.run, y = player.y;
  for (let d = .15; d <= cand.run + 1e-6; d += .15) if (!free(player.x + cand.wall.x * d, y + .05, player.z + cand.wall.z * d, .35, 1.6)) return null;
  if (!free(cx, y + .05, cz, .3, W.rise + 1.6)) { if (why) why.low = true; return null; }
  const wd = cand.dist ?? W.dist;
  const tx = cx + cand.dir.x * wd, tz = cz + cand.dir.z * wd;
  const floor = landFloor(cand, tx, tz, y, free, floorAt);
  if (floor === null) return null;
  const tRun = cand.run / W.runSpeed, start = { x: cx, y: y + W.rise, z: cz }, low = Math.min(y, floor);
  let T = W.flip;
  const occ = occupant(tx, tz, floor, zombies);
  const step = occ ? stepInstead(occ, player, cand.dir, cand, [], zombies, free, floorAt, why, tRun + W.climb + T) : null;
  if (occ && !step) return null;
  const end = step ? step.end : { x: tx, y: floor, z: tz };
  if (step) T = Math.max(T, Math.hypot(end.x - cx, end.z - cz) / AUTO_DODGE.chain.maxSpeed); // 頭へは、速くせずに時間を延ばす
  if (Math.hypot(end.x - cx, end.z - cz) / T > 6 + 1e-9) return null;
  if (step) { if (!legClear(start, end, T, free, why, y)) return null; }
  else {
    const vy = (floor - (y + W.rise) + g * T * T / 2) / T, n = Math.ceil(wd / .15);
    for (let i = 1; i <= n; i++) {
      const s = i / n, t = s * T, h = W.rise + vy * t - g * t * t / 2;
      const px = cx + cand.dir.x * wd * s, pz = cz + cand.dir.z * wd * s;
      if (!free(px, Math.max(low + .05, y + h) + .05, pz, .35, AUTO_DODGE.bodyHeight)) { if (why && free(px, y + .05, pz, .35, AUTO_DODGE.slideHeight)) why.low = true; return null; }
    }
  }
  const hx = (end.x - cx) / T, hz = (end.z - cz) / T, vy = (end.y - (y + W.rise) + g * T * T / 2) / T;
  const tail = step ? legPhases(end, step.rest, tRun + W.climb + T, step.head) : null;
  const last = tail ? tail.end : end;
  if (tail && tail.t > AUTO_DODGE.chain.maxTotal + 1e-9) return null;
  return { x: last.x, y: last.y, z: last.z, vx: hx, vy, vz: hz, total: tail ? tail.t : tRun + W.climb + T, delay: tRun, contact: { x: cx, z: cz },
    heads: step ? [step.head, ...tail.heads] : [], firstLeg: tRun + W.climb + T,
    phases: [
      // 寄るのは低い跳び付き（地面を走らせると止める力が働いて届かないため。空中なら決めた速さのまま）。
      ...(tRun > 0 ? [{ at: 0, vx: cand.wall.x * W.runSpeed, vy: g * tRun / 2 + 1.2, vz: cand.wall.z * W.runSpeed }] : []),
      { at: tRun, vx: 0, vy: W.rise / W.climb, vz: 0, hold: true },
      // 宙返りの上向きの速さは、蹴った瞬間の高さから着地点の床（か頭）へ T 秒で着くように決め直す（landY）。slam：壁ぎわの相手が壁にぶつかる。
      { at: tRun + W.climb, vx: hx, vy, vz: hz, landY: end.y, T, slam: true, onto: step?.head || null },
      ...(tail ? tail.phases : [])] };
}

// スライディング：低い体（0.85 m）で通れて、途中も床があり（地面を滑るので）、着いた所で立ち上がれること。
function safeSlide(player, cand, zombies, free, floorAt) {
  const T = cand.time, tx = player.x + cand.dir.x * cand.dist, tz = player.z + cand.dir.z * cand.dist;
  for (const z of zombies) {
    if (!z || z.dead || !z.pos) continue;
    if (Math.abs(z.pos.y - player.y) < 1.5 && Math.hypot(z.pos.x - tx, z.pos.z - tz) < AUTO_DODGE.landClear) return null;
  }
  const n = Math.max(6, Math.ceil(cand.dist / .15));
  let floor = player.y;
  for (let i = 1; i <= n; i++) {
    const s = i / n, px = player.x + cand.dir.x * cand.dist * s, pz = player.z + cand.dir.z * cand.dist * s;
    const f = floorAt(px, pz, player.y);
    if (f === null || Math.abs(f - player.y) > .25) return null;
    if (!free(px, f + .05, pz, .35, AUTO_DODGE.slideHeight)) return null;
    floor = f;
  }
  if (!free(tx, floor + .05, tz, .35, AUTO_DODGE.standHeight)) return null;
  return { x: tx, y: floor, z: tz, vx: cand.dir.x * cand.dist / T, vy: 0, vz: cand.dir.z * cand.dist / T, slide: true };
}

// 12/15 横でんぐり返し：犬の進む線（犬 → 人）に直角の 2 つ。side：+1＝線の左、−1＝右。lateral 以上スティックを横へ倒していれば、その側だけ。
export function sideRollPlan(player, attacker, wish = null) {
  const K = AUTO_DODGE.kinds.sideRoll, a = norm(player.x - attacker.pos.x, player.z - attacker.pos.z), p = { x: -a.z, z: a.x };
  let sides = [1, -1];
  if (wish) { const lat = wish.x * p.x + wish.z * p.z; if (Math.abs(lat) >= K.lateral) sides = [Math.sign(lat)]; }
  return sides.map(side => ({ kind: 'sideRoll', tier: 3, dir: { x: p.x * side, z: p.z * side }, side, face: { x: -a.x, z: -a.z }, dist: K.dist, time: K.time }));
}
// 床を転がる：途中の床が同じ高さ（±0.25 m）で続き、頭上 room m が空き、着地点に立てて追手がいない所だけ。前半わずかに浮き、後半下りる（hold で縦の速さを固定）。
function safeSideRoll(player, cand, zombies, free, floorAt) {
  const K = AUTO_DODGE.kinds.sideRoll, T = cand.time, tx = player.x + cand.dir.x * cand.dist, tz = player.z + cand.dir.z * cand.dist;
  for (const z of zombies) {
    if (!z || z.dead || !z.pos || z === cand.target) continue;
    if (Math.abs(z.pos.y - player.y) < 1.5 && Math.hypot(z.pos.x - tx, z.pos.z - tz) < AUTO_DODGE.landClear) return null;
  }
  const n = Math.max(6, Math.ceil(cand.dist / .15));
  let floor = player.y;
  for (let i = 1; i <= n; i++) {
    const s = i / n, px = player.x + cand.dir.x * cand.dist * s, pz = player.z + cand.dir.z * cand.dist * s;
    const f = floorAt(px, pz, player.y);
    if (f === null || Math.abs(f - player.y) > .25) return null;
    if (!free(px, f + .05, pz, .35, K.room)) return null;
    floor = f;
  }
  if (!free(tx, floor + .05, tz, .35, AUTO_DODGE.standHeight)) return null;
  // 12/15 夜 2：始めの slow s はゆっくり（犬の下）、あとは速く抜ける。縦は前半 hop で上がり、後半 hop × fall で下がる（今までと同じ）。
  const tA = Math.min(K.slow, T / 2), dA = Math.min(K.slowSpeed * tA, cand.dist * .4), vA = dA / tA, vB = (cand.dist - dA) / (T - tA);
  const ax = cand.dir.x, az = cand.dir.z;
  return { x: tx, y: floor, z: tz, vx: ax * vA, vy: K.hop, vz: az * vA, total: T, end: { x: tx, y: floor, z: tz },
    phases: [{ at: 0, vx: ax * vA, vy: K.hop, vz: az * vA, hold: true, T: tA }, { at: tA, vx: ax * vB, vy: K.hop, vz: az * vB, hold: true, T: T / 2 - tA },
      { at: T / 2, vx: ax * vB, vy: -K.hop * K.fall, vz: az * vB, hold: true, T: T / 2 }].filter(ph => ph.T > 1e-6) };
}

export function cooldownFor(id) { return AUTO_DODGE.cooldown[id] ?? AUTO_DODGE.cooldown.normal; }

if (typeof window !== 'undefined') {
  const query = new URLSearchParams(location.search);
  const enabled = query.get('autoDodge') !== '0';
  // ?dodgeDemo=1：噛まれにいって技を見る入口（dodge-demo.js。記録は channel:dev、クールダウンは 1.5 s）。
  const demo = enabled && query.get('dodgeDemo') === '1';
  // ?dodgeAuto=1：判定「合わせて押す」でも、押さなければ弱い自動のかわしが出る（12/08 より前の試作）。
  const autoKeep = query.get('dodgeAuto') === '1';
  // 12/06 夜 4：技と着地点を「余裕」（dodge-respite.js）で選び、巻き込み・地形の着地点を使う。`?dodgePlan=old` で前（優先順で選ぶ）。
  let planMode = query.get('dodgePlan') === 'old' ? 'old' : 'edge';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const SEEN_KEY = 'sky.autoDodgeSeen';
  // 合わせて押したかわし（既定）の初回の言葉は別に覚える（前に「自動でかわした」を見た人にも、新しい決まりを 1 回だけ伝える）。
  const SEEN_MANUAL_KEY = 'sky.parryDodgeSeen';
  let lastUse = -Infinity, lastCe = 0, flight = null, holdUntil = -Infinity, wishAt = -Infinity, wish = null;
  let gauge = null, gaugeFill = -1, note = null, noteTimer = 0;
  const fresh = () => ({ dodges: 0, blocked: 0, low: 0, cooling: 0, skipped: 0, wished: 0, chains: 0, heads: 0, byKind: { crowd: 0, over: 0, spin: 0, roll: 0, slide: 0, wall: 0, kick: 0, sideRoll: 0, leapKick: 0 }, redWhy: {}, redLog: [] });
  // 体の向き（c.yaw）から見た、face の向きのずれ（rad）。動きを減らす設定では 0。
  const facingOf = (c, face) => reduced ? 0 : Math.atan2(Math.sin(Math.atan2(-face.x, -face.z) - c.yaw), Math.cos(Math.atan2(-face.x, -face.z) - c.yaw));
  let counts = fresh(), lastRunT = 0;
  const redOrderOn = query.get('redOrder') !== '0';   // ?redOrder=0：赤の行き先を前の選び方に（スティックの向きが先・蹴りと前宙を余裕で比べる。12/11 夜より前）
  const redBigOn = query.get('redBig') !== '0';       // ?redBig=0：追跡者は前のとおりかわせない（ボスは solid() の SOLID_ON）
  const redFarOn = query.get('redFar') !== '0';       // ?redFar=0：遠い物へ（頭を蹴ってバク宙・頭を踏んで前宙）を出さない
  const redOverOn = query.get('redOver') !== '0';
  const dogStepOn = query.get('dogStep') !== '0';    // ?dogStep=0：宙の犬に赤で合わせても、今の赤（肩に手をつく・蹴り）のまま（12/15 より前）
  const sideRollOn = query.get('sideRoll') !== '0';  // ?sideRoll=0：犬にオレンジで合わせても横でんぐり返しを出さない（12/15 より前）   // ?redOver=0：赤で追手の側の物へ前宙で越えない（12/10 までの作り。見比べ・測定用）
  const sky = () => window.__skyInternals;
  const ce = () => sky()?.ceRef?.() ?? 0;
  // 判定「合わせて押す」（parry.js）の間は、確認用の入口でも本番のクールダウン（押さなければ噛まれるのを確かめられるように）。
  const cd = () => demo && !window.skyParry?.on ? AUTO_DODGE.demoCooldown : cooldownFor(window.skyChallenge?.id);
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const show = () => window.skyDodgeShow;
  const tr = text => window.skyI18n?.tr?.(text) || text;
  function ready() {
    const now = ce();
    if (now < lastCe - .5) { lastUse = -Infinity; flight = null; holdUntil = -Infinity; counts = fresh(); } // 時計が巻き戻った＝新しいラン
    lastCe = now;
    return now - lastUse >= cd();
  }
  function floorAt(x, z, y, up = AUTO_DODGE.stepUp, down = AUTO_DODGE.stepDown) {
    const near = sky()?.near; if (!near) return null;
    let best = null;
    for (const r of near(x - .1, z - .1, x + .1, z + .1)) {
      if (!r.solid || r.off || r.type === 'mono') continue;
      if (x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ) continue;
      if (r.maxY > y + up + .05 || r.maxY < y - down - .05) continue;
      if (best === null || r.maxY > best) best = r.maxY;
    }
    return best;
  }
  function whoosh(g, crowd) {
    g.Mn?.(.14, crowd ? 1500 : 2300, .85, .3, 'bandpass');
    const ctx = g.Ut?.ctx;
    if (!ctx || !g.Ut.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [f, a, d] of crowd ? [[520, .08, .2], [780, .06, .3]] : [[880, .05, .16]]) {
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.6, t + d);
      gn.gain.setValueAtTime(1e-4, t); gn.gain.exponentialRampToValueAtTime(a, t + .01); gn.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(gn); gn.connect(g.Ut.master); o.start(t); o.stop(t + d + .02);
    }
  }
  // 出さない場面（O10・O11）。理由を返す（出せるなら null）。
  function skipReason(g, attacker, red = false) {
    const c = g.c;
    if (attacker.stalker && !(redBigOn && red)) return 'stalker';   // 大物は、床から赤で押したときだけ（踏み台。倒れない）
    if (window.skyHumanView?.view === 'first') return 'firstPerson';
    if (!c.onGround || (c.state !== 'normal' && c.state !== 'slide')) return 'state';
    return null;
  }
  let lastPlan = null, guardUntil = -1, lastChoice = null;
  // 技の後のよろけ（s）。前の選び方（?dodgePlan=old）は前の値のまま。
  // 判定「合わせて押す」（parry.js、試作）：押さずに出た自動のかわしは弱い（周りのよろけが autoCut 秒短い・スローなし）。
  let weakNext = false, redNext = false;
  const weak = () => flight ? !!flight.weak : weakNext, cut = () => (weak() ? PARRY.autoCut : 0) - ((flight ? flight.red : redNext) ? PARRY.redStun : 0);
  // 赤で押した（2 段の合図、設計書 27 章）：cut が負＝周りのよろけが redStun 秒長い。
  const stunAfter = () => (planMode === 'old' ? AUTO_DODGE.stunAfter : AUTO_DODGE.edge.stunAfter) - cut();
  // 追手の速さ（余裕の見積もり用）。12/09 から、エンジンと同じく種類の速さ（zombie-types.js：俊足 1.1・重装 0.88・犬 1.2 倍）も掛ける
  // （前は掛けておらず、犬・俊足が着地点へ着くのを 1〜2 割遅く見積もって、犬のそばへ降りる技を「余裕あり」と選ぶことがあった）。?respiteKind=0 で前。
  const kindSpeed = new URLSearchParams(location.search).get('respiteKind') !== '0';
  const speedOf = z => { const v = window.skyChallenge?.speed?.(z.speedMul || 1, (sky()?.U?.zombieSpeed || 6.4) * (z.speedMul || 1)) ?? 6.4;
    return kindSpeed ? window.skyZombieTypes?.speed?.(z, v) ?? v : v; };
  // 技が周りに与えるよろけ（技の始まりから数えた秒）と、飛ばされる道のり。余裕の見積もり用（実際に掛けるのは tryDodge・enterPhase）。
  function effects(cand, move, attacker, player, zombies, free) {
    const K = AUTO_DODGE.kinds, total = move.total ?? cand.time, base = total + stunAfter();
    const stun = new Map(), shift = new Map();
    const bigAt = (move.phases || []).find(ph => ph.kick || ph.press || ph.stomp)?.at ?? 0;
    const set = (z, v) => { if (!z) return; if (solid(z)) { if (z === attacker || (move.heads || []).includes(z)) stun.set(z, bigAt + bigStun(z)); return; } stun.set(z, Math.max(stun.get(z) || 0, v)); };
    set(attacker, cand.kind === 'wall' ? Math.max(K.wall.stun, base) : cand.kind === 'kick' ? Math.max(K.kick.stun, base) : base);
    for (const h of move.heads || []) set(h, base);
    const near = (z, o, r) => z && !z.dead && z.pos && Math.abs(z.pos.y - o.y) < 1.2 && Math.hypot(z.pos.x - o.x, z.pos.z - o.z) < r;
    if (cand.kind === 'crowd') for (const z of zombies) if (near(z, player, AUTO_DODGE.crowdRadius)) set(z, base);
    if (cand.kind === 'kick' && !solid(attacker)) {   // 大物は飛ばない（後ろの追手も巻き込まない）
      shift.set(attacker, K.kick.fly);
      for (const z of bowled(attacker, player, zombies)) set(z, base);
    }
    if (cand.kind === 'wall' && !solid(attacker)) for (const z of zombies) if (z !== attacker && near(z, attacker.pos, AUTO_DODGE.edge.trip)) set(z, total + AUTO_DODGE.edge.tripStun);
    // 空振りの巻き込み：飛びかかった先から着地点までの道のりの差も数える。
    const heads = move.heads || [], dive = z => {
      const L = lungeOf(z, player, move, cand.kind, free, floorAt, z === attacker ? AUTO_DODGE.edge.lungeClearBiter : AUTO_DODGE.edge.lungeClear);
      const s = L.hit === 'wall' ? L.dist : Math.min(L.dist, L.want);
      // 12/15 夜：横でんぐり返しでかわされた宙の犬は、着地するまで（dog-pounce.js の miss）よろけが始まらない＝その分も数える（tryDodge の dive と同じ）。
      const arc = cand.kind === 'sideRoll' && z.skyPounce && window.skyDogPounce?.missArc
        ? window.skyDogPounce.missArc(Math.hypot(player.x - z.pos.x, player.z - z.pos.z) + (z.skyPounce.back || 0), (L.hit === 'wall' ? L.want : L.dist) + (z.skyPounce.back || 0), z.dogBody?.air || 0).T : 0;
      set(z, total + AUTO_DODGE.edge.lungeStun - cut() + (L.hit === 'wall' ? AUTO_DODGE.edge.lungeWall : 0) + arc);
      shift.set(z, (shift.get(z) || 0) + Math.hypot(z.pos.x + L.ux * s - move.x, z.pos.z + L.uz * s - move.z) - Math.hypot(z.pos.x - move.x, z.pos.z - move.z));
    };
    for (const z of zombies) if (z !== attacker && !heads.includes(z) && near(z, player, AUTO_DODGE.edge.lunge)) dive(z);
    if ((cand.kind === 'roll' || cand.kind === 'slide' || cand.kind === 'sideRoll') && !solid(attacker)) dive(attacker);   // 大物は空振りしても転ばない（上の set の big.stun だけ）
    return { stun, shift };
  }
  // 蹴り飛ばした相手（a）が飛ぶ向き（from → a）の先、bowl m・幅 ±bowlWidth m にいる追手。
  function bowled(a, from, zombies) {
    const K = AUTO_DODGE.kinds.kick, dx = a.pos.x - from.x, dz = a.pos.z - from.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, out = [];
    for (const z of zombies) {
      if (!z || z === a || z.dead || solid(z) || !z.pos || Math.abs(z.pos.y - a.pos.y) > 1.2) continue;
      const bx = z.pos.x - a.pos.x, bz = z.pos.z - a.pos.z, along = bx * ux + bz * uz, side = Math.abs(bx * uz - bz * ux);
      if (along > -.3 && along < K.bowl && side < K.bowlWidth) out.push(z);
    }
    return out;
  }
  // 安全な候補を全部出して、余裕がいちばん大きい物を選ぶ（dodge-respite.js）。行きたい向き（O4）はその中で優先。
  function chooseByRespite(g, cands, check, w, attacker, player) {
    const game = window.__game, nav = game?.NAV, nodeAt = game?.nodeAt;
    const list = [];
    for (const cand of cands) {
      const move = check(cand);
      if (!move) continue;
      // 高さの違う着地点は、追手の経路の点がある所だけ（追手も来られる台。安全地帯にしない）。
      if (cand.terrain && !(nodeAt && nodeAt(move.x, move.y + .1, move.z) >= 0)) continue;
      list.push({ cand, move });
    }
    if (!list.length) return null;
    const zs = [], zr = [];
    for (const z of g.Jt) {
      if (!z || z.dead || z.remove || !z.pos || Math.hypot(z.pos.x - player.x, z.pos.z - player.z) > RESPITE.radius) continue;
      // 経路の点：追手が持っている点（z.node）。置いた直後などで今の位置と合わなければ、位置から引き直す。
      let node = z.onGround === false ? -1 : (z.node ?? -1);
      if (z.onGround !== false && nav && nodeAt) { const q = node >= 0 ? nav.nodes[node] : null; if (!q || Math.abs(q.x - z.pos.x) > 1.2 || Math.abs(q.z - z.pos.z) > 1.2 || Math.abs(q.y - z.pos.y) > 1) node = nodeAt(z.pos.x, z.pos.y + .1, z.pos.z); }
      zr.push(z); zs.push({ x: z.pos.x, y: z.pos.y, z: z.pos.z, speed: speedOf(z), node: node >= 0 ? node : -1 });
    }
    const cost = e => window.skyZombieRouting?.edgeCost?.(e) ?? e.len;
    const navTravel = nav && nodeAt ? (land, list) => {
      const target = nodeAt(land.x, land.y + .1, land.z);
      if (!(target >= 0)) return null;
      const got = reach(nav, cost, target, list.map(q => q.node));
      return list.map(q => q.node >= 0 ? (got.has(q.node) ? got.get(q.node) : RESPITE.navCap) : NaN);
    } : null;
    const items = list.map(({ cand, move }) => {
      const fx = effects(cand, move, attacker, player, g.Jt, g.oe);
      return { kind: cand.kind, extra: !!cand.extra, dir: cand.dir, wishDir: cand.wishDir, from: player, land: { x: move.x, y: move.y, z: move.z }, total: move.total ?? cand.time,
        stunOf: i => Math.max(zr[i].stun || 0, fx.stun.get(zr[i]) || 0), shiftOf: i => fx.shift.get(zr[i]) || 0 };
    });
    const best = pickByRespite(items, zs, navTravel, w, AUTO_DODGE.wishCone);
    if (!best) return null;
    lastChoice = { kind: list[best.index].cand.kind, terrain: !!list[best.index].cand.terrain, extra: !!list[best.index].cand.extra, respite: best.t, enough: best.enough, nav: best.nav, zombies: zs.length, options: best.options.length,
      flat: Math.max(-1, ...best.options.filter(o => !list[o.index].cand.terrain).map(o => o.t)),
      best: Object.entries(best.options.reduce((m, o) => { m[o.kind] = Math.max(m[o.kind] ?? -1, o.t); return m; }, {})).map(([k, t]) => `${k} ${t}`).join(' / ') };
    return list[best.index];
  }
  // 技を選ぶ（動かさない）。tryDodge と、デモの場所探し（preview）が使う。
  // floorOnly：オレンジで押した（12/10、設計書 27.4。本人「オレンジでは物に乗れなくていい」）＝段の上への着地（edge.up）を外す。段の下へは降りる。
  function selectMove(g, attacker, w, floorOnly = false) {
    const c = g.c;
    // 前・横・後ろは体の向き（c.yaw）で決める。12/06 動画で見つけた：噛まれる直前は追手に押されて後ろへ動いているので、
    // 速さの向きで決めると正面や横から来た相手が「後ろ」になり、ほぼ全部が飛び込み前転になっていた。
    const f = { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) };
    const player = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
    const why = {};
    // 足がかりは 2 つまで（ハード・超ベリーハードは 1 つ。設計書 4 章）。
    const maxSteps = ['hard', 'extreme'].includes(window.skyChallenge?.id) ? AUTO_DODGE.chain.hardSteps : AUTO_DODGE.chain.steps;
    // 壁キック（段 1）を先に、囲まれ（段 2）、相手の向きの技と逃げ道（段 3）。
    // 調べる用（lastPlan）：候補ごとに通ったか。
    lastPlan = [];
    const check = cand => { const m = safe(player, cand, g.Jt, g.oe, floorAt, why); lastPlan.push({ kind: cand.kind, tier: cand.tier, dir: [+cand.dir.x.toFixed(2), +cand.dir.z.toFixed(2)], ok: !!m, ...(cand.terrain ? { terrain: true, dy: m ? +(m.y - player.y).toFixed(2) : 0 } : null) }); return m; };
    const wide = planMode !== 'old';
    lastChoice = null;
    // 12/15 横でんぐり返し：犬にオレンジ（床）で合わせた。余裕が enough s 以上なら、今の技の選び方より先にこれで決める。
    if (sideRollOn && floorOnly && attacker.dog && !solid(attacker) && wide) {
      const nodeAt = window.__game?.nodeAt, K = AUTO_DODGE.kinds.sideRoll;
      const sides = sideRollPlan(player, attacker, w).map(cand => ({ ...cand, target: attacker }));
      const side = chooseByRespite(g, sides, cand => { const m = check(cand); return m && (!nodeAt || nodeAt(m.x, m.y + .1, m.z) >= 0) ? m : null; }, w, attacker, player);
      if (side && (lastChoice?.respite ?? 0) >= K.enough) { counts.sideRoll = (counts.sideRoll || 0) + 1; return { chosen: side, why, player }; }
      counts.sideRollSkip = (counts.sideRollSkip || 0) + 1;
    }
    let cands = [...wallPlan(player, g.oe, wide), ...plan(player, f, attacker, g.Jt, w, wide)];
    // 地形の候補：同じ技を、床の高さの許容を広げてもう 1 つ（一段上・段の下）。
    if (wide) cands = cands.flatMap(cand => {
      const up = floorOnly ? undefined : AUTO_DODGE.edge.up[cand.kind], down = AUTO_DODGE.edge.down[cand.kind];
      return up || down ? [cand, { ...cand, terrain: true, extra: true, up: up ?? AUTO_DODGE.stepUp, down: down ?? AUTO_DODGE.stepDown }] : [cand];
    });
    for (const cand of cands) cand.maxSteps = maxSteps;
    lastChoice = null;
    let chosen = wide ? chooseByRespite(g, cands, check, w, attacker, player) : choose(cands, check, w);
    // 跳ぶ技が頭上の低さで出せなかったときだけ、スライディング（C）。
    if (!chosen && why.low) chosen = choose(slidePlan(player, f, attacker, w), cand => safe(player, cand, g.Jt, g.oe, floorAt), w);
    return { chosen, why, player };
  }
  // 噛まれたらどの技が出るか（何も動かさない）。出せない場面なら null。
  // floorOnly：今押したらオレンジ（床へだけ）か。2027-01-02：前は段の上へ乗る技まで数えていたので、「今、ジャンプ！」と止めたのに、押しても技が出ない所があった。
  function preview(attacker, floorOnly = window.skyParry?.shown === 'orange') {
    const g = sky();
    if (!enabled || !g || !attacker || skipReason(g, attacker)) return null;
    weakNext = !!window.skyParry?.on; redNext = false;
    const { chosen } = selectMove(g, attacker, null, floorOnly);
    const ways = new Set(lastPlan.filter(q => q.ok).map(q => q.dir.join())).size;   // 着ける向きの数（1 つだけの所は、押すまでに 10 cm ずれただけで出なくなる）
    return chosen ? { ways, kind: chosen.cand.kind, heads: chosen.move.heads?.length || 0, total: chosen.move.total ?? chosen.cand.time, to: { x: chosen.move.x, y: chosen.move.y, z: chosen.move.z } } : null;
  }
  // opts.manual：構えに合わせて押した（parry.js）。クールダウンを見ない・使わない。押さずに出た分は、判定「合わせて押す」の間は弱い。
  function tryDodge(attacker, opts) {
    const g = sky();
    if (!enabled || !g || !attacker) return false;
    const manual = !!opts?.manual;
    // 12/08（設計書 25 章。本人「そもそも、自動が不要。手動の交わしゲージのつもりだった」）：判定「合わせて押す」のときは、押さずに出るかわしは無い
    // （押さなければ噛まれる）。`?dodgeAuto=1` で前（押さなければ弱い自動のかわし）。
    if (!manual && window.skyParry?.on && !autoKeep) { counts.noAuto = (counts.noAuto || 0) + 1; window.skyParry.bitten?.(attacker); return false; }
    if (skipReason(g, attacker, manual && !!opts?.red)) { counts.skipped++; return false; }
    if (manual) ready(); else if (!ready()) { counts.cooling++; return false; }
    weakNext = !manual && !!window.skyParry?.on; redNext = manual && !!opts?.red;
    const now = ce(), w = now - wishAt < .25 ? wish : null;
    // 12/26 回し蹴り（strike.js、docs/STRIKE_2026-12-25.md 12 章）：たまっていれば、オレンジは走りながらまわりを蹴る（技は出さない。入力もそのまま）。
    // 倒れない大物は、その場に残ると危ないので今までの技。赤は launch が「蹴ってから今までの行き先へ跳ぶ」。
    const spin = red => { if (!manual || solid(attacker) || !(window.skyStrike?.dodge?.({ red, attacker }) > 0)) return false;
      window.skyFlow?.addLink?.('justVault'); whoosh(g, true); counts.dodges++; counts.spin = (counts.spin || 0) + 1; counts.manual = (counts.manual || 0) + 1; if (red) counts.red = (counts.red || 0) + 1; guardUntil = Math.max(guardUntil, c0.invuln); firstNotice(true); paintGauge(true);
      document.body.dataset.skyAutoDodge = JSON.stringify({ kind: 'spin', dodges: counts.dodges, red }); return true; }, c0 = g.c;
    // 12/26 犬の大跳び（big-leap.js、?bigLeap=1）：赤は壁・箱・床を蹴って横蹴り、オレンジは今の技でかわす（犬は上を越えて行く）。回し蹴りのためは使わない。
    if (manual && attacker.skyLeap && window.skyBigLeap) {
      if (redNext && (g.c.state === 'normal' || g.c.state === 'slide') && window.skyHumanView?.view !== 'first') { const plan = window.skyBigLeap.counter(attacker); if (plan) return launchCounter(g, attacker, plan); }
      const keep = attacker.act, m = selectMove(g, attacker, w, true); if (!m.chosen) { counts.blocked++; return false; }
      redNext = false; const done = launch(g, attacker, m.chosen.cand, m.chosen.move, m.player, w, manual, false); if (done) window.skyBigLeap.rolled(attacker, keep); return done;
    }
    if (!redNext && spin(false)) return true;
    // 赤で押した（2 段の合図、設計書 27 章）：跳び上がって蹴り、近くに乗れる物があればその上へ（無ければ床）。出せなければ下の今までの技（赤のよろけ・大きいスローは同じ）。
    if (redNext) {
      const c = g.c, player = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, can = c.state === 'normal' && window.skyHumanView?.view !== 'first', why = { rej: {} };
      const plan = can ? groundKickPlan(player, attacker, g.Jt, g.oe, floorAt, navOk(), AUTO_DODGE.air, why) : [];
      // 12/15 宙の犬（飛びつき中）：追手の側の物へは、肩に手をつく代わりに背中を踏んで前宙（② near）。床へも、背中を踏んで犬の向こうへ（⑤ floor）。?dogStep=0 で前。
      const dogFly = dogStepOn && !!window.skyDogPounce?.active?.(attacker);
      if (can && dogFly) plan.push(...redStepPlan(player, attacker, g.Jt, g.oe, floorAt, navOk(), AUTO_DODGE.air, why, 'near'), ...redStepPlan(player, attacker, g.Jt, g.oe, floorAt, navOk(), AUTO_DODGE.air, why, 'floor'));
      // 追手の側の物へは、蹴らずに肩に手をついて前宙で越える（12/11、設計書 27.7。?redOver=0 で前）。
      else if (can && redOverOn) plan.push(...redOverPlan(player, attacker, g.Jt, g.oe, floorAt, navOk(), AUTO_DODGE.air, why));
      const k = !can ? null : redOrderOn ? pickRed(g, plan, attacker, player) : pickKick(g, plan, attacker, player, w);
      noteRed(g, player, player.y, player.y + AUTO_DODGE.air.lift, attacker, plan, k, why, false, !can);
      if (k) { counts.redKick = (counts.redKick || 0) + 1; if (k.cand.terrain) counts.redUp = (counts.redUp || 0) + 1; if (k.cand.kind === 'over') counts.redOver = (counts.redOver || 0) + 1;
        if (k.cand.far) { if (k.cand.step) counts.redFarStep = (counts.redFarStep || 0) + 1; else counts.redFarKick = (counts.redFarKick || 0) + 1; }
        if (k.cand.dogStep) { counts.dogStep = counts.dogStep || {}; counts.dogStep[k.cand.dogStep] = (counts.dogStep[k.cand.dogStep] || 0) + 1; }
        return launch(g, attacker, k.cand, k.move, player, redOrderOn ? null : w, true, true); }
      if (spin(true)) return true;
      counts.redFallback = (counts.redFallback || 0) + 1;
      // 大物には、蹴る・手をつく・踏む技だけ（前転・スライディングで「空振りさせて転ばせる」技は、倒れない相手には出さない）。
      if (attacker.stalker) { counts.blocked++; counts.bigBlocked = (counts.bigBlocked || 0) + 1; return false; }
    }
    const { chosen, why, player } = selectMove(g, attacker, w, manual && !!opts?.floorOnly);
    if (!chosen) { counts.blocked++; if (why.low) counts.low++; return false; }
    if (!manual) lastUse = now;
    return launch(g, attacker, chosen.cand, chosen.move, player, w, manual, false);
  }
  // 空中キック（判定「合わせて押す」のとき、parry.js の airKick が呼ぶ。ゲージは parry.js が見る）。target：前の追手（airTarget）。
  // opts.red：2 段の合図の赤で押した（乗れる物を広く探す・よろけが長い）。opts.floorOnly：オレンジで押した（床へだけ）。
  function airKick(target, opts) {
    const g = sky();
    if (!enabled || !g || !target || flight) return false;
    const c = g.c;
    if (c.onGround || c.state !== 'normal' || window.skyHumanView?.view === 'first' || target.stalker) { counts.airSkip = (counts.airSkip || 0) + 1; return false; }
    ready();
    weakNext = false; redNext = !!opts?.red;
    const player = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, w = ce() - wishAt < .25 ? wish : null;
    // 跳ぶ前の床：ふつうのジャンプなら parry.js が覚えた床、無ければ足の下の床（4 m 以内）、それも無ければ相手の足元。
    const base = window.skyParry?.hop?.y ?? floorAt(c.pos.x, c.pos.z, c.pos.y, 0, 4) ?? target.pos.y;
    const A = AUTO_DODGE.air;
    const why = redNext ? { rej: {} } : null;
    let list = airKickPlan(player, target, base, g.Jt, g.oe, floorAt, navOk(), redNext ? { ...A, ...redGrid(A), up: A.redUp, rise: A.redRise, arc: A.redArc, maxTime: A.redMaxTime, no: redNoHere(A) } : A, why);
    if (opts?.floorOnly) list = list.filter(o => !o.cand.terrain);   // オレンジ：床へだけ
    lastPlan = list.map(({ cand, move }) => ({ kind: 'kick', air: true, dir: [+cand.dir.x.toFixed(2), +cand.dir.z.toFixed(2)], ok: true, terrain: cand.terrain, dy: +(move.y - base).toFixed(2) }));
    const chosen = redNext ? pickKick(g, list, target, player, w) : pickKickOld(g, list, target, player, w);
    if (redNext) noteRed(g, player, base, player.y, target, list, chosen, why, true, false);
    if (!chosen) { counts.airBlocked = (counts.airBlocked || 0) + 1; return false; }
    counts.air = (counts.air || 0) + 1; if (chosen.cand.terrain) counts.airUp = (counts.airUp || 0) + 1;
    return launch(g, target, chosen.cand, chosen.move, player, w, true, true);
  }
  // 赤で押した結果を記録する（計測用。動きは変えない）：理由ごとの回数 counts.redWhy と、直近 40 回の明細 counts.redLog
  // （プレイ記録の diagnostics.perf.autoDodge に乗る）。`?redWhy=1`（覚える。`?redWhy=0` で解除）と ?dodgeDemo=1 では、押すたびに画面に理由を出す。
  // kickY：蹴る高さ（床から押したら跳び上がった後）。届く高さは min(redUp, kickY + redRise − base)。
  const RED_LOG_CAP = 40;
  const redWhyShow = (() => { try { const q = query.get('redWhy'); if (q === '1') localStorage.setItem('sky.redWhy', '1'); else if (q === '0') localStorage.removeItem('sky.redWhy');
    return demo || localStorage.getItem('sky.redWhy') === '1'; } catch { return demo || query.get('redWhy') === '1'; } })();
  let lastRed = null, redEl = null, redTimer = 0;
  function noteRed(g, player, base, kickY, target, list, chosen, why, air, state) {
    try {
      const A = AUTO_DODGE.air, away = norm(player.x - target.pos.x, player.z - target.pos.z), topDy = Math.min(A.redUp, kickY + A.redRise - base);
      const pts = state || why?.head ? [] : redScan(player, base, away, g.oe, floorAt, navOk(), A, window.__game?.NAV?.nodes);
      const { geo, obj } = redClass(pts, topDy, A), upN = list.filter(o => o.cand.terrain).length;
      const reason = redReason({ state, head: !!why?.head, landedUp: !!chosen?.cand?.terrain, upOk: upN > 0, rej: why?.rej || {}, geo });
      counts.redWhy[reason] = (counts.redWhy[reason] || 0) + 1;
      const r1 = v => Math.round(v * 10) / 10, rs = !state && list.length ? lastChoice : null;
      const entry = { t: r1(ce()), map: window.SKY_TEMPLE_MAP ? 'temple' : 'town', air, why: reason, at: [r1(player.x), r1(base), r1(player.z)],
        obj: obj && { d: obj.d, ang: obj.ang, dy: obj.dy, nav: obj.nav }, cand: [upN, list.length], rej: { ...(why?.rej || {}) },
        up: rs?.upRespite ?? null, flat: rs?.flatRespite ?? null, ...(rs?.tier ? { tier: rs.tier } : null) };
      counts.redLog.push(entry);
      if (counts.redLog.length > RED_LOG_CAP) counts.redLog.shift();
      lastRed = entry;
      if (redWhyShow) showRed(entry);
    } catch (e) { console.warn('redWhy', e); }
  }
  function redText(e) {
    const side = a => Math.abs(a) <= 30 ? '追手の反対' : Math.abs(a) <= 90 ? '横' : '追手の側';
    const num = v => (Math.round(v * 10) / 10).toFixed(1);
    let s = `赤${e.air ? '（空中）' : ''}：${RED_WHY_TEXT[e.why] || e.why}`;
    if (e.why === 'respite' && e.up !== null && e.flat !== null) s += `（余裕 物 ${num(e.up)} s／床 ${num(e.flat)} s）`;
    if (e.obj && e.why !== 'ok') s += `｜物 ${num(e.obj.d)} m・${side(e.obj.ang)}・+${num(e.obj.dy)} m${e.obj.nav ? '' : '・経路の点なし'}`;
    return s;
  }
  function showRed(e) { devNote(redText(e), e.why === 'ok'); }
  // 開発用の 1 行（?redWhy=1・?dodgeDemo=1）。parry.js の「噛まれた理由」もここに出す。good：緑の地。
  function devNote(text, good) {
    if (!redWhyShow) return;
    if (!redEl) {
      redEl = document.createElement('div');
      redEl.id = 'redWhyNote'; redEl.setAttribute('role', 'status');
      Object.assign(redEl.style, { position: 'absolute', left: '50%', top: 'calc(env(safe-area-inset-top,0px) + 36%)', transform: 'translateX(-50%)', zIndex: '40',
        padding: '4px 10px', borderRadius: '6px', background: '#2a0d0dcc', color: '#fff2ef', font: '600 13px/1.35 system-ui,sans-serif',
        pointerEvents: 'none', whiteSpace: 'nowrap', maxWidth: '92vw', overflow: 'hidden', textOverflow: 'ellipsis', transition: 'opacity .3s' });
      (document.getElementById('app') || document.body).appendChild(redEl);
    }
    redEl.style.background = good ? '#0d2a1acc' : '#2a0d0dcc';
    redEl.textContent = text; redEl.style.opacity = '1';
    clearTimeout(redTimer); redTimer = setTimeout(() => { if (redEl) redEl.style.opacity = '0'; }, 3200);
  }
  const navOk = () => { const nodeAt = window.__game?.nodeAt; return (x, y, z) => !!nodeAt && nodeAt(x, y + .1, z) >= 0; };
  // 1 段の合図（前・オレンジ以外の空中キック）：近くに乗れる物があればそこへ（本人の案）。その中、無ければ同じ高さの床の中で、余裕（dodge-respite.js）の大きい所。
  function pickKickOld(g, list, target, player, w) {
    const ups = list.filter(o => o.cand.terrain), pickFrom = ups.length ? ups : list;
    lastChoice = null;
    return pickFrom.length ? chooseByRespite(g, pickFrom.map(o => o.cand), cand => pickFrom.find(o => o.cand === cand).move, w, target, player) : null;
  }
  // 赤（設計書 27 章）：乗れる物の上の最良と床の最良を余裕で比べ、物の上が upWorse 秒以上悪くなければ物の上（追手の真ん中へ降りない）。
  function pickKick(g, list, target, player, w) {
    const of = sub => { lastChoice = null; const k = sub.length ? chooseByRespite(g, sub.map(o => o.cand), cand => sub.find(o => o.cand === cand).move, w, target, player) : null; return k && { k, t: lastChoice?.respite ?? 0, choice: lastChoice }; };
    const up = of(list.filter(o => o.cand.terrain)), flat = of(list.filter(o => !o.cand.terrain));
    const best = up && (!flat || up.t >= Math.min(flat.t, RESPITE.enough) - AUTO_DODGE.air.upWorse) ? up : flat || up;
    lastChoice = best ? { ...best.choice, red: true, up: !!(best === up), upRespite: up?.t ?? null, flatRespite: flat?.t ?? null } : null;
    return best ? best.k : null;
  }
  // 赤・床から（12/11 夜、設計書 27.9。本人「アナログパッドじゃなくて、位置で方向決まる方がいいかも」）：行き先は位置の決まった順で、スティックは見ない。
  //   ① 追手と反対の近い物へ蹴ってバク宙 → ② 追手の側の近い物へ肩に手をついて前宙 → ③ 追手と反対の遠い物へ頭を蹴り上げてバク宙
  //   → ④ 追手の向こうの遠い物へ頭を踏んで前宙 → ⑤ 床へ蹴る。
  // どの段も、余裕が床の最良より upWorse 秒以上悪ければ飛ばして次の段（追手の真ん中へ降りない。今までと同じ決まり）。遠い物は、近くに無いときだけ探す。
  function pickRed(g, near, target, player) {
    const A = AUTO_DODGE.air;
    const of = sub => { lastChoice = null; const k = sub.length ? chooseByRespite(g, sub.map(o => o.cand), cand => sub.find(o => o.cand === cand).move, null, target, player) : null; return k && { k, t: lastChoice?.respite ?? 0, choice: lastChoice }; };
    // 12/15：宙の犬の背中を踏んで犬の向こうの床へ（dogStep 'floor'）があれば、床はそれ（無ければ今の床への蹴り）。
    const dogFloor = near.filter(o => o.cand.dogStep === 'floor');
    const flat = of(dogFloor.length ? dogFloor : near.filter(o => !o.cand.terrain)), bar = flat ? Math.min(flat.t, RESPITE.enough) - A.upWorse : -Infinity;
    const tiers = [
      ['kick', () => near.filter(o => o.cand.terrain && o.cand.kind === 'kick')],
      ['over', () => near.filter(o => o.cand.kind === 'over' || o.cand.dogStep === 'near')],
      ['farKick', () => redFarOn ? groundKickPlan(player, target, g.Jt, g.oe, floorAt, navOk(), A, null, true) : []],
      ['farStep', () => redFarOn ? redStepPlan(player, target, g.Jt, g.oe, floorAt, navOk(), A, null) : []]];
    let got = null, spare = null;
    for (const [tier, make] of tiers) {
      const up = of(make());
      if (!up) continue;
      up.tier = tier;
      if (up.t >= bar) { got = up; break; }
      spare = spare || up;
    }
    const best = got || flat || spare, up = got || spare;
    lastChoice = best ? { ...best.choice, red: true, up: best !== flat, tier: best === flat ? 'floor' : best.tier, upRespite: up?.t ?? null, flatRespite: flat?.t ?? null } : null;
    return best ? best.k : null;
  }
  // 回し蹴りの後に、同じ行き先へ跳ぶ段。null＝無い
  // 12/26 その 2（本人「違和感ないか」→「はい」）：噛みに来た相手だけは回し蹴りで飛ばさず、その場に残して踏み台にする（hold）。
  //   蹴りの技＝顎を蹴り上げた反動で・肩／頭を使う技＝今までの技のまま。どちらも、踏み台を使う瞬間に相手が飛ぶ・倒れる（strike.js の spring）。前は何も無い所から宙返りしていた。
  //   犬（低い・宙にいる）は踏み台にしない：近くのほかの追手を使い、いなければ床で沈んでから跳ぶ。
  function springFor(g, attacker, move, player) {
    const ok = z => z && !z.dead && !z.remove && !z.dog && !z.act && !z.fall && !z.rise && !(z.spawnT > 0) && z.pos && Math.abs(z.pos.y - player.y) < .4;
    if (ok(attacker)) return attacker;
    const jx = move.x - player.x, jz = move.z - player.z, jl = Math.hypot(jx, jz) || 1; let best = null, near = 2.2;
    for (const z of g.Jt) { if (!ok(z) || solid(z)) continue; const dx = z.pos.x - player.x, dz = z.pos.z - player.z, d = Math.hypot(dx, dz) || 1; if (d < near && (dx * jx + dz * jz) / (d * jl) < .3) { near = d; best = z; } }
    return best;
  }
  function leapAfter(g, pick, move, player, attacker) {
    const plain = ph => { const { kick, press, stomp, onto, slam, move: m, ...rest } = ph; return rest; }, K = AUTO_DODGE;
    const src = move.phases || []; if (!src.length) return null;
    if (pick.kind === 'kick' && !(move.heads || []).length) {   // 空中キックの「宙で止まる」段は、回し蹴りが代わる
      const hang = src[0].hold && !src[0].vy ? src[1].at : 0, spring = springFor(g, attacker, move, player), phases = src.slice(hang ? 1 : 0).map(ph => ({ ...plain(ph), at: ph.at - hang, ...(ph.kick && spring ? { kick: true } : null) }));
      const k = src.findIndex(ph => ph.kick), at = k >= 0 ? src[k].at - hang : 0, to = spring ? { x: spring.pos.x - player.x, z: spring.pos.z - player.z } : { x: player.x - move.x, z: player.z - move.z };
      return { phases, total: move.total - hang, kind: 'kick', at, spring, hold: spring ? [spring] : [], face: to, first: move.total - hang };
    }
    const heads = move.heads || [], using = [attacker, ...heads];
    if (['over', 'crowd'].includes(pick.kind) && !using.some(z => !z || z.dead || z.dog || z.skyPounce) && Math.abs(attacker.pos.y - player.y) < .4) return { phases: src.map(ph => ({ ...ph })), total: move.total, kind: pick.kind, at: src.find(ph => ph.press || ph.stomp)?.at ?? 0, spring: null, hold: using, heads, face: pick.dir, first: move.firstLeg ?? move.total };
    const dx = move.x - player.x, dz = move.z - player.z, d = Math.hypot(dx, dz), dy = (move.end?.y ?? move.y) - player.y, G = K.gravity, end = { x: move.x, y: player.y + dy, z: move.z };
    for (let T = Math.max(.5, d / K.air.maxSpeed); T <= K.air.redMaxTime + .2; T += .06) {
      const vy = dy / T + G * T / 2, peak = vy > 0 ? vy * vy / (2 * G) : 0; if (dy > .3 && peak < dy + .1) continue;
      if (legClear(player, end, T, g.oe, null, player.y)) return { phases: [{ at: 0, vx: dx / T, vy, vz: dz / T, landY: end.y, T }], total: T, kind: 'stomp', at: 0, spring: null, hold: [], face: { x: dx, z: dz }, first: T };
    }
    return null;
  }
  // 大跳びの犬への返り討ち（big-leap.js の counter が作った段を、今の技と同じ flight で動かす。速さ・無敵・入力の固定・途中で切れる条件は同じ）。
  function launchCounter(g, attacker, plan) {
    const c = g.c, now = ce(), total = plan.total;
    flight = { phases: plan.phases, phase: -1, start: now, until: now + total + .15, air: false, slide: false, yaw: c.yaw, total, follow: !!window.skyFollowCamera?.active, attacker, kind: 'leapKick', dir: plan.dir, wall: null, heads: [], steps: 0, face: null,
      lastHead: null, nextHead: null, legStart: now, legKind: 'leapKick', legLength: total, weak: false, red: true, up: false, manual: true, airKick: false, landY: plan.land.y, lead: 0, spring: null, ground: !!plan.ground && c.onGround };
    c.invuln = Math.max(c.invuln, now + total + AUTO_DODGE.afterInvuln); guardUntil = c.invuln; holdUntil = Infinity;
    if (c.state === 'slide') c.state = 'normal'; c.coyote = 0; c.jumpBuf = 0; if (!flight.ground) { c.onGround = false; c.airT = 0; } enterPhase(g, 0);
    whoosh(g, false); counts.dodges++; counts.red = (counts.red || 0) + 1; counts.byKind.leapKick++; counts.manual = (counts.manual || 0) + 1; document.body.dataset.skyAutoDodge = JSON.stringify({ kind: 'leapKick', how: plan.kind, total: +total.toFixed(2), red: true }); firstNotice(true); paintGauge(true); return true;
  }
  // 技を始める（地面の技・空中キックで同じ）。air：蹴り（空中キック・床から赤で押した蹴り）。大きいスローは、赤・そのランの最初・見せ場（そばに 2 体以上）。
  // 1 段の合図（?parryRed=0）の空中キックは前のまま、いつも大きいスロー。
  function launch(g, attacker, pick, move, player, w, manual, air) {
    const c = g.c, now = ce();
    // 12/26 回し蹴りがたまっている：まず蹴ってまわりを飛ばし（lead 秒）、そのまま同じ行き先へ跳ぶ。追手の肩・頭を使う技は、相手がいなくなるので直に跳ぶ弧に替える（弧が通らなければ今までの技で、ためは残す）。
    let lead = 0, after = null;
    if (manual && air && !move.slide && window.skyStrike?.ready) {
      const go = leapAfter(g, pick, move, player, attacker); if (go) { const to = go.face; lead = window.skyStrike.dodge({ red: redNext, attacker, jump: Math.hypot(to.x, to.z) > .05 ? to : { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) }, hold: go.hold, hop: go.at }); }
      if (lead > 0) { move = { ...move, phases: [{ at: 0, vx: 0, vy: 0, vz: 0, hold: true, spin: true }, ...go.phases.map(ph => ({ ...ph, at: ph.at + lead }))], total: go.total + lead, heads: go.heads || [], firstLeg: go.first }; after = go; counts.spinJump = (counts.spinJump || 0) + 1; }
    }
    { const d = pick.wishDir || pick.dir; if (w && Math.acos(Math.max(-1, Math.min(1, d.x * w.x + d.z * w.z))) <= AUTO_DODGE.wishCone + 1e-6) counts.wished++; }
    const startYaw = c.yaw, total = move.total ?? pick.time;
    const phases = move.phases || [{ at: 0, vx: move.vx, vy: move.vy, vz: move.vz }];
    const heads = move.heads || [];
    flight = { phases, phase: -1, start: now, until: now + total + .15, air: false, slide: !!move.slide, yaw: startYaw, total,
      follow: !!window.skyFollowCamera?.active, attacker, kind: pick.kind, dir: pick.dir, wall: pick.wall || null, heads, steps: 0,
      face: pick.kind === 'wall' ? { x: player.x + pick.wall.x * pick.wallD, z: player.z + pick.wall.z * pick.wallD, u: pick.wall } : null,
      lastHead: null, nextHead: null, legStart: now, legKind: pick.kind, weak: weakNext, red: redNext, up: !!(air && pick.terrain), manual, airKick: air, landY: move.end?.y ?? move.y, lead, spring: after?.spring || null, ground: lead > 0 && c.onGround };
    if (redNext) counts.red = (counts.red || 0) + 1;
    // 12/15 宙の犬の背中を踏む：足が着くまで犬を宙の高さに止める（dog-pounce.js の hold。踏んだ瞬間に叩き落とす）。
    if (dogStepOn) for (const h of heads) if (h?.dog && h.skyPounce) {
      const a = window.skyDogPounce?.ahead?.(h, 0, player);
      if (a && window.skyDogPounce.carry) window.skyDogPounce.carry(h, a.ux, a.uz); else h.skyPounce.hold = true;
    }
    c.invuln = Math.max(c.invuln, now + total + AUTO_DODGE.afterInvuln);
    guardUntil = c.invuln; // この無敵は噛まれた後のものではないので、体を点滅させない（bite-shove.js の blinkOff・無敵の輪）
    holdUntil = Infinity;
    const t = g.z?.t ?? now;
    // よろけは「技の時間＋1 s」（12/06 夜。前は 1 s で、着地ごろに切れた）。
    const stunFor = total + stunAfter();
    // 大物（設計書 27.10）：倒れない。蹴る・手をつく・踏む瞬間（その段の始め）から big.stun 秒だけ足が止まる。
    const bigFor = phases.find(ph => ph.kick || ph.press || ph.stomp)?.at ?? 0, stunOf = z => solid(z) ? bigFor + bigStun(z) : stunFor;
    if (solid(attacker)) { flight.big = true; counts.big = (counts.big || 0) + 1; }
    if (!lead) { attacker.atkT = 0; attacker.act = null; attacker.lastHitT = t; } if (!lead || solid(attacker)) attacker.stun = Math.max(attacker.stun || 0, stunOf(attacker));
    // 相手はその場でよろける（12/06：走ってきた勢いのまま滑ると、技の通り道へ入ってくる。bodiesClear はこの位置で確かめている）。
    if (!lead) attacker.vel.x = attacker.vel.z = 0;
    if (after) for (const z of after.hold) { z.atkT = 0; z.act = null; z.lastHitT = t; z.vel.x = z.vel.z = 0; z.stun = Math.max(z.stun || 0, stunOf(z)); }   // 踏み台：跳ぶまでその場
    // 壁キック：相手は壁際でよろける（前は壁の方へ押していたが、壁を登る体とぶつかるので、蹴り離した瞬間に壁へ突っ込ませる）。
    if (pick.kind === 'wall' && !solid(attacker)) attacker.stun = Math.max(attacker.stun, AUTO_DODGE.kinds.wall.stun, stunFor);
    // 踏む相手は技の始めにその場で止める（道は最初に決めたまま。設計書 4 章の「組み直し」の代わり）。
    for (const h of heads) { h.atkT = 0; h.act = null; h.lastHitT = t; h.stun = Math.max(h.stun || 0, stunOf(h)); h.vel.x = h.vel.z = 0; }
    if (pick.kind === 'crowd') for (const z of g.Jt) {
      if (!z || z.dead || solid(z) || !z.pos || Math.abs(z.pos.y - c.pos.y) > 1.2) continue;
      if (Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < AUTO_DODGE.crowdRadius) {
        z.atkT = 0; z.act = null; z.lastHitT = t; z.stun = Math.max(z.stun || 0, stunFor);
        // 12/07：新しい選び方では、踏まない追手は下の「飛びかかり」で人がいた所へ突っ込んで転ぶ（立ったまま固まらない）。
        if (!heads.includes(z)) { z.vel.x = z.vel.z = 0; if (planMode === 'old') show()?.react?.(z, 'reel', .9, { x: z.pos.x - c.pos.x, z: z.pos.z - c.pos.z }); }
      }
    }
    // 空振りの巻き込み（12/06 夜 4）：飛びかかれる距離にいた追手は、人が元いた所へ飛びかかって空振りする。
    // 12/07：その場で固まらず、飛びかかった勢いで前へ転ぶ（壁・物があればぶつかる）。もうよろけている追手は動かさない。
    const dive = (z, total, count, force) => {
      if (z.skyLeap) return;   // 大跳びの犬は big-leap.js が動かす
      const E = AUTO_DODGE.edge, L = lungeOf(z, player, move, pick.kind, g.oe, floorAt, z === attacker ? E.lungeClearBiter : E.lungeClear);
      const need = total + E.lungeStun - cut() + (L.hit === 'wall' ? E.lungeWall : 0);
      if (!force && (z.stun || 0) >= need) return;
      z.stun = Math.max(z.stun || 0, need);
      const s = L.hit === 'wall' ? L.want : L.dist;   // 壁へは勢いのまま（止めるのはエンジンの当たり）
      // 12/15 夜：横でんぐり返しでかわされた飛びつき中の犬は、跳びを打ち切らずに宙のまま人のいた所の上を越えて着地し（dog-pounce.js の miss）、
      // 着いてから倒れる（前は押した瞬間に跳びが切れ、低いまま人へ走り込んで体が重なった）。
      const airT = pick.kind === 'sideRoll' && z.skyPounce && window.skyDogPounce?.miss
        ? window.skyDogPounce.miss(z, { ux: L.ux, uz: L.uz, at: { x: player.x, z: player.z }, dist: s }) : 0;
      if (airT > 0) { z.stun = Math.max(z.stun || 0, airT + need); show()?.react?.(z, 'down', need, { x: L.ux, z: L.uz }, airT); return; }
      z.vel.x = L.ux * s * E.lungeDrag; z.vel.z = L.uz * s * E.lungeDrag;
      if (L.hit === 'wall') { show()?.react?.(z, 'crash', need, { x: L.ux, z: L.uz }, L.at); if (count) { flight.crashed = (flight.crashed || 0) + 1; counts.crashed = (counts.crashed || 0) + 1; } }
      else show()?.react?.(z, 'down', need, { x: L.ux, z: L.uz });
    };
    if (planMode !== 'old') for (const z of g.Jt) {
      // 群れ越え（頭を踏んで越える）では、噛みに来た相手も踏まれなければ一緒に突っ込む（上の crowd でよろけは付いているので、動きだけ足す）。
      if (!z || (z === attacker && pick.kind !== 'crowd') || z.dead || solid(z) || !z.pos || heads.includes(z) || Math.abs(z.pos.y - c.pos.y) > 1.2) continue;
      if (Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) >= AUTO_DODGE.edge.lunge || lead && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < (redNext ? window.skyStrike.radius.red : window.skyStrike.radius.orange)) continue;   // 蹴りの届く追手は、蹴りが飛ばす
      z.atkT = 0; z.act = null; z.lastHitT = t; z.vel.x = z.vel.z = 0;
      dive(z, total, true, pick.kind === 'crowd');
      flight.lunged = (flight.lunged || 0) + 1; counts.lunged = (counts.lunged || 0) + 1;
    }
    // 空振り（前転・スライディング）：噛みに来た相手も、いた所へ飛びかかって転ぶ。
    if (lead) { /* 回し蹴りが動かす */ }
    else if (solid(attacker)) { if (!phases.some(ph => ph.kick || ph.press || ph.stomp)) show()?.react?.(attacker, 'whiff', .7, { x: c.pos.x - attacker.pos.x, z: c.pos.z - attacker.pos.z }); }   // 大物：触れない技（前転・スライディング・壁キック）では、空を噛んでつんのめるだけ
    else if (pick.kind === 'roll' || pick.kind === 'slide' || pick.kind === 'sideRoll') { if (planMode !== 'old') dive(attacker, total, false, true); else show()?.react?.(attacker, 'whiff', .8, { x: c.pos.x - attacker.pos.x, z: c.pos.z - attacker.pos.z }); }
    if (move.slide) {
      c.vel.set(move.vx, 0, move.vz);
      g.startSlide?.();
      c.vel.set(move.vx, 0, move.vz);
      flight.phase = 0;
    } else {
      if (c.state === 'slide') c.state = 'normal';
      c.coyote = 0; c.jumpBuf = 0; if (!flight.ground) { c.onGround = false; c.airT = 0; }
      enterPhase(g, 0);
    }
    if (lead) { flight.phases[1].play = { kind: after.kind, duration: move.firstLeg, face: after.face, hit: after.kind === 'kick' && after.at > 0 ? { at: after.at, lift: AUTO_DODGE.air.lift, target: after.spring } : null, to: { x: move.x, y: move.y, z: move.z } }; flight.legStart = now + lead; flight.legLength = move.firstLeg; }
    else if (!move.slide) {
      // 体を技の向きへ（カメラ・進む向きは動かさない）：壁キックは壁、蹴りは相手、ほかは動く向き。
      // 動きを減らす設定では回転なしの横っ跳び（O12）。足がかりの連続は、頭を蹴るたびに次の動き（enterPhase の move）。
      const face = pick.kind === 'wall' ? pick.wall : pick.kind === 'kick' ? { x: attacker.pos.x - c.pos.x, z: attacker.pos.z - c.pos.z } : pick.kind === 'sideRoll' ? pick.face : pick.dir;
      const delay = pick.kind === 'wall' ? (move.delay || 0) : 0;
      const first = (move.firstLeg ?? total) - delay;
      // 床から赤の蹴り（跳び上がってから蹴る）：蹴り上げの見せ方（zombie-vault.js。当たる時刻と相手を渡す。大物も同じ＝のけぞるだけ）。
      const kph = pick.kind === 'kick' && phases[0]?.hold ? phases.findIndex(ph => ph.kick) : -1;
      window.skyZombieVault?.playMove?.(reduced ? 'hop' : pick.kind, first, facingOf(c, face), delay, kph > 0 ? { hit: { at: phases[kph].at, lift: AUTO_DODGE.air.lift, target: attacker } } : pick.kind === 'sideRoll' ? { side: pick.side } : null);
      flight.legStart = now + delay; flight.legLength = first;
    }
    window.skyFlow?.addLink?.('justVault');
    whoosh(g, pick.kind === 'crowd');
    counts.dodges++; counts.byKind[pick.kind]++; if (manual) counts.manual = (counts.manual || 0) + 1;
    if (heads.length) { counts.chains++; counts.heads += heads.length; }
    document.body.dataset.skyAutoDodge = JSON.stringify({ kind: pick.kind, dodges: counts.dodges, blocked: counts.blocked, cooling: counts.cooling,
      wished: !!w, heads: heads.length, total: +total.toFixed(2), air: !!air, red: redNext, onto: flight.up, up: air ? +(move.y - player.y).toFixed(2) : 0, from: [+player.x.toFixed(2), +player.z.toFixed(2)], to: [+move.x.toFixed(2), +move.z.toFixed(2)] });
    // 演出（dodge-show.js）：カメラを引いて上げ、相手も入れる。
    // 合わせて押した：見せ場なら大きいスロー（噛む前の先読みの代わり）。空中キックはいつも（本人「それもマトリックスで」）。
    // 回し蹴りの間は、strike.js のスローとカメラだけ（かわしの物は重ねない）。
    if (!lead) {
    if (manual) show()?.prime?.(attacker, redNext || (air && !(window.skyParry?.red > 0)) || (!demo && counts.dodges === 1));
    show()?.start?.({ kind: pick.kind, attacker, total, heads, from: player, to: { x: move.x, y: move.y, z: move.z }, face: flight.face, quiet: flight.weak });
    }
    firstNotice(manual);
    paintGauge(true);
    return true;
  }

  // 各ページのプレイヤーの更新が、その回の入力を持って呼ぶ（bite-shove.js の lockInput の直後）。
  // ・いつも：倒している向きを世界の向きにして覚える（O4。かわしが出たときの「行きたい向き」）。
  // ・かわしの間：入力を落とし、横の速さを決めた値に保つ（O2）。かんたん操作では進む向きも始めの値に保つ（O3）。
  function lockInput(controls) {
    const g = sky(), c = g?.c;
    if (!c) return;
    window.skyBigLeap?.step();
    // ランの時計（z.t）が戻った＝新しいラン：記録の回数を 0 に戻す（12/11。ゲームの時計 ce はページを開いている間ずっと進むので、
    // ready() の「ce が巻き戻った」は起きず、リトライしても前のランの redWhy・redLog が足されたまま記録に乗っていた）。
    { const rt = g.z?.t ?? 0; if (rt < lastRunT - .5) counts = fresh(); lastRunT = rt; }
    window.skyParry?.tick?.();
    const fwd = controls.fwdIn || 0, str = controls.strIn || 0;
    if (!flight && Math.hypot(fwd, str) > .2 && (c.state === 'normal' || c.state === 'slide')) {
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), x = -sn * fwd + cs * str, z = -cs * fwd - sn * str, d = Math.hypot(x, z) || 1;
      wish = { x: x / d, z: z / d }; wishAt = ce();
    }
    if (!flight) return;
    const okState = c.state === 'normal' || (flight.slide && c.state === 'slide'), spinning = !!flight.phases?.[Math.max(0, flight.phase)]?.spin;
    if (ce() > flight.until || !okState || (flight.air && c.onGround) || g.modeRef?.() !== 'play') {
      flight = null; holdUntil = ce() + AUTO_DODGE.viewHold; return;
    }
    if (!c.onGround && !(spinning && flight.ground)) flight.air = true;
    controls.fwdIn = controls.strIn = controls.tmag = 0;
    if ('steer' in controls) controls.steer = 0;
    controls.reversing = controls.reversePending = false;
    c.jumpBuf = 0; c.slideBuf = 0; c.crouchPressed = false; c.hookPressed = false; c.hookPick = null; c.zipWish = 0;
    c.catchCD = Math.max(c.catchCD || 0, .2); // 技の途中で縁をつかまない（壁を登る間に屋根の縁へ取られない）
    if (!flight.slide) {
      const elapsed = ce() - flight.start;
      let next = flight.phase;
      while (next + 1 < flight.phases.length && flight.phases[next + 1].at <= elapsed + 1e-6) next++;
      if (next !== flight.phase) enterPhase(g, next);
      // 12/08（設計書 23 章）：頭へ跳ぶ段は、足が頭に着いた瞬間（段の 8 割）から踏まれた相手が沈み始める（前は次の段の始めまで立ったままで、
      // 人が柱の上に立っているように見えた）。見た目だけ：よろけ・時間は次の段の始め（stomp）のまま。足が頭の高さを追う（contact が drop を読む）。
      const cur = flight.phases[Math.max(0, flight.phase)];
      if (planMode !== 'old' && cur?.onto && !cur.sunk && !cur.onto.dead && elapsed >= cur.at + cur.T * AUTO_DODGE.chain.touch - 1e-6) {
        cur.sunk = true;
        const kickedDog = !!(cur.onto.skyPounce && (cur.onto.skyPounce.carry || cur.onto.skyPounce.hold));
        if (kickedDog) window.skyDogPounce?.kick?.(cur.onto, AUTO_DODGE.air.dogSlam);   // 宙の犬：蹴られて床へ叩き落とされ、後ろへ飛ぶ
        const rest = Math.max(0, flight.total - elapsed);
        // 12/16：蹴られた宙の犬は、当たった瞬間に蹴られた向き（人と反対）へ倒れる（前は床に立ったまま 0.5 s 待ってから伏せた）
        if (kickedDog && !solid(cur.onto)) show()?.react?.(cur.onto, 'down', Math.max(.9, rest + stunAfter()), { x: cur.onto.pos.x - c.pos.x, z: cur.onto.pos.z - c.pos.z });
        else if (solid(cur.onto)) show()?.react?.(cur.onto, 'sink', .75, { x: cur.vx, z: cur.vz });   // 大物は沈むだけ（倒れない）
        else show()?.react?.(cur.onto, 'sinkDown', Math.max(.9, rest + stunAfter()), { x: cur.vx, z: cur.vz }, 0, { pre: true });
      }
    }
    const ph = flight.phases[Math.max(0, flight.phase)];
    c.vel.x = ph.vx; c.vel.z = ph.vz;
    if (ph.hold) c.vel.y = ph.vy;
    if (flight.follow) c.yaw = flight.yaw;
  }

  // 技の段へ入る：速さを決め直し、蹴りなら相手を飛ばす。頭を蹴る段（stomp）なら、踏まれた相手が沈み、次の動きへ。
  function enterPhase(g, index) {
    const c = g.c, ph = flight.phases[index];
    flight.phase = index;
    let vy = ph.vy;
    if (ph.landY !== undefined) vy = (ph.landY - c.pos.y + AUTO_DODGE.gravity * ph.T * ph.T / 2) / ph.T;
    c.vel.set(ph.vx, vy, ph.vz);
    if (!(ph.spin && flight.ground)) c.onGround = false;
    if (ph.hit) ph.hit();
    if (ph.play) {   // 回し蹴りの後の跳び：踏み台を蹴った反動・肩・頭で行き先へ。カメラはかわしの見せ方（後ろの壁に詰まったら上から）、スローは無し
      window.skyZombieVault?.playMove?.(reduced ? 'hop' : ph.play.kind, ph.play.duration, facingOf(c, ph.play.face), 0, ph.play.hit ? { hit: ph.play.hit } : null);
      show()?.start?.({ kind: 'kick', attacker: flight.attacker, total: ph.play.duration, heads: [], from: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, to: ph.play.to, quiet: true });
    }
    const t = g.z?.t ?? ce(), rest = Math.max(0, flight.total - (ce() - flight.start));
    flight.nextHead = ph.onto || null;
    if (ph.kick) {
      const K = AUTO_DODGE.kinds.kick, a = flight.spring || flight.attacker;
      if (flight.lead && a && !a.dead && !solid(a) && window.skyStrike?.spring?.(a, 'kick')) { g.Mn?.(.08, 900, .9, .45, 'lowpass'); show()?.impact?.('kick'); }   // 回し蹴りの締め：踏み台の相手を蹴って飛ばす
      else if (a && !a.dead && solid(a)) {
        // 大物は蹴っても飛ばない・倒れない：のけぞるだけ（よろけは launch の big.stun のまま）。蹴った手応え（音・画面）は同じ。
        show()?.react?.(a, 'reel', Math.max(.4, a.stun || 0), { x: a.pos.x - c.pos.x, z: a.pos.z - c.pos.z });
        g.Mn?.(.08, 900, .9, .45, 'lowpass');
        show()?.impact?.('kick');
      } else if (a && !a.dead) {
        const dx = a.pos.x - c.pos.x, dz = a.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
        a.vel.x = dx / d * K.push; a.vel.z = dz / d * K.push; a.vel.y = Math.max(a.vel.y, 2);
        a.stun = Math.max(a.stun || 0, K.stun, rest + stunAfter()); a.atkT = 0; a.act = null; a.lastHitT = t;
        show()?.react?.(a, kickUpOn && flight.phases[0]?.hold ? 'kickUp' : 'down', a.stun, { x: dx, z: dz });   // 床から赤の蹴り：蹴り上げられて浮き、背中から落ちる（12/11。見た目だけ）
        // 巻き込む（12/06 夜 4）：飛ばされた相手の先 4.2 m・幅 ±1 m にいる追手も倒れる（よろけは相手と同じ、近いほど強く押される）。
        if (planMode !== 'old') for (const z of bowled(a, c.pos, g.Jt)) {
          const along = (z.pos.x - a.pos.x) * dx / d + (z.pos.z - a.pos.z) * dz / d, k = 1 - .5 * Math.max(0, along) / K.bowl;
          z.vel.x = dx / d * K.bowlPush * k; z.vel.z = dz / d * K.bowlPush * k;
          z.stun = Math.max(z.stun || 0, rest + stunAfter()); z.atkT = 0; z.act = null; z.lastHitT = t;
          show()?.react?.(z, along < 1.8 ? 'down' : 'reel', z.stun, { x: dx, z: dz });
          flight.bowled = (flight.bowled || 0) + 1; counts.bowled = (counts.bowled || 0) + 1;
        }
        // 前（?dodgePlan=old）：飛ばされた相手の後ろ 1 m の追手もよろける。
        else for (const z of g.Jt) {
          if (!z || z === a || z.dead || solid(z) || !z.pos) continue;
          const bx = z.pos.x - a.pos.x, bz = z.pos.z - a.pos.z;
          if (Math.hypot(bx, bz) < K.behind + .6 && (bx * dx + bz * dz) > 0 && Math.abs(z.pos.y - a.pos.y) < 1.2) {
            z.stun = Math.max(z.stun || 0, K.behindStun); z.atkT = 0; z.act = null; z.lastHitT = t;
            show()?.react?.(z, 'reel', .7, { x: bx, z: bz });
          }
        }
        g.Mn?.(.08, 900, .9, .45, 'lowpass');
        show()?.impact?.('kick');
      }
    }
    // 倒立越え：手を肩に着いた瞬間、相手は押されて沈み、前へつんのめる。
    // 12/07：新しい選び方では、そのまま倒れて、よろけが切れる前に起きる（立ったまま固まらない）。
    if (flight.lead && (ph.press || ph.stomp)) window.skyStrike?.spring?.(ph.press || ph.stomp, 'step');
    if (ph.press && !ph.press.dead) { if (planMode !== 'old' && !solid(ph.press)) show()?.react?.(ph.press, 'pressDown', Math.max(.9, ph.press.stun || 0), { x: ph.vx, z: ph.vz }); else show()?.react?.(ph.press, 'press', .7, { x: ph.vx, z: ph.vz }); show()?.impact?.('press'); }
    // 壁キック：蹴り離した瞬間、相手は（もう人のいない）壁へ突っ込んでよろける。
    if (ph.slam && flight.wall) {
      const a = flight.attacker;
      if (a && !a.dead && !solid(a)) {   // 大物は壁へ突っ込まない（launch の空振りの絵のまま）
        a.vel.x = flight.wall.x * 2.5; a.vel.z = flight.wall.z * 2.5; a.lastHitT = t;
        if (planMode !== 'old') show()?.react?.(a, 'crash', Math.max(1, a.stun || 0), { x: flight.wall.x, z: flight.wall.z });   // 12/07：壁にぶつかって尻もち → 起きる
        else show()?.react?.(a, 'slam', Math.min(1.4, a.stun || 1), { x: flight.wall.x, z: flight.wall.z });
        // つまずく（12/06 夜 4）：壁へ突っ込んだ相手の 1.6 m 以内の追手も、ぶつかってよろける。
        if (planMode !== 'old') for (const z of g.Jt) {
          if (!z || z === a || z.dead || solid(z) || !z.pos || flight.heads.includes(z)) continue;
          if (Math.abs(z.pos.y - a.pos.y) < 1.2 && Math.hypot(z.pos.x - a.pos.x, z.pos.z - a.pos.z) < AUTO_DODGE.edge.trip) {
            z.stun = Math.max(z.stun || 0, rest + AUTO_DODGE.edge.tripStun); z.atkT = 0; z.act = null; z.lastHitT = t; z.vel.x = z.vel.z = 0;
            show()?.react?.(z, 'reel', .8, { x: z.pos.x - a.pos.x, z: z.pos.z - a.pos.z }); counts.tripped = (counts.tripped || 0) + 1;
          }
        }
      }
      show()?.impact?.('wall');
    }
    // 頭を蹴る：踏まれた相手は沈み（よろけは残りの技の時間＋1 s）、体は次の動き。2 回目から「×2」「×3」と音の高さ。
    if (ph.stomp) {
      const z = ph.stomp;
      flight.lastHead = z; flight.steps++;
      if (!z.dead && solid(z)) { z.atkT = 0; z.act = null; z.vel.x = z.vel.z = 0; }   // 大物：沈むだけ（絵は頭に足が着いた時の sink。よろけは launch の big.stun）
      else if (!z.dead) { z.stun = Math.max(z.stun || 0, rest + stunAfter()); z.atkT = 0; z.act = null; z.lastHitT = t; z.vel.x = z.vel.z = 0;
        if (planMode !== 'old') show()?.react?.(z, 'sinkDown', Math.max(.9, z.stun || 0), { x: ph.vx, z: ph.vz });   // 12/07：踏まれて崩れ落ち → 起きる
        else show()?.react?.(z, 'sink', .75, { x: ph.vx, z: ph.vz }); }
      show()?.impact?.('stomp', flight.steps);
      window.skyFlow?.addLink?.('justVault');
      if (ph.move) {
        window.skyZombieVault?.playMove?.(reduced ? 'hop' : ph.move.kind, ph.move.duration, facingOf(c, { x: ph.vx, z: ph.vz }), 0);
        flight.legStart = ce(); flight.legLength = ph.move.duration; flight.legKind = ph.move.kind;
      }
    }
  }

  // 手足の接触（human-view.js が毎コマ読む）。技の動き kind の進み p（0..1）で、どの手足をどこへ着けるか。
  //   over：両手を相手の肩へ（逆さになる前後）。wall：右足を壁の面へ（壁を登る 2 歩）。crowd・relay の終わり：右足を次の頭へ。
  //   stomp・relay の始め：右足をいま蹴った頭へ。weight 0..1。plane があれば、その面の向きだけ合わせる。
  function contact(kind, p, style = null) {
    if (!flight || flight.slide || p === undefined) return null;
    if (kind === 'over' && style === 'tuck') kind = 'overTuck';   // 12/08 型：手を着かずに抱え込みで越える（肩に手は着けない。次の頭へ足は着ける）
    const head = z => { if (!z || z.dead) return null; const h = headOf(z); h.y -= show()?.drop?.(z) || 0; return h; };
    if (kind === 'over' && flight.attacker && !flight.attacker.dead) {
      const a = flight.attacker, weight = smooth(.2, .34, p) * (1 - smooth(.52, .64, p));
      if (weight > 0) return { limb: 'hands', weight, anchor: { x: a.pos.x, y: a.pos.y + Math.min(1.5, headOf(a).y - a.pos.y) - (show()?.drop?.(a) || 0), z: a.pos.z } };
    }
    if (kind === 'wall' && flight.face) {
      const weight = 1 - smooth(.27, .36, p);
      if (weight > 0) return { limb: 'rightFoot', weight, plane: flight.face };
    }
    if ((kind === 'crowd' || kind === 'relay' || kind === 'kick' || kind === 'over' || kind === 'overTuck' || kind === 'wall') && flight.nextHead && p > .6) {
      const at = head(flight.nextHead), weight = smooth(.72, .92, p);
      return at && weight > 0 ? { limb: 'rightFoot', weight, anchor: at } : null;
    }
    if ((kind === 'stomp' || kind === 'relay') && flight.lastHead && p < .3) {
      const at = head(flight.lastHead), weight = 1 - smooth(.1, .24, p);
      return at && weight > 0 ? { limb: 'rightFoot', weight, anchor: at } : null;
    }
    return null;
  }

  // その人の最初の1回だけ、画面上部に「自動でかわした」（O8）。
  // 12/08：合わせて押したかわし・空中キック（既定。自動のかわしは無い）は「合図に合わせてかわした」。自動は ?parry=0・?dodgeAuto=1 だけ。
  function firstNotice(manual) {
    const key = manual ? SEEN_MANUAL_KEY : SEEN_KEY;
    let seen = false;
    try { seen = localStorage.getItem(key) === '1'; localStorage.setItem(key, '1'); } catch {}
    if (!seen) toast(tr(manual ? '合図に合わせてかわした' : '自動でかわした'), 1500);
  }
  function toast(text, ms) {
    if (!note) {
      note = document.createElement('div');
      note.id = 'autoDodgeNote'; note.setAttribute('role', 'status');
      Object.assign(note.style, { position: 'absolute', left: '50%', top: 'calc(env(safe-area-inset-top,0px) + 27%)', transform: 'translateX(-50%)',
        zIndex: '40', pointerEvents: 'none', padding: '5px 14px', borderRadius: '6px', background: '#13262acc', color: '#dff7ee',
        borderBottom: '2px solid #7fe0c0', font: '700 15px/1.3 system-ui,sans-serif', letterSpacing: '.03em', whiteSpace: 'nowrap',
        transition: 'opacity .2s', opacity: '0' });
      (document.getElementById('app') || document.body).appendChild(note);
    }
    note.textContent = text; note.style.opacity = '1';
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.style.opacity = '0'; }, ms);
  }

  // かわしの溜まり具合（O9）。押すボタンに見せない：スキル欄の左に細い横長のゲージと小さい文字。数字キーなし。
  // 上に置くと、同じ所に出るゲームの通知（「技で閃光弾+1」など、各ページの rn）と重なったので左へ（12/06）。
  // 押されたら「自動で出ます」（判定「合わせて押す」＝既定では「合図に合わせてジャンプ」）を 1 秒（無反応にしない）。
  function ensureGauge() {
    if (gauge) return gauge;
    const dock = document.getElementById('skillDock');
    if (!dock) return null;
    const style = document.createElement('style');
    style.textContent = `#autoDodgeGauge{position:absolute;right:calc(100% + 10px);top:calc(var(--skill-size,60px) / 2);transform:translateY(-50%);pointer-events:auto;
display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 8px;border-radius:8px;background:#13262ab8;cursor:default;user-select:none;-webkit-user-select:none;touch-action:none}
#autoDodgeGauge .adg-label{font:700 10px/1 system-ui,sans-serif;letter-spacing:.06em;color:#cfeee3;text-shadow:0 1px 2px #000a;white-space:nowrap}
#autoDodgeGauge .adg-bar{width:56px;height:5px;border-radius:3px;background:#ffffff2e;box-shadow:0 0 0 1px #0008;overflow:hidden}
#autoDodgeGauge .adg-fill{display:block;height:100%;width:calc(var(--adg,1)*100%);background:#8fa39d;border-radius:3px}
#autoDodgeGauge.adg-ready .adg-fill{background:#7fe0c0;box-shadow:0 0 6px #7fe0c0}
#autoDodgeGauge:not(.adg-ready) .adg-label{color:#9fb3ad}`;
    document.head.appendChild(style);
    gauge = document.createElement('div');
    gauge.id = 'autoDodgeGauge'; gauge.className = 'adg-ready';
    gauge.setAttribute('role', 'img');
    gauge.innerHTML = `<span class="adg-label"></span><span class="adg-bar"><i class="adg-fill"></i></span>`;
    gauge.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); toast(tr(manualGauge() ? '合図に合わせてジャンプ' : '自動で出ます'), 1000); });
    dock.appendChild(gauge);
    return gauge;
  }
  // 12/08：判定「合わせて押す」のときは手動のゲージ 1 本（合わせたかわし・空中キックの後の待ちと、空振りの待ち。parry.js の gauge）。
  const manualGauge = () => !!window.skyParry?.on && !autoKeep;
  function paintGauge(force) {
    const el = ensureGauge(); if (!el) return;
    const mine = manualGauge();
    if (el._manual !== mine) {
      el._manual = mine;
      const label = tr(mine ? 'かわし' : '自動かわし');
      el.querySelector('.adg-label').textContent = label; el.setAttribute('aria-label', label);
      force = true;
    }
    const k = mine ? (window.skyParry.gauge ?? 1) : Math.max(0, Math.min(1, (ce() - lastUse) / cd()));
    const q = Math.round(k * 40) / 40;
    if (!force && q === gaugeFill) return;
    gaugeFill = q;
    el.style.setProperty('--adg', String(q));
    el.classList.toggle('adg-ready', q >= 1);
  }
  function loop() {
    if (enabled && sky()?.modeRef?.() === 'play') { ready(); paintGauge(false); }
    requestAnimationFrame(loop);
  }
  if (enabled) window.addEventListener('load', () => requestAnimationFrame(loop));
  // 見せ方（カメラ・相手の反応・手応え）と、噛まれにいく入口（?dodgeDemo=1）。
  if (enabled) import('./dodge-show.js?v=20261226-big-leap2').catch(e => console.warn('dodge-show', e));
  if (demo) import('./dodge-demo.js?v=20261230-demosky').catch(e => console.warn('dodge-demo', e));

  // プレイ記録へ（O10）：diagnostics.perf.autoDodge（gpu-caps.js と同じ道。記録を送る人だけ・?perf=0 で止まる）。
  let attachTries = 0;
  const attachTimer = setInterval(() => {
    const perf = window.skyPerfTrace;
    if (perf && !perf.autoDodgeAttached && typeof perf.snapshot === 'function') {
      const original = perf.snapshot.bind(perf);
      perf.snapshot = () => { const v = original(); const dp = window.skyDogPounce?.stats; return v && typeof v === 'object' ? { ...v, autoDodge: { ...counts, byKind: { ...counts.byKind }, cooldown: cd() }, ...(dp ? { dogPounce: { pounces: dp.pounces, short: dp.short, landed: dp.landed, cut: dp.cut, fell: dp.fell, refused: { ...dp.refused } } } : null) } : v; };   // 12/15 犬の飛びつきの回数（dog-pounce.js）
      perf.autoDodgeAttached = true;
    }
    if (perf?.autoDodgeAttached || ++attachTries > 120) clearInterval(attachTimer);
  }, 500);

  window.skyAutoDodge = { enabled, tryDodge, airKick, airTarget, lockInput, get autoKeep() { return autoKeep; }, get counts() { return counts; }, get lastPlan() { return lastPlan; }, get lastChoice() { return lastChoice; }, get lastRed() { return lastRed; }, redText, devNote, get devNotes() { return redWhyShow; },
    get planMode() { return planMode; }, set planMode(v) { planMode = v === 'old' ? 'old' : 'edge'; }, get guarding() { return ce() < guardUntil; }, ready, config: AUTO_DODGE,
    get flying() { return !!flight; },
    contact, demo, preview,
    // dodge-show.js が読む：いまの技（種類・始まり・長さ・相手・踏む頭・着地点）。
    get flight() { return flight && { kind: flight.kind, start: flight.start, total: flight.total, attacker: flight.attacker, heads: flight.heads, steps: flight.steps, wall: flight.wall, airKick: !!flight.airKick, red: !!flight.red, up: !!flight.up, landY: flight.landY, big: !!flight.big }; },
    // parry.js が読む：今の技が赤か・乗れる物の上へ着地するか。
    get flightInfo() { return flight && { red: !!flight.red, up: !!flight.up, kind: flight.kind }; },
    // follow-camera.js が読む：かわしの間〜着地後 0.3 s はカメラの向きを回さない（O3）。
    get holdView() { return !!flight || ce() < holdUntil; },
    get cooldown() { return cd(); },
    remaining: () => Math.max(0, cd() - (ce() - lastUse)),
reset() { lastUse = -Infinity; flight = null; holdUntil = -Infinity; wishAt = -Infinity; },
    _wish: () => wish, get wishNow() { return ce() - wishAt < .1 ? wish : null; } };   // wishNow：今倒している向き（世界の向き、長さ 1。放していれば null。flow-vault.js が読む）
}
