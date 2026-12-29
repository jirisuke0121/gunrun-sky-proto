#!/usr/bin/env python3
"""追手の道探し（so）の「辺ごとの重みの覚え」を、変わった辺だけ計算し直す形にする（index.html・canyon.html）。temple.html は make-page.cjs で作り直す。

12/29（docs/TRAP_SPOTS_2026-12-29.md の 10-9）：0.35 秒ごとの本体の探索 go() は、追手が 1 体つかえる・扉が開く・人が建物に入るたびに、
覚えた重みを全部（旧市街 46,557・寺 83,000 本）捨てて計算し直していた（iPhone の実プレイで 1 コマ 25〜51 ms）。答えは前と 1 ビットも違わない。
"""
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
SYNC_OLD = ('function soMemoSync(){const k=navCostKey(""),state=k.slice(k.indexOf("|"));if(state!==soMemoState){const cut=state.lastIndexOf("|"),was=soMemoState,wcut=was===null?-1:was.lastIndexOf("|");'
 'if(wcut>=0&&was.slice(0,wcut)===state.slice(0,cut)){const a=new Set(was.slice(wcut+1).split(",")),b=new Set(state.slice(cut+1).split(","));for(const id of a)if(id&&!b.has(id)){soMemoOo[+id]=NaN;soMemoPd[+id]=NaN}'
 'for(const id of b)if(id&&!a.has(id)){soMemoOo[+id]=NaN;soMemoPd[+id]=NaN}}else{soMemoOo.fill(NaN);soMemoPd.fill(NaN)}soMemoState=state}return soMemoOo}')
SYNC_NEW = ('/* 2026-12-29 (tools/path-memo-patch.py): of the remembered edge costs only those that can have changed are asked again: the edges through a building when one is entered, the edges with a door when a door moves, the edges jammed or freed. */'
 'let soMemoRev=0,soMemoDoors="",soMemoJams=new Set,soDoorIds=null,soWarmAt=0;const soForget=id=>{soMemoOo[id]=NaN;soMemoPd[id]=NaN};'
 'function soMemoSync(){const k=navCostKey(""),state=k.slice(k.indexOf("|"));if(state===soMemoState)return soMemoOo;'
 'const cut=state.lastIndexOf("|"),doors=state.slice(state.lastIndexOf("|",cut-1)+1,cut),jams=new Set(state.slice(cut+1).split(",")),access=window.skyIndoorAccess,rev=access?access.revision:0,rooms=rev===soMemoRev?null:access?.roomEdges?.(lt);'
 'if(soMemoState===null||rev!==soMemoRev&&!rooms){soMemoOo.fill(NaN);soMemoPd.fill(NaN)}else{if(rooms)rooms.forEach(soForget);'
 'if(doors!==soMemoDoors){if(!soDoorIds){soDoorIds=[];lt.E.forEach((edge,id)=>{edge.door&&soDoorIds.push(id)})}soDoorIds.forEach(soForget)}'
 'for(const id of soMemoJams)id&&!jams.has(id)&&soForget(+id);for(const id of jams)id&&!soMemoJams.has(id)&&soForget(+id)}'
 'soMemoState=state;soMemoRev=rev;soMemoDoors=doors;soMemoJams=jams;return soMemoOo}'
 '/* The home screen fills them a little at a time (home-warm.js), so the first search of a run does not ask for every edge at once. */'
 'function soMemoWarm(budget=3){soMemoSync();window.skyIndoorAccess?.roomEdges?.(lt);const from=performance.now(),E=lt.E;while(soWarmAt<E.length){const id=soWarmAt++;soMemoable[id]===1&&soMemoOo[id]!==soMemoOo[id]&&(soMemoOo[id]=soMemoPd[id]=oo(E[id]));if((soWarmAt&63)===0&&performance.now()-from>=budget)return!1}return!0}')
PAIRS = [
 # 歩く辺の重みは、追手（oo）と飛び降り好き（Pd）で同じ：1 回たずねたら、両方の覚えに入れる
 ('if(memo!==null&&soMemoable[o]===1){w=memo[o];if(w!==w)memo[o]=w=t(E[o])}', 'if(memo!==null&&soMemoable[o]===1){w=memo[o];if(w!==w)memo[o]=soMemoOo[o]=soMemoPd[o]=w=t(E[o])}'),
 # 西の地区の決まった跳び（zombie-routing.js が持たない辺、約 4,000 本）も、探索のたびにたずねず覚える
 ('w===-1?w=t(E[o]):E[o].jamT>ce&&(w+=80)', 'w===-1?(w=memo[o],w!==w&&(memo[o]=w=t(E[o]))):E[o].jamT>ce&&(w+=80)'),
 (SYNC_OLD, SYNC_NEW),
 ('const state=key.slice(key.indexOf("|"));\nif(state!==soMemoState){soMemoOo.fill(NaN);soMemoPd.fill(NaN);soMemoState=state}\nso(targets,oo,400,Vn,weights,soMemoOo);', 'so(targets,oo,400,Vn,weights,soMemoSync());'),
 ('searchNav:{field:so,cost:oo,memo:soMemoSync,', 'searchNav:{field:so,cost:oo,memo:soMemoSync,dropMemo:()=>(soMemoSync(),soMemoPd),warm:soMemoWarm,'),
]
for name in ('index.html', 'canyon.html'):
    p = root / name; s = p.read_text(encoding='utf-8')
    for old, new in PAIRS:
        if new in s: print(name, '済み'); continue
        assert s.count(old) == 1, (name, s.count(old), old[:70])
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8'); print(name, 'OK')
