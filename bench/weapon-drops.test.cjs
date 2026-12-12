// 12/12: where a 10-second crate lands (weapon-drops.js, docs/WEAPON_DROPS_2026-12-12.md).
const assert = require('node:assert/strict');
import('../weapon-drops.js').then(W => {
  assert.equal(W.srAmmo(0, false), 5); assert.equal(W.srAmmo(2, false), 5, 'not holding SR: a fresh 5');
  assert.equal(W.srAmmo(2, true), 7); assert.equal(W.srAmmo(0, true), 5); assert.equal(W.srAmmo(6, true), 8, 'capped at 8'); assert.equal(W.srAmmo(8, true), 8);
  const { routeDistances, dropScore, dropScale, DROP_ROUTE, SNIPER_SEQUENCE } = W;
  // A line of nodes 2 m apart on the floor, a 3 m step (the runner can mantle it) and a 3.5 m step (pursuers only).
  const nodes = [0, 2, 4, 6, 8].map((x, id) => ({ id, x, y: 0, z: 0 }));
  nodes.push({ id: 5, x: 10, y: 3, z: 0 }, { id: 6, x: 0, y: 3.5, z: 2 }, { id: 7, x: 40, y: 0, z: 40 });
  const E = [], out = nodes.map(() => []);
  const link = (from, to, climb = 0, door) => { out[from].push(E.push({ from, to, climb, door }) - 1); };
  for (let i = 0; i < 4; i++) { link(i, i + 1); link(i + 1, i); }
  link(4, 5, 3); link(0, 6, 3.5);
  const graph = { nodes, E, out };
  const d = routeDistances(graph, 0);
  assert.equal(d[4], 8, 'walk along the line');
  assert.ok(Math.abs(d[5] - (8 + Math.hypot(2, 3))) < 1e-4, 'a 3 m step counts');
  assert.equal(d[6], Infinity, 'a 3.5 m step is the pursuers\' only');
  assert.equal(d[7], Infinity, 'not linked');
  assert.equal(routeDistances(graph, -1)[0], Infinity, 'runner off the graph');
  link(0, 7, 0, { off: false });
  assert.equal(routeDistances(graph, 0)[7], Infinity, 'a closed door is not a way');

  const type = { distance: 20 }, still = { x: 0, z: 0, vx: 0, vz: 0 };
  assert.equal(dropScore({ x: 3, z: 0 }, still, type, 3), null, 'not on the runner\'s head');
  assert.equal(dropScore({ x: 20, z: 0 }, still, type, Infinity), null, 'no way there');
  assert.equal(dropScore({ x: 20, z: 0 }, still, type, DROP_ROUTE.max + 1), null, 'too long a walk');
  assert.equal(dropScore({ x: 20, z: 0 }, still, type, 20), 0, 'the weapon\'s distance, along the walk');
  assert.equal(dropScore({ x: 8, z: 0 }, still, type, 30), 10, 'near in a straight line, far to walk: worse');
  assert.equal(dropScore({ x: 20, z: 0 }, still, type, 12, { scale: dropScale('easy') }), 0, 'easy: 0.6 of the distance');
  assert.equal(dropScale('normal'), .8); assert.equal(dropScale('hard'), 1); assert.equal(dropScale('extreme'), 1); assert.equal(dropScale(undefined), 1);
  assert.equal(dropScore({ x: 10, z: 0 }, still, type, 10, { need: true }), 0, 'empty hands: 10 m whatever the weapon');
  const run = { x: 0, z: 0, vx: 6, vz: 0 };
  assert.equal(dropScore({ x: 20, z: 0 }, run, type, 20), 0, 'ahead: no penalty');
  assert.equal(dropScore({ x: -20, z: 0 }, run, type, 20), 2 * DROP_ROUTE.behind, 'behind: the full penalty');
  assert.equal(dropScore({ x: 0, z: 20 }, run, type, 20), DROP_ROUTE.behind, 'to the side: half');
  assert.equal(dropScore({ x: -20, z: 0 }, { x: 0, z: 0, vx: 1, vz: 0 }, type, 20), 0, 'walking slowly: no side');
  assert.deepEqual([...SNIPER_SEQUENCE], [3, 5], 'SR: the 4th and 6th crate (40 s, 60 s)');
  console.log('weapon-drops.test: ok');
}).catch(e => { console.error(e); process.exit(1); });
