// 「行き先がある間は縁のブレーキを切る」を、縁の手前 d m まで続けてから戻すと、止まれるか。 node tools/gap/brake.cjs town|temple  → out/brake-<名前>.json
//   走るだけの跳びは、行き先がある間ブレーキを切る（flow-feel.js の armed と同じ）。行き先が直前で消えた時に、縁から走り出ないかを見る。
//   場所：何も無い縁（sites.cjs の voidLips から sim.cjs と同じ間引き）のうち、助走が 2.5 m 以上取れて、ふつうに走ると縁で止まる所（縁の先 1 m 以内で止まる。歩いて先へ進める所は除く）。
//   12/24：旧市街 115・寺 92 か所 × 9 通りで、落ちた走りは 0（縁のブレーキは速さを 1 コマで抑える＝edge-assist.js の steer）。0.8 m より近くで戻すと、数か所で縁の先の細い切れ目を歩いて越えた（落ちてはいない）。
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html',DS=[.1,.2,.3,.4,.6,.8,1.0,1.2,1.6];
(async()=>{
  const scan=JSON.parse(fs.readFileSync(`sites-${name}.json`));
  const V=scan.voidLips.filter(v=>v[4]<=30),every=Math.max(1,Math.floor(V.length/300)),pick=V.filter((_,i)=>i%every===0).map((v,i)=>({id:'v'+i,kind:'void',lip:[v[0],v[1],v[2]],k:v[3],across:99,depth:0,dy:-99,t:-99}));
  const {page,close,errors}=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0',port:+process.env.PORT||8977,difficulty:'normal'});
  await page.addScriptTag({path:path.join(__dirname,'page.js')});await page.evaluate(()=>AJ.setup());const rows=[];
  for(let i=0;i<pick.length;i+=30){const part=pick.slice(i,i+30);rows.push(...await page.evaluate(([part,DS])=>{const g=__game,c=__skyInternals.c,adv=g.advance;return part.map(s=>{
    const a0=s.k*2*Math.PI/AJ.DIRS,dx=Math.cos(a0),dz=Math.sin(a0),[lx,,lz]=s.lip;
    const base=AJ.run(s,'none',{});if(base.why!=='stay'||base.back<2.5||base.endAlong>1)return null;
    const row={id:s.id,lip:s.lip,k:s.k,back:base.back,d:{}};
    for(const d of DS){let speed=0;g.advance=dt=>{const dist=(lx-c.pos.x)*dx+(lz-c.pos.z)*dz;const on=dist>d;if(on)speed=Math.hypot(c.vel.x,c.vel.z);AJ.P2.armed=on;return adv(dt)};   // 縁まで d m より遠い間だけ、印を立てる（＝ブレーキを切る）
      let r;try{r=AJ.run(s,'none',{})}finally{g.advance=adv;AJ.P2.armed=false}row.d[d]={why:r.why,endAlong:r.endAlong,endY:r.endY,speed:+speed.toFixed(2)}}
    return row}).filter(Boolean)},[part,DS]))}
  fs.writeFileSync(`brake-${name}.json`,JSON.stringify(rows));
  console.log(name,'何も無い縁（ふつうに走ると止まる・助走 2.5 m 以上）',rows.length,'か所');
  const kind=x=>x.why!=='stay'&&x.why!=='walked'?'fell':x.endAlong<=1?'stop':'on';   // 止まった／縁の先へ歩いて進んだ（落ちていない）／落ちた
  for(const d of DS){const c={stop:0,on:0,fell:0};for(const r of rows)c[kind(r.d[d])]++;console.log(`  縁の ${d.toFixed(1)} m 手前までブレーキを切る：止まった ${c.stop}・先へ歩いた ${c.on}・落ちた ${c.fell}（${rows.length} か所）`,c.fell?rows.filter(r=>kind(r.d[d])==='fell').slice(0,4).map(r=>r.id+':'+r.d[d].why).join(' '):'')}
  if(errors.length)console.log(errors.slice(0,3));await close();
})().catch(e=>{console.error(e);process.exit(1)});
