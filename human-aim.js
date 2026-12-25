// Aim the baked (non-skeletal) human without replacing its legs or parkour poses.
import { solveLimb, boneMap, boneMapInto } from './human-actions.js?v=20261225-smooth-v5';
import { armWeight } from './human-running.js?v=20261226-kick-look2';
import { FIRST_PERSON_WEAPONS } from './first-person-weapons.js?v=20261211-sniper-v1';
const smooth = (a,b,x) => { const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t); };
const mix = (a,b,t) => a.map((v,k)=>v+(b[k]-v)*t);
const distance = (a,b) => Math.hypot(...a.map((v,k)=>v-b[k]));
const point = (a,i) => [a.getX(i),a.getY(i),a.getZ(i)];

// 12/24 (docs/DEVICE_FPS_2026-12-24.md): the three loops below ran once per vertex through Vector3 objects and accessor
// calls. On slow CPUs they were about a tenth of the whole frame. They now work on the number arrays directly, in the
// same order as three.js r160 (computeVertexNormals, applyMatrix4, applyQuaternion), so every result is bit-identical
// (bench/human-aim-math.test.cjs compares them with three.js itself).
export function vertexNormalsInto(index,position,normal){
  normal.fill(0);
  for(let d=0,n=index.length;d<n;d+=3){
    const a=index[d]*3,b=index[d+1]*3,c=index[d+2]*3,bx=position[b],by=position[b+1],bz=position[b+2];
    const ux=position[c]-bx,uy=position[c+1]-by,uz=position[c+2]-bz,vx=position[a]-bx,vy=position[a+1]-by,vz=position[a+2]-bz;
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    normal[a]+=x;normal[a+1]+=y;normal[a+2]+=z;normal[b]+=x;normal[b+1]+=y;normal[b+2]+=z;normal[c]+=x;normal[c+1]+=y;normal[c+2]+=z;
  }
  for(let i=0,n=normal.length;i<n;i+=3){
    const x=normal[i],y=normal[i+1],z=normal[i+2],k=1/(Math.sqrt(x*x+y*y+z*z)||1);
    normal[i]=x*k;normal[i+1]=y*k;normal[i+2]=z*k;
  }
}
// v -> toMesh * (rotation about pivot) * toModel * v, for the listed vertices (m, k: matrix elements).
export function turnVerticesInto(list,from,to,m,k,pivot,rotation){
  const ox=pivot.x,oy=pivot.y,oz=pivot.z,qx=rotation.x,qy=rotation.y,qz=rotation.z,qw=rotation.w;
  for(let n=0;n<list.length;n++){
    const at=list[n]*3;let x=from[at],y=from[at+1],z=from[at+2],w=1/(m[3]*x+m[7]*y+m[11]*z+m[15]);
    const ax=(m[0]*x+m[4]*y+m[8]*z+m[12])*w-ox,ay=(m[1]*x+m[5]*y+m[9]*z+m[13])*w-oy,az=(m[2]*x+m[6]*y+m[10]*z+m[14])*w-oz;
    const tx=2*(qy*az-qz*ay),ty=2*(qz*ax-qx*az),tz=2*(qx*ay-qy*ax);
    x=ax+qw*tx+qy*tz-qz*ty+ox;y=ay+qw*ty+qz*tx-qx*tz+oy;z=az+qw*tz+qx*ty-qy*tx+oz;
    w=1/(k[3]*x+k[7]*y+k[11]*z+k[15]);
    to[at]=(k[0]*x+k[4]*y+k[8]*z+k[12])*w;to[at+1]=(k[1]*x+k[5]*y+k[9]*z+k[13])*w;to[at+2]=(k[2]*x+k[6]*y+k[10]*z+k[14])*w;
  }
}
const plain=a=>a&&a.array instanceof Float32Array&&a.itemSize===3&&!a.normalized&&!a.isInterleavedBufferAttribute;

export function buildHeldWeapon(source,index,T) {
  const { Group,Vector3 }=T, root=new Group(), axis=new Group(), fit=new Group();
  const clone=source.clone(true);
  clone.position.set(0,0,0);clone.rotation.set(0,0,0);clone.scale.setScalar(1);clone.visible=true;
  clone.traverse(n=>{if(n.userData.skyFlash||n.name.includes('reload magazine'))n.visible=false;});
  axis.add(clone);if(index>=4&&index<=11&&clone.children.some(n=>n.visible&&n.name.startsWith('Easy Weapons')))axis.rotation.y=Math.PI;
  root.add(fit);fit.add(axis);root.updateMatrixWorld(true);
  const vertices=[];
  clone.traverse(n=>{
    if(!n.isMesh)return;
    for(let parent=n;parent&&parent!==root;parent=parent.parent)if(!parent.visible)return;
    const a=n.geometry.attributes.position;
    for(let i=0;i<a.count;i++)vertices.push(new Vector3().fromBufferAttribute(a,i).applyMatrix4(n.matrixWorld));
  });
  const low=new Vector3(Infinity,Infinity,Infinity),high=new Vector3(-Infinity,-Infinity,-Infinity);
  for(const p of vertices){low.min(p);high.max(p);}
  const profile=FIRST_PERSON_WEAPONS[index],length=profile.length*.88;
  const scale=length/Math.max(.001,high.z-low.z);
  // Frontmost geometry gives the barrel centre, including +Z Unity exports.
  const tip=vertices.filter(p=>p.z<low.z+(high.z-low.z)*.018);
  const centre=tip.reduce((sum,p)=>sum.add(p),new Vector3()).multiplyScalar(1/Math.max(1,tip.length));
  axis.position.set(-centre.x,-centre.y,-high.z);fit.scale.setScalar(scale);
  const grip=profile.grip.map((v,k)=>v*.88+(k===1?(-centre.y+high.y)*scale:0));
  const support=profile.support.map((v,k)=>v*.88+(k===1?(-centre.y+high.y)*scale:0));
  if(index===0||index===4){support[0]=-.055;support[1]=grip[1]-.015;support[2]=grip[2]-.025;}
  root.name='Unity human held weapon';root.userData.sourceChildren=source.children.length;
  return {root,length,grip,support,muzzle:new Vector3(0,0,-length),profile};
}

export function createHumanAim(model,motion,T) {
  const {Vector3}=T;
  let mesh;model.traverse(n=>{if(n.name.startsWith('Body_mesh'))mesh=n;});
  if(!mesh)return null;
  model.updateMatrixWorld(true);
  // These exports contain baked morph poses, so compose from the immutable base
  // each frame. Apply the same waist rotation to the body, hood, mask and bag.
  const records=[];
  model.traverse(node=>{
    if(!node.isMesh||!node.geometry.attributes.normal)return;
    const g=node.geometry,base=g.attributes.position,normal=g.attributes.normal;
    const toModel=model.matrixWorld.clone().invert().multiply(node.matrixWorld),toMesh=toModel.clone().invert();
    const unarmed=g.morphAttributes.position?.[node.morphTargetDictionary?.[motion.clips.jump.frames[0]]];
    const neutral=Array.from({length:base.count},(_,i)=>{
      const p=new Vector3(...point(base,i));if(unarmed)p.add(new Vector3(...point(unarmed,i)));return p.applyMatrix4(toModel).toArray();
    });
    records.push({node,g,base,normal,toModel,toMesh,neutral,
      original:base.array.slice(),originalNormal:normal.array.slice(),
      composed:new Float32Array(base.array.length),final:new Float32Array(base.array.length),
      torso:neutral.map(p=>smooth(1.14,1.70,p[1]))});
  });
  const body=records.find(r=>r.node===mesh),{neutral}=body;
  const weights=neutral.map(armWeight),arms=[];
  for(let i=0;i<weights.length;i++)if(weights[i]>.0001)arms.push(i);
  // Per arm vertex, the parts of apply() that never change: which arm, and the two blend factors along the arm.
  const armSide=arms.map(i=>neutral[i][0]<0?0:1),armLower=arms.map(i=>1-smooth(1.48,1.67,neutral[i][1])),armPalm=arms.map(i=>1-smooth(1.21,1.34,neutral[i][1]));
  const mapped=new Float64Array(9);
  function nearest(goal){let best=0,d=Infinity;neutral.forEach((p,i)=>{const next=distance(p,goal);if(next<d){d=next;best=i;}});return best;}
  const shoulderMarkers=[-1,1].map(side=>({shoulder:[side*.28,1.94,-.075],index:nearest([side*.28,1.94,-.075])}));
  const landmarks=[[0,1.8,.12],[0,1.8,-.22],[-.18,1.8,-.12],[.18,1.8,-.12],[-.18,1.3,0],[.18,1.3,0]].map(nearest);
  const p=new Vector3(),pivot=new Vector3(),q=new model.quaternion.constructor(),partial=q.clone(),identity=q.clone();
  const matrix=model.matrixWorld.clone();
  function basis(points){
    const front=new Vector3(...points[0]).sub(new Vector3(...points[1])).normalize();
    const right=new Vector3(...points[3]).sub(new Vector3(...points[2]));
    right.addScaledVector(front,-right.dot(front)).normalize();
    const up=new Vector3().crossVectors(front,right).normalize();
    return q.clone().setFromRotationMatrix(matrix.makeBasis(right,up,front));
  }
  const neutralBasis=basis(landmarks.map(i=>neutral[i]));
  let active=false,prepared=false,torsoBlend=0;
  // Many vertices share the same waist weight (especially the hood and bag).
  // Their interpolated rotation is identical, so solve it once per weight.
  const torsoRotations=new Map();
  for(const r of records){
    r.torsoVertices=[];r.rotations=[];
    for(let i=0;i<r.torso.length;i++){
      const weight=r.torso[i];if(weight<.0001)continue;
      let entry=torsoRotations.get(weight);
      if(!entry)torsoRotations.set(weight,entry={weight,rotation:q.clone()});
      r.torsoVertices.push(i);r.rotations[i]=entry.rotation;
    }
    const groups=new Map();for(const i of r.torsoVertices){const rotation=r.rotations[i];if(!groups.has(rotation))groups.set(rotation,[]);groups.get(rotation).push(i);}
    r.turns=[...groups].map(([rotation,list])=>({rotation,list:Uint32Array.from(list)}));
    r.fastNormals=plain(r.base)&&plain(r.normal)&&!!r.g.index&&!r.g.index.isInterleavedBufferAttribute;
  }
  function compose(r) {
    const composed=r.composed,weights=r.node.morphTargetInfluences;
    composed.set(r.original);
    if(weights)for(let j=0;j<weights.length;j++){
      const w=weights[j];if(Math.abs(w)<.000001)continue;
      const a=r.g.morphAttributes.position[j].array;
      for(let k=0,n=a.length;k<n;k++)composed[k]+=a[k]*w;
    }
    r.final.set(composed);
  }
  function bodyPoint(i){return p.fromArray(body.composed,i*3).applyMatrix4(body.toModel).toArray();}
  function rotate(v,weight){return v.sub(pivot).applyQuaternion(partial.slerpQuaternions(identity,q,weight)).add(pivot);}
  function prepare(target,blend,lean = 0) {
    for(const r of records)compose(r);
    const current=landmarks.map(bodyPoint);
    pivot.set(...current[4]).add(new Vector3(...current[5])).multiplyScalar(.5);
    const direction=new Vector3(...target).sub(new Vector3(...current[0]).add(new Vector3(...current[1])).multiplyScalar(.5)).toArray();
    torsoBlend=blend;
    const yaw=Math.max(-1.40,Math.min(1.40,Math.atan2(direction[0],direction[2])));
    const pitch=Math.max(-1.05,Math.min(1.05,Math.atan2(direction[1],Math.hypot(direction[0],direction[2]))*.85));
    // Remove the baked chest's lean/twist before aiming. The legs and pelvis
    // keep their movement pose; the waist smoothly distributes the correction.
    const desired=q.clone().setFromEuler(new model.rotation.constructor(-pitch+lean,yaw,0,'YXZ')).multiply(neutralBasis);
    q.copy(desired).multiply(basis(current).invert());
    for(const entry of torsoRotations.values())entry.rotation.slerpQuaternions(identity,q,entry.weight*blend);
    for(const r of records)for(const turn of r.turns)turnVerticesInto(turn.list,r.composed,r.final,r.toModel.elements,r.toMesh.elements,pivot,turn.rotation);
    prepared=true;
    return {yaw,pitch};
  }
  function shoulders() {
    return shoulderMarkers.map(({shoulder,index})=>{
      const marker=bodyPoint(index),v=new Vector3(...shoulder.map((v,k)=>v+marker[k]-neutral[index][k]));
      return rotate(v,torsoBlend).toArray();
    });
  }
  function reset() {
    prepared=false;if(!active)return;
    for(const r of records){r.base.array.set(r.original);r.normal.array.set(r.originalNormal);r.base.needsUpdate=true;r.normal.needsUpdate=true;}
    active=false;
  }
  function apply(hands,palmDirection,blend) {
    if(blend<.0001||!prepared){reset();return null;}
    const roots=shoulders(),maps=[],errors=[];
    for(let j=0;j<2;j++){
      const side=j===0?-1:1,shoulder=[side*.28,1.94,-.075],elbow=[side*.43,1.55,-.105],hand=[side*.52495,1.19165,-.0644];
      const target=hands[j],ik=solveLimb(roots[j],target,distance(shoulder,elbow),distance(elbow,hand),[side,-.3,-.5]);
      const palmEnd=ik.end.map((v,k)=>v+palmDirection[k]);
      maps.push({upper:boneMap(shoulder,elbow,roots[j],ik.joint),lower:boneMap(elbow,hand,ik.joint,ik.end),palm:boneMap(hand,[hand[0],hand[1]-1,hand[2]],ik.end,palmEnd)});
      errors.push(distance(ik.end,target));
    }
    // Same arithmetic as mix(mix(upper(v),lower(v),a),palm(v),b), without allocating arrays for every vertex
    // (this loop was about 1.4 ms of each frame; bench/human-aim-math.test.cjs compares it with the array version).
    const final=body.final;
    for(let n=0;n<arms.length;n++){
      const i=arms[n],v=neutral[i],map=maps[armSide[n]],lower=armLower[n],palm=armPalm[n];
      boneMapInto(map.upper,v,mapped,0);boneMapInto(map.lower,v,mapped,3);boneMapInto(map.palm,v,mapped,6);
      const x=mapped[0]+(mapped[3]-mapped[0])*lower,y=mapped[1]+(mapped[4]-mapped[1])*lower,z=mapped[2]+(mapped[5]-mapped[2])*lower;
      p.set(x+(mapped[6]-x)*palm,y+(mapped[7]-y)*palm,z+(mapped[8]-z)*palm).applyMatrix4(body.toMesh);
      const at=i*3,weight=weights[i];
      final[at]+=(p.x-final[at])*weight*blend;final[at+1]+=(p.y-final[at+1])*weight*blend;final[at+2]+=(p.z-final[at+2])*weight*blend;
    }
    for(const r of records){
      const out=r.base.array,original=r.original,turned=r.final,composed=r.composed,normals=r.normal.array,weights=r.node.morphTargetInfluences;
      for(let k=0,n=turned.length;k<n;k++)out[k]=original[k]+turned[k]-composed[k];
      // GPU morph deltas stay unchanged. Offset the base normals so lighting
      // and shadows use the final, chest-rotated pose on every attached mesh.
      if(r.fastNormals)vertexNormalsInto(r.g.index.array,turned,normals);
      else{const saved=r.base.array;r.base.array=r.final;r.g.computeVertexNormals();r.base.array=saved;}
      if(weights)for(let j=0;j<weights.length;j++){
        const w=weights[j];if(Math.abs(w)<.000001)continue;
        const a=r.g.morphAttributes.normal?.[j]?.array;if(!a)continue;
        for(let k=0,n=a.length;k<n;k++)normals[k]-=a[k]*w;
      }
      r.base.needsUpdate=true;r.normal.needsUpdate=true;
    }
    active=true;prepared=false;
    return Math.max(...errors);
  }
  const work={revision:"rotation-cache-v2",meshes:records.length,torsoVertices:records.reduce((sum,r)=>sum+r.torsoVertices.length,0),torsoRotations:torsoRotations.size};
  return {prepare,shoulders,apply,reset,work};
}
