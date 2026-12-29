// Mood (mood.js): ?mood=dusk|dawn changes the light and sky only, and adds three small meshes.
//  1. ?mood=noon is the look before mood.js existed: no mood meshes, the original high sun. The default (no parameter) is dawn.
//  2. dusk: low warm sun, sun glow + far scenery + dust motes, each costs at most one draw call; the scenery stays under 12000 triangles
//  2b. far scenery (far-scenery.js) keeps the "can I go there?" rules: only cloud near the map, nothing near reaches the fall line; ?scenery=0 brings the old skyline back
//  3. the lowest render quality hides the motes
//  3b. contact shadow: one cheap mesh, off with ?contact=0 and the lowest quality
//  4. the fixed views do not become dark enough to hide the player: near-black share stays small
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer(async(req,res)=>{try{const name=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!name.startsWith(root+path.sep))throw Error('path');const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.mp3':'audio/mpeg'}[path.extname(name)]||'application/octet-stream';res.writeHead(200,{'content-type':type});res.end(await fs.promises.readFile(name));}catch{res.writeHead(404);res.end();}});
// [camera x,y,z, look-at x,y,z, fov]; null = the game's own camera
const VIEWS=[null,[-20,60,70,-20,0,0,55],[-60,14,40,-40,3,0,60],[-31.4,5.5,2.9,-32.7,4.9,-7,70],[24,11,-12,-20,3,8,62],[-34,11,12,10,2,-10,62],[0,13,-20,-10,2,10,70],[-36,2.2,-4,-36,1.4,6,70]]; // 最後の 1 つは 12/29 に中央の建物の中 (2.3, 2, 5)（壁の中で、壁しか映っていなかった）から、西の広場の人の目の高さへ
// 12/29：中央の建物の 1 階が広間になった（trap-spots.js の ringdoors）。床と天井が濃い木なので、昼・夕方の景色（?mood=）との差ではなく、実際のプレイの光（各難易度の開始・夜明け）で、人の目線から読めるかを見る。前の 7 つめの視点 (2.3, 2, 5) は、石の塊の中だった。
// 屋内では環境光が持ち上がる（mood.js の skyAmbient）ので、カメラだけ置かずに、人を広間に立たせて測る
async function hallDark(p){await only(p);const back=await p.evaluate(()=>{const c=window.__game.P,at={x:c.pos.x,y:c.pos.y,z:c.pos.z,yaw:c.yaw};window.__moodView=null;c.life=99;c.invuln=9;window.__game.placeAt({x:9,y:.02,z:-3,yaw:Math.PI/2});return at;});
 await p.waitForTimeout(1500);const d=await dark(p,null);await p.evaluate(at=>window.__game.placeAt(at),back);return d;}
const MOOD_MESHES=['Sun glow','Far scenery','Dust motes'];
// 動かすページは 1 枚だけにする（2026-12-23）。開いたままのページが裏で描き続けると、混んだ端末では次のページの準備が時間内に終わらない。
const opened=[];
async function only(p){for(const q of opened)if(!q.isClosed())await q.evaluate(hold=>{window.__hold=hold},q!==p);}
async function open(browser,base,query,difficulty){
 await only(null);
 const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,locale:'ja-JP'});
 // スマホの既定は影なし（2026-11-21）。暗さは影ありの高精細（いちばん暗くなる条件）で比べるので、画質を固定する。
 await ctx.addInitScript(d=>{try{localStorage.setItem('gunrun-render-quality-v1','high');if(d)localStorage.setItem('gunrun-challenge-difficulty-v1',d)}catch{}},difficulty||null);
 await ctx.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0,"ok":true}'}));
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(120000);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/GL Driver|Ignored attempt/.test(m.text()))errors.push(m.text())});
 await p.goto(base+`index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1${query}`);
 await p.waitForFunction(()=>window.skyStartReadiness?.ready&&document.body.dataset.skyHumanLoaded==='true'&&window.skyLookInfo);
 await p.locator('#bStart').tap();await p.waitForTimeout(2500);opened.push(p);
 return{ctx,p,errors};
}
// share of near-black pixels from a fixed camera
async function dark(p,view){
 await only(p);
 return p.evaluate(v=>new Promise(resolve=>{
  const g=window.__skyInternals,r=window.__game.debug.renderer;
  if(!window.__moodPatched){const orig=r.render.bind(r);window.__moodPatched=true;
   r.render=(s,c)=>{const w=window.__moodView;if(w&&c===g.Se){c.position.set(w[0],w[1],w[2]);c.lookAt(w[3],w[4],w[5]);c.fov=w[6];c.updateProjectionMatrix();}
    orig(s,c);
    if(window.__moodGrab&&c===g.Se){window.__moodGrab=false;const k=document.createElement('canvas');k.width=r.domElement.width>>2;k.height=r.domElement.height>>2;const x=k.getContext('2d',{willReadFrequently:true});x.drawImage(r.domElement,0,0,k.width,k.height);
     const d=x.getImageData(0,0,k.width,k.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2]<40)n++;window.__moodDark=n/(d.length/4);}};
  }
  window.__moodView=v;window.__moodDark=null;setTimeout(()=>{window.__moodGrab=true;const t=setInterval(()=>{if(window.__moodDark!==null){clearInterval(t);resolve(window.__moodDark)}},30)},700);
 }),view);
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/`;
 const launch=()=>chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});let browser;
 try{browser=await launch();const summary={};
  const noon=await open(browser,base,'&mood=noon'),dusk=await open(browser,base,'&mood=dusk'),dawn=await open(browser,base,'&clock=0') /* the default mood is dawn; this measures the full dawn (the dawn clock has its own bench) */;
  const has=p=>p.evaluate(names=>names.map(n=>window.__skyInternals.ue.children.some(c=>c.name===n)),MOOD_MESHES);
  // 1. noon is unchanged
  assert.deepEqual(await has(noon.p),[false,false,false],'noon adds no mood meshes');
  const noonSun=await noon.p.evaluate(()=>({y:window.skySunDir.y,exposure:window.__game.debug.renderer.toneMappingExposure,mood:document.body.dataset.skyMood||null}));
  assert.ok(noonSun.y>.8&&noonSun.exposure===1.25&&noonSun.mood===null,'noon keeps the original sun and exposure: '+JSON.stringify(noonSun));
  // 2. dusk and dawn
  for(const [name,o,maxY] of [['dusk',dusk,.4],['dawn',dawn,.3]]){
   await only(o.p);await o.p.waitForFunction(()=>window.skyFarScenery);assert.deepEqual(await has(o.p),[true,true,true],name+' adds sun glow, far scenery and motes');
   const s=await o.p.evaluate(()=>({y:window.skySunDir.y,mood:document.body.dataset.skyMood,skyline:window.skyFarScenery.triangles,ambient:window.skyAmbient}));
   assert.equal(s.mood,name);assert.ok(s.y>.15&&s.y<maxY,name+' sun is low: '+s.y);assert.ok(s.skyline>2000&&s.skyline<=12000,name+' far scenery triangles: '+s.skyline);
   summary[name]=s;
  }
  // draw-call cost of each mesh, averaged over 4 frames (the shadow map refreshes every other frame)
  await only(dusk.p);
  const cost=await dusk.p.evaluate(names=>{const g=window.__game,R=g.debug.renderer,S=window.__skyInternals;
   const meas=()=>{let c=0,t=0;for(let i=0;i<4;i++){R.info.reset();R.render(S.ue,g.debug.camera);c+=R.info.render.calls;t+=R.info.render.triangles}return[c/4,t/4]};
   const all=meas(),out={};let sum=[0,0];
   for(const n of names){const m=S.ue.children.find(c=>c.name===n);m.visible=false;const b=meas();m.visible=true;out[n]=[all[0]-b[0],all[1]-b[1]];sum=[sum[0]+all[0]-b[0],sum[1]+all[1]-b[1]]}
   return{out,sum}},MOOD_MESHES);
  summary.cost=cost;
  for(const n of MOOD_MESHES)assert.ok(cost.out[n][0]>=0&&cost.out[n][0]<=1.01,n+' costs at most one draw call: '+cost.out[n][0]);
  assert.ok(cost.sum[0]<=3.05&&cost.sum[1]<=13000,'mood costs 3 draw calls and under 13000 triangles: '+JSON.stringify(cost.sum));
  // 2b. the rules that keep the scenery from looking like a foothold
  // 12/24: the dawn (default) has the new land (far-lands.js: a landmark in every direction), the dusk keeps the one before it.
  // Both keep the same rules; the new one has its sea of clouds in a mesh of its own, so the positions of both are read.
  const rulesOf=page=>page.evaluate(()=>{const F=window.skyFarScenery,S=window.__skyInternals,parts=[F.mesh,F.sea].filter(Boolean),m=F.mesh.material;
   let nearTop=-1e9,landNear=1e9,midTop=-1e9,far=0;
   for(const p of parts.map(o=>o.geometry.attributes.position))for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(x+4,z+6);if(y>F.cloudY+1&&r<450)far=Math.max(far,r); // the flat cloud runs on to the horizon colour
    if(r<F.gap)nearTop=Math.max(nearTop,y);          // within the gap: cloud only
    if(r<180)midTop=Math.max(midTop,y);
    if(y>F.cloudY+13)landNear=Math.min(landNear,r);} // anything clearly above the cloud is land or a building
   let floating=0;S.ue.traverse(o=>{if(o.isMesh&&o.visible&&[0xd9bf94,0xc9a46a].includes(o.material?.color?.getHex?.())){o.geometry.computeBoundingSphere();const c=o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);if(Math.hypot(c.x+4,c.z+6)>110&&o.geometry.boundingSphere.radius<60)floating++}});
   return{nearTop,midTop,landNear,far,fallY:S.fallY,cloudY:F.cloudY,gap:F.gap,fog:m.fog,texture:!!m.map,shadow:parts.some(o=>o.castShadow||o.receiveShadow),collision:S.jn.some(b=>parts.includes(b.mesh)),hidden:F.hidden,floating,villages:F.villages,houses:F.houses,ridges:F.ridges,lands:!!F.lands,landmarks:F.landmarks,outline:!!S.ue.children.find(c=>c.name==='Ink outline')}});
  await only(dawn.p);await dawn.p.waitForFunction(()=>window.skyFarScenery.ready);
  summary.rules={};for(const [name,o] of [['dusk',dusk],['dawn',dawn]]){const rules=summary.rules[name]=await rulesOf(o.p);
  assert.ok(rules.cloudY<rules.fallY-8,'the cloud top is well under the fall line: '+JSON.stringify(rules));
  assert.ok(rules.nearTop<rules.fallY,'inside the gap nothing reaches the fall line (cloud only): '+rules.nearTop);
  assert.ok(rules.midTop<-4,'within 180 m everything stays under the town floor: '+rules.midTop);
  assert.ok(rules.landNear>=rules.gap,'land starts beyond the gap: '+rules.landNear);
  assert.ok(rules.far<=(rules.lands?430:432) /* the dusk's castle crag was 430.6 all along; only the dawn was measured before 12/24 */,'the scenery stays inside the sky dome: '+rules.far);
  assert.ok(!rules.texture&&!rules.shadow&&!rules.collision&&!rules.fog,'colour only: no texture, shadow, collision or scene fog');
  assert.ok(rules.hidden>0&&rules.floating===0,'the floating domes are hidden: '+JSON.stringify([rules.hidden,rules.floating]));
  assert.equal(rules.lands,name==='dawn','only the default mood has the new land');
  if(rules.lands)assert.ok(rules.landmarks===6&&rules.houses>=60,'a landmark in each of six directions: '+JSON.stringify([rules.landmarks,rules.houses]));
  else assert.ok(rules.villages===3&&rules.houses>=30&&rules.ridges===3,'three village islands, three ridge layers: '+JSON.stringify([rules.villages,rules.houses,rules.ridges]));}
  // 2c. the new land: five more meshes at most one draw call each (sea, clouds, mills, moon; the lights were there before);
  //     the moon and the lights are gone at full dawn; the two lightest qualities drop the cloud texture and the cloud sprites
  await only(dawn.p);
  const land=await dawn.p.evaluate(async()=>{const S=window.__skyInternals,R=window.__game.debug.renderer,F=window.skyFarScenery,wait=()=>new Promise(r=>setTimeout(r,300));
   const names=['Sea of clouds','Far clouds','Far mills','Moon','Far lights'],list=names.map(n=>S.ue.children.filter(c=>c.name===n).length),cam=window.__game.debug.camera;
   const calls=()=>{let c=0;for(let i=0;i<4;i++){R.info.reset();R.render(S.ue,cam);c+=R.info.render.calls}return c/4},own=[F.sea,F.clouds,S.ue.children.find(c=>c.name==='Far mills')];
   const a=calls();for(const o of own)o.visible=false;const b=calls();for(const o of own)o.visible=true;
   const seen=()=>[F.fine.value,F.clouds.visible];window.skyRenderQuality.select('minimum');await wait();const lo=seen();window.skyRenderQuality.select('high');await wait();
   return{list,delta:a-b,moon:!!F.moon,lights:F.lights.visible,lo,hi:seen()}});
  summary.land=land;
  assert.deepEqual(land.list,[1,1,1,0,1],'one mesh each (no moon without the clock): '+JSON.stringify(land.list));assert.ok(land.delta<=3.05,'three more draw calls at dawn: '+land.delta);
  assert.ok(!land.moon&&!land.lights,'no moon and no lit windows without the clock');
  assert.deepEqual([land.lo,land.hi],[[0,false],[1,true]],'the lightest quality has plain clouds: '+JSON.stringify(land));
  // 3. the lowest quality hides the motes
  await only(dusk.p);
  const quality=await dusk.p.evaluate(()=>new Promise(resolve=>{const m=window.__skyInternals.ue.children.find(c=>c.name==='Dust motes'),a=m.visible;window.skyRenderQuality.select('minimum');setTimeout(()=>{const b=m.visible;window.skyRenderQuality.select('high');setTimeout(()=>resolve([a,b,m.visible]),50)},50)}));
  assert.deepEqual(quality,[true,false,true],'motes are hidden in the lowest render quality: '+JSON.stringify(quality));
  // 3b. contact shadow (contact-shadow.js): one cheap transparent mesh at the foot of walls
  await only(dawn.p);
  const contact=await dawn.p.evaluate(()=>new Promise(resolve=>{const g=window.__game,R=g.debug.renderer,S=window.__skyInternals,m=S.ue.children.find(c=>c.name==='Contact shadow');
   if(!m)return resolve(null);const meas=()=>{let c=0;for(let i=0;i<4;i++){R.info.reset();R.render(S.ue,g.debug.camera);c+=R.info.render.calls}return c/4};
   const a=meas();m.visible=false;const b=meas();m.visible=true;
   window.skyRenderQuality.select('minimum');setTimeout(()=>{const lo=m.visible;window.skyRenderQuality.select('high');setTimeout(()=>resolve({delta:a-b,tris:window.skyContactShadow.triangles,runs:window.skyContactShadow.runs,hiddenLowest:!lo,backOn:m.visible}),50)},50)}));
  summary.contact=contact;
  assert.ok(contact,'contact shadow mesh exists');
  assert.ok(contact.delta>=0&&contact.delta<=1.01,'contact shadow costs at most one draw call: '+contact.delta);
  // 12/30：3000 → 3200。通り抜けに横の口を付けて、柱の足元が増えた（3,010。1 つのメッシュのまま）
  assert.ok(contact.tris>100&&contact.tris<=3200,'contact shadow triangles: '+contact.tris);
  assert.equal(contact.hiddenLowest,true,'contact shadow is hidden in the lowest render quality');assert.equal(contact.backOn,true);
  // 4. darkness: the fixed views stay readable
  summary.dark=[];const noonDark=[];
  for(const view of VIEWS){const a=await dark(noon.p,view),b=await dark(dusk.p,view),c=await dark(dawn.p,view);noonDark.push(a);summary.dark.push([+a.toFixed(3),+b.toFixed(3),+c.toFixed(3)]);
   assert.ok(b<=.2&&b-a<.12,`dusk is too dark in a fixed view (${JSON.stringify(view)}): noon ${a} -> dusk ${b}`);
   assert.ok(c<=.2&&c-a<.12,`dawn is too dark in a fixed view (${JSON.stringify(view)}): noon ${a} -> dawn ${c}`);}
  {const h=await hallDark(dawn.p);summary.hall=[+h.toFixed(3)];assert.ok(h<=.2,`the hall is too dark at dawn: ${h}`);}
  for(const o of [noon,dusk,dawn])assert.deepEqual(o.errors,[],'no page errors');
  // switches that remove things, checked one page at a time at the end (five live pages at once starve the software GPU)
  for(const o of [noon,dusk,dawn])await o.ctx.close();
  // 4b. every difficulty's first second (dawn.js: Hard starts at the darkest point of the night, Normal and Easy part-way
  // along; the run is held at 0 s) keeps the town as readable as noon
  summary.night={};
  for(const [diff,start] of [['hard',0],['normal',.18],['easy',.4]]){
   const night=await open(browser,base,'',diff);
   const at=await night.p.evaluate(()=>{setInterval(()=>{window.__skyInternals.z.t=0;window.__skyInternals.c.invuln=1e9},30);return new Promise(r=>setTimeout(()=>r(window.skyDawnClock?.progress()),400))});
   assert.ok(Math.abs(at-start)<.02,`${diff} starts at ${start} of the night: ${at}`);
   assert.equal(await night.p.evaluate(()=>window.skyFarScenery.moon.visible&&window.skyFarScenery.lights.visible),true,`the moon and the far windows are out at the ${diff} start`);
   summary.night[diff]=[];
   for(const [i,view] of VIEWS.entries()){const n=await dark(night.p,view);summary.night[diff].push(+n.toFixed(3));
    assert.ok(n<=.2&&n-noonDark[i]<.12,`the ${diff} start is too dark in a fixed view (${JSON.stringify(view)}): noon ${noonDark[i]} -> ${n}`);}
   {const h=await hallDark(night.p);summary.hall.push(+h.toFixed(3));assert.ok(h<=.2,`the hall is too dark at the ${diff} start: ${h}`);}
   assert.deepEqual(night.errors,[],`no page errors (${diff} start)`);await night.ctx.close();
  }
  const nocontact=await open(browser,base,'&contact=0');
  assert.equal(await nocontact.p.evaluate(()=>window.__skyInternals.ue.children.some(c=>c.name==='Contact shadow')),false,'?contact=0 removes the contact shadow');
  assert.deepEqual(nocontact.errors,[],'no page errors (contact=0)');await nocontact.ctx.close();
  const before=await open(browser,base,'&clock=0&farLands=0');
  assert.deepEqual(await before.p.evaluate(()=>[!!window.skyFarScenery.lands,window.skyFarScenery.villages,window.__skyInternals.ue.children.some(c=>c.name==='Moon')]),[false,3,false],'?farLands=0 is the land before 12/24');
  assert.deepEqual(before.errors,[],'no page errors (farLands=0)');await before.ctx.close();
  const noscenery=await open(browser,base,'&scenery=0');
  assert.deepEqual(await noscenery.p.evaluate(()=>['Far scenery','Far skyline'].map(n=>window.__skyInternals.ue.children.some(c=>c.name===n))),[false,true],'?scenery=0 brings the old skyline back');
  assert.deepEqual(noscenery.errors,[],'no page errors (scenery=0)');await noscenery.ctx.close();
  console.log(JSON.stringify(summary));console.log('PASS mood: noon unchanged, dusk/dawn light, three cheap meshes, switches, readable darkness');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
