// 坂を上って来る追手へ、滑って下りる（飛び込み）・走って下りる：噛まれた回・落ちた回・下まで着いた回
//   node tools/town-line/ramp.cjs（?line=1、設計書 7 章）
const { open } = require('../temple/harness.cjs');
(async()=>{for(const lv of ['normal','hard']){const {page,close,errors}=await open({page:'index.html',port:9558,difficulty:lv,query:'&line=1&campRush=0&returnRush=0&loopRush=0&unlock=all&manualFire=1',viewport:{width:480,height:270}});
await page.addScriptTag({path:__dirname+'/../flow/lib.js'});
for(const how of ['dive','walk'])console.log(lv,how,JSON.stringify(await page.evaluate(how=>{const g=__game,c=g.P,res={down:0,up:0,bit:0,fell:0,n:0,other:0};
for(let k=0;k<12;k++){let v=(1000+k*7919)>>>0;Math.random=()=>((v=(Math.imul(v,1664525)+1013904223)>>>0)/4294967296);g.startGame();Object.assign(g.S,{autoFire:false,sendLog:false});for(let i=0;i<700&&!(c.onGround&&g.GAME.t>.5);i++)g.frameOnce(1/60);
g.placeAt({x:44,y:14.4,z:-8.5,yaw:0});c.vel.set(0,0,0);for(let i=0;i<600&&!g.zombies.some(z=>!z.dead&&!z.remove&&z.pos.x<36&&z.pos.x>16&&Math.abs(z.pos.z+8)<1&&z.pos.y>9);i++){c.life=9;c.invuln=g.time+1;for(const q in F.K)F.K[q]=false;g.frameOnce(1/60)}
const on=g.zombies.some(z=>!z.dead&&!z.remove&&z.pos.x<37&&z.pos.x>15&&Math.abs(z.pos.z+8)<1&&z.pos.y>8.5);if(!on)continue;res.n++;c.life=9;c.invuln=0;const L=c.life,n0=g.stats.towerTunnel|0,f0=g.stats.falls|0;let done='';skyTownLine.last=g.GAME.t;
for(let i=0;i<480&&!done;i++){F.K.KeyW=true;c.yaw=F.yawTo(-6,(-8-c.pos.z)*.9);if(how==='dive'&&skyTownLine.canDive())c.jumpBuf=.15;g.frameOnce(1/60);if((g.stats.towerTunnel|0)>n0)done='up';else if((g.stats.falls|0)>f0)done='fell';else if(c.pos.x<8&&c.onGround)done='down'}
if(c.life<L)res.bit++;res[done||'other']++}F.K.KeyW=false;return res},how)));if(errors.filter(e=>!/404/.test(e)).length)console.log(errors.slice(0,2));await close()}})();
