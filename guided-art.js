import { mergeStaticMaterialGroups } from './world-batching.js?v=20261221-coplanar-v1';
// Tutorial-only scene styling. Decorative objects never change the collision field.
(() => {
  if (!window.skyGuidedScene) return;
  const sky = window.__skyInternals, g = window.__game, T = sky.Geom, course = window.skyPracticeCourse;
  const root = new T.Group(); root.name = 'Rooftop learning district'; sky.ue.add(root);
  // One world (11/29): this course is a row of rooftops of the same fortress town above the clouds as the old town
  // (docs/WORLD_CONCEPT_2026-11-22.md): STONE for what has always stood (the blocks you run on, the high wall), PLASTER
  // between dark TIMBER for the houses, WOOD for what people added, SLATE for roofs; yellow / orange stay cues only.
  // Colours and one canvas only. ?guidedLook=sand (or ?mood=noon) is the sand-coloured box city it was before.
  const query = new URLSearchParams(location.search);
  const town = window.skyGuidedTownLook = query.get('guidedLook') !== 'sand' && query.get('mood') !== 'noon';
  const colors = town
    ? { roof:0xd9c79c, side:0xcdbfab, dark:0x4b382a, trim:0xe9b975, paint:0xf8f3df, active:0xefb453 }
    : { roof:0xd9c79c, side:0x9b8b6d, dark:0x625845, trim:0xe9b975, paint:0xf8f3df, active:0xefb453 };
  const matte = color => new T.Standard({color, roughness:.9, metalness:.04});
  const seam=matte(town?0x8f8a86:0x998f78),windows=matte(town?0x5a4334:0xc1b9a0); // town: the far bands are timber rails, not windows
  const roof = course.surfaceMaterial?.clone()||matte(colors.roof), side = matte(colors.side), dark = matte(colors.dark), trim = matte(colors.trim);
  // The paving texture is sand and the dawn light is orange: lift blue and green (a multiplier above 1) so the floor stays
  // the palest surface on screen, like the pale stone decks of the old town.
  if (town && roof.map) roof.color.setRGB(1.1, 1.2, 1.42);
  const wall = matte(town?0xbfb3a3:0x8f8267), gate = matte(town?0xb5a898:0xa49a80), vent = matte(town?0xc9bda4:0xa6a294);
  const crate = matte(0x9a7650);
  const slate = town ? matte(0x4a5f8f) : side, street = matte(town?0x55565e:0x5e7480);
  const paint = new T.Basic({color:colors.paint}), amber = new T.Basic({color:colors.active});
  const box = (w,h,d,x,y,z,mat,parent=root) => {const m=new T.Mesh(new T.Box(w,h,d),mat);m.position.set(x,y,z);m.userData.skyStaticBatch=parent===root||parent.parent===root;parent.add(m);return m;};
  // The house under each broad roof. Generated here, not a downloaded asset.
  const wc=document.createElement('canvas');wc.width=256;wc.height=256;const wctx=wc.getContext('2d');
  if(town){ // plaster between dark timber: posts, rails and a brace in one bay. No windows or doors (they would read as the real dive windows).
    wctx.fillStyle='#e0cdaa';wctx.fillRect(0,0,256,256);
    wctx.fillStyle='#d4bf9a';for(let i=0;i<40;i++)wctx.fillRect((i*97)%256,(i*57)%256,34,22);
    wctx.fillStyle='#3f2e22';
    for(const x of [0,80,168])wctx.fillRect(x,0,16,256);
    for(const y of [0,120,240])wctx.fillRect(0,y,256,16);
    wctx.save();wctx.translate(96,136);wctx.rotate(Math.atan2(104,72));wctx.fillRect(0,-7,127,14);wctx.restore();
  }else{
    wctx.fillStyle='#8b826d';wctx.fillRect(0,0,256,256);
    for(let y=12;y<250;y+=43)for(let x=12;x<250;x+=31){wctx.fillStyle=(x+y)%4?'#afa68d':'#d0c8b2';wctx.fillRect(x,y,12,21);}
  }
  const windowTexture=new T.CanvasTexture(wc), facade=new T.Standard({map:windowTexture,color:town?0xffffff:0xd9ceb1,roughness:.95});
  for(const b of sky.jn){
    if(!b.mesh)continue;
    if(b.practice==='catch-street'){b.mesh.traverse(o=>{if(o.isMesh)o.material=street;});continue;}
    b.mesh.traverse(o=>{if(o.isMesh)o.material=[side,side,roof,side,side,side];});
    if(b.practice==='run-wall'||b.swingCourse==='kick-wall')b.mesh.traverse(o=>{if(o.isMesh)o.material=wall;});
    if(b.practice==='low-gate'||b.practice==='gate-post')b.mesh.traverse(o=>{if(o.isMesh)o.material=gate;});
    if(b.practice==='trial-gate')b.mesh.traverse(o=>{if(o.isMesh)o.material=trim;});
    if(b.practice==='roof-vent')b.mesh.traverse(o=>{if(o.isMesh)o.material=vent;});
    // 12/11: the two crates of the dodge stage (guided-parry.js) are WOOD (what people added), with darker plank seams.
    if(b.practice==='parry-crate'){b.mesh.traverse(o=>{if(o.isMesh)o.material=crate;});const w=b.maxX-b.minX,d=b.maxZ-b.minZ,h=b.maxY-b.minY,x=(b.minX+b.maxX)/2,z=(b.minZ+b.maxZ)/2;
      for(let k=1;k<3;k++){const y=b.minY+h*k/3;box(w+.02,.05,d+.02,x,y,z,dark);}
      for(const sx of [-1,1])for(const sz of [-1,1])box(.09,h+.01,.09,x+sx*(w/2-.03),b.minY+h/2,z+sz*(d/2-.03),dark);}
    const broad=b.practice?.includes('roof')||b.practice==='gap-landing'||b.practice==='run-exit'||b.practice==='zip-landing'||b.practice==='blast-landing'||b.practice==='jumpgun-landing'||b.swingCourse==='upper-landing';
    if(broad&&b.maxX-b.minX>3&&b.maxZ-b.minZ>3){
      const w=b.maxX-b.minX,d=b.maxZ-b.minZ,y=b.minY;
      box(w,Math.max(1,y+8),d,(b.maxX+b.minX)/2,(y-8)/2,(b.maxZ+b.minZ)/2,facade);
      for(const z of [b.minZ+.09,b.maxZ-.09])box(w-.12,.025,.10,(b.minX+b.maxX)/2,b.maxY+.02,z,trim);
      for(const x of [b.minX+.08,b.maxX-.08])box(.10,.025,d-.12,x,b.maxY+.02,(b.minZ+b.maxZ)/2,trim);
    }
  }
  // BoxGeometry repeats side groups. Join equal materials within each mesh,
  // retaining separate occlusion surfaces without six draws for every roof.
  for(const b of sky.jn)b.mesh?.traverse(mesh=>{
    if(!mesh.isMesh||!Array.isArray(mesh.material))return;
    const geometry=mesh.geometry,materials=[],indices=[],groups=new Map();
    for(const group of geometry.groups){const material=mesh.material[group.materialIndex];if(!groups.has(material))groups.set(material,[]);for(let i=group.start;i<group.start+group.count;i++)groups.get(material).push(geometry.index.getX(i));}
    geometry.clearGroups();for(const [material,part] of groups){geometry.addGroup(indices.length,part.length,materials.length);indices.push(...part);materials.push(material);}
    geometry.setIndex(indices);mesh.material=materials;
  });
  // Small seams and rooftop equipment give the starting space a readable human scale.
  for(let x=-3;x<18;x+=2)box(.018,.008,6.3,x,2.012,0,seam);
  for(let z=-2.2;z<3;z+=1.7)box(21,.008,.018,7,2.013,z,seam);
  for(let i=0;i<5;i++)box(.84,.025,.04,-.85,2.81,2.79+i*.075,dark);
  box(.08,.08,5.8,6.5,2.72,0,side);
  // Ordered, low-detail skyline. Everything stays well outside the walking lane.
  let seed=14;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const cityMats=(town?[0xd2988c,0xd8aa7c,0xdcc48c,0xe6dac4]:[0xa69e86,0xb6ad95,0x958b76,0xc5bda6]).map(matte); // town: the plaster family of look-pass.js
  for(let x=-38;x<285;x+=13)for(const sign of [-1,1]){
    const z=sign*(16+random()*18),h=5+random()*13,w=6+random()*7,d=6+random()*7;
    const m=box(w,h,d,x+random()*4,-9+h/2,z,cityMats[Math.floor(random()*cityMats.length)]);
    box(w+.25,.35,d+.25,m.position.x,-9+h+.17,z,slate);
    if(h>11)box(w*.5,1.2,d*.42,m.position.x,-9+h+.8,z,cityMats[0]);
    // Long horizontal bands read as windows at a distance, without dozens of meshes.
    for(let k=3;k<h-1;k+=3.6)box(w*.78,.45,.03,m.position.x,-9+k,z-sign*d/2,windows);
  }
  const ramp=box(Math.hypot(12,5.2),.4,4.8,76,2.4,0,[side,side,roof,side,side,side]);ramp.rotation.z=-Math.atan2(5.2,12);

  function chevron(x,y,z,material){const group=new T.Group();group.position.set(x,y+.035,z);for(const s of [-1,1]){const stroke=box(.52,.012,.085,0,0,s*.15,material,group);stroke.rotation.y=s*.6;}root.add(group);return group;}
  for(const segment of course.paint)for(let x=segment.x1;x<segment.x2;x+=1.9)chevron(x,segment.y,segment.z,paint);
  for(const [x,y,z] of [[17,2,0],[29.1,2,0],[37.5,4.4,-1.3]])box(.10,.018,2.2,x,y+.035,z,amber);
  for(const z of [-2.6,-1.5,-.4])chevron(115,2.8,z,paint).rotation.y=-Math.PI/2;
  // A wall stencil points along the runnable face, never onto an ordinary wall.
  for(let x=38;x<47;x+=2){for(const s of [-1,1]){const stroke=box(.7,.10,.025,x,5.5+s*.18,-1.832,paint);stroke.rotation.z=-s*.5;}}
  window.skyGuidedArtBatch=mergeStaticMaterialGroups({...sky,ue:root},48,{force:true});
  const destination=new T.Group();sky.ue.add(destination);
  const plate=new T.Mesh(new T.Cylinder(.57,.57,.012,32),new T.Basic({color:0xf7f1d9,transparent:true,opacity:.78}));destination.add(plate);
  const outline=new T.Mesh(new T.Torus(.58,.025,5,32),amber);outline.rotation.x=Math.PI/2;outline.position.y=.012;destination.add(outline);
  for(const s of [-1,1]){const stroke=box(.42,.02,.075,.03,.025,s*.12,amber,destination);stroke.rotation.y=s*.6;}
  let target=[5.7,2,0],stage='controls',hidden=false;
  window.skyGuidedPresentation={target(at,id,done){target=at;stage=id;hidden=done;}};
  function frame(){
    destination.visible=g.mode==='play'&&!hidden&&!['hook','swing'].includes(stage)&&!(stage==='zip'&&g.P.state==='zip');
    for(const b of sky.jn)if(b.mesh&&!b.shape&&b.practice!=='trial-gate')b.mesh.visible=!b.off&&b.maxX>c.pos.x-45&&b.minX<c.pos.x+80;
    for(const mesh of root.children)if(mesh.geometry?.boundingSphere)mesh.visible=Math.abs(mesh.geometry.boundingSphere.center.x-c.pos.x)<110;
    destination.position.set(target[0],target[1]+.05,target[2]);
    requestAnimationFrame(frame);
  }
  const c=g.P;frame();
})();
