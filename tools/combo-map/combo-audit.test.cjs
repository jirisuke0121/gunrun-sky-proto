const { test } = require('node:test');
const assert = require('node:assert/strict');
const { audit, required } = require('./combo-audit.js');
const pane={x:-14.04,minY:4,maxY:7.2,minZ:-12.9,maxZ:-11.1};
const one={state:'swing',bar:'oldtown-north-corner-bar'};
const two={state:'swing',bar:'oldtown-north-corner-bar-2'};
const through=[{rope:6},{x:-14.1},{x:-14}];
const tower={state:'hook',hook:[44,15.6,-5]};
const slide=[{state:'slide'},{tunnel:true}];
const wall=[{state:'zip'},{state:'wallrun',x:26.5,z:-24.9},{state:'wallrun',x:34.6,z:-24.9}];
function check(id,frames,options={}) {
  const a=audit(id);
  frames.forEach((f,i)=>a.step({state:'normal',x:0,y:4.6,z:-12,...f},i,pane));
  return a.result({arrived:true,placed:0,plainMode:false,...options});
}
test('every current route has a contract',()=>{
  assert.deepEqual(Object.keys(required).sort(),require('./combos.json').map(p=>p.id).sort());
});
test('two frames on one bar cannot substitute for two bars',()=>{
  assert.equal(check('c3',[...through,one,one]).ok,false);
  assert.equal(check('c3',[...through,one,two]).ok,true);
  assert.equal(check('c3',[...through,two,one]).ok,false);
});
test('window requires a continuous eastward airborne crossing, even after glass breaks',()=>{
  for(const e of [{ground:true},{z:-10},{y:8},{x:-12},{x:-14.5}])
    assert.equal(check('c3',[...through.slice(0,2),{x:-14,...e},one,two]).ok,false);
  assert.equal(check('c3',[{rope:6},one,two]).ok,false);
});
test('hook identity and launch both matter',()=>{
  assert.equal(check('h1',[tower,...slide]).ok,true);
  assert.equal(check('h1',[tower,slide[0]]).ok,false);
  assert.equal(check('h1',[{state:'hook',hook:[29,13,-10]},...slide]).ok,false);
});
test('wall must run continuously east for 8 m on the north side',()=>{
  assert.equal(check('h2',wall).ok,true);
  assert.equal(check('h2',[wall[0],wall[1],{},wall[2]]).ok,false);
  assert.equal(check('h2',[wall[0],wall[1],{...wall[2],x:34}]).ok,false);
});
test('hold identity is independent of normal state and hop',()=>{
  const a={hold:'br-ledge'}, b={hold:'br-ledge2'};
  assert.equal(check('c2',[a,b,...wall]).ok,true);
  assert.equal(check('c2',[a,a,...wall]).ok,false);
  assert.equal(check('c2',[{hanging:true},b,...wall]).ok,false);
});
test('placed red runs can pass only the downstream segment',()=>{
  const r=check('r1',[{state:'zip'}],{placed:1});
  assert.equal(r.ok,false); assert.equal(r.segmentOk,true);
  assert.equal(check('r5',[],{placed:1,plainMode:true}).plain,false);
});
test('plain excludes special actions, even if state stays normal',()=>{
  const p={plainMode:true};
  for(const frame of [{rope:6},{hanging:true},one,tower,{tunnel:true},{state:'zip'}])
    assert.equal(check('h1',[frame],p).plain,false);
  assert.equal(check('c3',through.slice(1),p).plain,false);
  assert.equal(check('h1',[{state:'ledge'}],p).plain,true);
  assert.equal(check('h1',[],{...p,failed:true}).plain,false);
  assert.equal(check('h1',[],{...p,arrived:false}).plain,false);
});
