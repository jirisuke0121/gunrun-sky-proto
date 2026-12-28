#!/usr/bin/env python3
"""人が止まる角の図（上から）。python3 tools/stuck/map.py boxes.json out.png 走査.json[,走査.json] x0 x1 z0 z1 [床の高さ]"""
import json,sys,collections
from PIL import Image,ImageDraw,ImageFont
B=json.load(open(sys.argv[1]))['boxes'];out=sys.argv[2];x0,x1,z0,z1=map(float,sys.argv[4:8]);Y=float(sys.argv[8]) if len(sys.argv)>8 else 0
R=[r for f in sys.argv[3].split(',') if f for r in json.load(open(f)) if r['g']]
S=min(1900/(x1-x0),1900/(z1-z0));W,H=int((x1-x0)*S),int((z1-z0)*S);im=Image.new('RGB',(W,H),(250,250,247));d=ImageDraw.Draw(im,'RGBA')
try: F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15);G=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',20)
except OSError: F=G=ImageFont.load_default()
P=lambda x,z:((x-x0)*S,(z-z0)*S)
fl=[b for b in B if b[4]<=Y+.44 and b[4]>=Y-.45 and b[7]];wa=sorted([b for b in B if b[4]>Y+.44 and b[1]<Y+1.7],key=lambda b:b[4]);hi=[b for b in B if b[1]>=Y+1.7 and b[1]<Y+7 and b[7]]
d.rectangle([0,0,W,H],fill=(60,70,90,255))
for b in fl:d.rectangle([*P(b[0],b[2]),*P(b[3],b[5])],fill=(238,236,228,255))
for b in hi:d.rectangle([*P(b[0],b[2]),*P(b[3],b[5])],outline=(120,150,210,150))
for b in wa:
    h=b[4]-Y;c=(150,205,150) if h<=1.35 else (225,205,120) if h<=2.05 else (235,165,100) if h<=3.25 else (165,150,150)
    d.rectangle([*P(b[0],b[2]),*P(b[3],b[5])],fill=(*c,255),outline=(70,60,60,255))
    if (b[3]-b[0])*S>34 and (b[5]-b[2])*S>16:d.text((P(b[0],b[2])[0]+3,P(b[0],b[2])[1]+1),f'{h:.1f}',font=F,fill=(40,30,30))
for x in range(int(x0),int(x1)+1,5):d.line([*P(x,z0),*P(x,z1)],fill=(0,0,0,38));d.text((P(x,z0)[0]+2,2),str(x),font=F,fill=(200,30,30))
for z in range(int(z0),int(z1)+1,5):d.line([*P(x0,z),*P(x1,z)],fill=(0,0,0,38));d.text((2,P(x0,z)[1]+1),str(z),font=F,fill=(200,30,30))
g=[]
for r in R:
    f=r['first']
    if not(r['stall']>.1 and f and not f['edge'] and f.get('hits')==2 and abs(f['y']-Y)<.7 and x0<f['x']<x1 and z0<f['z']<z1):continue
    for c in g:
        q=c[0]['first']
        if abs(q['x']-f['x'])<1 and abs(q['z']-f['z'])<1:c.append(r);break
    else:g.append([r])
g.sort(key=lambda c:-len({tuple(r['s']) for r in c}))
for k,c in enumerate(g):
    f=c[0]['first'];n=len({tuple(r['s']) for r in c});px,pz=P(f['x'],f['z']);w=.32*S
    for r in c:d.line([*P(r['s'][0],r['s'][2]),px,pz],fill=(220,30,30,45),width=2)
    d.rectangle([px-w,pz-w,px+w,pz+w],fill=(225,30,40,200));d.text((px+w+2,pz-11),str(k+1),font=G,fill=(170,0,20))
    print(k+1,n,(f['x'],f['y'],f['z']),' | '.join(sorted({f"h{b[1]}[{b[2]}..{b[3]},{b[4]}..{b[5]}]" for r in c for b in r['first']['by']})[:4]))
im.save(out)
