import sys
from PIL import Image, ImageFilter
import numpy as np
src,out=sys.argv[1],sys.argv[2]
# 12/27：場所ごとの色（3 番目の引数）。(空の上の色, 空の濃さ, 彩度, 暖色へ寄せる量, 中間の明るさ)。既定＝雲の城
LOOKS={'castle':((0.40,0.24,0.36),0.24,1.2,0.035,1.0),'sea':((0.10,0.36,0.62),0.34,1.24,0.02,1.08),'ruins':((0.10,0.34,0.30),0.32,1.14,0.03,1.14),'stars':((0.06,0.05,0.24),0.30,1.10,0.0,1.10)}
TOP,DEEP,SAT,WARM,GAMMA=LOOKS[sys.argv[3] if len(sys.argv)>3 else 'castle']
im=Image.open(src).convert('RGB').resize((1920,1080),Image.LANCZOS)
a=np.asarray(im).astype(np.float32)/255
a=a**GAMMA
a=a+0.18*(a-0.5)*(1-np.abs(2*a-1))*2                     # gentle S-curve
lum=(a*[0.299,0.587,0.114]).sum(2,keepdims=True); a=lum+(a-lum)*SAT   # saturation
a[...,0]+=WARM*lum[...,0]; a[...,2]-=WARM*0.57*lum[...,0]                 # warm highlights
h,w=a.shape[:2]; y=np.linspace(0,1,h)[:,None]
sky=np.clip(1-y/0.42,0,1)**1.6                                        # deeper rose at the top of the sky
if len(sys.argv)>3: sky=sky*(1-np.clip((lum[...,0]-0.80)/0.16,0,1))   # the sun's own glow stays white
a=a*(1-DEEP*sky[...,None])+np.array(TOP)*DEEP*sky[...,None]
x=np.linspace(-1,1,w)[None,:]; yy=np.linspace(-1,1,h)[:,None]
v=0.26*np.clip((x**2*0.8+yy**2)-0.25,0,1.5); v=v*(1-np.clip((lum[...,0]-0.72)/0.2,0,1)); a=a*(1-v[...,None])      # vignette (not on the sun: it would turn grey)
# where the home screen puts the title: the nearest chaser's light clothes would swallow the white letters
u,w2=np.linspace(0,1,w)[None,:],np.linspace(0,1,h)[:,None]
t=np.clip((w2-0.30)/0.22,0,1)*np.clip((0.40-u)/0.16,0,1); a=a*(1-0.46*t[...,None])
im=Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(radius=1.4,percent=55,threshold=2))
im.save(out+'.png'); im.save(out+'.webp',quality=80,method=6); im.resize((960,540),Image.LANCZOS).save(out+'-preview.jpg',quality=85)
