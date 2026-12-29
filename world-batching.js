// Combine immutable, opaque material groups and explicitly marked decoration.
// Doors, animated models and transparent sorting stay separate.
// `taggedOnly` + `name`: the late pass (late-batch.js) for markers that are built after the first merge. It takes only
// objects tagged skyStaticBatch and names its meshes differently, so the wall paint and the ink outline (which look
// for the two original names) leave them alone.
//
// Coplanar faces (2026-12-21, docs/PC_QUALITY_2026-12-21.md): two boxes that share a plane and overlap there drew the same
// depth, so where their materials differ the picture was a flickering grid of both (the rooftop where every run starts).
// The larger face is drawn a few millimetres in front, so a floor keeps one paint from edge to edge (with the smaller in
// front, the sundial on that rooftop was cut by a plain strip). Only the merged picture moves; the collision boxes do not.
export const COPLANAR = Object.freeze({ step: .004, levels: 2, area: .02 });
export function coplanarLifts(faces, rule = COPLANAR) {
  // faces: [{ plane: 'y+4000', rect: [a0, b0, a1, b1], skin }] -> how many steps in front each face is drawn (0 = as built)
  const level = new Array(faces.length).fill(0), planes = new Map(), size = f => (f.rect[2] - f.rect[0]) * (f.rect[3] - f.rect[1]);
  faces.forEach((f, i) => { (planes.get(f.plane) || planes.set(f.plane, []).get(f.plane)).push(i); });
  const over = (p, q) => { const a = faces[p].rect, b = faces[q].rect, w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > .01 && h > .01 && w * h > rule.area && faces[q].skin !== faces[p].skin; };
  for (const list of planes.values()) {
    list.sort((a, b) => size(faces[a]) - size(faces[b]) || a - b);
    list.forEach((id, at) => {
      for (let k = 0; k < at; k++) if (over(id, list[k])) level[id] = Math.max(level[id], level[list[k]] + 1);
      if (rule.free && level[id] > rule.levels) {   // 12/29: at the cap, take a step none of the overlapping faces uses (three boxes met on the central roof: two of them were level again)
        const used = new Set(); for (let k = 0; k < at; k++) if (over(id, list[k])) used.add(level[list[k]]);
        let step = rule.levels; while (step > 0 && used.has(step)) step--; if (!used.has(step)) level[id] = step;
      }
      level[id] = Math.min(rule.levels, level[id]);
    });
  }
  return level;
}
// 12/29: where only two paints meet in one stretch of floor of one height, the step is chosen for the PAINT, not for
// each face: every slab of the central roof one step up, every wall top under them as built. Face by face the slabs of one roof ended up on
// three heights, and the seams between them drew thin dark lines where every run starts. The paint with more area goes in front.
// (A stretch = faces that overlap, and faces of one paint that touch. Only boxes with several materials: one with a single material may still
// be drawn apart from its neighbours later, and a plaza should stay in front of the end of a walkway that runs into it.)
export function paintLifts(faces, rule = COPLANAR) {
  const level = coplanarLifts(faces, { ...rule, free: true }), planes = new Map(), size = f => (f.rect[2] - f.rect[0]) * (f.rect[3] - f.rect[1]);
  faces.forEach((f, i) => { (planes.get(f.plane) || planes.set(f.plane, []).get(f.plane)).push(i); });
  for (const [plane, list] of planes) {
    if (!plane.startsWith('1+')) continue;   // floors only
    const root = new Map(list.map(i => [i, i])), find = i => { while (root.get(i) !== i) i = root.get(i); return i; }; const clash = new Set(), seams = new Set();
    for (let p = 0; p < list.length; p++) for (let q = p + 1; q < list.length; q++) {
      const a = faces[list[p]].rect, b = faces[list[q]].rect, w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      const same = faces[list[p]].skin === faces[list[q]].skin, over = w > .01 && h > .01;
      if (!over && !(same && w > -.01 && h > -.01 && Math.max(w, h) > .01)) continue;   // apart, only a corner in common, or another paint beside it
      root.set(find(list[p]), find(list[q])); if (over && !same && w * h > rule.area) clash.add(list[p]); if (same && level[list[p]] !== level[list[q]]) seams.add(list[p]);
    }
    const parts = new Map(); for (const i of list) { const r = find(i); (parts.get(r) || parts.set(r, []).get(r)).push(i); }
    for (const part of parts.values()) {
      const area = new Map(); for (const i of part) area.set(faces[i].skin, (area.get(faces[i].skin) || 0) + size(faces[i]));
      if (area.size !== 2 || !part.every(i => faces[i].many) || !part.some(i => clash.has(i)) || !part.some(i => seams.has(i))) continue;
      const [[one, a], [, b]] = [...area], front = a > b ? one : [...area.keys()][1]; for (const i of part) level[i] = faces[i].skin === front ? 1 : 0;
    }
  }
  return level;
}
// Moves a lifted face and everything of the same box that ends on it. Until 12/29 only the four corners of the face moved: the side faces
// stayed behind and a slit of 4-8 mm opened along the edge, a thin line of sky or cloud next to the runner.
function liftFace({ geometry, axis, sign, at }, level) {
  const { array, count } = geometry.attributes.position; for (let v = 0; v < count; v++) if (Math.abs(array[v * 3 + axis] - at) < 1e-4) array[v * 3 + axis] += sign * level * COPLANAR.step;
}
function boxFaces(geometry, groups, materials) {
  // The six axis-aligned faces of a plain box as [{ axis, sign, plane, rect, skin, indices }], or [] for any other shape.
  const { position, normal } = geometry.attributes, count = geometry.index?.count ?? position.count;
  if (count !== 36) return [];
  const out = new Map(), get = (i, k) => k === 0 ? position.getX(i) : k === 1 ? position.getY(i) : position.getZ(i);
  for (const group of groups) for (let i = group.start; i < group.start + group.count; i++) {
    const v = geometry.index ? geometry.index.getX(i) : i, n = [normal.getX(v), normal.getY(v), normal.getZ(v)];
    const axis = n.findIndex(value => Math.abs(value) > .9999); if (axis < 0) return [];
    const sign = Math.sign(n[axis]), key = axis + (sign > 0 ? '+' : '-');
    let face = out.get(key);
    if (!face) out.set(key, face = { axis, sign, at: get(v, axis), rect: [Infinity, Infinity, -Infinity, -Infinity], skin: materials[group.materialIndex].uuid });
    const [a, b] = [0, 1, 2].filter(k => k !== axis).map(k => get(v, k));
    face.rect = [Math.min(face.rect[0], a), Math.min(face.rect[1], b), Math.max(face.rect[2], a), Math.max(face.rect[3], b)];
  }
  for (const face of out.values()) face.plane = face.axis + (face.sign > 0 ? '+' : '-') + Math.round(face.at * 500);
  return [...out.values()];
}
// 2026-12-29 the same rule for every plain box of the old town, once, before any merge. The pass in mergeStaticMaterialGroups only sees
// boxes with several materials; where one of the two boxes has a single material (the wooden decks laid over the stone bridges:
// the east bridge, the north door), the floor under the runner still flipped between wood and stone as the camera moved. It also
// gave up after two steps, so two faces were level again on the central roof, where the run starts. Look only; ?coplanar=0 = off.
export function liftCoplanarBoxes(game, { lift = new URLSearchParams(globalThis.location?.search || '').get('coplanar') !== '0' } = {}) {
  if (!lift) return 0;
  const faces = [], taken = new Set();
  for (const box of game.jn) {
    const object = box.mesh;
    if (!object?.isMesh || box.hidden || box.shape || box.type === 'door' || box.type === 'prop' || !object.visible || object.parent !== game.ue || object.matrixAutoUpdate || taken.has(object.geometry)) continue;
    taken.add(object.geometry);
    const geometry = object.geometry, many = Array.isArray(object.material), materials = many ? object.material : [object.material];
    const groups = many ? geometry.groups : [{ start: 0, count: geometry.index?.count ?? geometry.attributes.position.count, materialIndex: 0 }];
    for (const face of boxFaces(geometry, groups, materials)) faces.push({ ...face, geometry, many });
    geometry.userData ??= {}; geometry.userData.skyLiftSeen = true;   // settled here: the pass in mergeStaticMaterialGroups leaves it alone
  }
  let lifted = 0;
  paintLifts(faces).forEach((level, i) => {
    if (!level) return;
    const { geometry } = faces[i]; liftFace(faces[i], level);
    geometry.attributes.position.needsUpdate = true; geometry.boundingBox = geometry.boundingSphere = null; lifted++;
  });
  return lifted;
}
export function mergeStaticMaterialGroups(game, cellSize = 32, { force = false, taggedOnly = false, name = 'Merged static material groups', lift = new URLSearchParams(globalThis.location?.search || '').get('coplanar') !== '0' } = {}) {
  const { ue: scene, jn, Geom } = game;
  const { BufferGeometry, Float32Attribute, Mesh, Vector3 } = Geom;
  const interactive = new Set(jn.filter(box => box.type === 'door' || box.type === 'prop' || box.shape).map(box => box.mesh));
  const buckets = new Map(), victims = [], transformed = new Map(), made = [];
  const centre = new Vector3();
  scene.updateMatrixWorld(true);
  let lifted = 0, groupsBefore = 0, triangles = 0, taggedObjects = 0;
  scene.traverse(object => {
    if (!object.isMesh || object.isSkinnedMesh || !object.visible || interactive.has(object)) return;
    let tagged = !!object.userData.skyStaticBatch;
    for (let parent = object.parent; parent && parent !== scene; parent = parent.parent) {
      if (!parent.visible) return;
      if (parent.userData.skyStaticBatch) tagged = true;
    }
    if (!tagged && (taggedOnly || object.parent !== scene || object.matrixAutoUpdate || !Array.isArray(object.material))) return;
    const geometry = object.geometry, attributes = geometry.attributes;
    const total = geometry.index?.count ?? attributes.position?.count ?? 0;
    if (!attributes.position || !attributes.normal || !attributes.uv ||
        Object.keys(attributes).some(key => !['position', 'normal', 'uv'].includes(key)) ||
        Object.values(attributes).some(attribute => attribute.isInterleavedBufferAttribute) ||
        Object.keys(geometry.morphAttributes).length ||
        geometry.drawRange.start !== 0 || geometry.drawRange.count < total) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const groups = (Array.isArray(object.material) ? geometry.groups : [{ start: 0, count: total, materialIndex: 0 }]).filter(group => group.count > 0);
    if (!groups.length || groups.some(group => !materials[group.materialIndex] ||
        materials[group.materialIndex].transparent || group.start < 0 ||
        group.start + group.count > total || group.count % 3)) return;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    geometry.boundingBox.getCenter(centre).applyMatrix4(object.matrixWorld);
    const cell = Math.floor(centre.x / cellSize) + ',' + Math.floor(centre.z / cellSize);
    for (const group of groups) {
      const material = materials[group.materialIndex];
      const key = [material.uuid, object.castShadow, object.receiveShadow,
        object.layers.mask, object.renderOrder, object.frustumCulled, cell].join('|');
      let bucket = buckets.get(key);
      if (!bucket) buckets.set(key, bucket = { material, source: object, parts: new Map() });
      if (!bucket.parts.has(object)) bucket.parts.set(object, []);
      bucket.parts.get(object).push(group);
      groupsBefore++; triangles += group.count / 3;
    }
    victims.push(object);
    if (tagged) taggedObjects++;
  });
  try {
    const solids = new Map();
    for (const bucket of buckets.values()) for (const [object, groups] of bucket.parts) {
      if (!solids.has(object)) solids.set(object, []);
      solids.get(object).push(...groups);
    }
    if (!taggedOnly && lift) {
      const faces = [];
      for (const [object, groups] of solids) {
        const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
        transformed.set(object, geometry); if (object.geometry.userData?.skyLiftSeen) continue;
        for (const face of boxFaces(geometry, groups, Array.isArray(object.material) ? object.material : [object.material])) faces.push({ ...face, geometry });
      }
      coplanarLifts(faces).forEach((level, i) => {
        if (!level) return;
        liftFace(faces[i], level); lifted++;
      });
    }
    for (const bucket of buckets.values()) {
      const count = [...bucket.parts.values()].flat().reduce((sum, group) => sum + group.count, 0);
      const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3);
      const uvs = new Float32Array(count * 2), indices = [];
      let vertices = 0;
      for (const [object, groups] of bucket.parts) {
        let geometry = transformed.get(object);
        if (!geometry) {
          geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
          transformed.set(object, geometry);
        }
        const { position, normal, uv } = geometry.attributes, remap = new Map();
        const mirrored = object.matrixWorld.determinant() < 0;
        for (const group of groups) for (let i = group.start; i < group.start + group.count; i++) {
          const corner = (i - group.start) % 3;
          const source = mirrored && corner ? i + (corner === 1 ? 1 : -1) : i;
          const original = geometry.index ? geometry.index.getX(source) : source;
          let target = remap.get(original);
          if (target === undefined) {
            target = vertices++; remap.set(original, target);
            positions.set([position.getX(original), position.getY(original), position.getZ(original)], target * 3);
            normals.set([normal.getX(original), normal.getY(original), normal.getZ(original)], target * 3);
            uvs.set([uv.getX(original), uv.getY(original)], target * 2);
          }
          indices.push(target);
        }
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32Attribute(positions.subarray(0, vertices * 3), 3));
      geometry.setAttribute('normal', new Float32Attribute(normals.subarray(0, vertices * 3), 3));
      geometry.setAttribute('uv', new Float32Attribute(uvs.subarray(0, vertices * 2), 2));
      geometry.setIndex(indices); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      const mesh = new Mesh(geometry, bucket.material), source = bucket.source;
      mesh.name = name; mesh.matrixAutoUpdate = false;
      mesh.castShadow = source.castShadow; mesh.receiveShadow = source.receiveShadow;
      mesh.layers.mask = source.layers.mask; mesh.renderOrder = source.renderOrder;
      mesh.frustumCulled = source.frustumCulled;
      made.push(mesh);
    }
  } catch (error) {
    for (const mesh of made) mesh.geometry.dispose();
    throw error;
  } finally {
    for (const geometry of transformed.values()) geometry.dispose();
  }
  const removed = new Set(victims), unused = new Set(victims.map(object => object.geometry));
  scene.traverse(object => { if (!removed.has(object) && object.geometry) unused.delete(object.geometry); });
  for (const mesh of made) scene.add(mesh);
  for (const object of victims) object.parent.remove(object);
  for (const geometry of unused) geometry.dispose();
  const trianglesAfter = made.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0);
  return { revision: "material-groups-v2", objects: victims.length, taggedObjects, groupsBefore, groupsAfter: made.length, triangles, trianglesAfter, cellSize, lifted };
}
