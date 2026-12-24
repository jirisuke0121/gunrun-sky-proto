// 4) 連続で渡れる区間（リズム区間）を、実際に走らせて探す。押すのは前だけ。 node tools/gap/chains.cjs town|temple  → out/chains-<名前>.json
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html';
const RUNCHAIN=([s,fan])=>{const g=__game,I=__skyInternals,c=I.c;const a0=s.k*Math.PI/8,dx=Math.cos(a0),dz=Math.sin(a0),[lx,ly,lz]=s.lip;let back=0;
  for(let q=.1;q<=2.5;q+=.1){const x=lx-dx*q,z=lz-dz*q;if(!g.freeAt(x,ly+.05,z,.32,1.75)||!AJ.supported(x,ly+.05,z))break;back=q}if(back<.8)return null;
  AJ.place([lx-dx*back,ly+.001,lz-dz*back],Math.atan2(-dx,-dz));skyFlow.autoJump=false;AJ.PROP.on=false;Object.assign(AJ.P2,{on:true,fan,down:3.05,lowFan:15,up:.6,minDepth:.9,cool:0,plan:null,arc:'run',gadgets:true,ledges:true,margin:.5,coolTime:.15});const c0=AJ.P2.count,f0=g.stats.falls||0;
  const hops=[];let still=0,end='time',t=0,metres=0,air=false,y0=ly,minY=ly;
  for(;t<720;t++){I.keys.KeyW=true;if(skyFollowCamera.view)skyFollowCamera.view.yaw=c.yaw;const b=AJ.propose2(1/60);if(b)hops.push({t,from:[+c.pos.x.toFixed(1),+c.pos.y.toFixed(1),+c.pos.z.toFixed(1)],deg:b.deg,top:+b.T.t.toFixed(1),dist:+b.D.toFixed(1),dy:+b.dy.toFixed(1),low:b.low?1:0,gap:+b.T.r0.toFixed(1)});
    const x=c.pos.x,z=c.pos.z;g.advance(1/60);AJ.after2(1/60);const d=Math.hypot(c.pos.x-x,c.pos.z-z);metres+=d<1?d:0;minY=Math.min(minY,c.pos.y);
    if(!c.onGround&&!air)air=true;if(c.onGround&&air){air=false;if(hops.length)hops[hops.length-1].to=[+c.pos.x.toFixed(1),+c.pos.y.toFixed(1),+c.pos.z.toFixed(1)]}
    if((g.stats.falls||0)>f0||c.pos.y<ly-12){end='void';break}if(c.state!=='normal'&&c.state!=='slide'&&c.state!=='air'&&c.state!=='ledge'){end='gadget:'+c.state;break}if(window.skyLedgeHang?.active?.()){end='gadget:hold';break}if(window.skyRopeSwing?.active?.()){end='gadget:rope';break}
    if(d<.02){if(++still>=18){end='stop';break}}else still=0}
  I.keys.KeyW=false;AJ.P2.on=false;AJ.P2.plan=null;return{id:s.id,jumps:AJ.P2.count-c0,sec:+((t-still)/60).toFixed(2),metres:+metres.toFixed(1),end,endAt:[+c.pos.x.toFixed(1),+c.pos.y.toFixed(1),+c.pos.z.toFixed(1)],drop:+(ly-c.pos.y).toFixed(1),hops}};
(async()=>{
  const scan=JSON.parse(fs.readFileSync(`sites-${name}.json`));
  const {page,close,errors}=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0',port:+process.env.PORT||8982,difficulty:'normal'});
  await page.addScriptTag({path:path.join(__dirname,'page.js')});await page.evaluate(()=>AJ.setup());
  const starts=scan.sites.filter(s=>s.kind==='level'||s.kind==='down'&&s.dy>=-1.6),out={fan30:[],fan0:[]};
  for(const [key,fan] of [['fan30',[0,10,-10,20,-20,30,-30]],['fan0',[0]]])for(let i=0;i<starts.length;i+=30){const part=starts.slice(i,i+30);const r=await page.evaluate(([part,fan,fn])=>{const f=eval('('+fn+')');return part.map(s=>f([s,fan]))},[part,fan,RUNCHAIN.toString()]);out[key].push(...r.filter(Boolean))}
  fs.writeFileSync(`chains-${name}.json`,JSON.stringify(out));
  for(const key of ['fan30','fan0']){const L=out[key],h=[0,0,0,0,0,0,0];for(const r of L)h[Math.min(6,r.jumps)]++;console.log(name,key,'起点',L.length,'跳んだ回数の分布(0..6+)',h.join(' '),'奈落',L.filter(r=>r.end==='void').length,'仕掛け',L.filter(r=>r.end.startsWith('gadget')).length)}
  if(errors.length)console.log(errors.slice(0,3));await close();
})().catch(e=>{console.error(e);process.exit(1)});
