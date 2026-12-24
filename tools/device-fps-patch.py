#!/usr/bin/env python3
"""端末ごとのコマ数への対処（docs/DEVICE_FPS_2026-12-24.md）をページに入れる。index.html と canyon.html に当て、temple.html は make-page.cjs で作り直す。何度当てても同じ。"""
import pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
V = '20261224-fps-v4'
FILES = {'index.html': ['three-core.js', 'render-quality.js', 'home-warm.js', 'perf-trace.js', 'foundation-runtime.js', 'wind-fx.js', 'slope-slide.js', 'zombie-hang.js', 'human-view.js', 'enhancements.js', 'guided-intro.js'], 'canyon.html': ['three-core.js', 'render-quality.js', 'home-warm.js', 'perf-trace.js', 'foundation-runtime.js', 'wind-fx.js', 'slope-slide.js', 'human-view.js', 'enhancements.js', 'guided-intro.js']}
def once(text, old, new, name):
    if new in text: return text
    assert text.count(old) == 1, (name, old[:60], text.count(old)); return text.replace(old, new)
def version(text, file, name):
    text, n = re.subn(r'(\./' + re.escape(file) + r'\?v=)[^"\']+', r'\g<1>' + V, text); assert n, (name, file); return text
for name in ('index.html', 'canyon.html'):
    path = root / name; text = path.read_text()
    # 1) 追手の刻みのループ：途中の回かどうかを zombie-pose.js へ知らせる
    call = 'indoorAccess.updateZombie(f,i)' if name == 'index.html' else 'f.update(i)'
    text = once(text, 'for(let h=0;h<e&&!z.over;h++)for(let f of Jt){if(z.over)break;' + call + '}if(z.over)return;',
                'for(let h=0;h<e&&!z.over;h++){window.skyZombiePose?.step(h<e-1);for(let f of Jt){if(z.over)break;' + call + '}}window.skyZombiePose?.step(!1);if(z.over)return;', name)
    text = once(text, 'window.__skyInternals={hurtPlayerFromZombie:Dd,', 'window.__skyInternals={zCull,hurtPlayerFromZombie:Dd,', name)
    # 画面の血しぶきの canvas（全画面の透明な層）は、何か描いている間だけ置く
    text = once(text, 'Si.clearRect(0,0,t,e),pr=!1;', 'ds.style.display=fr.length?"":"none";Si.clearRect(0,0,t,e),pr=!1;', name)
    # 道の計算：跳び移り・飛び降りの辺の値段を、変わらない間は覚えておく（zombie-routing.js の leapCosts。-1＝こちらの辺ではない）
    text = once(text, 'soMemoable=Uint8Array.from(lt.E,e=>e.kind<=3?1:0)', 'soMemoable=Uint8Array.from(lt.E,e=>e.kind<=3?1:e.kind===6||e.kind===7?2:0)', name)
    text = once(text, 'function so(n,t,e,i,weights=null,memo=null){const pfS=window.skyPerfTrace.on?performance.now():0;i.fill(1/0);',
                'function so(n,t,e,i,weights=null,memo=null){const pfS=window.skyPerfTrace.on?performance.now():0,lp=memo===null?null:window.skyZombieRouting?.leapCosts?.()??null;i.fill(1/0);', name)
    text = once(text, 'if(memo!==null&&soMemoable[o]===1){w=memo[o];if(w!==w)memo[o]=w=t(E[o])}else w=t(E[o]);',
                'if(memo!==null&&soMemoable[o]===1){w=memo[o];if(w!==w)memo[o]=w=t(E[o])}else if(lp!==null&&soMemoable[o]===2){w=lp[o];if(w!==w){const R=window.skyZombieRouting;lp[o]=w=R.owns(E[o])?R.leapCost(E[o]):-1}w===-1?w=t(E[o]):E[o].jamT>ce&&(w+=80)}else w=t(E[o]);', name)
    # 2) 新しいファイル：dom-quiet.js は HUD のどの部品よりも先に。zombie-pose.js は計測（perf-trace.js）の後に
    tag = f'<script src="./dom-quiet.js?v={V}"></script>'
    if 'dom-quiet.js' in text: text = re.sub(r'<script src="\./dom-quiet\.js\?v=[^"]+"></script>', tag, text)
    else:
        at = re.search(r'<script src="\./webgl-notice\.js\?v=[^"]+"></script>', text); assert at, name; text = text[:at.start()] + tag + '\n' + text[at.start():]
    tag = f'<script src="./zombie-pose.js?v={V}"></script>'
    if 'zombie-pose.js' in text: text = re.sub(r'<script src="\./zombie-pose\.js\?v=[^"]+"></script>', tag, text)
    else:
        at = re.search(r'<script src="\./perf-trace\.js\?v=[^"]+"></script>', text); assert at, name; text = text[:at.end()] + tag + text[at.end():]
    tag = f'<script src="./quality-probe.js?v={V}"></script>'   # 画質の部品のすぐ後
    if 'quality-probe.js' in text: text = re.sub(r'<script src="\./quality-probe\.js\?v=[^"]+"></script>', tag, text)
    else:
        at = re.search(r'<script src="\./render-quality\.js\?v=[^"]+"></script>', text); assert at, name; text = text[:at.end()] + tag + text[at.end():]
    # 3) 直したファイルの読み直し
    for file in FILES[name]: text = version(text, file, name)
    path.write_text(text); print(name, 'ok')
