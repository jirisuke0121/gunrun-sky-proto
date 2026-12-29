// 物の角で止まらず脇を抜ける・低い段へ降りる・物と物の間のすき間を直した地図（corner-slip.js・map-prune.js、docs/SNAG_PASS_2026-12-28.md）。
//   node bench/corner-slip-browser.cjs    実プレイで急に止まっていた所を、同じ向きで走らせる。前の作り（?cornerSlip=0&snagMap=0）では止まることも確かめる。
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
for(const old of[false,true]){const {browser,server,page}=await open(chromium,old?'&cornerSlip=0&snagMap=0':'');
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
console.log('PASS corner slip');})().catch(e=>{console.error(e);process.exit(1);});
