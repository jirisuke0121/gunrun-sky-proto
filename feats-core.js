((root)=>{
// Confirmed gameplay events only. One instance per run. No storage, RNG or game mutation.
const cards = [
 ['drop','降りたら即装備','supply'],['glass','窓からお邪魔','window'],
 ['long','ひとっ飛び','hook'],['high','屋根まで一直線','hook'],
 ['ride','山頂から五重塔へ','zip'],['relay','空中乗り換え','zip'],
 ['double','二段ロケット','tower'],['tour','旧市街をひと筆で','tower'],
 ['red','形勢逆転','dodge'],['split','身代わり大脱出','decoy'],
 ['escape','爆風に乗って','barrel'],['barrel','一石二鳥','barrel'],
 ['bait','分身の罠','barrel'],['shock','一歩も通すな','shock'],
 ['scatter','まとめて一発','shot'],['silent','風のように','clear'],
 ['dawn','薄氷の夜明け',null]
].map(([id,title,group])=>({id,title,group}))
function progress(ids=[]) {
 const set=new Set(Array.isArray(ids)?ids:[]), known=cards.filter(c=>set.has(c.id))
 const groups=[...new Set(known.map(c=>c.group).filter(Boolean))]
 return {known:known.map(c=>c.id),groups}
}
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const distinct=a=>new Set(Array.isArray(a)?a.filter(x=>x!=null):[]).size
const within=(s,t,d)=>Number.isFinite(s)&&t>=s&&t-s<=d
const pad=([x,y,z])=>x>=-20.6&&x<=-17.6&&z>=-12.9&&z<=-11.1&&Math.abs(y-4.2)<.15
function createRun({map,eligible=false,known=[]}={}) {
 const old=map==='old-town',temple=map==='temple',before=progress(known)
 const wins=new Set(),best={shock:0,barrel:0,shot:0}
 const valid=eligible===true&&(old||temple)
 let closed=false,clock=-1,air=null,opened=false,drop=null,glass=null,road=null,windowAt=null
 const win=id=>wins.add(id)
 function event(e) {
  if(!valid||closed||!Number.isFinite(e?.t)||e.t<0||e.t<clock)return
  const {t,p}=e;clock=t
  switch(e.type){
   case 'interrupt': air=drop=glass=road=windowAt=null;opened=true;break
   case 'opening':
    if(!opened&&point(p)&&e.rescued===false){drop=t;if(old&&pad(p))glass=t}
    opened=true;break
   case 'pickup': if(e.openingBox===true&&within(drop,t,1))win('drop');break
   case 'shock':
    if(Number.isSafeInteger(e.hits))best.shock=Math.max(best.shock,e.hits)
    if(best.shock>=3)win('shock')
    break
   case 'shot':
    if(Number.isSafeInteger(e.hits)||e.weapon==='SG'){
     best.shot=Math.max(best.shot,Number.isSafeInteger(e.hits)?e.hits:distinct(e.targets))
     if(best.shot>=2)win('scatter')
    }break
   case 'split':
    if(e.active===true&&e.grounded===true&&e.unhurt===true&&e.gap>=10&&Number.isFinite(e.gap)&&distinct(e.near)>=2)win('split')
    break
   case 'tower': air=old?{kind:'tower'}:null;road=windowAt=null;break
   case 'barrel':{
    const n=distinct(e.directDeaths)
    best.barrel=Math.max(best.barrel,n)
    if(n>=2){
     win('barrel')
     if(e.decoyActive===true&&Number.isFinite(e.distance)&&e.distance>=0&&e.distance<=2)win('bait')
    }
    if(e.launched===true){
     air={kind:'blast',kills:n,chain:old&&e.id==='crossing'&&within(road,e.acceptedAt,2)&&e.acceptedAt<=t&&t-e.acceptedAt<5}
     road=windowAt=null
    }break
   }
   case 'dodge':air=e.red===true&&e.up===true&&point(p)?{kind:'red',p:[...p]}:null;break
   case 'zipExit':
    air=e.jumped===true?{kind:'zip'}:temple&&e.completed===true&&e.line==='zip-peak-pagoda'?{kind:'ride'}:null
    break
   case 'hook':
    air=air?.kind==='zip'?{kind:'relay'}:e.grounded===true&&point(p)?{kind:'hook',p:[...p]}:null
    break
   case 'otherMove': air=null;break
   case 'land':{
    const a=air;air=null
    if(!a||!point(p))break
    if(a.kind==='tower')road=t
    if(a.kind==='blast'){
     if(a.kills>=1)win('escape')
     if(a.chain){win('double');windowAt=t}
    }
    if(a.kind==='red'&&p[1]-a.p[1]>=.5)win('red')
    if(a.kind==='relay')win('relay')
    if(a.kind==='ride'&&flat(p,[35.1,13.6,-5])<=5&&Math.abs(p[1]-13.6)<=.5)win('ride')
    if(a.kind==='hook'){
     if(flat(p,a.p)>=20)win('long')
     if(p[1]-a.p[1]>=4)win('high')
    }
    break
   }
   case 'inside':
    if(old&&e.brokenFromWest===true&&point(p)&&p[0]>=-9&&Math.abs(p[1]-4)<=.2&&Math.abs(p[2]+12)<=1){
     if(within(glass,t,6))win('glass')
     if(within(windowAt,t,6))win('tour')
    }break
  }
 }
 function finish({reason,life,parkour,eligibleAtEnd=true}={}){
  if(closed)return null
  closed=true
  if(!valid||eligibleAtEnd!==true||!['time','fell','caught'].includes(reason))return null
  if(reason==='time'&&parkour===true)win('silent')
  if(reason==='time'&&life===1)win('dawn')
  const fresh=[...wins].filter(id=>!before.known.includes(id))
  const next=progress([...before.known,...fresh])
  return {...next,fresh,best}
 }
 return {event,finish, pending:()=>[...wins]}
}

const SAVE='gunrun-feats-v1'
function createBook(storage) {
 let memory=[], volatile=false
 function read(){
  try{
   const value=JSON.parse(storage.getItem(SAVE)||'[]')
   if(Array.isArray(value))memory=progress([...memory,...value]).known
  }catch{volatile=true}
  return [...memory]
 }
 function save(ids){
  const known=read(),fresh=progress(ids).known.filter(id=>!known.includes(id))
  memory=progress([...known,...fresh]).known
  try{storage.setItem(SAVE,JSON.stringify(memory));volatile=false}catch{volatile=true}
  return {known:[...memory],fresh,volatile}
 }
 return {read,save}
}
const api={createRun,progress,cards,createBook,SAVE}
if(typeof module==='object'&&module.exports)module.exports=api
else root.skyFeatsCore=api
})(globalThis)
