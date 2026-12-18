// 外周の北東の角から、待ちなしで跳んで空中で東の倉のフックを掛ける（ChatGPT 側の検証の道具。12/18）。QUERY=&combo=bar1 で試作の地図（足したのは QUERY と port だけ）。
const {open}=require(process.cwd()+'/tools/temple/harness.cjs');
(async()=>{const {page,close}=await open({page:'index.html',query:process.env.QUERY||'',port:+process.argv[2]||9378,viewport:{width:844,height:390}});try{
await page.addScriptTag({path:process.cwd()+'/tools/flow/lib.js'});
const x=await page.evaluate(()=>{
const {g,c,I,K,yawTo,reset,quiet,jump}=F;
const out=[];
const pos=()=>[c.pos.x,c.pos.y,c.pos.z].map(x=>+x.toFixed(2));
for(const trigger of [59.95,60.25,60.55]){
reset(61.25,3.62,-15.4,Math.PI/2);
let j=false,pressed=false,hook=false,r={trigger,start:pos(),range:I.U.hookRange},n=0;
for(let i=0;i<240;i++){
quiet();K.KeyW=!pressed;c.yaw=Math.PI/2;c.pitch=0;
if(!j&&c.onGround&&c.pos.x<=trigger){jump();j=true;r.takeoff=pos()}
if(!pressed&&j&&!c.onGround&&c.pos.x<58.2){g.frameOnce(0);const aim=g.hookTarget();if(aim&&aim[0]===36.2){c.hookPressed=true;pressed=true;r.press=pos();r.cd=c.hookCD}}
if(c.hookPressed)g.frameOnce(1/60);else g.advance(1/60);
if(c.state==='hook'){hook=true;r.hook=c.hook.slice(0,3)}
if(j&&c.onGround&&c.state!=='hook'&&(hook||i>65)){n++;if(n>10)break}else n=0
}r.end=pos();r.state=c.state;out.push(r)}
return out});console.log(JSON.stringify(x))}finally{await close()}})().catch(e=>{console.error(e);process.exit(1)})
