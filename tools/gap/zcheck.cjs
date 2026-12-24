// 追手も同じ隙間を渡れるか：場所ごとに、踏み切りの点から着く点までの「追手の道のり」を、ゲームと同じ重み（decoyField）で測る。
// tools/zombie-gaps.cjs と同じ考え方（回り道が 直線×2.2＋3＋DETOUR より長い＝追手は跳べない）。 node tools/gap/zcheck.cjs town|temple → out/zcheck-<名前>.json
const fs=require('fs');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html';
(async()=>{
  const scan=JSON.parse(fs.readFileSync(`sites-${name}.json`));
  const {page,close,errors}=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0',port:+process.env.PORT||8961,difficulty:'normal'});
  const sites=scan.sites.filter(s=>['level','crack','up','down','drop'].includes(s.kind)&&s.reach);
  const res=await page.evaluate(sites=>{const g=__game,I=__skyInternals,N=g.NAV,nodes=N.nodes,cols=N.cols,nj=N.nj,ni=N.ni;
    const nodeNear=(x,y,z)=>{let best=-1,bd=1e9;const i0=Math.round(x-N.x0),j0=Math.round(z-N.z0);for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++){if(i<0||j<0||i>=ni||j>=nj)continue;for(const id of cols[i*nj+j]){const n=nodes[id];if(Math.abs(n.y-y)>.45)continue;const d=Math.hypot(n.x-x,n.z-z);if(d<bd){bd=d;best=id}}}return bd<1.2?best:-1};
    const out=[],byB=new Map();
    for(const s of sites){const a=s.k*Math.PI/8,dx=Math.cos(a),dz=Math.sin(a),[lx,ly,lz]=s.lip;const A=nodeNear(lx-dx*.4,ly,lz-dz*.4),inset=Math.max(.35,Math.min(1,s.depth*.5)),B=nodeNear(lx+dx*(s.across+inset),s.t,lz+dz*(s.across+inset));
      const o={id:s.id,A,B};out.push(o);if(A>=0&&B>=0){if(!byB.has(B))byB.set(B,[]);byB.get(B).push(o)}}
    const field=new Float32Array(nodes.length);
    for(const [B,list] of byB){field.fill(Infinity);I.decoyField(B,field);for(const o of list){const zd=field[o.A],n1=nodes[o.A],n2=nodes[B];o.zombie=Number.isFinite(zd)?+zd.toFixed(1):null;o.direct=+Math.hypot(n1.x-n2.x,n1.z-n2.z).toFixed(1)}}
    return out},sites);
  fs.writeFileSync(`zcheck-${name}.json`,JSON.stringify(res));
  const ok=res.filter(o=>o.A>=0&&o.B>=0),far=d=>ok.filter(o=>o.zombie===null||o.zombie>o.direct*2.2+3+d).length;
  console.log(name,'場所',res.length,'点が取れた',ok.length,'回り道 8 m 超',far(8),'20 m 超',far(20),'行けない',ok.filter(o=>o.zombie===null).length,errors.slice(0,2));await close();
})().catch(e=>{console.error(e);process.exit(1)});
