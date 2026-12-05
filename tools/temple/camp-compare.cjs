// 止まって撃つ（pursuit.cjs --test=camp）の 2 つの結果を場所ごとに比べる。node tools/temple/camp-compare.cjs 前.json 後.json
//   中央値・最長・2 分生き残った回数。後が前の中央値の 1.25 倍を超えた所と、120 秒の回が増えた所に印。
const [a, b] = process.argv.slice(2).map(f => require(require('node:path').resolve(f)));
const med = v => { const s = [...v].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const stat = row => { const t = row.runs.map(r => r.t); return { med: med(t), max: Math.max(...t), full: t.filter(x => x >= 119.9).length, n: t.length }; };
const A = new Map(a.rows.map(r => [r.id, r])), out = []; let worse = 0, full = 0;
for (const r of b.rows) { const s = stat(r), p = A.has(r.id) ? stat(A.get(r.id)) : null;
  const flag = s.full > (p ? p.full : 0) ? '★2分' : p && s.med > p.med * 1.25 && s.med > 40 ? '▲' : '';
  if (flag) worse++; full += s.full;
  out.push(`${flag.padEnd(4)} ${r.name.slice(0, 22).padEnd(22, '　')} ${p ? `前 中央 ${String(p.med).padStart(5)}・最長 ${String(p.max).padStart(5)}・2分 ${p.full}/${p.n}` : '（新しい場所）'.padEnd(30)}  →  後 中央 ${String(s.med).padStart(5)}・最長 ${String(s.max).padStart(5)}・2分 ${s.full}/${s.n}`); }
console.log(out.join('\n')); console.log(`\n場所 ${b.rows.length}・印 ${worse}・2 分生存の回の合計 ${full}`);
