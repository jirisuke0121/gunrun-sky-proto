// STEP 1 の確かめ：本物の部品（gap-trick.js の planRun）が、試作（page.js の P2）と同じ瞬間に同じ所を選ぶか。
//   node tools/gap/plan-check.cjs town|temple   （sites-<名前>.json の全場所を r0・r±15・r±30 で走らせ、毎コマ突き合わせる）→ out/plan-<名前>.json。EVERY=10 で抜き取り
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html',nth=+process.env.EVERY||1;process.env.QUERY='&gapAuto=1';
(async()=>{
  const scan=JSON.parse(fs.readFileSync(`sites-${name}.json`)),items=scan.sites.filter((_,i)=>i%nth===0),sum={n:0,none:0,same:0,diff:0,why:{},list:[]};let S=null;const t0=Date.now(),errors=[];
  for(let i=0;i<items.length;i+=40){
    if(i%120===0){if(S){errors.push(...S.errors);await S.close()}S=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0',port:+process.env.PORT||8971,difficulty:'normal'});
      await S.page.addScriptTag({path:path.join(__dirname,'page.js')});await S.page.evaluate(async()=>{AJ.setup();Object.assign(AJ.P2,{fan:[0,10,-10,20,-20,30,-30],down:3.05,lowFan:15,up:.6,minDepth:.9});
        const src=performance.getEntriesByType('resource').map(e=>e.name).find(n=>/\/gap-trick\.js/.test(n));AJ.P2.planRun=(await import(src)).planRun})}
    const r=await S.page.evaluate(part=>{AJ.P2.check={n:0,none:0,same:0,diff:0,why:{},list:[]};const by=[];for(const s of part)for(const turn of s.kind==='far'?[0]:[0,.262,-.262,.524,-.524]){const d0=AJ.P2.check.diff;AJ.run(s,'p2',{arc:'run',gadgets:true,ledges:true,margin:.5,turn});if(AJ.P2.check.diff>d0)by.push([s.id,s.kind,turn,AJ.P2.check.diff-d0])}return{...AJ.P2.check,by}},items.slice(i,i+40));
    for(const k of['n','none','same','diff'])sum[k]+=r[k];for(const[k,v]of Object.entries(r.why))sum.why[k]=(sum.why[k]||0)+v;sum.list.push(...r.list);(sum.by||=[]).push(...r.by)}
  errors.push(...S.errors);await S.close();fs.writeFileSync(`plan-${name}.json`,JSON.stringify(sum));console.log(name,'比べたコマ',sum.n,'どちらも出さない',sum.none,'同じ',sum.same,'違う',sum.diff,JSON.stringify(sum.why),'違った走り',sum.by.length,'秒',((Date.now()-t0)/1000).toFixed(0),errors.slice(0,3));
})().catch(e=>{console.error(e);process.exit(1)});
