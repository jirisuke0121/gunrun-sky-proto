import { installGuidedChoice } from './guided-choice.js?v=20261223-entry-v1';
import { installGuidedCoach } from './guided-coach.js?v=20261222-quality-v1';
import { describeLesson } from './guided-prompts.js?v=20261225-smooth-v5';
import { createLessons } from './guided-lessons.js?v=20261224-vault-v3';
import { createPursuit, approachingPursuer } from './guided-defense.js?v=20261229-trap-v8';
import { createNight } from './guided-night.js?v=20261206-first-goal-v1';
import { createGuidedParry } from './guided-parry.js?v=20261216-pounce-v4';
// A real input trial followed by a physical course. No action is fired on the player's behalf.
(() => {
 const params=new URLSearchParams(location.search),$=id=>document.getElementById(id);
 const en=()=>window.skyI18n?.lang==='en'||params.get('lang')==='en';
 const text=(ja,english)=>en()?english:ja;
 const storage={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
 const levelAfter=(unlock,saved)=>unlock?.cleared?.('old-town','easy')&&['normal','hard','extreme'].includes(saved)&&unlock.isOpen(saved)?saved:'easy';
 // もう遊んだことがある人（12/25）：操作はもう使っているので、選ぶ画面を挟まず、操作の図から始める（変えるのは設定から）
 const played=()=>{try{return(JSON.parse(storage.get('gunrun-run-history-v1')||'[]')||[]).length>0;}catch{return false;}};
 // 入門をやめてホームへ
 const moveTo=url=>window.skyPageRelease?window.skyPageRelease.go(url):location.assign(url); // 12/30 前のページを残さない（page-release.js）
 const goHome=()=>{window.skyBoot?.leave({});moveTo(carryTrial(new URL('index.html',location.href)).href);};
 const carryTrial=u=>{const trial=params.get('cameraTrial');if(['fixed','follow','follow-legacy','follow-turn'].includes(trial))u.searchParams.set('cameraTrial',trial);if(params.has('vault'))u.searchParams.set('vault',params.get('vault'));return u;};
 const courseURL=()=>{const u=new URL('canyon.html',location.href);u.search=new URLSearchParams({learn:'1',camera:window.skyFollowCamera?.mode||'after',controlpick:'0',hookGuide:'0',guides:'0',lang:window.skyI18n?.pref||(en()?'en':'ja'),return:'town'});return carryTrial(u).href;};
 if(!window.skyGuidedMode){
  if(window.skyPracticeMode||window.skyOwnerReplay||params.has('replay'))return;
  // The first-visit card and コツ (onboarding.js) and the developer tab's button (#bGuidedIntro) all start the practice-map course
  // (canyon.html?learn=1), on PC and phone alike. The old in-map intro run (the `intro` difficulty) was removed on 2026-11-22.
  // 12/25 boot-cover.js: the destination is on the screen from the tap on (it was a black page with a small ring)
  const toCourse=href=>{window.skyBoot?.leave({title:'入門モード',line:'操作を順番に練習します。途中で本番へ移れます。'});moveTo(href);};
  window.skyGuidedCourse={open(){const u=new URL(courseURL());if(['short','exit'].includes(window.skyEntry?.mode))u.searchParams.set('entry',window.skyEntry.mode);toCourse(u.href);}};
  document.addEventListener('click',event=>{const b=event.target.closest?.('#bGuidedIntro');if(!b||b.disabled)return;event.preventDefault();event.stopImmediatePropagation();toCourse(courseURL());},true);
  if(params.get('learned')==='1'){
   const start=()=>{if(!window.skyStartReadiness?.ready){requestAnimationFrame(start);return;}const custom=$('challengeCustom');if(custom?.checked)custom.click();const choice=$('challengeDifficulty');choice.value=levelAfter(window.skyUnlock,choice.value);choice.dispatchEvent(new Event('change'));window.skyLearnedLevel=choice.value;$('bStart').focus?.();};start();
  }
  return;
 }
 const g = window.__game, sky = window.__skyInternals, practice = window.skyPractice, c = g.P;
 if (!practice) return;
 const course = window.skyPracticeCourse;
 const progress = { stats: {}, flash: 0, lured: false, path: 0 };
 const night = window.skyGuidedNight = createNight({ game: g, sky, practice, english: en });
 // 12/11: the dodge stage (guided-parry.js) - one chaser, two crates, the red cue
 const parry = window.skyGuidedParry = createGuidedParry({ game: g, sky, practice, course });
 const { lessons, goal, near, reached, observe, baseline, reset } = createLessons(sky, g, practice, progress, night, parry);
 // 12/23 entry-flow.js：short＝基本の 4 つと「赤でかわす」だけ（終わったらそのまま本番）／exit＝20 段のまま。どちらも操作を選ぶ画面を省く。
 const entry=params.get('entry'),short=entry==='short',brief=short||entry==='exit';
 if(short){const keep=['move','vault','jump','mantle','parry'];for(let i=lessons.length-1;i>=0;i--)if(!keep.includes(lessons[i].id))lessons.splice(i,1);}
 const chapters = [['はじめの一歩','First steps'],['屋上を渡る','Across the rooftops'],['追手をかわす','Shake off pursuers'],['本番へ','Ready to run']];
 let index = -1, trial = true, started = false, finished = false, completing = false, trialReached = false, trialJumps = 0;
 let copyKey = '', lastStage = '', retryUntil = 0;
 const lesson = () => lessons[index];
 const defense = () => !trial && lesson()?.id === 'flash';
 // the dawn stage (12/06): the two targets chase across the plaza until the sun is up, then stay for their fall
 const dawnStage = () => !trial && lesson()?.id === 'dawn';
 const combat = () => !trial && (lesson()?.id==='flash' || dawnStage());
 const parryStage = () => !trial && lesson()?.id === 'parry';
 let parryMisses = 0;
 // 12/11（本人「外すパターンなんてないよ。赤の時にジャンプを押させるように、画面止めればいい」）：追手が来てから赤で止まるまでは、
 // ジャンプを受け付けず（guided-world.js が押しを捨てる）、その場から動かさない（移動の入力を 0 に）。押せるのは赤で止まった画面だけ。
 const parryHold = () => parryStage() && parry.engaged && !parry.kicked && !parry.flying && !coach.blocked;
 function holdParry() {
   if (!parryHold()) return;
   for (const k of ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']) g.keys[k] = false;
   sky.inputState.x = sky.inputState.y = 0;   // ジャンプの予約は消さない（止まった画面で押した分が、再開の次のコマで跳ぶ）
 }
 let coaching=null;
 document.body.classList.add('guided-intro');
 document.title = window.skyI18n?.tr(text('屋上で操作を試す','Try your controls on the rooftops'))||text('屋上で操作を試す','Try your controls on the rooftops');
 const ui = document.createElement('section'); ui.id = 'learnUI'; ui.setAttribute('aria-label',text('操作を試して覚える','Try the controls'));
 ui.innerHTML = `<header id="learnHeader"><p id="learnChapter"></p><h2 id="learnTitle"></h2><p id="learnHint" role="status" aria-live="polite"></p><div id="learnProgress" aria-hidden="true"><i></i><i></i><i></i><i></i></div></header>
   <div id="learnTrialBar"><button id="learnBack" type="button"></button><button id="learnGo" type="button"></button></div><div id="learnTarget" hidden></div>
   <div id="learnKeys" aria-hidden="true">W A S D</div><div id="learnMoveCue" aria-hidden="true"></div><div id="learnJumpCue" aria-hidden="true"></div><div id="learnPressCue" hidden></div><div id="learnLookCue" aria-hidden="true"><span>↔</span><small></small></div>
   <div id="learnDone" role="dialog" aria-modal="true" aria-labelledby="learnDoneTitle" hidden><div class="card"><p class="mark" aria-hidden="true">✓</p><h2 id="learnDoneTitle"></h2><p id="learnDoneBody"></p><ul id="learnDoneChapters"></ul><button id="learnDoneGo" type="button"></button></div></div>`;
 $('app').append(ui);
 const go=$('learnGo'),target=$('learnTarget');
 let choice,coach;
 function clearInput() {
   Object.keys(g.keys).forEach(k => g.keys[k] = false);
   Object.assign(sky.inputState, {on:false,x:0,y:0,id:null,lookId:null}); c.jumpBuf = c.slideBuf = 0;
   window.skyFollowCamera.reset();
 }
 function targets(active) {
   if (parryStage()) { parry.enter(practice.targets); return; }
   // after a dodge the chaser gets up and follows over the next roofs (it cannot bite); the night places both again
   if (parry.following && !active) { practice.targets.forEach((e,j)=>{ if (e===parry.chaser) return; e.dead=e.remove=true; e.m.root.visible=false; }); return; }
   if (active) parry.release();
   practice.targets.forEach((e,j) => {
     e.dead = e.remove = !active; e.m.root.visible = active;
     if (!active) return;
     const at = defense() ? [Math.max(154,c.pos.x-5-j*2),0,(j-.5)*.8] : dawnStage() ? course.dawnSpawns[j] : course.targetPositions[j];
     e.pos.fromArray(at);e.m.root.position.copy(e.pos);e.vel.set(0,0,0);e.hp=1e6;e.practiceFloor=at[1];e.spawnT=0;e.rise=e.act=e.fall=null;e.stun=0;
     e.flank=e.dropper=e.stalker=false;e.speedMul=1;e.sideT=0;e.guard=0;e.navT=0;e.onGround=true;
   });
   if (defense()) { progress.flashOrigins = createPursuit(practice.targets); progress.flashPursued = false; }
 }
 function enter(i) {
   if (lesson()?.id === 'parry' && lessons[i]?.id !== 'parry') parry.leave(lesson().done());
   index = i; progress.stats = baseline(lesson()); progress.path = 0; progress.lured = false;
   const current = lesson(); practice.checkpoint(current.checkpoint);
   if (short && current.id === 'parry') { practice.place(current.checkpoint); progress.stats = {...g.stats}; }
   targets(combat());
   if (defense()) {window.skyFlashbang.reset();window.skyDecoy.reset();progress.flash=window.skyFlashbang.stats.affected;}
   if (current.id === 'rescue') window.skyRescue?.reset();
   // The night starts where the rescue stage lands; anyone elsewhere (a test's skipTo) is placed on the stage point first.
   if (current.id === 'dawn') { if (c.pos.x < 250) practice.place(current.checkpoint); night.start(); }
   if (current.id === 'blast') {sky.U.gunOn=true;sky.U.weapon=0;sky.nl();}
   document.body.dataset.learnStage=current.id;
   document.dispatchEvent(new CustomEvent('sky-learn-stage',{detail:{id:current.id,index:i}}));
 }
 // 12/25：前は丸ごと書き直していて、「名前をもう聞いた」の印まで消えていた（コツから入門をやると、次の結果でまた聞かれる）
 function markDone(){let kept={};try{kept=JSON.parse(storage.get('gunrun-onboarding-v1')||'{}')||{};}catch{}storage.set('gunrun-guided-intro-v1','complete');storage.set('gunrun-onboarding-v1',JSON.stringify({...kept,phase:'complete',at:new Date().toISOString()}));}
 // 12/25：入門の後はイージー。ただし、もうイージーを逃げ切っている人は、自分が選んでいた難易度のまま（同じ決まりを index.html の側＝上の learned でも使う）。
 const nextLevel=()=>levelAfter(window.skyUnlock,storage.get('gunrun-challenge-difficulty-v1'));
 function finish(how) {
   if (finished) return; finished=true; window.skyFoundation?.learn?.(completing||how==='go'?'go':'skip');
   markDone();
   const u = new URL('index.html',location.href); // 12/06: the canyon map is gone; the course always returns to the old town
   u.search=new URLSearchParams({learned:'1',camera:window.skyFollowCamera.mode,controlpick:'0',lang:window.skyI18n?.pref||(en()?'en':'ja'),go:'1'}); // 12/21: go = the run starts by itself behind the loading cover (home-focus.js), no home in between
   window.skyBoot?.leave({kicker:'旧市街',title:window.skyChallenge?.levels?.find(p=>p.id===nextLevel())?.name||'イージー',line:'夜明けまで、生き延びろ。'});
   moveTo(carryTrial(u).href);
 }
 // 短い入門の終わり：木箱に着地した所を少し見せてから、カードを挟まずに本番へ。
 let leaving=0;
 function leaveSoon(){if(!leaving)leaving=g.GAME.t;if(g.GAME.t-leaving>.9)finish('go');}
 function complete() {
   if (completing || finished) return; completing = true;
   markDone();
   clearInput(); coach.reset(); document.body.dataset.learnStage = 'complete';
   // 12/06: the course ends at sunrise, so the card says what the real run is (the old town's run is the same night).
   setText($('learnDoneTitle'),text('夜を越えた','You made it through the night'));
   setText($('learnDoneBody'),text('本番は、これを夜明けまで2分。','The real run: this, for two minutes until dawn.'));
   const list=$('learnDoneChapters');list.replaceChildren();for(const name of chapters){const li=document.createElement('li');li.textContent='✓ '+name[en()?1:0];list.append(li);}
   setText($('learnDoneGo'),text('本番へ進む →','Start the real run →'));
   $('learnDone').hidden = false; $('learnDoneGo').focus?.();
 }
 const originalTick = practice.tick;
 practice.tick = function(dt) {
   if (completing) { render(false); return; }
   originalTick(dt); if (!started || g.mode !== 'play'){render(false);return;}
   sky.U.sendLog=false;g.RL.on=false;g.RL.sealed=true;
   if (trial) {if(near(course.trialGoal,1.4))trialReached=true;render(false);return;}
   const current=lesson();if(!current||finished||completing)return;
   if(current.id==='dawn')night.tick(dt);
   if(current.id==='parry'){parry.watch();if(parry.misses!==parryMisses){parryMisses=parry.misses;coach.reset();}}
   if(current.id==='flash'&&!progress.flashPursued)progress.flash=window.skyFlashbang.stats.affected;
   if(current.id==='flash'&&window.skyFlashbang.charges===0&&!window.skyFlashbang.grenades.length&&window.skyFlashbang.stats.affected<=progress.flash)window.skyFlashbang.reset();
   advanceLessons();
   render(false);
 };
 function advanceLessons() {
   if (trial || !started || finished || completing || g.mode !== 'play') return;
   observe();
   if (lesson()?.id === 'flash' && approachingPursuer(sky, practice.targets, progress.flashOrigins)) progress.flashPursued = true;
   for (let n=0;n<lessons.length;n++) {
     const current=lesson();
     while(current.path?.[progress.path]&&(near(current.path[progress.path],1)||reached(current.path[progress.path])))progress.path++;
     // A native grab commits the next obstacle even if the small approach pad
     // was reached without the previous skill. Do not rewind a completed bar route.
     if(current.done()||current.handoff?.()) {if(index===lessons.length-1){if(short)leaveSoon();else complete();return;}enter(index+1);continue;}
     if(current.retryIf?.())practice.retry();
     return;
   }
 }
 function setText(node,value){if(node.textContent!==value)node.textContent=value;}
 function render(schedule=true) {
   if(!started&&g.mode==='play'){started=true;trialJumps=g.stats.jumps||0;targets(false);document.body.dataset.learnStage='controls';if(brief||played())choice.quick();else choice.start();requestAnimationFrame(()=>document.documentElement.classList.remove('sky-learn-booting'));}
   ui.hidden=!started||g.mode!=='play';
   if(choice)syncLeave();
   if(completing){if(ui.hidden)ui.hidden=false;if(schedule)requestAnimationFrame(()=>render());return;}
   if(ui.hidden){if(schedule)requestAnimationFrame(()=>render());return;}
   const touch=window.skyFollowCamera.touchDevice, english=en(), key=String(english)+touch;
   choice.sync();if(trial)coach.sync();$('learnTrialBar').hidden=!trial||choice.phase!=='try';
   if(key!==copyKey){
     copyKey=key;go.innerHTML=text('この操作にする','Use these controls')+'<span aria-hidden="true">→</span>';setText($('learnBack'),text('選択画面に戻る','Back to choices'));
     setText($('learnMoveCue'),text(touch?'左で移動':'W A S D で移動',touch?'Move with your left thumb':'W A S D to move'));
     setText($('learnJumpCue'),text(touch?'タップでジャンプ':'Spaceでジャンプ',touch?'Tap to jump':'Space to jump'));
     setText($('learnLookCue').querySelector('small'),text(touch?'右で見回す':'ドラッグで見回す',touch?'Drag here to look':'Drag to look around'));
   }
   const current=lesson();coaching=trial?null:describeLesson(current,{game:g,sky,practice,progress,goal,near,english});
   const modeJa=window.skyFollowCamera.mode==='after'?(touch?'かんたん操作':'自動カメラ'):(touch?'FPS操作':'マウス視点'),modeEn=window.skyFollowCamera.mode==='after'?(touch?'Easy controls':'Auto camera'):(touch?'FPS controls':'Mouse look');
   let heading=trial?text('お試し：'+modeJa,'Try: '+modeEn):coaching.title;
   let hint=trial?text(touch?'左の丸を上へずらす → 離すと止まる':'WASDで移動。Spaceでジャンプ。',touch?'Slide the left stick up. Release to stop.':'WASD to move. Space to jump.'):coaching.hint;
   if(!trial&&g.GAME.t<retryUntil)hint=text('もう一度。','Try again. ')+hint;
   setText($('learnChapter'),trial?text('操作を試す','Try the controls'):chapters[current.chapter][english?1:0]);
   setText($('learnTitle'),heading);setText($('learnHint'),hint);
   $('learnProgress').hidden=trial;
   $('learnProgress').querySelectorAll('i').forEach((e,i)=>e.dataset.on=String(!trial&&i<=current.chapter));
   $('learnMoveCue').hidden=false;if(!trial)setText($('learnMoveCue'),coaching.motion==='stop'?text(touch?'移動を離す':'移動キーを離す',touch?'Release movement':'Release move keys'):coaching.motion==='forward'?text(touch?'前へ押し続ける':'Wを押し続ける',touch?'Keep pushing forward':'Keep holding W'):coaching.motion==='free'?text(touch?'左で逃げ回る':'WASDで逃げ回る',touch?'Run around with your left thumb':'Run around with WASD'):text(touch?'マークへ移動':'WASDでマークへ',touch?'Move to the marker':'WASD toward the marker')); $('learnJumpCue').hidden=!trial;
   $('learnLookCue').hidden=!trial||window.skyFollowCamera.mode!=='before';
   const id=trial?'controls':current.id;
   lastStage=id;document.body.dataset.learnAction=trial?(trialReached&&(g.stats.jumps||0)<=trialJumps?'tJump':''):coaching.action;ui.dataset.cue=trial?'trial':coaching.cue;ui.dataset.motion=trial?'toward':coaching.motion;
   const at=trial?course.trialGoal:coaching.at;
   const press=$('learnPressCue'),button=!trial&&coaching.action?$(coaching.action):null;press.hidden=!button||button.id==='tJump'||!coaching.press||!button.getClientRects().length||getComputedStyle(button).visibility==='hidden';
   if(!press.hidden){const r=button.getBoundingClientRect(),a=$('app').getBoundingClientRect(),left=['tJump','tSlide'].includes(button.id),scale=window.skyViewport?.snapshot().scale||1;press.dataset.side=left?'left':'top';press.style.left=((r.left-a.left)/scale+(left?-8:r.width/scale/2))+'px';press.style.top=((r.top-a.top)/scale+(left?r.height/scale/2:-8))+'px';setText(press,coaching.press);}
   window.skyGuidedPresentation?.target(at,id,(trial&&trialReached)||id==='dawn');
   const v=new sky.Geom.Vector3(at[0],at[1]+.25,at[2]).project(sky.Se),w=$('app').clientWidth,h=$('app').clientHeight;
   const visible=v.z>-1&&v.z<1&&Math.abs(v.x)<.88&&Math.abs(v.y)<.8;
   target.hidden=!visible||(trial&&trialReached)||['hook','blast','dawn'].includes(id);
   if(!target.hidden){target.style.left=(v.x+1)*w/2+'px';target.style.top=(1-v.y)*h/2+'px';setText(target,trial?text('ここまで','This way'):'');}
   const snapshot=JSON.stringify({stage:trial?'controls':id,index,trial,completed:lessons.slice(0,Math.max(0,index)).map(s=>s.id),retries:practice.retries,goal:at});if(document.body.dataset.skyGuided!==snapshot)document.body.dataset.skyGuided=snapshot;
   if(!trial)coach.beforeFrame();
   if(schedule)requestAnimationFrame(()=>render());
 }
 function startCourse(){if(!trial)return;clearInput();window.skyFollowCamera.setMode(window.skyFollowCamera.mode);trial=false;course.gates.forEach(b=>{b.off=true;b.mesh.visible=false;});enter(0);render(false);$('c').focus();}
 choice=installGuidedChoice({game:g,sky,english:en,clearInput,adopt:startCourse,reset:()=>{practice.place(course.start);trialReached=false;},exit:goHome});
 coach=installGuidedCoach({game:g,sky,english:en,active:()=>!trial&&!finished&&!completing,lesson:()=>lesson()?.id,cue:()=>coaching});
 go.onclick=()=>choice.confirm();$('learnDoneGo').onclick=()=>finish();$('learnBack').onclick=()=>{clearInput();practice.place(course.start);trialReached=false;choice.show();};
 addEventListener('keydown',e=>{if(trial&&['KeyQ','KeyE','KeyB','Digit3','Digit4','KeyC','Digit1','Digit2'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();}},true);
 $('bMenu').addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();goHome();},true);
 const skip=document.createElement('button');skip.id='learnSkip';skip.textContent=text('練習を終えて本番へ','Leave practice and play');skip.onclick=()=>finish();$('bResume').after(skip);
 // 12/22: the way out is on the screen once the five basics are done (it was only inside the pause menu, and Y8 players who had
 // enough simply closed the tab). Click / tap, or Enter for a PC whose pointer is locked.
 const LEAVE_FROM=brief||played()?0:lessons.findIndex(s=>s.id==='wallrun'),leave=document.createElement('button');leave.id='learnLeave';leave.type='button';leave.hidden=true;
 leave.innerHTML='<span></span><kbd aria-hidden="true">Enter</kbd>';leave.firstChild.textContent=text('練習を終えて本番へ','Leave practice and play');leave.onclick=()=>finish();$('app').append(leave);
 const syncLeave=()=>{const hidden=trial||finished||completing||index<LEAVE_FROM||g.mode!=='play'||lesson()?.id==='dawn';if(leave.hidden!==hidden)leave.hidden=hidden;};
 addEventListener('keydown',e=>{if(e.code!=='Enter'||e.repeat||leave.hidden||g.mode!=='play')return;e.preventDefault();e.stopImmediatePropagation();finish();},true);
 for(const node of [$('learnTrialBar'),$('learnDone'),leave])for(const type of ['pointerdown','pointerup','touchstart','touchend','touchmove'])node.addEventListener(type,e=>e.stopPropagation());
 window.skyGuidedIntro={beforeFrame(){if(completing)return true;if(!started&&g.mode==='play')render(false);if(trial)return choice.blocked;advanceLessons();render(false);holdParry();return coach.blocked;},get parryHold(){return parryHold()},get blocked(){return completing||(trial?choice.blocked:coach.blocked)},get completing(){return completing},get choice(){return choice.phase},get pausedTarget(){return coach.target},get pauseSequence(){return coach.sequence},get total(){return lessons.length},get finished(){return finished},get trial(){return trial},get stage(){return trial?'controls':lesson()?.id},get defense(){return defense()||(dawnStage()&&night.running)},get parryDrill(){return parryStage()},parryDrive(e,dt){return parry.drive(e,dt)},get cue(){return coaching},get completed(){return lessons.slice(0,Math.max(0,index)).map(s=>s.id)},
   retrying(){coach.reset();reset(lesson());retryUntil=g.GAME.t+2;progress.path=0;if(lesson()?.id==='flash')window.skyFlashbang.reset();},
   restored(){progress.stats={...g.stats};targets(combat()); },finish,complete,
   // tests only (bench/guided-night-browser.cjs): go straight to a stage after the controls are chosen
   skipTo(id){const i=lessons.findIndex(s=>s.id===id);if(i<0||trial)return false;coach.reset();enter(i);render(false);return true;}};
 render();
})();
