// 地面（または指定の高さ）で体を止める箱の一覧を書き出す。tools/stuck/map.py が図にする。
//   node tools/stuck/boxes.cjs 出力.json [追加のクエリ]     ROOT=<前の版>
const fs=require('fs'),{open}=require('./probe.cjs');
(async()=>{const {chromium}=require('playwright');const {browser,server,page}=await open(chromium,process.argv[3]||'');
try{const r=await page.evaluate(()=>{const s=__skyInternals,f=v=>+v.toFixed(3);return{boxes:s.jn.filter(b=>!b.off).map(b=>[f(b.minX),f(b.minY),f(b.minZ),f(b.maxX),f(b.maxY),f(b.maxZ),b.type,b.solid===false?0:1,b.hidden?1:0,b.name||'']),
 ladders:__game.LADDERS.map(l=>[l.x,l.z,l.y0,l.y1,l.nx,l.nz]),nodes:__nodes.length,walls:(window.SKY_WALL_JUMP_SPOTS||[]).map?.(w=>w)||[]};});
 fs.writeFileSync(process.argv[2]||'boxes.json',JSON.stringify(r));console.log(r.boxes.length,'boxes',r.nodes,'nodes',r.ladders.length,'ladders');
}finally{await browser.close();server.kill();}})().catch(e=>{console.error(e);process.exit(1);});
