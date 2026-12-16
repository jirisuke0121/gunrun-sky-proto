import json, sys, math
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from matplotlib.patches import Rectangle
SRC, TAG, TITLE = sys.argv[1], sys.argv[2], sys.argv[3]
fp = fm.FontProperties(fname='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'); fb = fm.FontProperties(fname='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc')
D = json.load(open(SRC)); A = json.load(open(TAG+'-an.json')); T = A['T']; S = {int(k): v for k, v in A['S'].items()}
marks = json.load(open(TAG+'-marks.json'))
boxes = [b for b in D['boxes'] if not b[7] and b[4] > -.5]
xs = [n[0] for n in D['nodes']]; zs = [n[2] for n in D['nodes']]
x0, x1, z0, z1 = min(xs)-3, max(xs)+3, min(zs)-4, max(zs)+5
fig, ax = plt.subplots(figsize=(15, 15*(z1-z0)/(x1-x0)+.7), dpi=120)
ax.set_facecolor('#171a21'); fig.patch.set_facecolor('#171a21')
ym = min(18, max(b[4] for b in boxes))
for b in sorted(boxes, key=lambda b: b[4]):
    if b[3]-b[0] < .3 and b[5]-b[2] < .3: continue
    t = max(0, min(1, b[4]/ym)); col = (0.20+.36*t, 0.23+.34*t, 0.29+.31*t)
    ax.add_patch(Rectangle((b[0], b[2]), b[3]-b[0], b[5]-b[2], fc=col, ec='#0f1217', lw=.3))
for t in T:
    if not t['flow']: 
        if not t['ok'] and t['cls'] == 'J': ax.plot(t['A'][0], t['A'][2], 'x', color='#ff4d5e', ms=4.5, mew=1.2, alpha=.9)
        continue
    v = S.get(t['id'], 0)
    c = '#39e37a' if v >= 10 else '#b9e24a' if v >= 6 else '#ffd23f' if v >= 3 else '#ff8f4a'
    L = 1.4
    ax.annotate('', xy=(t['A'][0]+t['u'][0]*L, t['A'][2]+t['u'][1]*L), xytext=(t['A'][0], t['A'][2]), arrowprops=dict(arrowstyle='-|>', color=c, lw=.8 if v < 6 else 1.3, mutation_scale=6, alpha=.55 if v < 3 else .95))
cols = ['#5ad1ff', '#ff7ad9', '#ffffff', '#7df0c8', '#ffb86b', '#c9a0ff']
for k, seq in enumerate(A['chains'][:6]):
    pts = []
    for j in seq: pts.append((T[j]['A'][0], T[j]['A'][2])); pts.append((T[j]['land'][0], T[j]['land'][2]))
    ax.plot([p[0] for p in pts], [p[1] for p in pts], '-', color=cols[k], lw=3.2, alpha=.9, solid_capstyle='round', zorder=6)
    ax.text(pts[0][0], pts[0][1], chr(65+k), color='#111', fontsize=11, fontweight='bold', ha='center', va='center', bbox=dict(boxstyle='round,pad=.2', fc=cols[k], ec='none'), zorder=11)
for m in marks:
    ax.text(m['x'], m['z'], str(m['n']), color='#111', fontsize=10.5, fontweight='bold', ha='center', va='center', bbox=dict(boxstyle='circle,pad=.22', fc='#ff6b81', ec='white', lw=1), zorder=12)
ax.set_xlim(x0, x1); ax.set_ylim(z1, z0); ax.set_aspect('equal'); ax.axis('off')
ax.set_title(TITLE, color='white', fontproperties=fb, fontsize=16, pad=8)
leg = [('#39e37a', '矢印：10 秒以上の区間に入る技'), ('#b9e24a', '6〜10 秒'), ('#ffd23f', '3〜6 秒'), ('#ff8f4a', '3 秒未満'), ('#5ad1ff', '太線 A〜F：いま長くつながる区間'), ('#ff6b81', '丸数字：継ぎ目'), ('#ff4d5e', '×：跳ぶと別の物に入る・着かない')]
for i, (c, s) in enumerate(leg): ax.text(x0+1+(i % 4)*(x1-x0)/4.05, z1-3.2+(i//4)*2.4, '■ '+s, color=c, fontproperties=fp, fontsize=10.5)
ax.text(x0+1, z0+2.2, '北が上・西が左', color='#cfd3da', fontproperties=fp, fontsize=10)
plt.tight_layout(); plt.savefig(TAG+'-map.png', facecolor=fig.get_facecolor()); print('saved')
