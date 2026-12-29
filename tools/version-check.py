#!/usr/bin/env python3
"""公開中の版（origin/main）から中身が変わったファイルは、読み込みの番号（?v=）も変わっているか・全部の読み込み元で同じ番号か。
書き間違いで読めない *.js が無いかも見る。番号が古いままだと、前の中身を覚えている端末で新旧が混ざる。同じ部品を違う番号で import すると、2 つ読み込まれて壊れる。中身が同じ物は、番号も公開中と同じか（取り込みで戻っていないか）。
  python3 tools/version-check.py [比べる版=origin/main]
  python3 tools/version-check.py --set 20261224-fps-v5 [比べる版]   変わったファイルの番号を全部この番号にする（index.html・canyon.html・直下の *.js。temple.html はこの後 make-page.cjs で作り直す）"""
import collections, pathlib, re, shutil, subprocess, sys, tempfile
root = pathlib.Path(__file__).resolve().parent.parent; args = sys.argv[1:]; put = args.pop(args.index('--set') + 1) if '--set' in args else None; args = [a for a in args if a != '--set']; base = args[0] if args else 'origin/main'
git = lambda *a: subprocess.run(['git', *a], cwd=root, capture_output=True, text=True, check=True).stdout
changes = lambda: [f for f in git('diff', '--name-only', base, '--', '*.js', '*.css').split() if '/' not in f and (root / f).exists()]
pages = [p.name for p in list(root.glob('*.js')) + list(root.glob('*.html'))]; ref = re.compile(r'\./([\w.-]+\.(?:js|css))\?v=([\w.-]+)')
if put:   # 番号を直すと、そのファイル自身も「変わったファイル」になる＝読み込み元の番号も変わる。増えなくなるまで
    while True:
        files, wrote = set(changes()), 0
        for n in pages:
            if n == 'temple.html': continue
            text = (root / n).read_text(encoding='utf-8'); new = ref.sub(lambda m: f'./{m[1]}?v={put}' if m[1] in files else m[0], text)
            if new != text: (root / n).write_text(new, encoding='utf-8'); wrote += 1
        if not wrote: break
    known = set(git('ls-tree', '--name-only', base).split()); was = collections.defaultdict(set); files = set(changes())
    for n in pages:
        if n in known and n != 'temple.html':
            for f, v in ref.findall(git('show', f'{base}:{n}')): was[f].add(v)
    for n in pages:   # 中身が同じ物は、公開中の番号のまま（取り込みで古い番号へ戻っていたら直す）
        if n == 'temple.html': continue
        text = (root / n).read_text(encoding='utf-8'); new = ref.sub(lambda m: f'./{m[1]}?v={min(was[m[1]])}' if m[1] not in files and len(was[m[1]]) == 1 and m[2] not in was[m[1]] else m[0], text)
        if new != text: (root / n).write_text(new, encoding='utf-8')
changed = changes()
def refs(read, names):
    out = collections.defaultdict(lambda: collections.defaultdict(set))
    for n in names:
        for f, v in ref.findall(read(n)): out[f][v].add(n)
    return out
now = refs(lambda n: (root / n).read_text(encoding='utf-8'), pages); known = set(git('ls-tree', '--name-only', base).split()); before = refs(lambda n: git('show', f'{base}:{n}'), [n for n in pages if n in known]); bad = 0
for f, versions in sorted(now.items()):
    use = {v: {n for n in s if n not in ('temple.html',)} for v, s in versions.items()}; use = {v: s for v, s in use.items() if s}   # temple.html だけは中身から番号を作る（make-page.cjs）
    if len(use) > 1 and f in changed: bad += 1; print('番号がそろっていない', f, {v: sorted(s) for v, s in use.items()})
    if f in changed:
        same = set(versions) & set(before.get(f, {}))
        if same: bad += 1; print('中身が変わったのに番号が同じ', f, sorted(same), sorted(set().union(*(versions[v] for v in same))))
    else:   # 中身は同じ：番号も公開中と同じか（取り込みで古い番号へ戻ると、その番号で前の中身を覚えている端末が古い方を使う。12/29）
        old = {v for v, s in before.get(f, {}).items() if s - {'temple.html'}}; back = set(use) - old
        if old and back: bad += 1; print('中身は同じなのに番号が公開中と違う', f, sorted(back), '→', sorted(old), sorted(set().union(*(use[v] for v in back))))
# 書き間違いで読めないファイルが無いか（12/29：コメントが行の残りを飲み込んだ 1 行のまま公開され、どのページでも読み込みエラーが出ていた）
if shutil.which('node'):
    for f in (f for f in changed if f.endswith('.js')):
        ok = lambda path: subprocess.run(['node', '--check', str(path)], capture_output=True, text=True)
        first = ok(root / f)
        if first.returncode:
            with tempfile.TemporaryDirectory() as d:   # import のあるファイルは、古い node では .mjs でないと読めない
                copy = pathlib.Path(d) / 'x.mjs'; copy.write_text((root / f).read_text(encoding='utf-8'), encoding='utf-8'); again = ok(copy)
            if again.returncode: bad += 1; print('読めないファイル（書き間違い）', ' / '.join(l.strip()[:120] for l in first.stderr.splitlines()[:5] if l.strip()))
print(f'変わったファイル {len(changed)}・', '問題なし' if not bad else f'問題 {bad}'); sys.exit(bool(bad))
