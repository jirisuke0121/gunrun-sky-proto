// 本物の走るだけの跳び（SAVE=auto の結果）が実際に跳んだ「踏み切り → 着く点」ごとに、追手の道のりを測る（zcheck.cjs と同じ物差し）。
//   node tools/gap/zcheck-auto.cjs town|temple → out/zcheck-auto-<名前>.json。追手の大回り（直線×2.2＋3＋20 より長い）と、着く所に経路の点が無い（1.5 m 以内）跳びを書き出す
const fs=require('fs');const {open}=require('./lib.cjs');const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html';
(async()=>{const sim=JSON.parse(fs.readFileSync(`auto-${name}.json`)),seen=new Map();
  const add=(id,m,p)=>{if(!p?.at)return;const k=[...p.at,...p.to].map(v=>Math.round(v)).join();if(!seen.has(k))seen.set(k,{id,m,at:p.at,to:p.to,gap:p.gap,dy:p.dy,deg:p.deg})};
  for(const[id,row]of Object.entries(sim.sites))for(const m of Object.keys(row))if(m[0]==='g')add(id,m,row[m].plan);sim.voids.forEach((r,i)=>r?.g0&&add('v'+i,'g0',r.g0.plan));
  const {page,close,errors}=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0',port:+process.env.PORT||8961,difficulty:'normal'});
  const res=await page.evaluate(list=>{const N=__game.NAV,nodes=N.nodes,near=(p,r,dy)=>{let b=-1,bd=r;for(const n of nodes){if(Math.abs(n.y-p[1])>dy)continue;const d=Math.hypot(n.x-p[0],n.z-p[2]);if(d<bd){bd=d;b=nodes.indexOf(n)}}return b};const by=new Map(),out=[];
    for(const o of list){o.A=near(o.at,1.3,.5);o.B=near(o.to,1.5,.6);out.push(o);if(o.A>=0&&o.B>=0)(by.get(o.B)||by.set(o.B,[]).get(o.B)).push(o)}
    const f=new Float32Array(nodes.length);for(const[B,l]of by){f.fill(Infinity);__skyInternals.decoyField(B,f);for(const o of l){const a=nodes[o.A],b=nodes[B];o.zombie=Number.isFinite(f[o.A])?+f[o.A].toFixed(1):null;o.direct=+Math.hypot(a.x-b.x,a.z-b.z).toFixed(1)}}return out},[...seen.values()]);
  fs.writeFileSync(`zcheck-auto-${name}.json`,JSON.stringify(res));const ok=res.filter(o=>o.A>=0&&o.B>=0),no=res.filter(o=>o.B<0),far=ok.filter(o=>o.zombie===null||o.zombie>o.direct*2.2+23);
  console.log(name,'跳びの組',res.length,'測れた',ok.length,'着く所に経路の点なし',no.length,'追手の回り道 20 m 超',far.length,errors.slice(0,2));for(const o of far)console.log('  大回り',o.id,o.m,JSON.stringify(o.at),'→',JSON.stringify(o.to),'幅',o.gap,'追手',o.zombie,'直線',o.direct);for(const o of no)console.log('  点なし',o.id,o.m,JSON.stringify(o.at),'→',JSON.stringify(o.to),'幅',o.gap,'高さ',o.dy);await close();
})().catch(e=>{console.error(e);process.exit(1)});
