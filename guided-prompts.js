// Extra coaching reads the same native state that drives the player's visible cues.
const TAKEOFF_X = 119.8; // east edge of the launch pad is x=120.19
export function describeLesson(lesson, {game, sky, practice, progress, goal, near, english}) {
  const c=game.P, id=lesson.id, ground=c.onGround&&c.state==='normal';
  const text=(ja,en)=>english?en:ja;
  const touch=!!window.skyFollowCamera?.touchDevice; // 12/05: PC is told the key, not "tap"
  const changed=key=>(game.stats[key]||0)>(progress.stats[key]||0);
  const prompt={title:lesson.title[english?1:0],hint:lesson.hint[english?1:0],action:'',cue:'move',at:goal(lesson),press:'',motion:'toward'};
  const tell=(title,hint,action='',cue='move',press='')=>Object.assign(prompt,{title:text(...title),hint:text(...hint),action,cue,press:press?text(...press):''});
  if(id==='vault'&&window.SKY_VAULT?.on) {   // 低い壁（x 12）の 1.6 m 手前で止めて押させる（flow-vault.js の over）
    if(ground&&c.pos.x<11.6){prompt.at=[10.6,2,0];if(c.pos.x>=10.4)tell(['壁の手前で、ジャンプ','Jump just before the wall'],['前へ進みながらジャンプを押す','Keep moving forward and press Jump'],'tJump','jump',['今ジャンプ','Jump now']);}
    else tell(['そのまま、前へ','Keep moving forward'],['越えたら、走り続ける','Keep running after you clear it']);
  }
  if(id==='jump') {
    if(ground&&c.pos.x<20) {prompt.at=[17,2,0];if(c.pos.x<16.5)tell(['踏切の線まで進む','Move to the take-off line'],['前入力を続ける','Keep moving forward']);else tell(['ここで、ジャンプ','Jump here'],['前へ進みながらジャンプを押す','Keep moving forward and press Jump'],'tJump','jump',['今ジャンプ','Jump now']);}
    else tell(['そのまま、向こうへ','Keep going across'],['前入力を続けて着地する','Keep moving forward to land']);
  }
  if(id==='mantle') {
    if(c.state==='ledge')tell(['そのまま、登り切る','Keep climbing'],['縁をつかむと自動で登ります','Catching the edge starts the climb']);
    else if((ground||window.SKY_VAULT?.on&&c.onGround&&c.state==='slide')&&c.pos.x<30){const leap=window.SKY_VAULT?.on;prompt.at=[leap?28.7:29.1,2,0];if(c.pos.x>=(leap?28.2:28.7))tell(['段差へ、ジャンプ','Jump at the ledge'],leap?['止まらず、前宙で上がります','Flip up without stopping']:['前へ進みながらジャンプを押す','Move forward and press Jump'],'tJump','jump',['今ジャンプ','Jump now']);}
  }
  if(id==='wallrun') {
    if(c.state==='wallrun')tell(['壁沿いに、そのまま前へ','Keep moving along the wall'],['前入力を続けて向こうの足場へ','Keep moving forward to the landing']);
    else if(ground&&c.pos.x<39){prompt.at=[37.5,4.4,-1.3];if(c.pos.x>=36.7&&Math.abs(c.pos.z+1.3)<.65)tell(['壁ぎわで、前へ＋ジャンプ','Move along the wall and jump'],['壁を横に置いて、前入力を続ける','Keep the wall beside you and move forward'],'tJump','jump',['今ジャンプ','Jump now']);else tell(['壁の横のマークへ','Move beside the wall'],['床の矢印に沿って近づく','Follow the floor arrows']);}
  }
  if(id==='hook') {
    if(c.state==='hook')tell(['フックで移動中','Travelling by hook'],['着いたら、そのまま前へ','Continue forward after landing']);
    else if(touch)tell(['ひし形のマークをタップ','Tap the diamond marker'],['本編と同じフック','The same hook as the main game']);
    else tell(['ひし形のマークへ向いて Q','Face the diamond marker and press Q'],['本編と同じフック','The same hook as the main game']);
  }
  if(id==='downhill') {
    if(c.state==='slide')tell(['滑りながら、下の足場へ','Slide to the lower landing'],['前入力を続ける','Keep moving forward']);
    else if(window.skySlopeSlide.canStart())tell(['「'+document.getElementById('tSlide').textContent+'」を押す','Press '+document.getElementById('tSlide').textContent],['斜面にいる間だけ使えます','Available while standing on this slope'],'tSlide','slide',['斜面滑り','Slide']);
    else {prompt.at=[70.5,4.98,0];tell(['斜面の上まで進む','Move onto the slope'],['ボタンが光ったら「斜面滑り」','Press Slide when its button lights up']);}
  }
  if(id==='ladder')tell([c.state==='ladder'?'そのまま、上まで':'はしごへ前入力',c.state==='ladder'?'Keep climbing':'Move into the ladder'],['前入力を続けると自動で登ります','Keep moving forward to climb automatically']);
  if(id==='zip') {
    if(c.state==='zip')tell(['ロープで移動中','Riding the zipline'],['着地したら、床の矢印へ','Follow the floor arrows after landing']);
    else if(!changed('zips')){prompt.at=[94,4,0];if(near(prompt.at,1.15))tell(['ロープの真下で、ジャンプ','Jump beneath the zipline'],['つかんだ後は自動で渡ります','The ride is automatic once attached'],'tJump','jump',['今ジャンプ','Jump now']);else tell(['ロープの下のマークへ','Move beneath the zipline'],['マークの上でジャンプする','Jump from the floor marker']);}
  }
  if(id==='walljump') {
    if(changed('walljumps'))tell(['前入力で、小さな足場へ','Move forward onto the small pad'],['着地まで前入力を続ける','Keep moving forward until you land']);
    else if(progress.path<lesson.path.length)tell(['壁の横を回って、マークへ','Go around the wall to the marker'],['矢印に沿って壁の反対側へ','Follow the arrows around the wall']);
    else if(!near([115,2.8,0],.35)&&ground){prompt.at=[115,2.8,0];tell(['壁のそばのマークへ','Move close to the wall'],['壁のそばで二度ジャンプします','Jump twice while close to the wall']);}
    else if(ground&&Math.hypot(c.vel.x,c.vel.z)>.4)tell(['移動を離して、止まる','Release movement to stop'],['止まったら、ジャンプを一回','Press Jump once after stopping'],'','wait');
    else if(ground)tell(['まず、その場でジャンプ','First, jump beside the wall'],['移動を離して、ジャンプを一回','Release movement and press Jump once'],'tJump','jump',['一回目','First jump']);
    else if(c.pos.y>3.05)tell(['もう一度、ジャンプ','Press Jump again'],['押したら前入力で、壁から離れる','Then move forward, away from the wall'],'tJump','double-jump',['もう一度','Jump again']);
  }
  if(id==='swing') {
    const active=window.skySwing.active, ready=document.getElementById('tJump').dataset.swingReady==='true';
    if(active)tell(ready?['緑。今、ジャンプ！','Green. Jump now!']:['緑になるまで待つ','Wait for the green cue'],['本編と同じ「今！」と緑の合図','Use the native NOW and green cues'],ready?'tJump':'',ready?'swing-jump':'wait',ready?['今ジャンプ','Jump now']:'');
    else if(changed('barJumps'))tell(prompt.at[0]>window.skySwing.course.bars.at(-1).at[0]?['前入力で、向こうの足場へ','Keep moving toward the landing']:['前入力で、次の鉄棒へ','Keep moving toward the next bar'],['空中で進み、足場へ着地する','Keep travelling forward and land on the roof']);
    // The first prompt freezes the game until Jump is pressed, so it must not appear at the
    // spawn point: after a retry the player would be forced into a standing jump and never reach the bar.
    else if(ground&&c.pos.x<TAKEOFF_X-.2){prompt.at=[TAKEOFF_X,4,0];tell(['踏切の線まで進む','Move to the take-off line'],['足場の端まで走って、そこでジャンプ','Run to the platform edge, then jump']);}
    else tell(['前へジャンプして、鉄棒へ','Jump forward toward the bar'],['前入力を押したまま、ジャンプ','Keep moving forward while pressing Jump'],'tJump','jump',['ジャンプ','Jump']);
  }
  if(id==='flash'||id==='jumpgun'||id==='rescue') {prompt.action=lesson.action;prompt.cue=id;prompt.press=text('使う','Use');}
  if(id==='dash') {if(!changed('dashPickups'))tell(['青いDASHを取る','Collect the blue DASH'],['触れると、しばらく速く走れます','Touch it for a temporary speed boost']);else if(ground&&c.pos.x>150)tell(['加速したまま、ジャンプ','Jump with the speed boost'],['向こうの低い屋上へ','Head to the lower roof ahead'],'tJump','jump',['ジャンプ','Jump']);}
  if(['hook','zip','flash','rescue'].includes(id))prompt.motion='stop';
  if(['jump','mantle','wallrun','downhill','ladder','swing','dash'].includes(id)&&prompt.cue!=='move')prompt.motion='forward';
  if(id==='jump'&&!ground)prompt.motion='forward';
  if(id==='wallrun'&&(c.state==='wallrun'||changed('wallruns')))prompt.motion='forward';
  if(id==='wallrun'&&prompt.cue==='jump')prompt.at=[50,4.4,-1.3];
  if(id==='walljump'&&(prompt.cue==='wait'||prompt.cue==='jump'||prompt.cue==='double-jump'||changed('walljumps')))prompt.motion=['jump','wait'].includes(prompt.cue)?'stop':'forward';
  if(id==='walljump'&&(prompt.cue==='jump'||prompt.cue==='double-jump'))prompt.at=[119,4,0];
  if(id==='zip'&&!changed('zips')&&prompt.cue==='move')prompt.motion='toward';
  if(id==='swing'){prompt.motion='forward';if(!window.skySwing.active&&!ground){prompt.action='';prompt.cue='move';prompt.press='';prompt.title=prompt.at[0]>window.skySwing.course.bars.at(-1).at[0]?text('前入力で、向こうの足場へ','Keep moving toward the landing'):text('前入力で、次の鉄棒へ','Keep moving toward the next bar');}}
  if(id==='flash') {
    const stopped = window.skyFlashbang.stats.affected > progress.flash;
    if(stopped) {
      prompt.at=[181,0,0];prompt.motion='toward';prompt.action='';prompt.press='';prompt.cue='escape';
      prompt.title=text('追手を吹き飛ばした。今のうちに逃げよう','They are down. Escape now');
      prompt.hint=text('先のマークへ進む','Move to the marker ahead');
    } else if(window.skyFlashbang.grenades.length) {
      prompt.action='';prompt.press='';prompt.cue='wait';prompt.title=text('衝撃が届くのを待つ','Wait for the blast');
    } else if(!ground || !progress.flashPursued) {
      prompt.action='';prompt.press='';prompt.cue='pursuit';prompt.motion='toward';
      prompt.title=text('後ろから追手！ 先のマークへ逃げよう','Pursuers behind you! Run to the marker');
      prompt.hint=text('ゾンビが追いかけてきます。近づいたら衝撃玉','They are chasing you. Use Shockwave when they get close');
    } else {
      prompt.title=text('追手が近い！ 衝撃玉で吹き飛ばそう','They are close! Blast them away with Shockwave');
      prompt.hint=text('衝撃玉で周囲のゾンビを吹き飛ばし、逃げる時間を作ります','Shockwave blasts nearby zombies away and gives you time to escape');
    }
  }
  if(id==='blast'){
    if(changed('blastLaunches')){prompt.motion='stop';prompt.cue='wait';prompt.title=text('上の足場へ、着地を待つ','Wait to land on the upper roof');}
    else if(window.skyBlastBarrels.sequence){prompt.motion='stop';prompt.cue='wait';prompt.title=text('爆破ジャンプ中','Launching from the barrel');}
    else if(window.skyBlastBarrels.assistTarget()){prompt.motion='stop';prompt.title=touch?text('赤い爆破マークをタップ','Tap the red blast marker'):text('赤い爆破マークで Q','Press Q at the red blast marker');}
    else {prompt.motion='toward';prompt.title=text('赤い缶の近くへ','Move closer to the red barrel');prompt.hint=touch?text('赤い爆破マークが出たらタップ','Tap the red blast marker when it appears'):text('赤い爆破マークが出たら Q','Press Q when the red blast marker appears');}
  }
  if(id==='jumpgun'){if(changed('jumpGunLaunches')){prompt.motion='forward';prompt.action='';prompt.press='';prompt.cue='move';prompt.title=text('前入力で、上の屋上へ','Keep moving toward the upper roof');}else if(!window.skyJumpGun.carrying){prompt.action='';prompt.press='';prompt.cue='move';prompt.title=text('金色のJUMPを拾う','Collect the gold JUMP');}else prompt.motion='forward';
    if(touch)prompt.hint=window.skyJumpGun.carrying?text('ジャンプ弾を使う','Use jump shot'):'';}   // 12/25：前は「ジャンプ弾 ／ 4」（4 は PC のキー）
  if(id==='rescue'&&touch)prompt.hint=text('緊急退避を使う','Use Rescue');
  if(id==='rescue'&&c.state==='hook'){prompt.action='';prompt.press='';prompt.cue='wait';prompt.title=text('退避中。着地を待つ','Escaping. Wait to land');}
  // 12/06: the night on the plaza. No marker and no button: run around until the sun is up (guided-night.js).
  if(id==='dawn'){
    prompt.action='';prompt.press='';prompt.cue='dawn';prompt.motion='free';
    if(window.skyGuidedNight&&!window.skyGuidedNight.running){prompt.title=text('朝日が昇った','The sun is up');prompt.hint=text('ゾンビはもう動けない','The zombies cannot move anymore');prompt.motion='stop';}
  }
  // 12/11: after the dodge the runner stands on a crate, and the engine stops walking at a ledge higher than 0.4 m (jump to
  // get down). Say so; after 1.2 s on the crate, pause on Jump like the other first-time actions.
  if(id==='exit'&&window.skyGuidedParry?.onCrate()){
    const long=window.skyGuidedParry.crateFor>1.2;
    tell(['木箱から、ジャンプで降りる','Jump down from the crate'],['縁では止まります。降りるときはジャンプ','You stop at edges. Jump to get down'],long?'tJump':'',long?'jump':'move',long?['ジャンプ','Jump']:'');
    prompt.motion='forward';
  }
  // 12/11 (docs/GUIDED_PARRY_2026-12-11.md): the dodge. Stand between the crates, watch the cue around your head go orange
  // then red, and jump on red: the game pauses once the cue is red (guided-coach.js) and resumes on the real Jump.
  if(id==='parry'){
    const P=window.skyGuidedParry,tier=P?.tier?.(),miss=P?.miss,done=P?.kicked||P?.flying;
    Object.assign(prompt,{at:window.skyPracticeCourse.parry.stand,action:'',press:'',cue:'wait',motion:'stop'});
    if(done)tell(['かわした！ そのまま木箱の上へ','Dodged! Onto the crate'],['赤で跳ぶと、追手を蹴って近くの物へ乗れます','Jumping on red kicks the chaser and lands you on something nearby'],'','wait');
    else if(!P?.engaged)tell(['木箱の間のマークへ','Move to the marker between the crates'],['追手が来たら、合図に合わせてかわします','When the chaser comes, dodge on its cue'],'','move');
    else if(tier==='red')tell(['赤。今、ジャンプ！','Red. Jump now!'],['追手を蹴って、木箱へ跳び乗る','Kick the chaser and land on the crate'],'tJump','parry-red',['今ジャンプ','Jump now']);
    else if(tier==='orange')tell(['オレンジ。まだ押さない','Orange. Not yet'],['赤に変わったらジャンプ','Jump when it turns red'],'','wait');
    else tell(['追手が来る。止まって、合図を見る','A chaser is coming. Stop and watch the cue'],['頭のまわりの合図が オレンジ → 赤。赤でジャンプ','The cue around your head: orange → red. Jump on red'],'','wait');
    prompt.motion=prompt.cue==='move'?'toward':'stop';
    // after a miss, the hint says what to change (one whole sentence each, so the dictionaries can translate it)
    const fix={bite:['噛まれた（ここでは痛くない）。赤になったらジャンプ','Bitten (no harm here). Jump when it turns red'],orange:['オレンジでも、かわせる。木箱へ跳び乗るのは赤','Orange dodges too. Red takes you onto the crate'],early:['合図の前に押した。赤になってからジャンプ','That was before the cue. Wait for red, then jump'],floor:['木箱から遠かった。マークに立ってから','Too far from the crates. Stand on the marker first']}[miss];
    if(fix&&!done)prompt.hint=text(...fix);
  }
  return prompt;
}
