// 道の技で動く小道具（風車・大杉・大太鼓・大竹など）を、1 つの固まりにつき 1 メッシュで描く（2026-12-30、docs/LAP_LINES_2026-12-30.md）。
//   draw-batch.js は動かない物しかまとめないので、いつも回る風車や揺れる竹は部品の数だけ描いていた（町 +62 回・寺 +109 回）。
//   色は頂点に焼くので、材質は表だけ・両面の 2 つを使い回す。形・色・動きは変えない。
(root => {
  const mats = {}, look = (G, side) => mats[side] ||= new G.Standard({ color: 0xffffff, vertexColors: true, roughness: .92, metalness: 0, side });
  const meshes = (g, out = []) => { for (const k of g.children) { if (k.isMesh && !k.userData.alone) out.push(k); meshes(k, out); } return out; };
  // 部品の形を、base の座標へ写す（番号つきの形はほどかず、番号ごと足す）
  function pack(G, list, base) {
    const inv = base.matrixWorld.clone().invert(), parts = list.map(m => { const p = m.geometry.attributes.position, ix = m.geometry.index; return { m, p, n: m.geometry.attributes.normal, ix, count: ix ? ix.count : p.count }; }), verts = parts.reduce((s, q) => s + q.p.count, 0);
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3), index = []; let at = 0; const v = new G.Vector3();
    for (const q of parts) { q.at = at; const c = q.m.material.color; for (let i = 0; i < q.p.count; i++) col.set([c.r, c.g, c.b], (at + i) * 3); for (let i = 0; i < q.count; i++) index.push(at + (q.ix ? q.ix.getX(i) : i)); at += q.p.count; }
    const write = () => { for (const q of parts) { const rel = q.m.matrixWorld.clone().premultiply(inv), flip = rel.clone().invert().transpose(), hide = q.m.visible === false; for (let i = 0; i < q.p.count; i++) { const k = (q.at + i) * 3; v.fromBufferAttribute(q.p, hide ? 0 : i).applyMatrix4(rel); pos[k] = v.x; pos[k + 1] = v.y; pos[k + 2] = v.z; v.fromBufferAttribute(q.n, i).transformDirection(flip); nor[k] = v.x; nor[k + 1] = v.y; nor[k + 2] = v.z; } } };
    write(); const geo = new G.BufferGeometry(); geo.setAttribute('position', new G.Float32Attribute(pos, 3)); geo.setAttribute('normal', new G.Float32Attribute(nor, 3)); geo.setAttribute('color', new G.Float32Attribute(col, 3)); geo.setIndex(index); geo.computeBoundingSphere();
    return { geo, update() { const P = geo.attributes.position, N = geo.attributes.normal; write(); P.array.set(pos); N.array.set(nor); P.needsUpdate = N.needsUpdate = true; } }; }
  // group の中の部品を、面の種類と影の有無ごとに 1 つへ。group ごと動かせる
  function rigid(G, group, name) { group.updateWorldMatrix?.(true, true); const kinds = new Map(); for (const m of meshes(group)) { const k = (m.material.side || 0) + '/' + !!m.castShadow; if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(m); }
    for (const list of kinds.values()) { const q = pack(G, list, group), one = new G.Mesh(q.geo, look(G, list[0].material.side || 0)); one.castShadow = list[0].castShadow; one.name = name || 'Route prop'; one.userData.alone = true; for (const m of list) m.parent.remove(m); group.add(one); } return group; }
  // 形の変わる物：parts（画面には出さない）を動かしてから update() を呼ぶと、1 つのメッシュへ写す
  function live(G, parts, sphere, name) { parts.updateMatrixWorld(true); const q = pack(G, meshes(parts), parts), mesh = new G.Mesh(q.geo, look(G, 2)); mesh.castShadow = true; mesh.name = name; q.geo.boundingSphere.center.set(sphere[0], sphere[1], sphere[2]); q.geo.boundingSphere.radius = sphere[3]; return { mesh, update() { parts.updateMatrixWorld(true); q.update(); } }; }
  root.skyPropMerge = { rigid, live };
})(typeof window !== 'undefined' ? window : globalThis);
