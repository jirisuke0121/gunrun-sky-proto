// 自力で出られない所（人がよじ登れる 3.25 m・跳び移り・降りる だけで、いちばん広い床へ戻れない足場点）を洗い出す。
//   node tools/stuck/pits.cjs [追加のクエリ]     ROOT=<前の版>
// 経路の網だけで疑わしい所を拾い、1 点ずつ実ゲームで 16 向きに走って跳んで、出られるかを確かめる。
const {open}=require('./probe.cjs');
(async()=>{const {chromium}=require('playwright');const {browser,server,page}=await open(chromium,process.argv[2]||'');
try{const r=await page.evaluate(()=>{const g=__game,N=g.NAV.nodes,E=g.NAV.E,out=N.map(()=>[]);
 for(const e of E)if(e.to!=null&&e.to>=0&&N[e.to].y-N[e.from].y<=3.25)out[e.from].push(e.to);
 const inn=N.map(()=>[]);out.forEach((a,i)=>a.forEach(j=>inn[j].push(i)));
 // 地面の最大のかたまりへ戻れる点
 let seed=N.reduce((b,n,i)=>Math.hypot(n.x+37,n.y,n.z+4)<Math.hypot(N[b].x+37,N[b].y,N[b].z+4)?i:b,0);const ok=new Uint8Array(N.length),q=[seed];ok[seed]=1;while(q.length){for(const j of inn[q.pop()])if(!ok[j]){ok[j]=1;q.push(j);}}
 const bad=[];N.forEach((n,i)=>{if(!ok[i])bad.push(i);});const seen=new Set(),groups=[];for(const i of bad){if(seen.has(i))continue;const m=[],s=[i];seen.add(i);while(s.length){const u=s.pop();m.push(u);for(const v of [...out[u],...inn[u]])if(!ok[v]&&!seen.has(v)){seen.add(v);s.push(v);}}groups.push(m);}
 const c=g.P,dt=1/60,key=(code,t)=>dispatchEvent(new KeyboardEvent(t,{code}));
 return groups.map(m=>{let esc=0,runs=0,best=-99,how='';for(const i of m.slice(0,4))for(let k=0;k<16;k++)for(const j of[4,14,26]){const a=k*Math.PI/8;__put(N[i].x,N[i].y+.02,N[i].z,Math.atan2(-Math.cos(a),-Math.sin(a)));const y0=c.pos.y;key('KeyW','keydown');for(let f=0;f<130;f++){if(f%34===j)key('Space','keydown');if(f%34===j+6)key('Space','keyup');g.advance(dt);}key('KeyW','keyup');key('Space','keyup');runs++;if(!c.onGround)continue;const d=Math.hypot(c.pos.x-N[i].x,c.pos.z-N[i].z);let w=-1,bd=2;N.forEach((n,q)=>{const e=Math.hypot(n.x-c.pos.x,(n.y-c.pos.y)*2,n.z-c.pos.z);if(e<bd){bd=e;w=q;}});if(w>=0&&ok[w]&&d>1.2){esc++;how=[c.pos.x,c.pos.y,c.pos.z].map(v=>v.toFixed(1)).join();}}
  return{n:m.length,at:m.slice(0,5).map(i=>[N[i].x,+N[i].y.toFixed(1),N[i].z]),runs,esc,how};});});
 r.sort((a,b)=>a.esc/a.runs-b.esc/b.runs);for(const p of r)console.log(p.esc?'出られる':'★出られない',`${p.esc}/${p.runs}`,'点',p.n,JSON.stringify(p.at),p.how);console.log('出られない所',r.filter(p=>!p.esc).length);
}finally{await browser.close();server.kill();}})().catch(e=>{console.error(e);process.exit(1);});
