#!/usr/bin/env python3
"""疾走感（rush-feel.js、docs/RUSH_FEEL_2026-12-23.md）をページに入れる。index.html と canyon.html に当て、temple.html は make-page.cjs で作り直す。"""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
VERSION = '20261223-rush-v1'
for name in ('index.html', 'canyon.html'):
    path = root / name; text = path.read_text()
    old, new = 'c.bob+=n*t*1.55,', 'c.bob+=n*t*(window.skyRush?.pace(t)??1.55),'
    if new not in text:
        assert text.count(old) == 1, (name, text.count(old)); text = text.replace(old, new)
    tag = f'<script type="module" src="./rush-feel.js?v={VERSION}"></script><script type="module" src="./runner-scarf.js?v={VERSION}"></script>'
    if 'rush-feel.js' in text: text = re.sub(r'<script type="module" src="\./rush-feel\.js\?v=[^"]+"></script>(<script type="module" src="\./runner-scarf\.js\?v=[^"]+"></script>)?', tag, text)
    else:
        at = re.search(r'<script type="module" src="\./human-view\.js\?v=[^"]+"></script>', text); assert at, name
        text = text[:at.start()] + tag + '\n' + text[at.start():]
    text = re.sub(r'(\./human-view\.js\?v=)[^"]+', r'\g<1>' + VERSION, text)
    path.write_text(text); print(name, 'ok')
