// Explain the native actions without choosing targets, spending items or moving the player.
export function installPlayerClarity(sky,game) {
  const $=id=>document.getElementById(id), tr=text=>window.skyI18n?.tr(text)||text;
  const write=(node,text)=>{text=tr(text);if(node&&node.textContent!==text)node.textContent=text;};
  const make=(id,parent,cls='')=>{const node=document.createElement('div');node.id=id;node.className=cls;parent.append(node);return node;};
  const rail=make('clarityRail',document.querySelector('.hud-tl'));
  const role=make('runResponsibility',rail);
  const gun=make('gunState',$('tAutoFire'));
  $('tAutoFire').setAttribute('aria-describedby','gunState');
  const feedback=make('actionFeedback',rail);
  feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  const supplies=make('supplyFeedback',rail);
  supplies.setAttribute('role','status');
  const mark=make('markAction',$('markMark'));
  const OPENING_HUD=/[?&]openingHud=1(&|$)/.test(String(globalThis.location?.search||''));
  let explanation=null,supply=null,lastFrame=-Infinity,lastClock=0,lastReached=game.MARK?.reached||0;
  const playing=()=>sky.modeRef()==='play'&&!sky.z.over&&!sky.demoActive();
  const manual=()=>!!window.skyManualFire?.active;
  const responsibility=()=>!sky.U.gunOn?'移動・逃げ道選びは自分で。銃は装備していません。'
    :manual()?'移動・逃げ道選びと射撃は自分で。照準は自動です。'
    :sky.U.autoFire&&sky.U.aimAuto?'移動・逃げ道選びは自分で。銃は自動で狙い撃ちます。'
    :'移動・逃げ道選びと照準は自分で。敵に向けると自動射撃。';
  const roleCue=()=>!sky.U.gunOn?'自分：移動・逃げ道\n銃：未装備'
    :manual()?'自分：移動・逃げ道・射撃\n自動：照準'
    :sky.U.autoFire&&sky.U.aimAuto?'自分：移動・逃げ道\n自動：照準・射撃'
    :'自分：移動・逃げ道・照準\n自動：射撃';
  function gunText(){
    const {Et,U,c}=sky;
    const blocked=sky.gunBlockReason?.();
    if(blocked==='reload')return `装填中 · あと${Et.reloadT.toFixed(1)}秒`;
    if(blocked==='door')return 'ドアを開けている間は撃てません';
    if(blocked==='bite')return 'つかまれ中 · 振りほどくと射撃再開';
    if(blocked==='movement')return '移動技の終了後に射撃再開';
    if(blocked==='ladder')return 'はしご中は撃てません';
    if(blocked==='swing')return '鉄棒を離すと射撃再開';
    if(blocked==='ledge')return '縁を登り終えると射撃再開';
    if(Et.ammo<=0)return U.reserveAmmo>=99||Et.reserve>0?'弾切れ · 自動装填を待とう':'弾切れ · 光る武器箱で補給';
    if(!U.aimAuto)return '照準は自分で · 敵に向けると射撃';
    const target=sky.aimLock?.();
    return target&&!target.dead&&!target.remove?'自動照準・射撃ON':'撃てる敵を待機中';
  }
  function explain(id,text){
    if(!playing()||!text)return;
    explanation={id,text,until:sky.z.t+2.8};render();
  }
  function supplyNotice(text){supply={text,until:sky.z.t+4};render();}
  function guideNotice(text){if(!explanation||sky.z.t>=explanation.until)explain(null,text);}
  function skill(id,text){
    const button=$(id);if(!button)return;
    let label=button.querySelector('[data-action-state]');
    if(!label){label=document.createElement('small');label.dataset.actionState='';button.append(label);}
    write(label,text);
    label.toggleAttribute('data-quiet',text==='分身'||text==='緊急退避');
  }
  function render(){
    const on=playing(),clock=sky.z.t;
    if(clock<lastClock||sky.modeRef()==='menu'){explanation=supply=null;lastReached=game.MARK?.reached||0;}
    lastClock=clock;
    const explaining=on&&explanation&&clock<explanation.until;
    const supplying=on&&supply&&clock<supply.until;
    /* 12/22: "you: move / gun: none" says nothing the player can act on (everyone starts unarmed and fires by hand), so it is off. ?openingHud=1 brings it back. */
    role.hidden=!OPENING_HUD||!on||clock>=8||!!window.skyPracticeMode||!!sky.z.mission||explaining||supplying;
    write(role,roleCue());
    /* 12/22: the dawn home keeps its own line (home-focus.js, the same two lines as the first-visit card); this one said "no gun equipped". */
    const home=window.skyDawn?.themed?null:document.querySelector('.home-scene-copy p');if(home)write(home,responsibility());
    if(gun.parentElement!==$('tAutoFire'))$('tAutoFire').append(gun);
    gun.hidden=!on||!sky.U.gunOn||!!sky.wpc().jumpGun;
    if(!gun.hidden){write(gun,gunText());gun.dataset.empty=String(sky.Et.ammo<=0&&sky.U.reserveAmmo<99&&sky.Et.reserve<=0);}
    const decoy=window.skyDecoy;
    if(decoy)skill('tDecoy',decoy.active?'発動中':decoy.cooldown>0?'待機':'分身');
    const rescue=window.skyRescue;
    if(rescue)skill('tRescue',rescue.charges<=0?'残り0回':!rescue.available()?'移動中':rescue.urge==='none'?'高台なし':rescue.urge==='now'?'今だ！':'緊急退避');
    feedback.hidden=!explaining;
    if(!feedback.hidden){write(feedback,explanation.text);feedback.dataset.action=explanation.id;}
    for(const id of ['tFlash','tDecoy','tRescue'])if($(id))$(id).dataset.reasonShown=String(!feedback.hidden&&explanation.id===id);
    supplies.hidden=!supplying||explaining;
    if(!supplies.hidden)write(supplies,supply.text);
    document.body.dataset.supplyFeedback=String(!supplies.hidden);
    const target=$('weaponSupplyStatus');if(target&&target.parentElement!==rail)rail.append(target);
    rail.dataset.notice=String(!role.hidden||!feedback.hidden||!supplies.hidden);
    const route=on&&!sky.z.mission&&!window.skyPracticeMode;
    mark.hidden=!route;write(mark,'逃げ道の候補 · 光の輪に近づくだけ');
    if(route&&game.MARK.reached>lastReached&&(!supply||clock>=supply.until))supply={text:'目印に到着 · 別の足場へ進んで追手を離そう',until:clock+4};
    lastReached=game.MARK?.reached||0;
  }
  // No simulation clocks or action gates are changed by this presentation loop.
  function frame(now){if(now-lastFrame>=80){lastFrame=now;render();}requestAnimationFrame(frame);}
  window.skyPlayerClarity={explain,supplyNotice,guideNotice,responsibility,gunText,render};
  render();requestAnimationFrame(frame);
}
