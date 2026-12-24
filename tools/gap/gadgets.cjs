// 仕掛け（ジップ・フック・はしご・鉄棒・取っ手・樽・跳ね台・復帰ロープ）と、場所の名前を書き出す（地図の図に使う）。 node tools/gap/gadgets.cjs town|temple  → out/gadgets-<名前>.json
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html';
(async()=>{
  const {page,close,errors}=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0',port:+process.env.PORT||8986,difficulty:'normal'});
  const r=await page.evaluate(()=>{const g=__game,I=__skyInternals,N=g.NAV;const xyz=p=>!p?null:Array.isArray(p)?p.map(v=>+(+v).toFixed(2)):[p.x,p.y,p.z].map(v=>+(+v).toFixed(2));const out={};
    out.zips=(g.ZIPS||[]).map(z=>({a:xyz(z.a),b:xyz(z.b)}));out.hooks=(g.HOOKS||[]).map(xyz);out.ladders=(g.LADDERS||[]).map(l=>({x:l.x,z:l.z,y0:l.y0,y1:l.y1,nx:l.nx,nz:l.nz}));
    out.bars=(window.skySwing?.course?.bars||[]).map(b=>({at:xyz(b.at),id:b.id||b.name||''}));
    out.holds=(window.skyLedgeHang?.holds||[]).map(h=>{const a=h.a||h.p0,b=h.b||h.p1;return a&&b?{a:xyz(a),b:xyz(b),y:h.y}:{x:h.x,y:h.y,z:h.z}});
    out.barrels=(window.skyBlastBarrels?.barrels||[]).map(b=>xyz(b.at||b.pos||b));
    out.pads=(window.skyJumpPads?.pads||[]).map(p=>xyz(p.at||p.pos||p));
    out.ropes=[];for(const k of Object.keys(window))if(/^sky.*(Rope|Station)/.test(k)){const v=window[k];const list=v?.stations||v?.ropes||v?.list;if(Array.isArray(list))out.ropes.push(...list.map(s=>({k,at:xyz(s.at||s.top||s.anchor||s.pos||s.a),to:xyz(s.to||s.b)})))}
    out.winKeys=Object.keys(window).filter(k=>/^sky/.test(k)&&/(Rope|Station|Window|Tunnel|Slide|Swing|Pad|Barrel|Hang|Hook|Zip|Trench|Bridge|Bowl|Dive)/i.test(k));
    // 場所の名前：経路の点ごと
    const names={};for(const n of N.nodes){let a='';try{a=g.areaName(n.x,n.y,n.z)||''}catch{}if(!a||a==='その他'||a==='奈落')continue;const o=names[a]||(names[a]={n:0,x:0,z:0,y:0});o.n++;o.x+=n.x;o.z+=n.z;o.y+=n.y}
    out.areas=Object.entries(names).map(([k,o])=>({name:k,n:o.n,x:+(o.x/o.n).toFixed(1),z:+(o.z/o.n).toFixed(1),y:+(o.y/o.n).toFixed(1)}));
    const RS=window.SKY_ROPE_STATIONS;out.ropeList=(RS?.STATIONS||[]).map(s=>({id:s.id,x:s.px,z:s.pz,fs:s.fs,parkY:s.parkY,dx:s.dx,dz:s.dz,land:s.land}));out.ropeGrab=RS?.GRAB||null;
    out.areaArity=g.areaName.length;out.start=[g.P.pos.x,g.P.pos.y,g.P.pos.z].map(v=>+v.toFixed(1));
    return out});
  fs.writeFileSync(`gadgets-${name}.json`,JSON.stringify(r));console.log(name,Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Array.isArray(v)?v.length:v])));console.log(JSON.stringify(r.areas).slice(0,900));console.log(JSON.stringify(r.bars.slice(0,2)),JSON.stringify(r.holds.slice(0,2)),JSON.stringify(r.ropes.slice(0,2)));if(errors.length)console.log(errors.slice(0,3));await close();
})().catch(e=>{console.error(e);process.exit(1)});
