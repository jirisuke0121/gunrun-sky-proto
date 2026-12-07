const assert=require('node:assert/strict');
const {reachable,allows,LIMIT}=require('../spawn-reach.js');
// Walking cost from the spawn point to the player decides whether a respawn is accepted.
assert.deepEqual(LIMIT,{cost:60,ratio:1.6,slack:8});
assert.equal(reachable(40,35),true,'usual respawn: cost 25-48');
assert.equal(reachable(58,40),true,'just under the cap');
assert.equal(reachable(61,60),false,'over the absolute cap');
assert.equal(reachable(95,41),false,'roof spawn: cost far above the straight distance');
assert.equal(reachable(50,20),false,'detour of more than 1.6x + 8 m');
assert.equal(reachable(Infinity,30),false,'unreachable');
assert.equal(reachable(NaN,30),false);
const game=(cost,{own=0,node=5,mode='menu'}={})=>({mode,P:{node:1,pos:{x:0,y:0,z:0}},FIELD:{1:own,[node]:cost},nodeAt:()=>node});
const at={x:30,y:3,z:0};
assert.equal(allows(at,'',game(40)),true);
assert.equal(allows(at,'',game(95)),false,'applies while the start screen closes (opening wave), not only in play');
assert.equal(allows(at,'drop',game(95)),false);assert.equal(allows(at,'surge',game(95)),false);
for(const kind of ['ambush','guard','squeeze','stalker'])assert.equal(allows(at,kind,game(95)),true,kind+' anchors follow their own lead rules');
assert.equal(allows({x:30,y:-3.5,z:0},'',game(46)),false,'pit spawn while the player is above ground');
const inPit=game(46);inPit.P.pos.y=-3.5;
assert.equal(allows({x:30,y:-3.5,z:0},'',inPit),true,'a player standing in the pit still gets pit spawns');
assert.equal(allows(at,'',game(95,{own:Infinity})),true,'field not built yet: never block spawns');
assert.equal(allows(at,'',{...game(95),nodeAt:()=>-1}),false,'a point off the walking graph is refused: the zombie could never move');
assert.equal(allows({x:30,y:15,z:0},'origin',{...game(95),nodeAt:()=>-1}),true,'take-off points in the air are not judged');
assert.equal(allows(at,'',{P:game(1).P}),true,'no field: allowed');
// 2026-12-07：断られ続けたら段々ゆるめる（行きにくい所に立つ人にも追手を出す）
{const R=require('../spawn-reach.js');R.resetValve();
 for(let i=0;i<R.VALVE.after;i++)assert.equal(allows(at,'',game(70)),false,'the first refusals stay refusals');
 assert.equal(allows(at,'',game(70)),true,'after a run of refusals a slightly costlier site is let through (70 <= 60 x 1.25)');
 assert.equal(allows(at,'',game(70)),false,'and the limit is back to normal after one spawn');
 R.resetValve();let n=0;while(!allows(at,'',game(95))&&n<40)n++;assert.ok(n>R.VALVE.after&&n<12,'a far site needs a longer run of refusals: '+n);
 R.resetValve();for(let i=0;i<60;i++)assert.equal(allows(at,'',game(60*R.VALVE.max+1)),false,'never wider than MAX times the limit');
 R.resetValve();for(let i=0;i<30;i++)assert.equal(allows({x:30,y:-3.5,z:0},'',game(46)),false,'pits stay closed');
 R.resetValve();for(let i=0;i<30;i++)assert.equal(allows(at,'',{...game(95),nodeAt:()=>-1}),false,'points off the graph stay closed');
 R.resetValve();}
console.log('PASS spawn gate: cost cap, detour ratio, gated kinds, opening wave, safe fallbacks, pressure valve');
