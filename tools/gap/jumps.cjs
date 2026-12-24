// 実プレイ（Y8、12/22〜23、イージー・ノーマル）の「地面からのジャンプ」を、地図に当てて分ける。 node tools/gap/jumps.cjs [クエリ] [名前]  → out/jumps-<名前>.json（既定は当時の地図・名前 old。data/jumps-y8.txt＝位置 x,y,z・向き・速さ）
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const {DATA}=require('./lib.cjs');const extra=process.argv[2]??'&roofs=0&crown=0&awnings=old&gantryBase=old&deadEnds=0',tag=process.argv[3]||'old';
const rows=[];for(const line of fs.readFileSync(path.join(DATA,'jumps-y8.txt'),'utf8').trim().split('\n')){const [grp,body]=line.split('\t');for(const r of body.split(';')){const [x,y,z,yaw,sp]=r.split(',').map(Number);rows.push({grp,p:[x,y,z],yaw,sp})}}
console.log('読み込み',rows.length,rows.filter(r=>r.grp==='easy').length,rows.filter(r=>r.grp==='normal').length);
(async()=>{
  const {page,close,errors}=await open({page:'index.html',query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0'+extra,port:+process.env.PORT||8990,difficulty:'normal'});
  await page.addScriptTag({path:path.join(__dirname,'page.js')});
  const res=await page.evaluate(rows=>rows.map(j=>{const g=__game,[x,y0,z]=j.p,o={};
    let y=null,ox=0,oz=0;for(const [ax,az] of [[0,0],[.15,0],[-.15,0],[0,.15],[0,-.15],[.3,0],[-.3,0],[0,.3],[0,-.3]]){const t=AJ.topsAll(x+ax,z+az).filter(t=>Math.abs(t-y0)<=.5).sort((a,b)=>Math.abs(a-y0)-Math.abs(b-y0))[0];if(t!==undefined){y=t;ox=ax;oz=az;break}}
    if(y===null){o.cat='E:床なし';return o}
    const A={x:x+ox,y,z:z+oz},dx0=-Math.sin(j.yaw),dz0=-Math.cos(j.yaw);
    const loose=(dx,dz,max)=>{let yy=A.y,q=0;for(;;){const nq=+(q+.1).toFixed(2);if(nq>max)return null;const px=A.x+dx*nq,pz=A.z+dz*nq;let top=-1e9;for(const t of AJ.topsAll(px,pz))if(t<=yy+.42&&t>=yy-.45&&t>top)top=t;if(top<-1e8)return{s:q,y:yy,x:A.x+dx*q,z:A.z+dz*q};yy=top;q=nq}};
    const look=turn=>{const c=Math.cos(turn),s=Math.sin(turn),dx=dx0*c-dz0*s,dz=dx0*s+dz0*c;const L=loose(dx,dz,3.2);if(!L)return{k:'none'};const T=AJ.target(L,dx,dz,9.6);if(!T)return{k:'void',s:L.s};const dy=T.t-L.y;return{k:!T.reach?'far':dy>.6?'up':T.r0<.6?(dy<-.45?'drop':'crack'):dy<-.6?'down':'level',s:L.s,r0:T.r0,dy:+dy.toFixed(1),depth:T.depth}};
    const turns=[0,.262,-.262,.524,-.524],L=turns.map(look);o.s=L[0].s??null;o.fan=L.map(q=>q.k);
    // 縁が無い：前に段（登り）があるか
    if(L[0].k==='none'){let rise=null;for(let q=.3;q<=2.6;q+=.1){const px=A.x+dx0*q,pz=A.z+dz0*q;const up=AJ.topsAll(px,pz).filter(t=>t>A.y+.45&&t<=A.y+3.3).sort((a,b)=>a-b)[0];if(up!==undefined&&!g.freeAt(px,A.y+.3,pz,.28,1.2)){rise=+(up-A.y).toFixed(1);break}}o.rise=rise;o.cat=rise!==null?'M2:段差の前（登り）':'M1:床の途中';return o}
    const lv=q=>q.k==='level'||q.k==='up'||q.k==='crack',lo=q=>q.k==='down'||q.k==='drop';
    if(lv(L[0]))o.cat=L[0].k==='up'?'A2:上の床へ渡る':'A1:同じ高さへ渡る';
    else if(lo(L[0]))o.cat=-L[0].dy<=3.05?'B1:下の床へ（3 m まで）':'B2:下の床へ（3 m より深い）';
    else if(L.slice(1).some(lv))o.cat='C1:30°以内に同じ高さの床';
    else if(L.slice(1).some(lo))o.cat='C2:30°以内に下の床';
    else if(L.some(q=>q.k==='far'))o.cat='F:届かない床だけ';
    else o.cat='D:何も無い縁';
    return o}),rows);
  await close();rows.forEach((r,i)=>Object.assign(r,res[i]));fs.writeFileSync(`jumps-${tag}.json`,JSON.stringify(rows));
  for(const g of ['easy','normal']){const sub=rows.filter(r=>r.grp===g),n=sub.length,by={};for(const r of sub)by[r.cat]=(by[r.cat]||0)+1;console.log(tag,g,n,Object.entries(by).sort().map(([k,v])=>`${k} ${v}（${(v/n*100).toFixed(0)}%）`).join(' / '))}
  if(errors.length)console.log(errors.slice(0,3));
})().catch(e=>{console.error(e);process.exit(1)});
