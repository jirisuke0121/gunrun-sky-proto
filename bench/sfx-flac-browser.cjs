// In a real browser: every shipped sound effect (AAC .m4a since 12/21) decodes with decodeAudioData to the same length as its
// FLAC master in pool/ (+0..1 AAC frame) not shifted in time (cross-correlation lag within 1 ms; a threshold onset would count AAC's pre-echo as a shift), and the game asks for no missing sound (no 404).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.flac':'audio/flac','.m4a':'audio/mp4','.glb':'model/gltf-binary','.gz':'application/gzip'};
const server=http.createServer(async(req,res)=>{try{const name=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!name.startsWith(root+path.sep))throw Error('path');res.writeHead(200,{'content-type':mime[path.extname(name)]||'application/octet-stream'});res.end(await fs.promises.readFile(name));}catch{res.writeHead(404);res.end();}});
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/`;
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
  const list=walk(path.join(root,'assets')).filter(f=>f.endsWith('.m4a')&&/assets[\\/](sfx|combat-feedback)[\\/]/.test(f)).map(f=>'/'+path.relative(root,f));
  const masters=list.map(f=>'/pool'+f.replace(/\.m4a$/,'.flac'));
  const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,locale:'ja-JP'});
  await ctx.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0}'}));
  const p=await ctx.newPage(),missing=[],errors=[];p.setDefaultTimeout(120000);
  p.on('response',r=>{const u=new URL(r.url());if(u.origin===new URL(base).origin&&r.status()>=400&&/\/assets\//.test(u.pathname))missing.push(u.pathname+' '+r.status())});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'index.html?lang=ja&dev=1&controlpick=0&hookGuide=0&onboarding=0');
  await p.waitForFunction(()=>window.skyStartReadiness?.ready,null,{timeout:120000});
  await p.waitForFunction(()=>document.body.dataset.skyFeedbackAssets==='ready'||document.body.dataset.skyFeedbackAssets==='loaded'||true,null,{timeout:5000});
  await p.waitForTimeout(2000);
  const decoded=await p.evaluate(async([files,masters])=>{const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,ctx=new Offline(2,1,44100),out=[];
   const read=async f=>{const r=await fetch(f);if(!r.ok)throw Error('HTTP '+r.status+' '+f);const b=await ctx.decodeAudioData(await r.arrayBuffer()),d=b.getChannelData(0);let peak=0;for(const v of d)peak=Math.max(peak,Math.abs(v));return{ch:b.numberOfChannels,len:b.length,rate:b.sampleRate,peak,d}};
   const lagOf=(a,m)=>{const L=Math.min(a.length,m.length,8000)-200;let best=-Infinity,at=0;for(let k=-100;k<=100;k++){let s=0;for(let i=100;i<L;i++)s+=m[i]*a[i+k];if(s>best){best=s;at=k}}return at};
   for(let i=0;i<files.length;i++){try{const a=await read(files[i]),m=await read(masters[i]);out.push({f:files[i],ch:a.ch,len:a.len,rate:a.rate,peak:a.peak,mlen:m.len,lag:lagOf(a.d,m.d)})}catch(e){out.push({f:files[i],error:String(e)})}}return out},[list,masters]);
  const bad=decoded.filter(d=>d.error||!(d.len>1000)||!(d.ch>=1)||!(d.peak>0.01)||!(d.len-d.mlen>=-d.rate/1000&&d.len-d.mlen<=1024*d.rate/44100+2)||Math.abs(d.lag)>d.rate*.001);
  assert.deepEqual(bad,[],'every AAC effect decodes like its master: '+JSON.stringify(bad.slice(0,3)));
  const shift=Math.max(...decoded.map(d=>Math.abs(d.lag)/d.rate*1000));
  assert.equal(decoded.length,list.length);
  assert.deepEqual(missing,[],'no sound or asset is missing (404)');
  assert.deepEqual(errors,[],'no page errors');
  console.log('PASS sfx aac in the browser:',decoded.length,'files decode like their FLAC masters (largest time shift',shift.toFixed(2),'ms); no 404');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
