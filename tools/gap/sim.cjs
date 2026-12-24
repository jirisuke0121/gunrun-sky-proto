// 2) 場所ごとに、入力を変えて実ゲームで走らせる。 node tools/gap/sim.cjs town|temple   → out/sim-<名前>.json
//    1 マップ 約 40 分。LIMIT=30 で 30 か所だけ・FROM=500 で 500 番めから・EVERY=5 で 5 か所に 1 つ（道具の確かめ・順番を変えても同じ結果かを見る・切り替えの効き目を抜き取りで見る）。ONLY=r0,r15 で入力をしぼる（前の結果に足す）。
//    SAVE=trick QUERY='&gapTrick=1' ONLY=lip,e1 … 本物の決め技で、手で押す 2 通りだけ → out/trick-<名前>.json（設計書 4.12）。
//    入力の名前：
//      none      押さない（自動も切）＝歩いて進める所・止まる所を分ける
//      auto a±15 a±30   今の自動（flow-feel.js、12/22 の決まり）を全員に。±15°・±30° ずらして入る
//      lip e1    手で押す：縁の 0.25 m 手前／1 m 手前
//      fast      縁で 7.5 m/s にして、ふつうに跳ぶ（速さだけ足すとどうなるか）
//      plan      手で縁から押す＋着く所を決める（ふつうの高さの弧）
//      q0 q±15 q±30    案 A：走るだけ・ふつうの高さの弧（仕掛け・梁の決まりなし）
//      r0 r±15 r±30    案 B：走るだけ・走りの速さの弧＋仕掛けの道・途中の梁を避ける（設計書の本体）
//      g0 g±15 g±30    本物の走るだけの跳び（gap-auto.js）。QUERY='&gapAuto=1' の時だけ。例：SAVE=auto QUERY='&gapAuto=1' ONLY=g0,g15,g-15,g30,g-30
//      （どれも QUERY に &rushAll=1 を足すと、決め技の勢いが続いている 7.5 m/s の人で走る。縁で止まれるか・走るだけの跳びが着くか）
//      j12 j03   ジャスト：縁の 1.2 m／0.3 m 手前で押す（簡易版。場所の代表の着地点へ跳ぶ）
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html';
const B={arc:'run',gadgets:true,ledges:true,margin:.5},t15=.262,t30=.524;
const NOW=[['auto','auto',{}],['a15','auto',{turn:t15}],['a-15','auto',{turn:-t15}],['a30','auto',{turn:t30}],['a-30','auto',{turn:-t30}]];
const A=[['q0','p2',{}],['q15','p2',{turn:t15}],['q-15','p2',{turn:-t15}],['q30','p2',{turn:t30}],['q-30','p2',{turn:-t30}]];
const R=[['r0','p2',{...B}],['r15','p2',{...B,turn:t15}],['r-15','p2',{...B,turn:-t15}],['r30','p2',{...B,turn:t30}],['r-30','p2',{...B,turn:-t30}]];
const REAL=[['g0','real',{}],['g15','real',{turn:t15}],['g-15','real',{turn:-t15}],['g30','real',{turn:t30}],['g-30','real',{turn:-t30}]];
const HAND=[['lip','press',{p:.25}],['e1','press',{p:1}],['plan','plan',{p:.25}],['j12','just',{p:1.2}],['j03','just',{p:.3}]];
const FULL=[['none','none',{}],...NOW,...HAND,['fast','fast',{}],...A,...R];
const MODES={level:FULL,up:FULL,crack:FULL,down:FULL,drop:FULL,far:[['none','none',{}],NOW[0],HAND[0],['fast','fast',{}],A[0],R[0]],void:[NOW[0],['press','press',{p:.25}],A[0],R[0]]};
if(/gapAuto=1/.test(process.env.QUERY||''))for(const k of Object.keys(MODES))MODES[k]=[...MODES[k],...(k==='far'||k==='void'?REAL.slice(0,1):REAL)];   // 本物の走るだけの跳び（gap-auto.js）
const only=process.env.ONLY?new Set(process.env.ONLY.split(',')):null,save=process.env.SAVE||'sim';   // SAVE=trick：結果を trick-<名前>.json に書く（sim-<名前>.json に足さない）
if(only)for(const k of Object.keys(MODES))MODES[k]=MODES[k].filter(m=>only.has(m[0]));
(async()=>{
  const scan=JSON.parse(fs.readFileSync(`sites-${name}.json`)),out=only&&fs.existsSync(`${save}-${name}.json`)?JSON.parse(fs.readFileSync(`${save}-${name}.json`)):{name,sites:{},voids:[]};const t0=Date.now();
  // ページは REOPEN か所ごとに開き直す（走りごとにゲームを始め直すので、長く開いたままだと重くなる。結果は順番によらないので、開き直しても同じ）
  let S=null,since=0,runs=0;const errors=[],tally={B:{skipped:{},arcs:{}},A:{skipped:{},arcs:{}}},REOPEN=+process.env.REOPEN||120;
  const bank=async()=>{if(!S)return;const t=await S.page.evaluate(()=>AJ.P2.tallies||{});for(const k of ['A','B'])for(const f of ['skipped','arcs'])for(const [key,v] of Object.entries(t[k]?.[f]||{}))tally[k][f][key]=(tally[k][f][key]||0)+v;errors.push(...S.errors);await S.close();S=null};
  const boot=async()=>{await bank();S=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0',port:+process.env.PORT||8976,difficulty:'normal'});
    await S.page.addScriptTag({path:path.join(__dirname,'page.js')});await S.page.evaluate(()=>{AJ.setup();Object.assign(AJ.P2,{fan:[0,10,-10,20,-20,30,-30],down:3.05,lowFan:15,up:.6,minDepth:.9})});since=0};
  const chunk=async(items,fn)=>{for(let i=0;i<items.length;i+=40){const part=items.slice(i,i+40);if(!S||since>=REOPEN){await boot();if(runs)console.log(name,'…',runs,'本',((Date.now()-t0)/1000).toFixed(0),'秒')}since+=part.length;const res=await S.page.evaluate(([part,MODES])=>part.map(s=>{const row={};for(const [label,mode,opt] of MODES[s.kind]){try{row[label]=AJ.run(s,mode,opt)}catch(e){row[label]={why:'error',msg:String(e&&e.stack||e).slice(0,300)};__skyInternals.keys.KeyW=false;try{AJ.place([s.lip[0],s.lip[1]+.01,s.lip[2]],0)}catch{}}}row.area=AJ.area(s.lip[0],s.lip[1],s.lip[2]);return row}),[part,MODES]);part.forEach((s,j)=>fn(s,res[j]));runs+=part.reduce((n,s)=>n+MODES[s.kind].length,0)}};
  const from=+process.env.FROM||0,nth=+process.env.EVERY||1,cut=a=>(process.env.LIMIT||from?a.slice(from,process.env.LIMIT?from+ +process.env.LIMIT:undefined):a).filter((_,i)=>i%nth===0);
  const sites=cut(scan.sites);
  await chunk(sites,(s,row)=>{out.sites[s.id]=Object.assign(out.sites[s.id]||{},row)});
  // 何も無い縁：自然な線（縁の外向きから 30° 以内）から 300 本ほど（決まった間引き）
  const V=scan.voidLips.filter(v=>v[4]<=30),every=Math.max(1,Math.floor(V.length/300)),pick=V.filter((_,i)=>i%every===0).map((v,i)=>({id:'v'+i,kind:'void',lip:[v[0],v[1],v[2]],k:v[3],across:99,depth:0,dy:-99,t:-99}));
  await chunk(cut(pick),(s,row)=>{const i=+s.id.slice(1);out.voids[i]=Object.assign(out.voids[i]||{lip:s.lip,k:s.k},row)});
  await bank();out.p2=tally.B;out.p2A=tally.A;   // 見送った向き・弧の数（案 B／案 A）
  fs.writeFileSync(`${save}-${name}.json`,JSON.stringify(out));
  console.log(name,'走らせた数',runs,'秒',((Date.now()-t0)/1000).toFixed(0),JSON.stringify(out.p2),'ページのエラー',errors.slice(0,3));
})().catch(e=>{console.error(e);process.exit(1)});
