// 同じ橋・同じ助走で押す位置だけを変える。hookPick / 的への自動照準は使わない。
// node tools/combo-map/east-choice.cjs [ペア数] [port]   TRACE=1 OUT=... TOUCH=1
// STEP_JUMP=1 段差を跳んで避ける / CUT=1 近道を試す / SHOTS=保存先 先頭ペアの参考画像
const { open } = require('../temple/harness.cjs');
const fs = require('node:fs');
const pairs = Number(process.argv[2] || 6);
if (!Number.isInteger(pairs)||pairs<1) throw Error('ペア数は正の整数');
const touch = process.env.TOUCH === '1';
(async () => {
  const { page, close, errors } = await open({page:'index.html', difficulty:'normal', touch,
    port:Number(process.argv[3] || 9334), viewport:{width:844,height:390}});
  try {
    if (process.env.SHOTS) await page.evaluate(()=>{
      const rr=__game.debug.renderer;
      const render=rr.render,clear=rr.clear;
      window.comboShot=()=>{
        const stub=rr.render, blank=rr.clear;
        try {
          rr.render=render; rr.clear=clear;
          __game.frameOnce(0);
          return rr.domElement.toDataURL('image/jpeg',.89).split(',')[1];
        } finally { rr.render=stub;rr.clear=blank; }
      };
    });
    await page.addScriptTag({path:__dirname + '/../flow/lib.js'});
    const results = [], shots=process.env.SHOTS;
    if (shots) fs.mkdirSync(shots,{recursive:true});
    for (let n = 0; n < pairs; n++) {
      const trials = await page.evaluate(({n,trace,cut,stepJump,save}) => {
        const {g,c,I,K,reset,quiet,yawTo,jump}=F;
        const offset = n ? .30 * Math.sin(2.4*n) : 0;
        const angle = n ? 5 * Math.sin(4.1*n) : 0;
        const one = early => {
          const targetX = early ? 27 : 33.5;
          const yaw = -Math.PI/2 + angle*Math.PI/180;
          reset(19,12.02,-3.6+offset,yaw);
          const falls = g.stats.falls || 0, tunnels = g.stats.towerTunnel || 0;
          const r={n,cut,stepJump,targetX, angle, offset, target:early?'outer':'tower', history:[],trace:[]};
          const capture=name=>{ if(save) (r.shots??={})[name]=window.comboShot(); };
          let stage='run', i=0, enter=0, seenHook=false, prev='';
          const pos=()=>[c.pos.x,c.pos.y,c.pos.z].map(x=>+x.toFixed(2));
          const change=next=>{stage=next;enter=i;r.history.push([stage,i,...pos()]);};
          function steer(x,z) {
            const dx=x-c.pos.x,dz=z-c.pos.z;
            const d=yawTo(dx,dz)-c.yaw;
            const diff=Math.atan2(Math.sin(d),Math.cos(d));
            c.yaw+=Math.max(-.09,Math.min(.09,diff));
            K.KeyW=Math.abs(diff)<1.2;
            return Math.hypot(dx,dz);
          }
          for(;i<60*19;i++){
            quiet(); K.KeyW=false;
            if(trace && (i%12===0||prev!==c.state))r.trace.push([i,stage,c.state,...pos(),c.onGround]);
            prev=c.state;
            if((g.stats.falls||0)>falls){r.fail='fall';break;}
            if(i-enter>360 && stage!=='slide'){r.fail='timeout-'+stage;break;}
            if(stage==='run'){
              K.KeyW=true;c.yaw=yaw;c.pitch=0;
              if(c.pos.x>=targetX){
                g.frameOnce(0);
                r.input={frame:i,pos:pos(),horizontal:Math.hypot(44-c.pos.x,-5-c.pos.z),cd:c.hookCD};
                capture('press');
                c.hookPressed=true;change('fly');
              }
            } else if(stage==='fly'){
              if(c.state==='hook'&&!seenHook){seenHook=true;r.hook=[...c.hook];}
              if(!seenHook&&i-enter>4){r.fail='no-hook';break;}
              if(seenHook&&c.state!=='hook'&&!c.onGround&&early)steer(60.6,-13);
              if (seenHook && c.pos.x>46.5 && save && !r.shots?.above) capture('above');
              if(seenHook&&c.state!=='hook'&&c.onGround){
                capture('land');
                const {x,y,z}=c.pos;
                r.land={frame:i,pos:pos(),cd:c.hookCD,area:
                  x>=40&&x<=46.4&&y>=14&&z>=-14.2&&z<=-5.5?'tower':
                  x>=57&&x<=62.3&&z>=-14.3&&z<0&&y>0&&y<=3.8?'outer':'other'};
                if(r.land.area!==r.target||r.hook?.join(',')!=='44,15.6,-5'){r.fail='unexpected';break;}
                change(early?'north':'rim');
              }
            } else if(stage==='north'){
              if (((stepJump && c.pos.y<2.6 && i-enter>=2) || (cut && i-enter>=7)) && !r.jump && c.onGround) {
                jump(); r.jump=i;
              }
              if(steer(cut?58.7:60.6,-13)<.85)change('stairs');
            } else if(stage==='stairs'){
              if(steer(43,-13)<.9&&c.pos.y>14)change('rim');
            } else if(stage==='rim'){
              if(steer(41.3,-8.1)<.8)change('approach');
            } else if(stage==='approach'){
              if(steer(38,-8.1)<1.1&&c.onGround){c.yaw=Math.PI/2;c.crouchPressed=true;change('slide');}
            } else if(stage==='slide'){
              c.yaw=Math.PI/2;K.KeyW=c.pos.x>34;
              if(c.state==='slide')r.slide=true;
              if((g.stats.towerTunnel||0)>tunnels)r.tunnel=true;
              if(r.tunnel && c.onGround && c.pos.x < -14){change('west');break;}
            }
            if(c.hookPressed)g.frameOnce(1/60);else g.advance(1/60);
          }
          K.KeyW=false;
          r.done=stage==='west'&&!!r.slide&&!!r.tunnel&&r.hook?.join(',')==='44,15.6,-5';
          r.end=pos();r.seconds=i/60;
          return r;
        };
        return n%2?[one(false),one(true)]:[one(true),one(false)];
      },{n,trace:!!process.env.TRACE,cut:process.env.CUT==='1',stepJump:process.env.STEP_JUMP==='1',save:!!shots&&n===0});
      for(const t of trials) {
        for(const [name, data] of Object.entries(t.shots||{}))
          fs.writeFileSync(require('node:path').join(shots,t.target+'-'+name+'.jpg'),Buffer.from(data,'base64'));
        delete t.shots;
      }
      results.push(...trials);
      for(const r of trials) console.log(n,r.target,r.land?.area,r.land?.pos,r.land?.cd?.toFixed(2),r.done?'west':r.fail,r.end,r.seconds.toFixed(2));
      fs.writeFileSync(process.env.OUT||'/tmp/east-choice.json', JSON.stringify({touch,results,errors}));
    }
    if(errors.length)throw Error(errors.join('\n'));
  } finally {await close();}
})().catch(e=>{console.error(e);process.exit(1);});
