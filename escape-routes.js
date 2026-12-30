// Escape route cues and safe, intentional ladder descent. Shared by both maps.
const game=window.__game,sky=window.__skyInternals,{c,U,Geom:T}=sky;
const oldTown=!!window.skyOldTownSwingCourse&&!window.skyPracticeMode;
const playing=()=>sky.modeRef()==='play'&&!sky.z.over;
// Buttons can't be clicked under pointer lock, so PC players get the move-based hint instead.
const touchUI=()=>!!window.skyFollowCamera?.touchDevice;
const dot=(dx,dz)=>-Math.sin(c.yaw)*dx-Math.cos(c.yaw)*dz;
const hint=document.createElement('div');hint.id='escapeRouteHint';hint.hidden=true;
const actions=document.createElement('div');actions.id='escapeRouteActions';actions.hidden=true;
document.getElementById('app').append(hint,actions);
const style=document.createElement('style');style.textContent=`
#escapeRouteHint{position:absolute;z-index:8;left:50%;top:112px;transform:translateX(-50%);max-width:calc(100% - 300px);padding:6px 10px;border:1px solid #7de6cd;border-radius:8px;background:#142b2ce8;color:#d9fff5;font:600 12px/1.6 var(--font);text-align:center;pointer-events:none}
#escapeRouteActions{position:absolute;z-index:25;left:50%;bottom:20px;transform:translateX(-50%);display:flex;gap:10px}
#escapeRouteActions button{min-height:54px;padding:8px 15px;border:2px solid #8fead2;border-radius:10px;background:#183c3ef2;color:#e3fff8;font:700 13px/1.4 var(--font);touch-action:manipulation}
#escapeRouteActions button.selected{border-color:#ffe0a0;background:#685329f2;color:#fff4d2}
#escapeRouteHint[hidden],#escapeRouteActions[hidden]{display:none!important}
@media(max-height:500px){#escapeRouteHint{top:83px;font-size:11px;max-width:calc(100% - 310px)}#escapeRouteActions{bottom:var(--touch-bottom,16px)}#escapeRouteActions button{min-height:48px;padding:6px 12px}}
/* 12/29 スマホ：前は画面下の中央で、道具のボタン（衝撃玉・分身・緊急退避）の上に重なっていた（はしごの上に居る間、分身は全部・緊急退避は端が隠れ、押すとはしごを降りる）。
   道具の並びのすぐ上・残弾の箱の左へ。2 つ以上（ジップの行き先）は縦に積む。検査 bench/route-buttons-browser.cjs */
html.touch #escapeRouteActions{left:min(calc(50% + 14px),calc(100% - var(--touch-right,16px) - 354px));transform:none;bottom:calc(var(--touch-bottom,16px) + 25px + clamp(48px,calc(var(--control-height,100dvh) * .145),58px));flex-direction:column;align-items:flex-start;gap:8px}
`;document.head.append(style);
// A door crossing wins over the ordinary auto-climb. Jump+forward selects the
// adjacent ladder deliberately, consuming that press on attachment.
for(const L of game.LADDERS){L.sharedDoor=(game.DOORS||[]).some(d=>Math.abs(d.b.minY-L.y0)<.2&&Math.hypot((d.b.minX+d.b.maxX)/2-L.x,(d.b.minZ+d.b.maxZ)/2-L.z)<1.3);}
const root=new T.Group();root.name='Escape route floor guides';sky.ue.add(root);
const paint={walk:[],jump:[],drop:[]};
function arrow(at,dir,kind='walk',size=.75){
 const floors=game.st(at[0],at[2]).filter(y=>Math.abs(y-at[1])<.85);if(floors.length){floors.sort((a,b)=>Math.abs(a-at[1])-Math.abs(b-at[1]));at=[at[0],floors[0],at[2]];}
 const len=Math.hypot(...dir),dx=dir[0]/len,dz=dir[1]/len,sx=-dz,sz=dx;
 const p=(x,z)=>[at[0]+sx*x*size+dx*z*size,at[1]+.035,at[2]+sz*x*size+dz*z*size];
 for(const v of [[-.32,-.10],[.32,-.10],[0,.48],[-.09,-.52],[.09,-.52],[.09,-.1],[-.09,-.52],[.09,-.1],[-.09,-.1]])paint[kind].push(...p(...v));
}
if(oldTown){
 // Advance notice before the point where a choice must be made.
 for(const x of [18.5,20])arrow([x,6.15+(20-x)*.32,3],[1,0],'jump');
 arrow([31,7,-.55],[1,0]);arrow([35.7,7,-1.6],[.45,-1],'jump');
 for(const x of [54,50,48])arrow([x,-1,3.6],[-1,0]);
 for(const x of [45,41,37])arrow([x,0,3.6],[-1,0]);
 arrow([52.4,3.6,2.5],[-1,0],'drop');arrow([49,-1,2.5],[0,1]);
 for(const z of [-3,-7,-10])arrow([60.7,3.6,z],[0,-1]);
 arrow([-42,4.4,8],[0,-1]);arrow([-42,4.4,5.4],[0,-1]);
 arrow([22,0,23.8],[1,0]);arrow([36,0,21],[0,-1],'jump');
 arrow([38.4,-3.5,19],[0,-1]);
 arrow([-53,6.4,3.5],[1,0]);arrow([-52.2,6.4,4],[0,1]);
 arrow([-35.7,15,1.5],[0,-1]);arrow([-35.6,15,-.3],[-1,0]);
}else if(!window.skyPracticeMode){
 // Crossings on different floors get distinct directions, not a false junction.
 for(const z of [-3,3])arrow([0,8,z],[0,z>0?1:-1]);
 for(const x of [-4,4])arrow([x,4,0],[x>0?1:-1,0]);
 arrow([0,8,-10.5],[0,-1],'drop');
}
for(const [kind,points]of Object.entries(paint))if(points.length){const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32Attribute(new Float32Array(points),3));const mesh=new T.Mesh(geometry,new T.Basic({color:kind==='jump'?0xffd37c:kind==='drop'?0x8ecbff:0x7bf1d0,side:2,depthWrite:false}));mesh.name='Escape '+kind+' arrows';root.add(mesh);}
let transition=null,lastHint='',nearTop=null,climbRequest=null;
function requestClimb(){
 if(!playing()||c.state!=='normal'||!c.onGround)return;
 const L=game.LADDERS.find(L=>L.sharedDoor&&Math.abs(c.pos.y-L.y0)<.65&&Math.hypot(c.pos.x-L.x,c.pos.z-L.z)<1.8&&dot(-L.nx,-L.nz)>.7);
 if(L){climbRequest={L,until:game.time+.6};c.jumpBuf=0;}
}
addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat)requestClimb();});
document.getElementById('tJump')?.addEventListener('pointerdown',requestClimb);
function wantsLadder(L){return climbRequest?.L===L&&game.time<=climbRequest.until;}
function reset(){topHold=0;transition=null;climbRequest=null;refused.clear();c.zipChoice=null;/* 練習で選んだまま抜けた綱を、本番へ持ち込まない */c.ladderEntry=null;c.ladderDescending=false;}

function clearPath(from,to){for(let i=1;i<=8;i++){const f=i/8;if(!sky.oe(from.x+(to.x-from.x)*f,from.y+(to.y-from.y)*f+.015,from.z+(to.z-from.z)*f,c.r,1.75))return false;}return true;}
const TOP_HOLD=.2,TOP_HOLD_SPEED=2.5;let topHold=0;
function topCandidate(){
 if(c.state!=='normal'||!c.onGround||c.h<1.5)return null;
 for(const L of game.LADDERS){
  if(Math.abs(c.pos.y-L.y1)>.14)continue;
  const along=L.nx?Math.abs(c.pos.z-L.z):Math.abs(c.pos.x-L.x);
  const side=(c.pos.x-L.x)*L.nx+(c.pos.z-L.z)*L.nz;
  if(along>Math.max(.38,L.w/2-.2)||side< -1.3||side>.2)continue;
  const corner={x:L.x+L.nx*(c.r+.22),y:L.y1+.002,z:L.z+L.nz*(c.r+.22)};
  const bottom={...corner,y:L.y1-.95};
  if(clearPath(c.pos,corner)&&clearPath(corner,bottom))return{L,corner,bottom};
 }
 return null;
}
function beginDescent(candidate){
 const {L,corner,bottom}=candidate;
 transition={L,from:c.pos.clone(),corner,bottom,age:0};
 c.ladder=L;c.ladderDescending=true;c.ladderEntry=true;c.state='ladder';c.onGround=false;c.vel.set(0,0,0);c.jumpBuf=0;c.edgeJump=false;
 game.stats.ladderDescents=(game.stats.ladderDescents||0)+1;
}
function zipOptions(){return game.ZIPS.filter(zip=>Math.hypot(c.pos.x-zip.a[0],c.pos.z-zip.a[2])<=2.3&&c.pos.y<=zip.a[1]-.8&&c.pos.y>=zip.a[1]-3.4);}
function ride(zip){if(!playing()||c.state!=='normal'||!zipOptions().includes(zip))return;c.zipChoice=zip;c.jumpBuf=U.jumpBuffer;window.skyTelemetryProbe?.jumpInput({t:sky.z.t,source:'zip-choice',pos:c.pos.toArray(),state:c.state});}
const downButton=document.createElement('button');downButton.id='tLadderDown';downButton.textContent='梯子で降りる';downButton.setAttribute('aria-label','梯子で降りる');downButton.hidden=true;downButton.addEventListener('pointerdown',e=>e.stopPropagation());downButton.onclick=e=>{e.preventDefault();e.stopPropagation();const top=topCandidate();if(playing()&&top)beginDescent(top)};actions.append(downButton);
const zipButtons=new Map();
for(const zip of game.ZIPS){const b=document.createElement('button');const dx=zip.b[0]-zip.a[0],dz=zip.b[2]-zip.a[2];b.textContent=Math.abs(dx)>Math.abs(dz)?dx<0?'西へジップ':'東へジップ':dz<0?'北へジップ':'南へジップ';b.setAttribute('aria-label',b.textContent);const zn=document.createElement('span');zn.textContent=' ['+(game.ZIPS.indexOf(zip)+1)+']';b.append(zn);b.addEventListener('pointerdown',e=>e.stopPropagation());b.onclick=e=>{e.preventDefault();e.stopPropagation();ride(zip)};zipButtons.set(zip,b);actions.append(b);}
// 12/04: write hidden only when it changes. Writing the same value every physics step (two writes each, several steps a
// frame) still made the browser re-check the HUD's styles each frame (docs/TEMPLE_PERF_2026-12-04.md). Same final state.
const setHidden=(el,v)=>{if(el.hidden!==v)el.hidden=v;};
function update(){
 let hintHidden=true,actionsHidden=true;
 try{decide();}finally{setHidden(hint,hintHidden);setHidden(actions,actionsHidden||!touchUI());}
 function decide(){
 root.visible=playing();
 if(!playing())return;
 const zips=c.state==='normal'?zipOptions():[];const top=topCandidate();nearTop=top;setHidden(downButton,!top);if(top)actionsHidden=false;
 for(const [zip,b]of zipButtons){setHidden(b,!zips.includes(zip));b.classList.toggle('selected',c.zipChoice===zip);}
 if(zips.length>1){actionsHidden=false;lastHint=touchUI()?'ジップは行き先ボタン。向き＋ジャンプでも乗れます。':'ジップは乗りたい方を向いてジャンプ';}
 else if(c.ladderDescending&&c.state==='ladder')lastHint='はしご下降：前進で降りる／後ろで戻る／ジャンプで離脱';
 else if(top)lastHint='はしご：外側へ前進すると降りる';
 else if(game.LADDERS.some(L=>L.sharedDoor&&Math.abs(c.pos.y-L.y0)<.3&&Math.hypot(c.pos.x-L.x,c.pos.z-L.z)<2))lastHint='通り抜け：前進／はしごを登る：ジャンプ＋前進';
 else if(oldTown&&c.pos.x>50&&c.pos.y>2.5&&c.pos.y<5.5&&c.pos.z>-12){lastHint=c.hookCD>0?'フック待ち '+c.hookCD.toFixed(1)+'秒 · 北は屋上／西へ跳ぶと下の復帰路':'南屋根へフック／北は屋上／西へ跳ぶと下の復帰路';}
 else if(oldTown&&c.pos.x>45&&c.pos.y<1&&c.pos.z>1&&c.pos.z<4.6)lastHint='復帰は南側の青緑の矢印へ → 段を上がって街路へ';
 else if(oldTown&&c.pos.x>17&&c.pos.x<26&&c.pos.y>4&&Math.abs(c.pos.z-1.5)<4&&!skySwing.active)lastHint='次の鉄棒で分岐：直進は3連／左は柱の縁へ';
 else if(oldTown&&c.pos.x>34&&c.pos.x<39&&c.pos.z>19&&c.pos.y>-.5)lastHint='金色の矢印からジャンプ。失敗時は下の青緑の階段へ';
 else if(!oldTown&&!window.skyPracticeMode&&!window.SKY_TEMPLE_MAP/* 12/28 渓谷の文が、お寺の金堂の棟で出ていた */&&Math.abs(c.pos.x)<2&&Math.abs(c.pos.z)<4&&c.pos.y>7)lastHint='青い上層は前後へ。黄色い横道は4m下';
 else return;
 if(hint.textContent!==lastHint)hint.textContent=lastHint;hintHidden=false;
 }
}
// 12/29 はしごに付いた直後のジャンプ（?ladderPress=0 で前。docs/TRAP_SPOTS_2026-12-29.md の 12-2）：前は、付いてからのジャンプはいつでも「後ろへ跳んで離れる」だった。
// 走って来てジャンプを押した人は、まだ付いたことを知らない（付いて 0〜0.25 秒の押しは、町と寺のどのはしごでも 9 割が、来た方＝追手の中へ弾き飛ばされた）。
// 付いて SOON 秒までの押しと、そこから続く連打（MASH 秒以内）は、前へ倒していれば、そのまま登り続ける（付く前に跳んだときと同じ）。その後の 1 回・前へ倒していない人・下りている人は、今までどおり後ろへ離れる。
// 離れようとしている人（away）も後ろへ離れる：
//   スマホの追いかけるカメラ … はしごの間は親指の向きが「登る・下りる」だけに読まれるので、付いてから回した角度で見る（60° より多く。follow-camera.js の ladderTurn）
//   PC・FPS 操作・親指を置き直した人 … 進もうとしている向き（視点＋キー）が、はしごの壁から 60° より外れ、付いた時からも 35° より回した（12/30。前は、横や後ろを向いて押しても登り続けていた）
//   固定カメラの試作（?cameraTrial=fixed）… 入力の読み方が違うので、いつも前のまま離れる
const pressOn=!/[?&]ladderPress=0(&|$)/.test(String(location.search||'')),SOON=.3,MASH=.35;let onLadder=null,since=0,pressedAt=-9,wish=null,wish0=null,came=null;
const heading=q=>{const f=q?.fwdIn||0,s=q?.strIn||0,l=Math.hypot(f,s);return l>.1?{x:(-Math.sin(c.yaw)*f+Math.cos(c.yaw)*s)/l,z:(-Math.cos(c.yaw)*f-Math.sin(c.yaw)*s)/l}:null;};
const away=L=>window.skyFollowCamera?.ladderTurn>1.05||!!window.skyFixedCamera?.active||!!wish&&!!wish0&&-(wish.x*L.nx+wish.z*L.nz)<.5&&wish.x*wish0.x+wish.z*wish0.z<.82;
function ladderPress(L,forward){
 if(!pressOn||onLadder!==L||!(forward>0)||away(L)||c.ladderDescending||transition||since>SOON&&since-pressedAt>MASH)return false;
 pressedAt=since;window.skyTelemetryProbe?.jumpAccepted(sky.z.t,'ladder_keep');return true;
}
// 12/30 ジップ：綱の頭にも、綱の行く方にも背を向けて走っている人のジャンプでは、つかまない（?zipAway=0 で前。docs/TRAP_SPOTS_2026-12-29.md の 14 章）。前は、綱の頭から 2.3 m 以内で跳べば、
// どちらへ走っていてもつかんで、来た方＝追手の中へ 5〜20 m 運ばれた。頭をどれだけ通り過ぎたら「背を向けた」か：真逆へ走っていれば 0.4 m・綱と直角（坂の橋を渡る人）なら 1.2 m（押すのが 0.2 秒遅れた人は、今までどおりつかめる）。
// 頭へ向かっている・止まっている・綱の方へ倒している・ボタンや台本が選んだ（zipChoice）・その跳びだと町の外へ落ちる、は今までどおり。
// 押した時に断った綱（refused）は、その跳びの間は、親指を離しただけ・横へ曲げただけではつかまない（12/30 の見直し：宙で離した瞬間につかんで 17〜44 m 逆へ運ばれた）。
//   つかむのは、綱の行く方（60° 以内）か頭の方（45° 以内）へ倒し直したとき・もう一度押したとき・着く所が無くなったとき。
const zipAway=!/[?&]zipAway=0(&|$)/.test(String(location.search||'')),refused=new Set();
// 床には着かなくても、鉄棒・取っ手・よじ登れる縁などに届くか（press-keep.js と同じ見方）。ジップは数えない（押して 0.6 秒より後のことにして聞く）
const others=(x,y,q,vx,vz,vy,pressing,air)=>window.skyEasyHelp.grabs(x,y,q,vx,vz,vy,pressing,air+.7);
function zipLeaving(zip){
 if(!zipAway||c.zipChoice===zip)return false;
 const kept=!(c.jumpBuf>0)&&refused.has(zip),dx=zip.b[0]-zip.a[0],dz=zip.b[2]-zip.a[2],hx=zip.a[0]-c.pos.x,hz=zip.a[2]-c.pos.z,along=wish?(wish.x*dx+wish.z*dz)/(Math.hypot(dx,dz)||1):0,ahead=wish?wish.x*hx+wish.z*hz:0;
 let away=kept?!(along>=.5||ahead>.5&&ahead>.7*Math.hypot(hx,hz)):!!wish&&along<.2&&ahead<-(1.2+.8*along);
 // その跳びがどこにも着かないなら、今までどおり綱が受け止める（屋上の南の縁から跳んだ人。前は助かっていたのに、奈落へ落ちるようになる）
 const J=window.skyJumpGun,v=c.vel,vy=v.y;
 if(away&&J?.reaches){if(c.onGround)v.y=U.jumpVel;try{away=J.reaches(v.x,v.z,null,null,kept?0:undefined)||!!window.skyEasyHelp?.grabs&&J.reaches(v.x,v.z,others);}finally{v.y=vy;}}
 if(away)refused.add(zip);else refused.delete(zip);return away;
}
function step(dt,input){
 wish=heading(input);if(c.onGround)refused.clear();if(c.state!=='ladder'){onLadder=null;came=wish||came;}else if(onLadder!==c.ladder){onLadder=c.ladder;since=0;pressedAt=-9;wish0=wish||came;}else since+=dt;
 if(!playing()){transition=null;c.ladderEntry=null;return false;}
 if(transition&&c.state!=='ladder'){transition=null;c.ladderEntry=null;}
 if(c.state!=='ladder')c.ladderDescending=false;
 if(transition){
  transition.age+=dt;const a=transition,phase=Math.min(1,a.age/.16),lower=Math.max(0,Math.min(1,(a.age-.16)/.16));
  const x=a.from.x+(a.corner.x-a.from.x)*phase,z=a.from.z+(a.corner.z-a.from.z)*phase,y=a.corner.y+(a.bottom.y-a.corner.y)*lower;
  const next={x,y,z};if(!clearPath(c.pos,next)){transition=null;c.ladderEntry=null;c.ladderDescending=false;c.state='normal';c.onGround=false;return false;}
  c.pos.set(x,y,z);c.vel.set(0,0,0);c.onGround=false;
  if(a.age>=.32){transition=null;c.ladderEntry=null;}
  update();return true;
 }
 // Stepping onto a ladder from its top: only after the runner has been held at the lip for a moment while
 // still pushing outward. It used to start 1.3 m before the lip at full run, which took people who were
 // running up to jump from that edge down the ladder to the street instead.
 {const top=input.fwdIn>.55&&!c.jumpBuf?topCandidate():null;
  if(top&&zipOptions().length<2&&dot(top.L.nx,top.L.nz)>.7&&Math.hypot(c.vel.x,c.vel.z)<TOP_HOLD_SPEED){topHold+=dt;if(topHold>=TOP_HOLD){topHold=0;beginDescent(top);update();return true;}}
  else topHold=0;}
 update();return false;
}
window.skyEscapeRoutes={step,update,topCandidate,zipOptions,ride,root,reset,wantsLadder,ladderPress,zipLeaving,clearClimbRequest:()=>{climbRequest=null}};
// 12/05: no number keys here. 1・2・3 are always the items (閃光玉・分身・救済); at a zip branch or a ladder top they used to
// pick a zip / start the descent AND fire the item at the same time. On PC: face the zip you want and jump; walk outward
// off a ladder top to climb down. The on-screen buttons stay for touch.
let last=0;function frame(t){requestAnimationFrame(frame);if(t-last<90)return;last=t;update();}requestAnimationFrame(frame);update();
