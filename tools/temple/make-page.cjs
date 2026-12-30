// canyon.html を元に temple.html（白箱のお寺マップ）を作る。実行: node tools/temple/make-page.cjs
// 渓谷のページと違うのは、地形のファイル・開始位置・マップの名前と保存キーだけ。
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
let s = fs.readFileSync(path.join(root, 'canyon.html'), 'utf8');
const N_CHANNEL = s.split('channel:"production"').length - 1;
const swap = (from, to, count = 1) => {
  const parts = s.split(from);
  if (parts.length - 1 !== count) throw new Error(`「${from.slice(0, 60)}」が ${parts.length - 1} 個（${count} 個のはず）`);
  s = parts.join(to);
};
// 12/06：渓谷のページだけの物は持ち込まない。渓谷は引退して、canyon.html は入門・練習場・古い記録の再生だけを置くページになった
//   （それ以外は旧市街へ転送する先頭の script）。入門の夜明け用の dawn.js の読み込みも、寺は上で自分の分を読むので外す。
s = s.replace(/<script>\/\* 12\/06: the canyon map is retired\.[\s\S]*?<\/script>/, () => { const n = s.match(/the canyon map is retired/g)?.length; if (n !== 1) throw new Error('渓谷の転送の script が ' + n + ' 個'); return ''; });
s = s.replace(/<!-- 12\/06: the guided course ends in a dawn[^\n]*-->\n<script src="\.\/dawn\.js\?v=[^"]+"><\/script><link rel="stylesheet" href="\.\/dawn\.css\?v=[^"]+">\n/, '');
if (s.includes('the canyon map is retired') || s.includes('the guided course ends in a dawn')) throw new Error('渓谷だけの行が残った');
swap('<script src="./canyon-world.js?v=20261103-open-barrels-v2"></script>',
  '<script src="./temple-world.js?v=' + require('node:crypto').createHash('sha1').update(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../temple-world.js'))).digest('hex').slice(0, 10) + '"></script>\n<script>window.SKY_CANYON_MAP=window.SKY_TEMPLE_MAP</script>');
swap('var fd={x:0,y:0,z:-18,yaw:Math.PI};window.buildSkyCanyon({ne,Mh,ld,us,jn,Ja,hd});',
  'var fd={...window.SKY_TEMPLE.start};window.buildSkyTemple({ne,Mh,ld,us,jn,Ja,hd});');
swap('window.finishSkyCanyon(window.__skyInternals)', 'window.finishSkyTemple(window.__skyInternals)');
// 環境音と質感（temple-dress.js、このページだけ）。12/04：作り直すとこの行が消えていた（ページに手で足してあった）。
const hashOf = f => require('node:crypto').createHash('sha1').update(fs.readFileSync(path.join(root, f))).digest('hex').slice(0, 10);
swap('<script type="module">window.finishSkyTemple(window.__skyInternals)</script>\n', '<script type="module">window.finishSkyTemple(window.__skyInternals)</script>\n<script type="module" src="./temple-dress.js?v=' + hashOf('temple-dress.js') + '"></script>\n');
// 12/18：寺はフックが 45 m まで届く（temple-world.js の skyHookRange）。逃げ道の見積もり（フックの辺）も同じ距離で数える。設定の U.hookRange は順位の固定値のまま。
swap('if(a<2.5||a>U.hookRange||e.id===t)continue;', 'if(a<2.5||a>(window.skyHookRange||U.hookRange)||e.id===t)continue;');
// 12/08：12/06 に temple.html へ手で足してあった「人だけつかめない縁と 3.25 m の上限」（temple-world.js の NO_GRAB・MAX_UP）を、作り直しで消えないようにここへ移した。
swap('function Qa(n,t,e){if(t==="catch"&&!c.edgeJump)return;', 'function Qa(n,t,e){if(t==="catch"&&!c.edgeJump)return;if(c.state!=="ladder"&&c.state!=="hook"&&window.skyNoGrab){const lg=c.lastGround,mt=c._mT&&lg&&c._mT.x===lg.x&&c._mT.y===lg.y&&c._mT.z===lg.z?c._mT.top:-1e9;if(window.skyNoGrab(n.x,n.y,n.z,c.pos.y,Math.max(lg?lg.y:-1e9,mt)))return;if(lg)c._mT={x:lg.x,y:lg.y,z:lg.z,top:n.y}}/* 12/06：人だけつかめない縁と 3.25 m の上限（temple-world.js の NO_GRAB・MAX_UP）。乗り越えも対象（空中の乗り越えで 3.4 m 上がれた）。着地せずに続けてつかむときは、前につかんだ縁の高さを床として数える（1.15 m の段をよじ登る途中で 4.6 m をつかめた） */');
// v19e：追手の「詰まった辺」の記録に、今の経路の網に無い辺の番号が残ると、次の経路計算で止まった（loop-chase で 1 回。lt.E[番号] が無い）。
//   無い辺は飛ばして記録から消す。お寺のページだけ（旧市街・渓谷も同じ書き方なので、そちらは別に判断する）。
swap('for(const edgeId of flankJamEdges)lt.E[edgeId].jamT>ce?', 'for(const edgeId of flankJamEdges)lt.E[edgeId]?.jamT>ce?');
// 振り子のロープ（rope-swing.js・rope-stations.js。旧市街と同じ部品）。置き場所は temple-world.js が window.SKY_ROPE_STATION_LIST に出す。
// 渓谷のページには毎フレームの入口が無いので、鉄棒（skySwing）の前に足す（旧市街のページと同じ順）。
swap('<script>window.SKY_CANYON_MAP=window.SKY_TEMPLE_MAP</script>', '<script>window.SKY_CANYON_MAP=window.SKY_TEMPLE_MAP</script>\n<script src="./rope-swing.js?v=20261211-dodge-v1"></script>\n<script src="./rope-stations.js?v=20261211-dodge-v1"></script>');
// 朝焼けの光と雲海（旧市街の mood.js・far-scenery.js）。エンジンの太陽の向きと外の明るさを、旧市街のページと同じく window から変えられるようにする。
swap('kc=new P(-.45,1,.35).normalize();', 'kc=window.skySunDir=new P(-.45,1,.35).normalize();');
swap('od.intensity=Mt(2,5,ba)', 'od.intensity=Mt(window.skyAmbient??2,5,ba)');
swap('<script src="./rope-swing.js?v=20261211-dodge-v1"></script>', '<script type="module" src="./mood.js?v=20261223-extra-v1"></script>\n<script src="./dawn-clock.js?v=20261225-hud-paint-v1"></script>\n<script type="module" src="./far-scenery.js?v=20261225-climb-v2"></script>\n<script src="./rope-swing.js?v=' + hashOf('rope-swing.js') + '"></script>');
// 夜明けまでの 2 分（dawn.js）：旧市街と同じく、得点の決まり（survival-score.js）のあとに読む。
swap('<script src="./survival-score.js?v=20261225-bare-bonus"></script>', '<script src="./survival-score.js?v=20261225-bare-bonus"></script>\n<script src="./dawn.js?v=20261225-smooth-v5"></script>');
swap('<script>window.SKY_CANYON_MAP=window.SKY_TEMPLE_MAP</script>', '<script>window.SKY_CANYON_MAP=window.SKY_TEMPLE_MAP</script>\n<script src="./temple-pond-skim.js?v=' + hashOf('temple-pond-skim.js') + '"></script>');
// Keep the starting DASH ring behind the trial, and the chase camera inside the gap between posts.
swap('window.skyDash?.placePickups(c.pos,c.yaw);', 'window.skyDash?.placePickups(c.pos,window.skyPondSkim?.start?c.yaw+Math.PI:c.yaw);');
swap('u=(followView?.pitch??c.pitch)+h', 'u=(followView?.pitch??c.pitch)-(window.skyPondSkim?.lookDown||0)+h');
swap('window.skyDash?.frame(n);', 'window.skyDash?.frame(n);window.skyPondSkim?.camera(window.skyDash?.camera);');
swap('window.skySlopeSlide?.frame();', 'window.skySlopeSlide?.frame();window.skyPondSkim?.frame();');
swap('if(window.skySwing?.step(n,{fwdIn:t,strIn:e}))return;', 'if(window.skyPondSkim?.step(n,Math.hypot(t,e)))return;if(window.skyKodoVent?.step(n))return;if(window.skyRopeSwing?.step?.(n,{fwdIn:t,strIn:e}))return;if(window.skySwing?.step(n,{fwdIn:t,strIn:e}))return;');
// 12/04：クリアの場面（clear-scene.js。旧市街と同じ部品）。成功したランだけ結果画面を約7秒待たせ、追手が崩れ、ヘリが来て走者を吊り上げる。
//   旧市街のページと同じ 2 か所の入口：ランの終わりの待ち時間（hold）と、描く直前（frame）。dawn.js が朝日の瞬間に start() を呼ぶ。
// dawn.css（夜明けの時計の朝日・一言・画面の縁・成功の印・場面の間 HUD を消す）も読む。12/04 まで寺のページに無く、時計の一言が飾りなしで出ていた。
swap('<script src="./dawn.js?v=20261225-smooth-v5"></script>', '<script src="./dawn.js?v=20261225-smooth-v5"></script>\n<link rel="stylesheet" href="./dawn.css?v=20261227-home">\n<script src="./clear-scene.js?v=20261229-trap-v7"></script>');
swap('z.overT+=n;for(let h of Jt)h.anim(n);z.overT>1.4&&Ev();return}', 'z.overT+=n;for(let h of Jt)h.anim(n);z.overT>(window.skyClearScene?.hold?.()??1.4)&&Ev();return}');
swap('window.skyDecoy?.frame(),jv(n)', 'window.skyDecoy?.frame(),window.skyClearScene?.frame?.(n),jv(n)');
// 12/04：開幕の輸送機とパラグライダー（旧市街と同じ paraglider-opening.js。寺の設定は temple-world.js の SKY_PARAGLIDER）
swap('<script src="./opening-wave.js?v=20261102-opening-wave-v2"></script>', '<script src="./opening-wave.js?v=20261102-opening-wave-v2"></script>\n<script src="./paraglider-opening.js?v=20261229-ease7"></script>');
swap('function br(){wh();', 'function br(){const paragliderFrom=ie;wh();');
swap('z.mission=null;window.skyChallenge.begin();ol(),', 'z.mission=null;const startAt=window.skyParaglider?.anchor?.()||null;window.skyChallenge.begin();ol(startAt),window.skyParaglider?.begin?.(paragliderFrom!=="menu"),');
swap('function xo(n){', 'function xo(n){window.skyKodoVent?.reset();window.skyPondSkim?.reset();');
// The vent's tucked body is lower than a regular slide. Keep the camera inside the passage.
swap('c.eye=Mt(c.eye,c.h===Je?', 'c.eye=window.skyKodoVent?.eyeHeight??Mt(c.eye,c.h===Je?');
swap('function ol(){', 'function ol(startAt){');
swap('gd(e),t-=e}}wv(n)', 'window.skyParaglider?.beforePlayerStep?.(e)||(gd(e),window.skyParaglider?.afterPlayerStep?.(e)),t-=e}}wv(n)');
swap('z.overT>(window.skyClearScene?.hold?.()??1.4)&&Ev();return}z.t+=n;', 'z.overT>(window.skyClearScene?.hold?.()??1.4)&&Ev();return}if(window.skyParaglider?.holdWorld?.(n))return;z.t+=n;');
swap('function xp(n){', 'function xp(n){window.skyParaglider?.frame?.(n);');
// 開始位置を差し替えられるようにする（開始位置の候補の測定と、あとで入れる高台のランダム開始のため）。
swap('xo(fd),c.life=window.skyChallenge.maxLives(3)', 'xo(startAt||window.skyPondSkim?.start||window.skyTempleStart?.()||fd),c.life=window.skyChallenge.maxLives(3)');
// 壁走り：渓谷のページは練習コースだけ有効。このマップでは、印を付けた塀の面（temple-world.js）で有効にする。
swap('function $_(n,t){if(!window.skyPracticeMode)return null;', 'function $_(n,t){if(!window.skyPracticeMode&&!window.SKY_TEMPLE_MAP)return null;');
swap('rock_canyon_v1', 'temple_v1');
swap('rock-canyon-20261028-timed-swing', 'temple-20261201-whitebox');
swap('gunrun-sky-proto-best-rock-canyon-v1', 'gunrun-sky-proto-best-temple-v1');
swap('gunrun-sky-proto-chase-best-rock-canyon-v1', 'gunrun-sky-proto-chase-best-temple-v1', 2);
swap('gunrun-sky-proto-missions-rock-canyon-v1', 'gunrun-sky-proto-missions-temple-v1');
swap('<title>岩壁渓谷 | 空中回廊</title>', '<title>暁鐘の寺（白箱） | 空中回廊</title>');
swap('<h1>岩壁渓谷<span>白箱</span></h1>', '<h1>暁鐘の寺<span>白箱</span></h1>');
// 番号は渓谷のページの今の物（決まった番号を書くと、番号を上げるたびにここで止まる）
for (const file of ['ranked-rules.js', 'challenge-difficulty.js']) swap(s.match(new RegExp(file.replace('.', '\\.') + '\\?v=[\\w-]+'))[0], `${file}?v=` + hashOf(file));
// プレイ記録：公開ページ（jirisuke0121.github.io）だけ production（寺専用の板 map=temple に入る。Worker は 12/04 に公開済み）。ローカル・テスト（`?channel=dev`）は dev で、順位に混ざらない。
swap('channel:"production"', 'channel:location.hostname==="jirisuke0121.github.io"&&!/[?&]pondSkim=[01]\\b/.test(location.search)&&!window.skyTempleVentVariant&&!/[?&]channel=dev\\b/.test(location.search)?"production":"dev"', N_CHANNEL);
// ── エンジンの小さな直し 2 つ（このページだけ。渓谷・旧市街のページは触らない）。?tv=noslopefix を付けても外れないので、比べるときは NOSLOPEFIX=1 で作り直す。
if (!process.env.NOSLOPEFIX) {
  // 1) 段差の上がり方：足もとに高さの違う段が 2 つ以上かかっていると、調べる順によって「上がれない」になっていた（切妻の妻側から低い所へ入ると止まる）。
  //    先に「歩いて上がれる高さ（0.42 m）までで一番高い面」へ上げてから、いつもの判定をする。
  const pre = "if(s>0){let q=-1e9;for(let o of a)Vc(o,n)&&o.maxY-n.pos.y<=s&&o.maxY>q&&(q=o.maxY);q>n.pos.y&&oe(n.pos.x,q+ei,n.pos.z,n.r,n.h)&&(n.pos.y=q+ei)}";
  swap('if(t!==0){n.pos.x+=t;for(let o of a){if(!Vc(o,n))continue;let l=o.maxY-n.pos.y;', 'if(t!==0){n.pos.x+=t;' + pre + 'for(let o of a){if(!Vc(o,n))continue;let l=o.maxY-n.pos.y;');
  swap('if(i!==0){n.pos.z+=i;for(let o of a){if(!Vc(o,n))continue;let l=o.maxY-n.pos.y;', 'if(i!==0){n.pos.z+=i;' + pre + 'for(let o of a){if(!Vc(o,n))continue;let l=o.maxY-n.pos.y;');
  // 2) 乗り越え：上がる先の面のすぐ隣（5 cm 以内）に 2 cm より高い段があると「上がる先が無い」と判定していた（段々の屋根では 5 回に 1 回止まる）。隣の段 20 cm までは許す。
  swap('if(h<-1e8||!oe(o,h+.02,l,.05,Je))continue;', 'if(h<-1e8||!oe(o,h+.2,l,.05,Je-.18))continue;');
  // 3) 乗り越えの下限：屋根の段（印 walkStair.roof）へ妻側（段の向きと直角）から入るときだけ 0.35 → 0.22 m。歩いて上がれる高さ（足もと全体で 0.42 m）と乗り越え（体の中心で 0.35 m）の間に、どちらも効かない帯があった。
  swap('l<m.maxZ&&m.maxY>r+i&&m.maxY<=r+s&&m.maxY>h&&!window.skyStairWalk?.canWalk(n,t,e,m)&&(h=m.maxY)', 'l<m.maxZ&&m.maxY>r+(m.walkStair&&m.walkStair.roof&&Math.abs(m.walkStair.axis==="x"?t:e)<.5?Math.min(i,.22):i)&&m.maxY<=r+s&&m.maxY>h&&!window.skyStairWalk?.canWalk(n,t,e,m)&&(h=m.maxY)');
}
// 12/08：取っ手（ledge-hang.js）と追手の伝い（zombie-hang.js）を寺にも。取っ手の場所は temple-routes.js（docs/TEMPLE_ROUTES_2026-12-08.md）。
//   エンジンの差し込み口（網の navHook・体の処理の先頭・追手の行き先・撃てない理由・下への跳びの弧）は canyon.html にある（取っ手が無ければ何もしない）。
swap('<script src="./rope-stations.js?v=20261211-dodge-v1"></script>', '<script src="./rope-stations.js?v=' + hashOf('rope-stations.js') + '"></script>\n<script src="./temple-cross.js?v=' + hashOf('temple-cross.js') + '"></script><script src="./temple-hall.js?v=' + hashOf('temple-hall.js') + '"></script><script src="./temple-taki.js?v=' + hashOf('temple-taki.js') + '"></script><script src="./temple-ascent.js?v=' + hashOf('temple-ascent.js') + '"></script><script src="./wall-kicks.js?v=' + hashOf('wall-kicks.js') + '"></script><script src="./prop-merge.js?v=' + hashOf('prop-merge.js') + '"></script><script src="./temple-front.js?v=' + hashOf('temple-front.js') + '"></script><script src="./wall-marks.js?v=' + hashOf('wall-marks.js') + '"></script>\n<script src="./flow-smooth.js?v=' + hashOf('flow-smooth.js') + '"></script><script src="./camera-room.js?v=' + hashOf('camera-room.js') + '"></script><script src="./fling-show.js?v=' + hashOf('fling-show.js') + '"></script>\n<script src="./roof-bowl.js?v=' + hashOf('roof-bowl.js') + '"></script><script src="./fling-foe.js?v=' + hashOf('fling-foe.js') + '"></script>\n<script src="./chase-pack.js?v=' + hashOf('chase-pack.js') + '"></script>\n<script src="./temple-routes.js?v=' + hashOf('temple-routes.js') + '"></script>\n<script src="./ledge-hang.js?v=' + hashOf('ledge-hang.js') + '"></script>\n<script src="./zombie-hang.js?v=' + hashOf('zombie-hang.js') + '"></script>');
// 12/09 塔の登り（12/11 から既定。?pagodaClimb=0 で前）：両手でぶら下がる間はナイフも振らない（取っ手に noKnife が付いているときだけ。ほかの取っ手には付いていない＝前と同じ）。
swap('ie!=="play"||["ledge","ladder","zip","hook"].includes(c.state))return;nn.cd=.45', 'ie!=="play"||["ledge","ladder","zip","hook"].includes(c.state)||window.skyRoofBowl?.riding||window.skyLedgeHang?.holdNow?.()?.noKnife)return;nn.cd=.45');
// 12/27 滑ってなぎ倒している間（skyRoofBowl.riding）も、自動のナイフは振らない：先にナイフが届いて相手がどき、なぎ倒しが 1 回も出なかった。
// 12/10 夜 塔の登り：高欄（type 'rail'。temple-world.js が塔の登りのときだけ置く）の上には着地しない・歩いて段のように上がらない。
//   上から落ちて来た体は、高欄の薄い向きに、体の中心がある側へ滑り落ちる。12 cm の架木の上に立てた（審査：床から跳んで 3936 回中 200 回）のを、
//   見えない 0.4 m の上乗せ（見えない壁）ではなく、ここで止める。高欄が無ければ（旗なし・ほかのマップ）何も変わらない。
swap('if(e!==0){n.pos.y+=e;for(let o of a)Vc(o,n)&&(e<0?(n.pos.y=o.maxY+ei,r.ground=!0):(n.pos.y=o.minY-n.h-ei,r.ceil=!0))}',
  'if(e!==0){n.pos.y+=e;for(let o of a)Vc(o,n)&&(e<0&&o.type==="rail"?(o.maxX-o.minX<o.maxZ-o.minZ?(n.pos.x=n.pos.x<(o.minX+o.maxX)/2?o.minX-n.r-ei:o.maxX+n.r+ei):(n.pos.z=n.pos.z<(o.minZ+o.maxZ)/2?o.minZ-n.r-ei:o.maxZ+n.r+ei)):e<0?(n.pos.y=o.maxY+ei,r.ground=!0):(n.pos.y=o.minY-n.h-ei,r.ceil=!0))}');
swap('let l=o.maxY-n.pos.y;if(s>0&&l>0&&l<=s&&oe(n.pos.x,o.maxY+ei,n.pos.z,n.r,n.h)){n.pos.y=o.maxY+ei;continue}', 'let l=o.maxY-n.pos.y;if(o.type!=="rail"&&s>0&&l>0&&l<=s&&oe(n.pos.x,o.maxY+ei,n.pos.z,n.r,n.h)){n.pos.y=o.maxY+ei;continue}', 2);
if (!process.env.NOSLOPEFIX) swap('for(let o of a)Vc(o,n)&&o.maxY-n.pos.y<=s&&o.maxY>q&&(q=o.maxY)', 'for(let o of a)Vc(o,n)&&o.type!=="rail"&&o.maxY-n.pos.y<=s&&o.maxY>q&&(q=o.maxY)', 2);
// 12/26 広い隙間を追手も跳ぶ辺（gap-far-pairs.js）：スイッチ（vault-switch.js）のすぐ後・経路の網を作る前。入門・練習場（canyon.html）には入れない
{ const tag = s.match(/<script src="\.\/vault-switch\.js\?v=[\w-]+"><\/script>/); if (!tag) throw new Error('vault-switch.js の読み込みが無い'); s = s.replace(tag[0], () => tag[0] + '<script src="./gap-far-pairs.js?v=' + hashOf('gap-far-pairs.js') + '"></script>'); }
fs.writeFileSync(path.join(root, 'temple.html'), s);
console.log('temple.html', s.length, 'bytes');
