const assert=require('node:assert/strict')
const {cards,progress,createRun,createBook,SAVE}=require('../feats-core.js')
const old={map:'old-town',eligible:true},end={reason:'caught'}
let checks=0
function eq(a,b){assert.deepEqual(a,b);checks++}
const run=(events,opts={},finish=end)=>{
 const r=createRun({...old,...opts})
 events.forEach(([type,t,fields])=>r.event({type,t,...fields}))
 return r.finish(finish)
}
function check(events,ids=[],opts={},finish=end){eq(run(events,opts,finish).fresh.sort(),ids.sort())}
const blast=['barrel',1,{launched:true,directDeaths:[1,2,2],decoyActive:true,distance:2}]
const land=['land',2,{p:[1,0,0]}],halt=['interrupt',1.5],all=['bait','barrel','escape']
check([blast,land],all)
eq(run([blast,land]).groups,['barrel'])
check([blast,halt,land],['bait','barrel'])
check([blast,land],[],{known:all})
check([['barrel',0,{directDeaths:[1,1]}],['barrel',1,{directDeaths:[2]}]])
check([['barrel',0,{directDeaths:[1,2],distance:null,decoyActive:true}],land],['barrel'])
check([['shock',0,{hits:2}],['shock',1,{hits:1}]])
check([['shock',1,{hits:3}]],['shock'])
check([['shot',0,{weapon:'SG',targets:[1,1]}],['shot',1,{weapon:'SG',targets:[2]}]])
check([['shot',0,{weapon:'SG',targets:[1,2]}]],['scatter'])
const sample={near:[1,2],gap:10,active:true,grounded:true,unhurt:true}
check([['split',1,sample]],['split'])
for(const delta of [{gap:9.999},{unhurt:false},{near:[1,1]},{active:false},{grounded:false}])check([['split',1,{...sample,...delta}]])
const red=['dodge',1,{p:[0,-.5,0],red:true,up:true}]
check([red,land],['red']);check([red,halt,land]);check([red,['land',1.9,{p:[0,-.01,0]}],land])
const zip=['zipExit',0,{jumped:true}],hook=['hook',1,{p:[21,-4,0],grounded:true}]
check([zip,['hook',1],land],['relay']);check([zip,land,['hook',3],['land',4,{p:[1,0,0]}]])
check([hook,land],['long','high']);eq(run([hook,land]).groups,['hook'])
const ride=['zipExit',1,{completed:true,line:'zip-peak-pagoda'}],pagoda=['land',2,{p:[35.1,13.6,-5]}]
check([ride,pagoda]);check([ride,pagoda],['ride'],{map:'temple'})
const open=['opening',0,{p:[-19,4.2,-12],rescued:false}],pickup=['pickup',1,{openingBox:true}]
const inside=['inside',6,{p:[-9,4,-12],brokenFromWest:true}]
check([open,pickup,inside],['drop','glass'])
check([open,['pickup',1.01,pickup[2]],['inside',6.01,inside[2]]])
check([['opening',0,{...open[2],rescued:true}],open,pickup,inside])
const start=[['tower',0],land],jump=['barrel',5,{id:'crossing',launched:true,acceptedAt:4}],next=['land',6,land[2]]
const tour=[...start,jump,next,['inside',12,inside[2]]]
check(tour,['double','tour']);eq(run(tour).groups,['tower'])
check(tour,[],{map:'temple'});check([...start,['interrupt',3],jump,next])
check([...start,['barrel',5,{...jump[2],acceptedAt:4.01}],next])
check([...start,jump,next,['inside',12.01,inside[2]]],['double'])
check([],['silent','dawn'],{},{reason:'time',life:1,parkour:true})
check([],[],{},{reason:'caught',life:1,parkour:true})
eq(run([blast],{eligible:false}),null);eq(run([blast],{map:'other'}),null)
eq(run([blast],{},{reason:'quit'}),null);eq(run([blast],{},{...end,eligibleAtEnd:false}),null)
const r=createRun(old);eq(r.finish(end).fresh,[]);r.event({type:'shock',t:0,hits:5});eq(r.finish(end),null)
eq(new Set(cards.map(a=>a.id)).size,17)
check([['shot',0,{hits:1}],['shot',1,{hits:1}]])
check([['shot',0,{hits:2}]],['scatter'])
let raw='not json'
const storage={getItem:()=>raw,setItem:(key,v)=>{assert.equal(key,SAVE);raw=v}}
const a=createBook(storage),b=createBook(storage)
eq(a.read(),[])
eq(a.save(['glass','glass','unknown']).fresh,['glass'])
eq(b.save(['drop']).known,['drop','glass'])
eq(a.save(['glass','shock']).fresh,['shock'])
eq(createBook(storage).read(),['drop','glass','shock'])
const temp=createBook({getItem(){throw Error('denied')},setItem(){throw Error('full')}})
eq(temp.save(['silent']).volatile,true);eq(temp.read(),['silent'])
eq(run([blast,land],{known:['barrel']}).fresh.sort(),['bait','escape'])
eq(run([blast,land],{},{reason:'fell'}).fresh.sort(),all.sort())
console.log(checks,'feats checks passed')
