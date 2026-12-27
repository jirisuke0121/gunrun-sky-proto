// The same settings panel is available before a run and during play.
const game=window.__skyInternals;
const button=document.getElementById('bSettings');
const panel=document.getElementById('ovPause');
const heading=panel.querySelector('h2');
const resume=document.getElementById('bResume');
const restart=document.getElementById('bRestart');
const runStatus=document.createElement('p');
runStatus.id='pauseRunStatus';runStatus.className='note';
document.getElementById('challengeSettingsNote').before(runStatus);
// The menu button and this panel live inside #app, so a phone held upright shows them in the same
// rotated landscape frame as the rest of the game (every screen is designed for landscape only).
(document.getElementById('app')||document.body).append(button,panel);
const jumpGroup=document.getElementById('s_jumpGunUp').closest('.set-group');
document.getElementById('setGrid').prepend(jumpGroup);
const heightHint=document.createElement('p');
heightHint.className='note';heightHint.id='jumpGunHeightHint';jumpGroup.append(heightHint);
function updateHeightHint(){
  const height=game.U.jumpGunUp**2/(2*Math.max(1,game.U.gravity));
  heightHint.textContent=`足元への自動射撃での目安：約${height.toFixed(1)}m（天井などで変わります）`;
}
document.getElementById('setGrid').addEventListener('input',updateHeightHint);
document.getElementById('bReset').addEventListener('click',updateHeightHint);
let lastMode=game.modeRef(),returnMode='play';
function modeChanged(mode) {
  if(mode==='pause' && lastMode!=='pause')returnMode=lastMode==='menu'?'menu':'play';
  lastMode=mode;
  const pre=mode==='pause' && returnMode==='menu';
  heading.textContent=pre?'設定':'一時停止';
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label',heading.textContent);
  resume.textContent=pre?'ホームに戻る':'つづける';
  restart.hidden=pre;
  panel.dataset.before=String(pre);   // pause-focus.css: no score breakdown (all zeros) before a run
  document.getElementById('bMenu').hidden=pre;
  // 2026-12-13: the status line (life, shockwaves, kills/drops, zombie count) is gone: what scores is in 得点の内訳 just below,
  // life and shockwaves are on the HUD, and drops / zombie count earn nothing. The element stays as pause-focus.js's anchor.
  runStatus.hidden=true;
  if(!runStatus.hidden){
    const value=id=>document.getElementById(id).textContent;
    runStatus.textContent=`ライフ ${value('hLife')}　衝撃玉 ${value('hFlash')}　撃破 ${value('hKills')}（落下 ${value('hDrops')}）　ゾンビ ${value('hZom')}`;
  }
  document.getElementById('hud').hidden=mode==='menu'||pre;
  button.hidden=!['menu','play','pause'].includes(mode);
  button.setAttribute('aria-expanded',String(mode==='pause'));
  button.setAttribute('aria-label',mode==='pause'?'調整を閉じる':'メニュー・調整を開く');
  updateHeightHint();
  document.body.dataset.skySettings=JSON.stringify({mode,open:mode==='pause',returnMode});
}
function close() {
  if(returnMode==='play'){game.Ed();document.getElementById('c').focus();}
  else{game.An('menu');button.focus();}
}
button.addEventListener('pointerdown',event=>{event.preventDefault();event.stopPropagation();});
button.addEventListener('pointerup',event=>event.stopPropagation());
button.addEventListener('click',event=>{
  event.stopPropagation();
  if(game.modeRef()==='pause'){close();return;}
  document.exitPointerLock?.();
  game.An('pause');panel.scrollTop=0;resume.focus();
});
resume.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();close();},true);
// Esc closes the panel both before a run and during one (12/05: during a run only P resumed, while the HUD and the
// rules say "Esc 一時停止"). A dialog opened from the panel (full map, credits, tips) closes first.
const subDialogOpen=()=>!!document.querySelector('dialog[open]')||
  ['onboarding','controlsGuide','creditsDialog'].some(id=>{const el=document.getElementById(id);return el&&!el.hidden&&getComputedStyle(el).display!=='none';});
window.addEventListener('keydown',event=>{
  if(event.code!=='Escape' || event.repeat || game.modeRef()!=='pause' || subDialogOpen())return;
  if(/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName||''))return;
  event.preventDefault();event.stopImmediatePropagation();close();
},true);
window.skySettings={modeChanged,get beforeRun(){return lastMode==='pause' && returnMode==='menu';}};
modeChanged(lastMode);
