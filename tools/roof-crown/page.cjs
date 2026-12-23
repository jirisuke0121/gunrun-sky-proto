// 3 案の立体図の 1 枚の HTML を作る。node tools/roof-crown/page.cjs <結果.json> <箱.json> [出力]
// 形と流れは plans.js、数字と走った線は run.cjs の OUT、文は text.cjs（数字は {案/流れ.項目} で結果から入れる＝手で書かない）。
const fs = require('fs'), path = require('path'), P = require('./plans.js'), F = require('./facts.cjs'), T = require('./text.cjs');
// 実ゲームの画面（docs/roof-crown-<案>.jpg）は、1 枚で開けるように埋め込む
F.img = Object.fromEntries(T.plans.map(p => [p.id, path.join(__dirname, `../../docs/roof-crown-${p.id}.jpg`)]).filter(([, f]) => fs.existsSync(f)).map(([k, f]) => [k, 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64')]));
const res = JSON.parse(fs.readFileSync(process.argv[2])), raw = JSON.parse(fs.readFileSync(process.argv[3])), out = process.argv[4] || path.join(__dirname, '../../docs/ROOF_CROWN_2026-12-23.html');
const near = b => b[3] > -46 && b[0] < 46 && b[5] > -26 && b[2] < 28 && !b[7] && b[3] - b[0] < 60;
const boxes = raw.boxes.filter(near).map(b => [...b.slice(0, 6), b[8] === 0x8ea4bd ? 1 : b[4] < 3 ? 2 : 0]);
const fill = s => s.replace(/\{([\w]+\/[\w]+)\.(\w+)\}/g, (_, k, f) => { if (res[k]?.[f] == null) throw Error('結果が無い ' + k + '.' + f); return res[k][f]; });
const plans = T.plans.map(p => ({ name: p.name, tag: p.tag, labels: p.labels || [], parts: P[p.id].parts, flows: p.flows.map(id => { const R = P[p.id].routes[id], r = res[p.id + '/' + id]; if (!r) throw Error('結果が無い ' + p.id + '/' + id); return { name: R.name, pts: R.pts, res: r }; }) }));
const data = JSON.stringify({ boxes, plans, head: fill(T.head), main: fill(T.main(res, P)) }).replace(/</g, '\\u003c');
const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8').replace('/*DATA*/', () => data);
fs.writeFileSync(out, html); console.log(out, (html.length / 1024 | 0) + ' KB', '箱', boxes.length);
