# conv.py が作った run.json（24 コマ）を human-run-capture.js の DATA と CAPTURE_STRIDE に入れ直す。python3 tools/run-capture/write-js.py run.json
import json,sys,re,pathlib
d=json.load(open(sys.argv[1])); f=pathlib.Path(__file__).resolve().parents[2]/'human-run-capture.js'; s=f.read_text()
a=s.index('const DATA = `')+len('const DATA = `'); b=s.index('`.split',a)
f.write_text(re.sub(r'CAPTURE_STRIDE = [\d.]+',f"CAPTURE_STRIDE = {d['stride']:.4f}",s[:a]+'\n'.join(' '.join(map(str,r)) for r in d['data'])+s[b:]))
