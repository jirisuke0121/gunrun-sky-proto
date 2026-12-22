import { pickupNodes, segmentDistance } from './dash-boost.js?v=20261028-playground-v1';

export const JUMP_DROP_FIRST = 8;
export const JUMP_DROP_RESPAWN = 24;
const DROP_SECONDS = .65;
// 12/22：1 プレイで拾う人が 16%（Y8、611 本中 98 本）。置き場が開始位置のまわりの 2 か所から動かず、走って離れると二度と出会わなかった。
// 落ちるたびに、いまの人の進む先（歩いて 9〜24 m）へ置き直す。拾われないまま人が 26 m より離れて 5 s たったら、また先へ置き直す。12/23 から既定は切（`?jumpDrops=1` で入れる）。
export const JUMP_FOLLOW = Object.freeze({ near: 9, far: 24, best: 15, leave: 26, wait: 5 });

// Two reusable drops on connected floors; all timing follows the simulation.
export function createJumpPickups(sky, game) {
  const { c, z, Geom: T } = sky;
  const root = new T.Group(); root.name = 'JUMP item drops'; sky.ue.add(root);
  const amber = new T.Basic({ color: 0xffc568, transparent: true, opacity: .95, depthWrite: false });
  const ringGeometry = new T.Torus(.43, .04, 5, 24), coreGeometry = new T.Box(.25, .42, .25);
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 80;
  const context = canvas.getContext('2d'); context.font = '700 44px system-ui'; context.textAlign = 'center';
  context.lineWidth = 7; context.strokeStyle = '#573313'; context.fillStyle = '#ffe2a2';
  context.strokeText('JUMP', 128, 56); context.fillText('JUMP', 128, 56);
  const labelMaterial = new T.SpriteMaterial({ map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false });
  const items = Array.from({ length: 2 }, (_, id) => {
    const group = new T.Group(), ring = new T.Mesh(ringGeometry, amber), core = new T.Mesh(coreGeometry, amber);
    const label = new T.Sprite(labelMaterial); label.scale.set(.95, .3, 1); label.position.y = .7;
    core.rotation.z = Math.PI / 4; group.add(ring, core, label); root.add(group); group.visible = false;
    return { id, group, ring, node: null, cooldown: JUMP_DROP_FIRST + id * 10, drop: 0 };
  });
  const rule = document.querySelector('#ovStart .rules .keys');
  if (rule) {
    const li = document.createElement('li');
    li.textContent = '金色のJUMPはジャンプ弾を1発補給。通常武器を持ったまま、4キー・ジャンプ弾ボタンで足元に発射して跳ぶ';
    rule.appendChild(li);
  }
  let time = 0, previous = null;
  const follow = /[?&]jumpDrops=1(?:&|$)/.test(location.search); // 12/23 本人「不要」。試すときだけ ?jumpDrops=1
  const roomy = n => [[0, 0], [.48, 0], [-.48, 0], [0, .48], [0, -.48]].every(([x, dz]) => sky.oe(n.x + x, n.y + .05, n.z + dz, .28, 3.6)); // 上に 3.6 m 空いた所だけ（跳べる）
  // 歩いて行ける所のうち、進む先の 1 点。経路の点を人のまわりだけたどる（遠くは見ない）。
  function placeAhead(item) {
    const { nodes, out, E } = game.NAV, p = c.pos; let start = -1, best = 4;
    for (const n of nodes) { const d = Math.hypot(n.x - p.x, (n.y - p.y) * 1.5, n.z - p.z); if (d < best) { best = d; start = n.id; } }
    if (start < 0) return false;
    const speed = Math.hypot(c.vel.x, c.vel.z), fx = speed > 1 ? c.vel.x / speed : -Math.sin(c.yaw), fz = speed > 1 ? c.vel.z / speed : -Math.cos(c.yaw);
    const dist = new Map([[start, 0]]), queue = [start], list = [];
    for (let at = 0; at < queue.length; at++) { const id = queue[at], n = nodes[id], d0 = dist.get(id);
      const flat = Math.hypot(n.x - p.x, n.z - p.z);
      if (d0 >= JUMP_FOLLOW.near && flat > 6) { const ahead = ((n.x - p.x) * fx + (n.z - p.z) * fz) / flat; list.push({ n, score: ahead * 7 - Math.abs(d0 - JUMP_FOLLOW.best) * .5 }); }
      for (const e of out[id] || []) { const edge = E[e], m = nodes[edge.to]; if (edge.kind !== 0 || dist.has(edge.to) || edge.door && !edge.door.off) continue;
        const d = d0 + Math.hypot(m.x - n.x, m.y - n.y, m.z - n.z); if (d <= JUMP_FOLLOW.far) { dist.set(edge.to, d); queue.push(edge.to); } } }
    list.sort((a, b) => b.score - a.score);
    const busy = n => items.some(o => o !== item && o.node && Math.hypot(o.node.x - n.x, o.node.z - n.z) < 9) || (window.skyDash?.pickups || []).some(q => Math.hypot(q.position[0] - n.x, q.position[1] - n.y, q.position[2] - n.z) < 3);
    for (const { n } of list.slice(0, 60)) if (!busy(n) && roomy(n)) { item.node = n; return true; }
    return false;
  }
  function reset() {
    time = 0; previous = null; game.stats.jumpGunPickups = 0;
    items.forEach(item => { item.cooldown = window.skyPracticeMode ? 0 : JUMP_DROP_FIRST + item.id * 10; item.drop = 0; item.group.visible = false; });
  }
  function placePickups(position, yaw) {
    const selected = window.skyPracticeMode ? window.skyPracticeCourse.jumpPositions.map(([x,y,z],id)=>({x,y,z,id})) : pickupNodes(game.NAV, position, yaw, n =>
      !window.skyDash.pickups.some(p => Math.hypot(p.position[0] - n.x, p.position[1] - n.y, p.position[2] - n.z) < 3) &&
      [[0, 0], [.48, 0], [-.48, 0], [0, .48], [0, -.48]].every(([x, dz]) => sky.oe(n.x + x, n.y + .05, n.z + dz, .28, 3.6)), [9, 25]);
    items.forEach((item, i) => {
      item.node = selected[i] || null;
      item.group.visible = false;
    });
    previous = null;
  }
  function step(dt) {
    if (sky.modeRef() !== 'play' || z.over || z.mission) return;
    time += dt;
    const to = c.pos.toArray(), from = previous || to;
    const teleported = Math.hypot(...from.map((v, k) => v - to[k])) > 4;
    for (const item of items) {
      if (!item.node) continue;
      if (item.cooldown > 0) {
        item.cooldown = Math.max(0, item.cooldown - dt);
        if (item.cooldown === 0) { item.drop = DROP_SECONDS; item.away = 0; if (follow && !window.skyPracticeMode && !window.skyGuidedMode) placeAhead(item); }
        continue;
      }
      if (follow && !window.skyPracticeMode && !window.skyGuidedMode && c.onGround) {
        item.away = Math.hypot(item.node.x - c.pos.x, item.node.z - c.pos.z) > JUMP_FOLLOW.leave ? (item.away || 0) + dt : 0;
        if (item.away > JUMP_FOLLOW.wait) { item.away = 0; if (placeAhead(item)) { item.drop = DROP_SECONDS; continue; } }
      }
      item.drop = Math.max(0, item.drop - dt);
      if (item.drop > 0 || window.skyJumpGun.carrying || window.skyJumpGun.presenting) continue;
      const point = [item.node.x, item.node.y + 1.05, item.node.z];
      const a = (teleported ? to : from).map((v, k) => v + (k === 1 ? .9 : 0));
      const b = to.map((v, k) => v + (k === 1 ? .9 : 0));
      if (segmentDistance(point, a, b) < 1 && window.skyJumpGun.grant()) {
        item.cooldown = window.skyPracticeMode ? 3 : JUMP_DROP_RESPAWN; item.group.visible = false;
        game.stats.jumpGunPickups = (game.stats.jumpGunPickups || 0) + 1;
        sky.Tt.mark?.();
      }
    }
    previous = to;
  }
  function frame() {
    root.visible = sky.modeRef() === 'play' && !z.over && !z.mission;
    for (const item of items) {
      item.group.visible = !!item.node && item.cooldown <= 0;
      if (!item.node) continue;
      const falling = item.drop / DROP_SECONDS;
      item.group.position.set(item.node.x, item.node.y + 1.05 + falling * falling * 2.5 + Math.sin(time * 2.4 + item.id) * .08, item.node.z);
      item.ring.rotation.y = time * 1.8;
    }
    document.body.dataset.skyJumpPickups = JSON.stringify({
      carrying: window.skyJumpGun.carrying,
      collected: game.stats.jumpGunPickups || 0,
      items: items.filter(i => i.node).map(i => ({ position: [i.node.x, i.node.y, i.node.z], cooldown: +i.cooldown.toFixed(2), dropping: i.drop > 0 }))
    });
  }
  return { step, frame, reset, placePickups,
    get pickups() { return items.filter(i => i.node).map(i => ({ position: [i.node.x, i.node.y, i.node.z] })); }
  };
}
