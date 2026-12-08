// 寺の経路の設計用に、決めた視点を実ゲームの描画で撮り、1 枚に並べる（人・追手・画面の部品は写さない）。2026-12-08
//   VIEWS='[["名前",[x,y,z],[tx,ty,tz],画角],…]'（エンジンの座標）node tools/temple/route-views.cjs 出力.png [クエリ]
//   既定の視点は寺の経路の候補地（五重塔・鐘楼・山門・西僧房・講堂・金堂）。
const path = require('node:path'), fs = require('node:fs'), { execFileSync } = require('node:child_process'); const { open } = require('./harness.cjs');
const out = process.argv[2] || 'route-views.png', query = process.argv[3] || '';
const VIEWS = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : [
  ['五重塔（北東から）', [46, 9, -16], [30, 8, 0], 62],
  ['五重塔（南西から）', [14, 6, 14], [30, 9, 0], 62],
  ['鐘楼（東から）', [-8, 7, 8], [-23.5, 6, 5.5], 62],
  ['山門（北から）', [0, 7, 10], [0, 6, 26], 62],
  ['西僧房（東から）', [-22, 6, -18], [-38, 4, -18], 64],
  ['講堂（南から）', [0, 6, -6], [0, 6, -20], 66],
];
(async () => {
  const { page, close } = await open({ difficulty: 'normal', viewport: { width: 800, height: 450 }, query });
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
  await page.evaluate(() => { const g = __game, s = __skyInternals, c = g.P;
    for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; if (g.SCR) g.SCR.off = true; if (g.PACE) g.PACE.off = true; if (g.MARK) g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
    c.invuln = 1e9; g.placeAt({ x: 0, y: -40, z: 0, yaw: 0 }); for (let i = 0; i < 10; i++) g.frameOnce(1 / 60); });
  const files = [];
  for (const [name, from, to, fov] of VIEWS) {
    await page.evaluate(({ from, to, fov }) => { const d = __game.debug, cam = d.camera.clone();
      cam.fov = fov; cam.near = .1; cam.far = 600; cam.position.set(...from); cam.lookAt(...to); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); d.renderer.render(d.scene, cam); }, { from, to, fov });
    const f = out.replace(/\.png$/, '') + '-' + files.length + '.png'; await page.screenshot({ path: f }); files.push([f, name]);
  }
  await close();
  // 並べる（2 列）。名前を左上に書く
  execFileSync('python3', ['-c', `
import sys,json
from PIL import Image,ImageDraw,ImageFont
L=json.loads(sys.argv[1]); out=sys.argv[2]; ims=[Image.open(f) for f,_ in L]; w,h=ims[0].size; cols=2; rows=(len(ims)+1)//2
S=Image.new('RGB',(w*cols,h*rows),(20,24,34)); d=ImageDraw.Draw(S)
try: font=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',22)
except Exception: font=None
for i,(im,(f,n)) in enumerate(zip(ims,L)):
  x,y=(i%cols)*w,(i//cols)*h; S.paste(im,(x,y)); d.rectangle([x,y,x+len(n)*24+16,y+34],fill=(0,0,0)); d.text((x+8,y+4),n,fill=(255,255,255),font=font)
S.save(out)`, JSON.stringify(files), out]);
  for (const [f] of files) fs.unlinkSync(f);
  console.log('saved', out);
})().catch(e => { console.error(e); process.exit(1); });
