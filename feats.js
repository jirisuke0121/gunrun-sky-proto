// 攻略記録は端末内で共有。SP・得点・順位には接続しない。
(() => {
 const core=window.skyFeatsCore
 if (!core) return
 const book=core.createBook({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)})
 const map=()=>window.SKY_TEMPLE_MAP?'temple':'old-town'
 const $=id=>document.getElementById(id)
 const pos=c=>[c.pos.x,c.pos.y,c.pos.z]
 const eligible=()=>!!(window.skyChallenge?.profile?.()&&!window.skyChallenge.debug&&!window.skyGuidedMode&&
   !window.skyPracticeMode&&!window.skyOwnerReplay&&!window.skyHumanView?.firstPersonRun&&!window.__game?.GAME.mission&&
   (window.SKY_TEMPLE_MAP||!window.SKY_CANYON_MAP)&&!window.skyRuleFlags?.inSearch(location.search).length)
 let run,g,last,prev,wasGrounded,decoy,life,broken,seenTower,seenZip,opening,interrupted
 function snapshot(){
  const s=g.stats,r=window.skyParry?.stats
  return [s.falls||0,s.rescues||0,s.towerTunnel||0,s.windowDives||0,s.weaponPickups||0,r?.parries||0,r?.redUp||0]
 }
 function start(){
  g=window.__game
  run=eligible()?core.createRun({eligible:true,map:map(),known:book.read()}):null
  last=null;decoy=null;broken=seenTower=seenZip=opening=interrupted=false
  prev=snapshot();wasGrounded=g.P.onGround
  $('featResult')?.remove()
 }
 function emit(type,fields){run?.event({type,t:g.GAME.t,...fields})}
 function move(type,fields){
  if(!run)return
  if(type==='opening')opening=!fields.rescued
  if(type==='zipExit')seenZip=true
  if(type==='hook'||type==='zipExit')wasGrounded=false
  emit(type,{p:pos(g.P),grounded:g.P.onGround,...fields})
 }
 function zipEnd(line,dir){
  // 寺の山頂発。座標は変換後のワールド座標。逆方向を除外。
  const peak=dir>0&&Math.abs(line.a[0]-52.2)<.1&&Math.abs(line.a[2]+26.6)<.1
  move('zipExit',{completed:true,line:peak?'zip-peak-pagoda':''})
 }
 function blast(b,directDeaths,launched,acceptedAt){
  if(!run)return
  const p=window.skyDecoy?.active?.pos
  emit('barrel',{id:b.id,directDeaths,launched,acceptedAt,decoyActive:!!p,
   distance:p?Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z):null})
  if(launched)wasGrounded=false
 }
 function step(){
  if(!run)return
  const c=g.P,s=g.stats,r=window.skyParry?.stats,d=window.skyDecoy?.active
  if((s.falls||0)!==prev[0]||(s.rescues||0)!==prev[1]){
   emit('interrupt');broken=opening=false;prev[0]=s.falls||0;prev[1]=s.rescues||0;interrupted=true
  }
  if((s.towerTunnel||0)>prev[2]){emit('tower');seenTower=true;prev[2]=s.towerTunnel}
  if((s.windowDives||0)>prev[3]){broken=true;prev[3]=s.windowDives}
  if(opening&&(s.weaponPickups||0)>prev[4]){
   // 最初の通常投下は10秒後。開始1秒以内に取れるのは初期箱だけ。
   emit('pickup',{openingBox:true});opening=false
  }
  if((r?.parries||0)!==prev[5]){
   const up=(r?.redUp||0)>prev[6]
   emit('dodge',{red:up,up,p:pos(c)});prev[5]=r?.parries||0;prev[6]=r?.redUp||0
  }
  if(d!==decoy){decoy=d;life=c.life;interrupted=false}
  if(d&&c.life<life)interrupted=true
  if(d&&!interrupted&&c.onGround&&c.pos.distanceToSquared(d.pos)>=100){
   const near=[]
   for(const z of g.zombies)if(!z.dead&&!z.remove&&z.pos.distanceToSquared(d.pos)<9)near.push(z)
   if(near.length>=2){emit('split',{active:true,grounded:true,unhurt:true,gap:c.pos.distanceTo(d.pos),near});interrupted=true}
  }
  if(!wasGrounded&&c.onGround)emit('land',{p:pos(c)})
  wasGrounded=c.onGround
  if(broken){
   if(c.pos.x< -14.3||Math.abs(c.pos.z+12)>1.6||c.pos.y<3.45)broken=false
   else if(c.pos.x>=-9&&c.onGround){emit('inside',{p:pos(c),brokenFromWest:true});broken=false}
  }
 }
 function finish(reason,b){
  if(!run)return
  step()
  const result=run.finish({reason,life:g.P.life,parkour:b?.parkour,eligibleAtEnd:eligible()})
  run=null
  if(!result)return
  last={...result,...book.save(result.fresh)}
  showResult()
 }
 window.skyFeats={start,step,move,blast,zipEnd,finish,get last(){return last},get known(){return book.read()},get pending(){return run?.pending()||[]}}
 // UI
 const goal={
  drop:'滑空で着地して1秒以内に武器箱を拾う',
  glass:'旧市街の北西の踏み切り台に降り、6秒以内に窓を破って通路の奥へ',
  long:'足場からフックで水平に20m以上移動して着地する',
  high:'足場からフックで4m以上高い場所に着地する',
  ride:'寺の山頂からジップラインを最後まで滑り、五重塔の四層に着地する',
  relay:'ジップラインから跳び、空中でフックを使って着地する',
  double:'旧市街の塔から着地後2秒以内に交差点の樽を起爆し、爆風で飛んで着地する',
  tour:'二段ロケットの着地から6秒以内に西の窓を破り、通路の奥まで走る',
  red:'赤の合図で上にかわし、50cm以上高い場所に着地する',
  split:'分身の3m以内に追手を2体集め、無傷で分身から10m以上離れて接地する',
  escape:'同じ樽で追手を倒し、爆風で飛んで着地する',
  barrel:'樽1個の爆発で追手を2体以上倒す',
  bait:'分身から2m以内の樽1個で追手を2体以上倒す',
  shock:'衝撃玉1個で追手を3体以上吹き飛ばす',
  scatter:'ショットガンの1発を追手2体以上に当てる',
  silent:'発砲も撃破もせずに夜明けを迎える',
  dawn:'ライフ1で夜明けを迎えた',
 }
 const el=(tag,text,cls)=>{
  const n=document.createElement(tag)
  if(text)n.textContent=text
  if(cls)n.className=cls
  return n
 }
 const titles=Object.fromEntries(core.cards.map(c=>[c.id,c.title]))
 const total=core.cards.filter(c=>c.group).length
 const count=ids=>ids.filter(id=>id!=='dawn').length+' / '+total
 let dialog,homeButton,filter,back
 function paint(){
  const ids=book.read(),list=$('featRows')
  $('featCount').textContent=count(ids)
  $('featMeter').value=ids.filter(k=>k!=='dawn').length
  list.replaceChildren()
  for(const c of core.cards){
   const done=ids.includes(c.id)
   if(!done&&!c.group)continue
   if(filter===1&&done||filter===2&&!done)continue
   const li=el('li'),section=el('div')
   li.dataset.complete=String(done)
   li.dataset.id=c.id
   if(!c.group)section.append(el('small','隠し記録'))
   section.append(el('strong',c.title),el('p',goal[c.id]))
   const mark=el('i',done?'✓':'')
   mark.setAttribute('aria-label',done?'達成済み':'未達成')
   li.append(mark,section)
   if(last?.fresh.includes(c.id))li.classList.add('featNew')
   list.append(li)
  }
  list.scrollTop=0
  const buttons=dialog.querySelectorAll('nav button')
  buttons.forEach((btn,i)=>{
   btn.disabled=i===1&&ids.filter(k=>k!=='dawn').length===total||i===2&&!ids.length
   btn.setAttribute('aria-pressed',String(filter===i))
  })
 }
 function open(e){
  if(!dialog||dialog.open)return
  back=e.currentTarget;filter=0;paint()
  dialog.showModal()
  if(back.id==='featResult'){
   const id=back.dataset.target
   const li=Array.from($('featRows').children).find(n=>n.dataset.id===id)
   if(li)li.scrollIntoView({block:'center'})
  }
 }
 function hint(){
  const missing=id=>!last.known.includes(id)
  if(seenTower&&broken&&missing('tour'))return ['tour','窓の奥を狙って走り続けよう']
  if(seenTower&&missing('double'))return ['double','着地したら交差点の樽でもう一度飛ぼう']
  if(last.best.barrel===1&&missing('barrel'))return ['barrel','樽のそばに2体集めてみよう']
  if(last.best.shock===2&&missing('shock'))return ['shock','衝撃玉は3体が集まった瞬間に']
  if(last.best.shot===1&&missing('scatter'))return ['scatter','2体が重なったらショットガンを撃とう']
  if(seenZip&&missing('relay'))return ['relay','ジップから跳んだら空中でフックを使おう']
  return null
 }
 function showResult(){
  const host=document.querySelector('#unityResultCard .uc-result-heading')
  if(!host||!dialog)return
  const ids=last.fresh
  const next=hint()
  if(!ids.length&&!next&&!last.volatile)return
  const b=el('button')
  b.type='button';b.id='featResult';b.dataset.fresh=String(!!ids.length)
  b.dataset.target=ids.includes('tour')?'tour':ids.includes('bait')?'bait':ids[0]||next?.[0]||''
  b.append(el('b',last.volatile?'保存できませんでした':ids.length?'初達成':'次の一手'),
    el('span',ids.length?titles[b.dataset.target]:next?.[1]||'攻略帳'))
  if(ids.length>1)b.append(el('small','+'+(ids.length-1)))
  b.append(el('i','›'));b.onclick=open;host.insertBefore(b,$("unityResultGoal"))
 }
 document.addEventListener('DOMContentLoaded',()=>{
  const header=document.querySelector('#homeTasks h3')
  if(!header)return
  homeButton=el('button','攻略帳');homeButton.type='button';homeButton.id='featBook'
  homeButton.setAttribute('aria-haspopup','dialog');homeButton.onclick=open
  header.after(homeButton)
  dialog=el('dialog');dialog.id='featDialog';dialog.setAttribute('aria-labelledby','featTitle')
  dialog.innerHTML='<div class="featHead"><h2 id="featTitle">攻略帳</h2><b id="featCount"></b><progress id="featMeter" max="16"></progress><button type="button" autofocus>閉じる</button></div><nav></nav><ul id="featRows"></ul>'
  dialog.querySelector('button').onclick=()=>dialog.close()
  dialog.onclose=()=>back?.focus({preventScroll:true})
  dialog.onclick=e=>{if(e.target===dialog&&e.target.getBoundingClientRect().top>e.clientY)dialog.close()}
  ;['すべて','未達成','達成済み'].forEach((label,i)=>{
   const button=el('button',label)
   button.type='button'
   button.onclick=()=>{filter=i;paint()}
   dialog.querySelector('nav').append(button)
  })
  document.body.append(dialog)
  window.addEventListener('keydown',e=>{
   if(!dialog.open)return
   e.stopImmediatePropagation()
   if(e.key==='Escape'){e.preventDefault();dialog.close()}
  },true)
 })
})()
