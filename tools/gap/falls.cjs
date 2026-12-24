// 実プレイ（Y8、12/19〜23、イージー・ノーマル）の落下を、地図に当てて分ける。 node tools/gap/falls.cjs [クエリ] [名前]  → out/falls-<名前>.json
// 既定は、当時（11 月の版）の地図に戻すクエリ（&roofs=0&crown=0&awnings=old&gantryBase=old&deadEnds=0）と名前 old。data/falls-y8.txt は D1 から抜いた位置だけ（踏み切った床 x,y,z・落ちた所 x,z・押してからの秒）。
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const {DATA}=require('./lib.cjs');const extra=process.argv[2]??'&roofs=0&crown=0&awnings=old&gantryBase=old&deadEnds=0',tag=process.argv[3]||'old';
const rows=[];for(const line of fs.readFileSync(path.join(DATA,'falls-y8.txt'),'utf8').trim().split('\n')){const [grp,body]=line.split('\t');for(const r of body.split(';')){const [lx,ly,lz,fx,fz,ago]=r.split(',');rows.push({grp,L:[+lx,+ly,+lz],F:[+fx,+fz],ago:ago==='n'?null:+ago})}}
(async()=>{
  const {page,close,errors}=await open({page:'index.html',query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0'+extra,port:+process.env.PORT||8978,difficulty:'normal'});
  await page.addScriptTag({path:path.join(__dirname,'page.js')});
  const res=await page.evaluate(rows=>rows.map(f=>{
    const [lx,ly,lz]=f.L,dist=Math.hypot(f.F[0]-lx,f.F[1]-lz);const o={dist:+dist.toFixed(1),area:AJ.area(lx,ly,lz)};
    if(dist<.6){o.cat='E:真下';return o}
    const a0=Math.atan2(f.F[1]-lz,f.F[0]-lx);
    // 足元の床（記録は 0.1 m 丸め。高さ ±0.5）
    let y=null;for(const [ox,oz] of [[0,0],[.15,0],[-.15,0],[0,.15],[0,-.15],[.3,0],[-.3,0],[0,.3],[0,-.3]]){const t=AJ.tops(lx+ox,lz+oz).filter(t=>Math.abs(t-ly)<=.5).sort((a,b)=>Math.abs(a-ly)-Math.abs(b-ly))[0];if(t!==undefined){y=t;o.off=[ox,oz];break}}
    if(y===null){o.cat='E:床なし';return o}
    const A={x:lx+(o.off?o.off[0]:0),y,z:lz+(o.off?o.off[1]:0)};const look=turn=>{const a=a0+turn,dx=Math.cos(a),dz=Math.sin(a);let L=AJ.lipFrom(A,dx,dz,5.6);if(L&&L.wall){let y=A.y,q=0;L=null;for(;;){const nq=+(q+.1).toFixed(2);if(nq>5.6)break;const x=A.x+dx*nq,z=A.z+dz*nq;let top=-1e9;for(const t of AJ.tops(x,z))if(t<=y+.42&&t>=y-.45&&t>top)top=t;if(top<-1e8){L={s:q,y,x:A.x+dx*q,z:A.z+dz*q,over:true};break}y=top;q=nq}}if(!L)return{k:'nolip'};const T=AJ.target(L,dx,dz);if(!T)return{k:'void',s:L.s};const dy=T.t-L.y;return{k:!T.reach?'far':dy>.6?'up':T.r0<.6?(dy<-.45?'drop':'crack'):dy<-.6?'down':'level',s:L.s,r0:T.r0,dy:+dy.toFixed(1),depth:T.depth,early:L.s+T.r0+.15>AJ.reach(6,dy)}};
    const turns=[0,.196,-.196,.393,-.393,.524,-.524];const L=turns.map(look);o.straight=L[0];o.fan=L.slice(1).map(q=>q.k);
    const good=q=>q.k==='level'||q.k==='up'||q.k==='crack',lowOK=q=>q.k==='down'||q.k==='drop';
    if(L[0].k==='nolip'||L[0].k==='wall')o.cat='E:縁でない';
    else if(good(L[0]))o.cat='A:同じ高さの床がまっすぐ先';
    else if(lowOK(L[0]))o.cat='B:下の床がまっすぐ先';
    else if(L.slice(1).some(good))o.cat='C:30°以内に同じ高さの床';
    else if(L.slice(1).some(lowOK))o.cat='C2:30°以内に下の床';
    else if(L[0].k==='far'||L.slice(1).some(q=>q.k==='far'))o.cat='F:届かない床だけ';
    else o.cat='D:何も無い';
    return o}),rows);
  await close();
  rows.forEach((r,i)=>Object.assign(r,res[i]));fs.writeFileSync(`falls-${tag}.json`,JSON.stringify(rows));
  const by={};for(const r of rows){const g=r.grp.split('/')[0];by[g]=by[g]||{};by[g][r.cat]=(by[g][r.cat]||0)+1}
  for(const g in by){const n=Object.values(by[g]).reduce((a,b)=>a+b,0);console.log(tag,g,n,Object.entries(by[g]).sort().map(([k,v])=>`${k} ${v}（${(v/n*100).toFixed(0)}%）`).join(' / '))}
  if(errors.length)console.log(errors.slice(0,3));
})().catch(e=>{console.error(e);process.exit(1)});
