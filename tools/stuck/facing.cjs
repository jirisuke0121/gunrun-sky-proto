// 銃を持って走る人の体の向き（12/28）：後ろに追手を置き、走る → 撃つ → また走る を、横のカメラで並べて撮り、向きのずれを数える。
//   node tools/stuck/facing.cjs 出力フォルダ [追加のクエリ]    前は '&aimPose=old'
const fs=require('fs'),{open}=require('./probe.cjs');
(async()=>{const {chromium}=require('playwright');const out=process.argv[2]||'/tmp/facing',query=process.argv[3]||'';fs.mkdirSync(out,{recursive:true});
const {browser,server,page}=await open(chromium,'&manualFire=1'+query);
try{await page.waitForFunction(()=>document.body.dataset.skyHumanModel==='ready'||window.skyHumanView?.choice==='unity',{timeout:60000}).catch(()=>{});await page.evaluate(()=>{window.__hold=false;});await page.waitForTimeout(2500);await page.evaluate(()=>{window.__hold=true;});
 const log=await page.evaluate(()=>{const g=__game,s=__skyInternals,c=g.P;s.U.gunOn=true;s.U.aimAuto=true;s.U.autoFire=false;s.U.weapon=0;Object.assign(s.Et,{ammo:8,mag:8,reserve:24,reloadT:0});
  __put(-9,8,-9.6,-Math.PI/2);s.U.gunOn=true;window.__shots=[];
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));const zs=()=>s.Jt[0];
  if(window.__game.spawn)window.__game.spawn();
  return{human:!!s.ue.children.find(o=>o.name==='Unity challenge human'),keys:Object.keys(g).filter(k=>/spawn|zomb|add/i.test(k)),n:s.Jt.length};});
 console.log(JSON.stringify(log));
 await page.evaluate(()=>{const s=__skyInternals;const real={dead:false,spawnT:0,pos:null};window.__fake=real;});
 const shots=await page.evaluate(async()=>{const g=__game,s=__skyInternals,c=g.P,dt=1/60,key=(code,type)=>dispatchEvent(new KeyboardEvent(type,{code}));const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const holder=s.ue.children.find(o=>o.name==='Unity challenge human');const rows=[],pics=[];const cam=s.Se;
  const Zpos=new s.Geom.Vector3(-14,8,-9.6);
  // 追手の代わりに、狙いの相手だけを後ろに置く（当たり・道探しは働かせない）
  const aim=s.aimTarget;s.aimTarget=()=>({pos:Zpos,dead:false,spawnT:0});
  __put(-11,8,-9.6,-Math.PI/2);for(let i=0;i<30;i++)g.frameOnce(dt);s.U.gunOn=true;Object.assign(s.Et,{ammo:8,mag:8,reserve:24,reloadT:0,fireCD:0,trigger:0,held:false});key('KeyW','keydown');
  const canvas=document.getElementById('c');
  for(let i=0;i<100;i++){c.yaw=-Math.PI/2;if(i===40)s.Et.held=true,s.Et.trigger=.25;if(i===50)s.Et.held=false;g.frameOnce(dt);
   const travel=Math.atan2(c.vel.x,c.vel.z);const off=Math.abs(wrap(holder.rotation.y-travel));const torso=JSON.parse(document.body.dataset.skyHumanTorso||'{"yaw":0}').yaw*(+document.body.dataset.skyHumanAimBlend||0);
   if(i%10===5){rows.push({i,t:+(i*dt).toFixed(2),body:Math.round(off*57.3),chest:Math.round(torso*57.3),blend:+document.body.dataset.skyHumanAimBlend,run:+document.body.dataset.skyHumanRunBlend,ammo:s.Et.ammo});
    const p=cam.position.clone(),q=cam.quaternion.clone(),fov=cam.fov;cam.fov=40;cam.updateProjectionMatrix();cam.position.set(c.pos.x+1.2,c.pos.y+1.4,c.pos.z+4.2);cam.lookAt(c.pos.x,c.pos.y+1,c.pos.z);cam.updateMatrixWorld(true);
    g.debug.renderer.render(s.ue,cam);pics.push(canvas.toDataURL('image/jpeg',.85));cam.position.copy(p);cam.quaternion.copy(q);cam.fov=fov;cam.updateProjectionMatrix();}}
  key('KeyW','keyup');s.aimTarget=aim;return{rows,pics};});
 for(const r of shots.rows)console.log(JSON.stringify(r));shots.pics.forEach((p,i)=>fs.writeFileSync(`${out}/${String(i).padStart(2,'0')}.jpg`,Buffer.from(p.split(',')[1],'base64')));
}finally{await browser.close();server.kill();}})().catch(e=>{console.error(e);process.exit(1);});
