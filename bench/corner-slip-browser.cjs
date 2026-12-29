// 物の角で止まらず脇を抜ける・低い段へ降りる・物と物の間のすき間を直した地図（corner-slip.js・map-prune.js、docs/SNAG_PASS_2026-12-28.md）。
//   node bench/corner-slip-browser.cjs    実プレイで急に止まっていた所を、同じ向きで走らせる。前の作り（?cornerSlip=0&snagMap=0&trap=0&edgeHold=0。枠の柱は 12/29 に trap-spots.js で当たりを外した・縁の角の決まりは 12/29 の edge-assist.js）では止まることも確かめる。
const assert=require('assert'),{open}=require('../tools/stuck/probe.cjs');
const RUNS=[ // 名前, 始点, 向き, 倒し方, 抜けた後の条件
 ['建物の入口の枠（南）',[12.9,0,-14.9],[-.84,.54],'W','e[0]<9.5'],
 ['建物の入口の枠（東）',[15.1,0,-3.9],[-.8,.6],'W','e[0]<12.4'],
 ['柱の角',[-49,0,-.8],[1,.06],'W','e[0]>-42.5'],
 ['路地の角',[-25.5,0,-3.1],[-1,-.06],'W','e[0]<-32'],
 // 12/29 建物の配置（map-prune.js の ARCHES・CHANGE_CORNER、docs/CORNER_PASS_2026-12-29.md）
 ['塔 E のアーチ',[-28,0,-1.7],[-1,0],'W','e[0]<-34'],
 ['塔 C のアーチ',[-32.1,0,-10],[0,1],'W','e[2]>-5',.6],   // 抜けた先は塔 E の正面（そこで止まるのは正しい）
 ['塔 L2 のアーチ',[-49.6,0,10.3],[1,0],'W','e[0]>-45.5'],
 ['小屋の北東の角の入口',[-53.1,0,-3],[0,1],'W','e[2]>1'],
 ['東の小屋の角の入口',[37.5,0,5.6],[0,1],'W','e[2]>8.5'],
 ['横へ走って屋上の台へ',[-1.5,8,-12.4],[.98,.22],'D','e[1]>9.5'],
];
(async()=>{const {chromium}=require('playwright');
for(const old of[false,true]){const {browser,server,page}=await open(chromium,old?'&cornerSlip=0&snagMap=0&trap=0&edgeHold=0':'');
 try{for(const [name,s,d,keys,ok,most=.35] of RUNS){const r=await page.evaluate(([s,d,keys])=>window.__probe(...s,...d,1.5,keys),[s,d,keys]);const e=r.e,pass=new Function('e','return '+ok)(e);
   console.log(old?'前':'今',name,'→',e.join(),'止まった秒',r.stall);
   if(old)assert.ok(!pass&&r.stall>.3,`${name}: the old build stops here`);else assert.ok(pass&&r.stall<most,`${name}: runs past (${JSON.stringify(r)})`);}
  const m=await page.evaluate(()=>{const s=__skyInternals,p=SKY_MAP_PRUNE,thin=(x,y,z)=>s.oe(x,y,z,.05,1.2);
   const seen={},go=(n,x,y,z,dx,dz)=>{seen[n]=window.__probe(x,y,z,dx,dz,1.2,'W');};go('down',-12.5,9,-2.5,0,1);go('along',-12.5,9,-2.5,.29,.957);go('void',-69,0,-1,-1,0);
   return{missing:p.missing,changed:p.changed,arches:p.arches,filled:!s.oe(-59,.1,14.5,.3,1.6)&&!s.oe(-47.8,.1,4.3,.3,1.6),gate:thin(-47.3,.5,5.3),crate:thin(-43,.3,5.1),alley:s.oe(-32.3,.05,8.8,.32,1.7),stats:window.skyCornerSlip.stats,seen,on:window.skyCornerSlip.on};});
  assert.deepEqual(m.missing,[]);assert.equal(m.on,!old);
  assert.equal(m.gate,old,'the gate that a pillar blocks is a wall now');assert.equal(m.crate,!old,'the crate beside the stairs is gone');assert.equal(m.alley,!old,'the body fits between the two crates');
  assert.ok(m.seen.void.e[1]>-1,'the void still stops the runner');
  for(const k of['down','along'])assert.equal(m.seen[k].e[2]>-1.6,!old,`${k}: a 1 m step down (${m.seen[k].e})`);
  if(!old){assert.equal(m.changed,32);assert.equal(m.arches,5);assert.ok(m.filled,'the two pits a player could not climb out of are filled');}
 }finally{await browser.close();server.kill();}}
// 段の上で跳ぶ・段に着く（12/29、corner-slip.js の hop）：階段を上りながら 2 コマおきに時刻をずらして跳び、跳んだ直後と着いた前後で速さが 2 m/s を切った回を数える。前（?stairHop=0）では、この 5 本で 122 回中 73 回止まる（階段 30 本ぜんぶでは約 1/3）。
//   着地の先読み（jump-gun.js の lands）も同じ式を使う。ずれは tools/jump-keep-sweep.cjs（gun・easy）の落下の数で見る。
const seen={};for(const old of[false,true]){const {browser,server,page}=await open(chromium,old?'&stairHop=0':'');
 try{const r=await page.evaluate(()=>{const g=__game,I=__skyInternals,c=g.P,key=(k,t)=>dispatchEvent(new KeyboardEvent(t,{code:k,bubbles:true}));let n=0,rise=0,land=0,off=0;
   // 名前, 始点, 向き, 上り切るまでのコマ
   for(const [x,y,z,dx,dz,len] of[[13,8,-8,1,0,60],[1.6,0,-12,1,0,64],[40,-3.5,-32.6,0,1,60],[-12.4,0,17,-1,0,60],[-28.9,12.1,3.7,-1,0,50]])for(let at=10;at<len;at+=2){const yaw=Math.atan2(-dx,-dz);g.zombies.length=0;key('KeyW','keyup');key('Space','keyup');g.placeAt({x,y:y+.02,z,yaw});Object.assign(c,{state:'normal',jumpBuf:0,slideCD:0,edgeOff:null,ledge:null});c.vel.set(dx*6,0,dz*6);g.GAME.t=70;key('KeyW','keydown');let a=99,b=99,down=null,ok=true;
     for(let i=0;i<at+70;i++){c.yaw=yaw;if(i===at){if(!c.onGround||c.state!=='normal'||Math.hypot(c.vel.x,c.vel.z)<5.5){ok=false;break;}key('Space','keydown');}if(i===at+4)key('Space','keyup');g.advance(1/60);const v=Math.hypot(c.vel.x,c.vel.z);if(c.state!=='normal')break;if(i>at&&i<=at+12)a=Math.min(a,v);else if(i>at+12&&(down===null||i<=down+6))b=Math.min(b,v);if(i>at+8&&c.onGround&&down===null)down=i;if(down!==null&&i>down+6)break;}
     key('KeyW','keyup');if(!ok)continue;n++;if(a<2)rise++;if(b<2)land++;if(c.pos.y<-9)off++;}
   return{n,rise,land,off,on:!!window.skyCornerSlip.rise};});console.log(old?'前':'今','階段で跳んだ',r.n,'・跳んだ直後に止まる',r.rise,'・着く所で止まる',r.land,'・落ちた',r.off);seen[old]=r;
  // 目の高さ：階段を走って上りながら跳ぶと、1 コマに 0.3 m より動いて画面が跳ねていた（宙の段の持ち上がりと、跳んだコマに一度に戻る目の遅れ。sink がなだらかにする）
  r.eye=await page.evaluate(()=>{const g=__game,c=g.P,draw=g.debug.renderer.render,key=(k,t)=>dispatchEvent(new KeyboardEvent(t,{code:k,bubbles:true}));g.debug.renderer.render=()=>{};let n=0,pops=0,most=0;
   for(const [x,y,z,dx,dz] of[[1.58,0,-12,1,0],[40,-3.5,-32.92,0,1],[-12.44,0,17,1,0]])for(let at=6;at<54;at+=3){const yaw=Math.atan2(-dx,-dz);g.zombies.length=0;for(const k of['KeyW','Space'])key(k,'keyup');g.placeAt({x,y:y+.02,z,yaw});Object.assign(c,{state:'normal',jumpBuf:0,slideCD:0,edgeOff:null,ledge:null});c.vel.set(0,0,0);g.GAME.t=70;
     for(let i=0;i<40;i++){c.yaw=yaw;g.zombies.length=0;g.frameOnce(1/60);}key('KeyW','keydown');c.vel.set(dx*6,0,dz*6);let was=null,big=0,down=null,ok=true;   // 40 コマ立って、置いたときの沈みを消してから
     for(let i=0;i<80;i++){c.yaw=yaw;g.zombies.length=0;if(i===at){if(!c.onGround||c.state!=='normal'){ok=false;break;}key('Space','keydown');}if(i===at+4)key('Space','keyup');g.frameOnce(1/60);if(i>=at&&was!==null)big=Math.max(big,Math.abs(c.camY-was));was=c.camY;if(i>at+6&&c.onGround&&down===null)down=i;if(down!==null&&i>down+8||c.state!=='normal')break;}
     key('KeyW','keyup');key('Space','keyup');if(!ok)continue;n++;if(big>.3)pops++;most=Math.max(most,big);}
   g.debug.renderer.render=draw;return{n,pops,most:+most.toFixed(3)};});console.log(old?'前':'今','階段で跳んで、目の高さが 1 コマに 0.3 m より動いた回',JSON.stringify(r.eye));
  // 跳ばなくても：南の橋の戻りの階段で、縁石に体の端が掛かると 1 コマに段を 2 つ上がり、目の遅れが一度に戻って画面が 0.8 m 跳ねていた（12/30）
  r.curb=await page.evaluate(()=>{const g=__game,c=g.P,draw=g.debug.renderer.render,key=t=>dispatchEvent(new KeyboardEvent(t,{code:'KeyW',bubbles:true}));g.debug.renderer.render=()=>{};let most=0;
   for(let x=38.8;x<39.06;x+=.05)for(const a of[.1,.2,.3]){g.zombies.length=0;key('keyup');g.placeAt({x,y:-.67,z:14.95,yaw:-a});Object.assign(c,{state:'normal',jumpBuf:0,slideCD:0,edgeOff:null,ledge:null});c.vel.set(0,0,0);g.GAME.t=70;for(let i=0;i<12;i++){c.yaw=-a;g.frameOnce(1/60);}key('keydown');let was=c.camY;
     for(let i=0;i<40;i++){c.yaw=-a;g.zombies.length=0;const on=c.onGround;g.frameOnce(1/60);if(on&&c.onGround&&c.state==='normal')most=Math.max(most,Math.abs(c.camY-was));was=c.camY;}key('keyup');}
   g.debug.renderer.render=draw;return+most.toFixed(2);});console.log(old?'前':'今','縁石と段を続けて上がるとき、目の高さが 1 コマに動いた量',r.curb);}finally{await browser.close();server.kill();}}
assert.ok(seen.true.curb>.6&&seen.false.curb<.3,'the eye does not snap when two steps are climbed in one frame '+JSON.stringify([seen.false.curb,seen.true.curb]));
assert.ok(seen.false.n>80&&seen.false.on&&!seen.true.on);assert.equal(seen.false.rise,0,'a jump on the stairs keeps the running speed');assert.ok(seen.true.rise>10,'the old build stops on the next tread');assert.ok(seen.false.land<=seen.true.land/3,'landing on a tread keeps the speed '+JSON.stringify(seen));assert.ok(seen.false.off<=seen.true.off,'no new falls');
assert.ok(seen.false.eye.n>25&&seen.false.eye.pops===0&&seen.true.eye.pops>=3,'the eye does not jump when a jump starts on the stairs '+JSON.stringify([seen.false.eye,seen.true.eye]));
// 足踏み（12/30）：角をよけた分を次のコマの走りが戻して、速さは 6 m/s なのに 1 歩も進まない所。前の作り（?slipThrough=0）では足踏みすることも確かめる。町ぜんぶの角は node tools/stuck/tread.cjs
// 階段は最初に走らせる（前の作りは、直前に似た向きの角を抜けた覚えが残っていると通ってしまう）
const TREAD=[['西の広場の階段（実プレイで急に止まっていた所）',[-23.48,0,9.62],[.883,-.469],2.2],['1 階の北の戸口と階段の間',[12.33,0,-14.17],[-.766,.643]],['家の角（西の広場の東）',[-27.67,0,6.17],[-.766,-.643]],['木箱の脇（西の町）',[-43.33,0,8.83],[.766,.643]],['小屋の角（西の端）',[-57.17,0,6.33],[-.766,.643]],
 ['小屋の角（いちばん西）',[-65.83,0,6.33],[.766,.643]],['北の通路の柵と縁',[15.48,0,-14.94],[-.883,.469]],['二階の通路の角',[-15.45,4.2,14.19],[.766,-.643]],
 // 階段の横腹：低い段が並ぶ所を、本編の 1 歩が壁と読む（町に 6 か所。FLANK=1 node tools/stuck/tread.cjs）
 ['東の下段の階段の横腹',[38.1,0,-9.13],[-1,0]],['西の高い床の階段の横腹',[-24.4,4.2,-5.9],[-.99,.14]],['二階の階段の横腹',[-46.9,4,-5.1],[-1,0]]];
for(const old of[true,false]){const {browser,server,page}=await open(chromium,old?'&slipThrough=0':'');try{await page.evaluate(()=>{for(const b of __skyInternals.jn)if(b.type==='door')b.off=true;});
 for(const [name,s,d,sec=1.3] of TREAD){const r=await page.evaluate(([s,d,sec])=>window.__probe(...s,...d,sec,'W'),[s,d,sec]);console.log(old?'前':'今',name,'足踏み',r.tread,'秒 →',r.e.join());
  assert.ok(old?r.tread>.25:r.tread<.05&&Math.hypot(r.e[0]-r.s[0],r.e[2]-r.s[2])>2.5,`${name}: ${old?'the old build runs on the spot':'keeps moving'} ${JSON.stringify(r)}`);}
 // ほぼまっすぐ内側の角へ：横の抜け道まで 0.62 m より遠いと、横の壁から離れた次のコマに戻されて、同じ所で震えていた
 for(const [name,s,d] of [['東の町の内側の角',[37.717,0,1.054],[-.118,.993]],['南西の壁と段の角',[-34.509,0,18.416],[-.155,-.988]]]){const r=await page.evaluate(([s,d])=>window.__probe(...s,...d,1.5,'W'),[s,d]),m=Math.hypot(r.e[0]-r.s[0],r.e[2]-r.s[2]);console.log(old?'前':'今',name,'1.5 秒で',m.toFixed(2),'m');
  assert.ok(old?m<1.5:m>4,`${name}: ${old?'the old build shakes in the corner':'gets through'} ${JSON.stringify(r)}`);}}finally{await browser.close();server.kill();}}
console.log('PASS corner slip');})().catch(e=>{console.error(e);process.exit(1);});
