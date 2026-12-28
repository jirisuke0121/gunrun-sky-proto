// 物と物の間の「通れそうで通れない／入ると抜けにくい」すき間を、町ぜんたいで洗い出す（旧市街）。docs/SNAG_PASS_2026-12-28.md
//   node tools/stuck/slits.cjs 出力.json [追加のクエリ]     0.1 m の格子。体は 0.64 m 角・高さ 1.75 m。
//   slit＝幅 0.1〜0.64 m のすき間（体は入らないが、見た目は通れそう。前後に床がある）
//   nook＝体は入るが行き止まり：幅 1.5 m 以下・奥行き 0.7 m 以上で、出入りが 1 方向だけ（奥の壁は 3.25 m までによじ登れる物が無い）
const fs=require('fs'),{open}=require('./probe.cjs');
(async()=>{const {chromium}=require('playwright');const {browser,server,page}=await open(chromium);
try{const r=await page.evaluate(()=>{const s=__skyInternals,G=.1,R=v=>Math.round(v*100)/100;
 const levels=[...new Set(__nodes.map(n=>Math.round(n[1]*20)/20))];const out={slit:[],nook:[]};
 const solid=(x,z,y,r)=>!s.oe(x,y+.45,z,r,1.2);
 const floor=(x,z,y)=>s.near(x-.05,z-.05,x+.05,z+.05).some(b=>!b.off&&b.solid!==false&&x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ&&b.maxY<=y+.44&&b.maxY>=y-.45);
 const climb=(x,z,y)=>{let top=-1e9;for(const b of s.near(x-.05,z-.05,x+.05,z+.05))if(!b.off&&x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ&&b.minY<y+3.3)top=Math.max(top,b.maxY);return top-y;};
 const seen=new Set();
 for(const [nx,ny,nz] of __nodes){if(Math.abs(nx)>75||Math.abs(nz)>45||ny<-6)continue;
  for(let ix=-5;ix<5;ix++)for(let iz=-5;iz<5;iz++){const x=nx+ix*G+.05,z=nz+iz*G+.05,k=Math.round(x*20)+','+Math.round(z*20)+','+Math.round(ny*2);if(seen.has(k))continue;seen.add(k);
   if(!floor(x,z,ny))continue;const thin=!solid(x,z,ny,.04);if(!thin)continue;const body=!solid(x,z,ny,.32);
   for(const [ax,az] of [[1,0],[0,1]]){ // すき間の幅の向き
    let a=0,b=0;while(a<1.6&&!solid(x+ax*a,z+az*a,ny,.02))a+=.05;while(b<1.6&&!solid(x-ax*b,z-az*b,ny,.02))b+=.05;const w=a+b;if(a>=1.6||b>=1.6)continue;
    if(!body&&w<.64&&w>.1){const f=(q)=>{for(let d=.2;d<=1.8;d+=.1){const px=x+az*d*q,pz=z+ax*d*q;if(!solid(px,pz,ny,.32)&&floor(px,pz,ny))return d;if(solid(px,pz,ny,.04))return 0;}return 0;};const f1=f(1),f2=f(-1);if(f1||f2)out.slit.push([R(x),R(ny),R(z),R(w),ax?'x':'z',f1&&f2?2:1]);}
    if(body&&w<1.5){const go=q=>{let d=0;while(d<4&&!solid(x+az*d*q,z+ax*d*q,ny,.32)&&floor(x+az*d*q,z+ax*d*q,ny))d+=.1;return d;};const g1=go(1),g2=go(-1);const deep=Math.max(g1,g2),shut=Math.min(g1,g2);
     if(shut<.15&&deep>=.7){const q=g1<g2?1:-1,h=climb(x+az*q*.6,z+ax*q*.6,ny);out.nook.push([R(x),R(ny),R(z),R(w),ax?'x':'z',R(deep),R(h),floor(x+az*q*.6,z+ax*q*.6,ny)?1:0]);}}
   }}}
 return out;});
 const cluster=(list,d=1.2)=>{const g=[];for(const p of list){const c=g.find(c=>c.some(q=>Math.abs(q[0]-p[0])<d&&Math.abs(q[2]-p[2])<d&&Math.abs(q[1]-p[1])<.6&&q[4]===p[4]));c?c.push(p):g.push([p]);}return g;};
 const res={slit:cluster(r.slit),nook:cluster(r.nook)};fs.writeFileSync(process.argv[2]||'slits.json',JSON.stringify(res));
 const m=(c,i)=>{const v=c.map(q=>q[i]);return `${Math.min(...v).toFixed(1)}..${Math.max(...v).toFixed(1)}`;};
 console.log('slit',res.slit.length);for(const c of res.slit)console.log(' ',c.length,'x',m(c,0),'y',c[0][1],'z',m(c,2),'幅',m(c,3),c[0][4],c.some(q=>q[5]===2)?'両側に床':'片側');
 console.log('nook',res.nook.length);for(const c of res.nook)console.log(' ',c.length,'x',m(c,0),'y',c[0][1],'z',m(c,2),'幅',m(c,3),c[0][4],'奥行',m(c,5),'奥の高さ',m(c,6),c[0][7]?'':'奥は縁');
}finally{await browser.close();server.kill();}})().catch(e=>{console.error(e);process.exit(1);});
