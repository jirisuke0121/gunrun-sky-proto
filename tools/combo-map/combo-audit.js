// 舵取りと成功判定を分離する。座標の近さだけでは、連続した同種の技を区別できない。
((root) => {
  const required = {
    h1: ['tower','slide','tunnel'],
    h2: ['zip','north-wall'],
    c2: ['hold:br-ledge','hold:br-ledge2','zip','north-wall'],
    c3: ['rope:6','window','bar:oldtown-north-corner-bar','bar:oldtown-north-corner-bar-2'],
    c4: ['zip','zipoff','rope:7'],
    r1: ['zip'], r2: ['zip'], r3: ['bridge','tower','slide','tunnel'], r5: []
  };
  // 初回だけ割れるガラスの状態に依存せず、毎周西から東への空中通過を確認。
  function dive(a,b,p) {
    return !!(p && a && a.x < p.x && b.x >= p.x && b.x-a.x < 1.5 && !b.ground &&
      b.z > p.minZ-.1 && b.z < p.maxZ+.1 && b.y > p.minY-.5 && b.y < p.maxY);
  }
  function audit(id) {
    const needs = required[id];
    if (!needs) throw Error('連続技の検査項目を定義してください: '+id);
    const events=[], used=new Set();
    let last={}, next=0, wallStart=null, wallMax=0, wallSpan=0;
    function emit(key,i) {
      used.add(key);
      events.push([i,key]);
      if (key===needs[next]) next++;
    }
    function step(s,i,pane) {
      if (s.rope && s.rope!==last.rope) emit('rope:'+s.rope,i);
      if (s.bar && s.bar!==last.bar) emit('bar:'+s.bar,i);
      if (s.hold && s.hold!==last.hold) emit('hold:'+s.hold,i);
      if (s.hanging) used.add('hang');
      if (dive(last,s,pane)) emit('window',i);
      else if (s.ground && dive(last,{...s,ground:false},pane)) emit('sill',i);
      if (s.state!==last.state && !['normal','ledge'].includes(s.state)) {
        if (s.state==='hook') {
          const key=s.hook?.join(',');
          emit(key==='44,15.6,-5'?'tower':key==='29,13,-10'?'bridge':'hook:'+key,i);
        } else emit(s.state,i);
      }
      if (last.state==='zip' && s.state!=='zip' && s.zipJump) emit('zipoff',i);
      if (s.tunnel && !last.tunnel) emit('tunnel',i);
      // 北の梁の壁は x=36 で終わる。連続した距離と企画の区間内の距離を別々に記録。
      if (s.state==='wallrun' && Math.abs(s.z+25.2)<1) {
        if (wallStart===null) wallStart=s.x;
        wallMax=Math.max(wallMax,s.x-wallStart);
        wallSpan=Math.max(wallSpan,Math.min(37.6,s.x)-Math.max(29.6,wallStart));
        if (wallStart<=29.6 && last.x-wallStart<8 && s.x-wallStart>=8) emit('north-wall',i);
      } else wallStart=null;
      last=s;
    }
    function result({arrived,placed,plainMode,failed}) {
      const missing=needs.slice(next), valid=arrived && !failed;
      const segmentOk=valid && !plainMode && !missing.length;
      return {events,used:[...used],missing,wallMetres:+wallMax.toFixed(2),inPlannedSpan:+wallSpan.toFixed(2),
        ok:segmentOk && !placed && !id.startsWith('r'), segmentOk,
        plain:!!(valid && plainMode && !placed && !used.size)};
    }
    return {step,result};
  }
  const api={audit,dive,required};
  if (typeof module!=='undefined') module.exports=api;
  else root.comboAudit=api;
})(globalThis);
