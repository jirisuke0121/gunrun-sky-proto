# 通りの上の道・試作 5 回めの設計図 3 枚を描く（docs/STREET_LINE_2026-12-06.md 12 章）。リポジトリの直下で  python3 tools/street-blueprint.py
# 寸法はゲームの座標（m）。字は IPA P ゴシック（無ければ F を手元の日本語フォントに）。
from PIL import Image, ImageDraw, ImageFont
import math
F='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
f=lambda s: ImageFont.truetype(F,s)
GREEN=(30,130,76); GFILL=(190,230,205); PURP=(110,80,170); BROWN=(150,100,50); BFILL=(232,210,180); RED=(200,40,40)
GRAY=(120,120,120); WALL=(236,232,224); ORANGE=(235,140,30); BLUE=(70,130,210); INK=(30,30,30)
class Fig:
    def __init__(s,w,h): s.im=Image.new('RGB',(w,h),'white'); s.d=ImageDraw.Draw(s.im)
    def text(s,xy,t,size=15,fill=INK,anchor='la',bg=None):
        ft=f(size)
        if bg is not None:
            b=s.d.textbbox(xy,t,font=ft,anchor=anchor); s.d.rectangle((b[0]-2,b[1]-1,b[2]+2,b[3]+1),fill=bg)
        s.d.text(xy,t,font=ft,fill=fill,anchor=anchor)
    def dash(s,p,q,fill=INK,w=1,on=7,off=5):
        L=math.hypot(q[0]-p[0],q[1]-p[1]); n=int(L//(on+off))+1
        for i in range(n):
            a=i*(on+off)/L if L else 0; b=min(1,(i*(on+off)+on)/L) if L else 0
            if a>=1: break
            s.d.line((p[0]+(q[0]-p[0])*a,p[1]+(q[1]-p[1])*a,p[0]+(q[0]-p[0])*b,p[1]+(q[1]-p[1])*b),fill=fill,width=w)
    def drect(s,r,fill=INK,w=1):
        x0,y0,x1,y1=r
        for p,q in (((x0,y0),(x1,y0)),((x1,y0),(x1,y1)),((x1,y1),(x0,y1)),((x0,y1),(x0,y0))): s.dash(p,q,fill,w)
    def cross(s,r,fill=RED,w=2):
        s.d.line((r[0],r[1],r[2],r[3]),fill=fill,width=w); s.d.line((r[0],r[3],r[2],r[1]),fill=fill,width=w)
    def arrow(s,p,q,fill=GREEN,w=2,both=False):
        s.d.line((*p,*q),fill=fill,width=w)
        def head(a,b):
            ang=math.atan2(b[1]-a[1],b[0]-a[0])
            for da in (2.6,-2.6): s.d.line((b[0],b[1],b[0]+9*math.cos(ang+da),b[1]+9*math.sin(ang+da)),fill=fill,width=w)
        head(p,q)
        if both: head(q,p)
    def arc(s,p,q,rise,fill=GREEN,w=2,label=None,size=14):
        pts=[]
        for i in range(21):
            t=i/20; pts.append((p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t-rise*4*t*(1-t)))
        s.d.line(pts,fill=fill,width=w)
        a,b=pts[-2],pts[-1]; ang=math.atan2(b[1]-a[1],b[0]-a[0])
        for da in (2.6,-2.6): s.d.line((b[0],b[1],b[0]+9*math.cos(ang+da),b[1]+9*math.sin(ang+da)),fill=fill,width=w)
        if label: s.text(((p[0]+q[0])/2,min(p[1],q[1])-rise-4),label,size,fill,'md',bg='white')
    def man(s,x,yfeet,S,fill=(60,60,60)):
        h=1.8*S; s.d.ellipse((x-0.13*S,yfeet-h,x+0.13*S,yfeet-h+0.26*S),fill=fill)
        s.d.rectangle((x-0.17*S,yfeet-h+0.28*S,x+0.17*S,yfeet-0.75*S),fill=fill)
        s.d.rectangle((x-0.15*S,yfeet-0.75*S,x-0.02*S,yfeet),fill=fill); s.d.rectangle((x+0.02*S,yfeet-0.75*S,x+0.15*S,yfeet),fill=fill)

# ---------- 図1：壁Aの立面図（西から見る。左＝北） ----------
S=48; X0=70; Y0=120
A=Fig(1500,668); d=A.d
zx=lambda z: X0+(z+14.2)*S; yy=lambda y: Y0+(9.0-y)*S
R=lambda z0,y0,z1,y1:(zx(z0),yy(y1),zx(z1),yy(y0))
A.text((20,14),'図1　壁A（中央の建物の西の壁）の立面図　　西の通りから見る（左＝北）　　第1期＝動画 5:16〜5:36 の写し',20)
A.text((20,44),'緑＝足す足場（当たりあり・上面 4.2 m・壁からの出 1.1 m）　紫＝壁に貼る見た目だけの物（出 0.15 m 以下）　茶＝今ある物　橙＝壁走りが効く範囲',14,GRAY)
d.rectangle(R(-14,0,14,8),fill=WALL,outline=INK,width=2)
# 壁走りの範囲（下半分＝今のまま、上半分＝street=1 で切る）
for a,b,name in ((-14,-1.5,'壁走り「リング西壁」'),(1.5,7,'壁走り「西の路地」')):
    d.rectangle(R(a,0,b,4.0),fill=(253,232,205))
    for k in range(int((b-a)*S//14)+8):
        x=zx(a)+k*14; d.line((max(zx(a),x-4.0*S),yy(0) if x-4.0*S>=zx(a) else yy(0)-(zx(a)-(x-4.0*S)), min(x,zx(b)), yy(4.0) if x<=zx(b) else yy(4.0)+(x-zx(b))),fill=(245,200,150),width=1)
    A.text(((zx(a)+zx(b))/2,yy(1.9)),name+'：地面の壁走りは今のまま',14,(170,90,0),'mm',bg=(253,232,205))
    A.text(((zx(a)+zx(b))/2,yy(7.45)),'上半分（4.0 m より上）は ?street=1 のときだけ壁走りを切る（実験で確認）',13,(170,90,0),'mm',bg=WALL)
A.dash((zx(-14),yy(4.0)),(zx(14),yy(4.0)),GRAY,1); A.text((zx(-14)-6,yy(4.0)),'4.0',13,GRAY,'rm'); A.text((zx(-14)-6,yy(8.0)),'8.0 m',13,GRAY,'rm'); A.text((zx(-14)-6,yy(0)),'0',13,GRAY,'rm')
d.line((zx(-14.2),yy(0),zx(14.2),yy(0)),fill=INK,width=2)
# 今ある開口
for a,b in ((-12.9,-11.1),(11.1,12.9)):
    d.rectangle(R(a,4.0,b,7.2),fill='white',outline=(225,180,40),width=4); A.text(((zx(a)+zx(b))/2,yy(5.6)),'窓破り\nの窓',12,GRAY,'mm')
d.rectangle(R(-1.5,0,1.5,3.2),fill=(90,90,90)); A.text((zx(0),yy(1.6)),'扉',14,'white','mm')
d.rectangle(R(7,0,9.6,2.5),fill=(200,200,200),outline=INK); A.text((zx(8.3),yy(1.2)),'入口',14,INK,'mm')
d.rectangle(R(1,7.6,1.8,7.9),fill=(190,215,245),outline=BLUE); A.text((zx(1.4),yy(8.25)),'板の坂（今ある）',12,BLUE,'mm')
# 紫：窓と鎧戸、看板の板、雨どい
for c in (-9.6,-7.2,-4.1,-2.05,0,2.4,4.8,7.2,9.6):
    y0=4.2 if c==0 else 4.9
    d.rectangle(R(c-.55,y0,c+.55,6.6),fill=(214,200,232),outline=PURP,width=2)
    d.line((zx(c),yy(y0),zx(c),yy(6.6)),fill=PURP,width=1)
    for k in range(1,int((6.6-y0)/.17)): d.line((zx(c-.5),yy(y0+k*.17),zx(c+.5),yy(y0+k*.17)),fill=(170,150,205),width=1)
for c,l in ((-9.6,.8),(-7.2,.8),(-4.1,.6)):
    d.rectangle(R(c-l,3.25,c+l,3.8),fill=(232,224,242),outline=PURP,width=2)
d.rectangle(R(7.3,2.65,9.3,3.15),fill=(232,224,242),outline=PURP,width=2)
for z in (-10.9,-3.1,3.2,9.9): d.line((zx(z),yy(0.2),zx(z),yy(7.8)),fill=PURP,width=3)
# 今あるはしご（地面→屋上）
d.rectangle(R(-6.05,0,-4.95,8),outline=BROWN,width=2)
for k in range(1,27): d.line((zx(-6.05),yy(k*.3),zx(-4.95),yy(k*.3)),fill=BROWN,width=1)
A.text((zx(-5.5),yy(7.0)),'はしご\n（今ある）',12,BROWN,'mm',bg=WALL)
# 手前の家 #67
A.drect(R(3,0,8,7.0),GRAY,1); A.text((zx(5.5),yy(0.45)),'（手前に家 #67。路地の幅 2 m。屋根 7.0 m）',12,GRAY,'mm',bg='white')
# 緑：足場
for a,b,lab in ((-10.4,-6.2,'① 板を渡した鉄の棚（窓2つ分）'),(-4.85,-3.4,'①b 窓1つ分'),(-1.2,1.4,'② 木のバルコニー'),(4.0,8.4,'③ 石の帯（窓台の列）')):
    d.rectangle(R(a,4.0,b,4.2),fill=GFILL,outline=GREEN,width=3)
for c in (-9.6,-7.2,-4.1):
    for o in (-.6,.6): d.polygon([(zx(c+o)-3,yy(4.0)),(zx(c+o)+3,yy(4.0)),(zx(c+o),yy(3.85))],fill=GREEN)
for o in (-1.0,1.2): d.polygon([(zx(o)-8,yy(4.0)),(zx(o)+8,yy(4.0)),(zx(o),yy(3.45))],fill=GREEN)
for o in (4.3,5.5,6.9,8.1): d.rectangle((zx(o)-5,yy(4.0),zx(o)+5,yy(3.8)),fill=GREEN)
# 茶：今ある台
A.dash((zx(-12.9),yy(4.2)),(zx(-11.1),yy(4.2)),BROWN,4,6,4); A.text((zx(-12),yy(3.75)),'北の窓破りの台 4.2 m\n（壁から 3.6 m 手前）',12,BROWN,'ma')
d.rectangle(R(11,3.9,13,4.2),fill=BFILL,outline=BROWN,width=3); A.text((zx(12),yy(3.72)),'南の台 4.2 m\n（階段で上がれる）',12,BROWN,'ma')
# 道順
A.arc((zx(-11.1),yy(4.3)),(zx(-10.2),yy(4.3)),18,label='2.6 m 跳ぶ\n（斜め）')
A.arc((zx(-6.2),yy(4.3)),(zx(-4.85),yy(4.3)),20,label='1.35 m')
A.arc((zx(-3.4),yy(4.3)),(zx(-1.2),yy(4.3)),24,label='2.2 m 跳ぶ')
A.arc((zx(1.4),yy(4.3)),(zx(4.0),yy(4.3)),26,label='2.6 m 跳ぶ')
A.arc((zx(8.4),yy(4.3)),(zx(11.0),yy(4.3)),26,label='2.6 m 跳ぶ')
A.arrow((zx(6.2),yy(4.3)),(zx(6.2),yy(6.95)),GREEN,2); A.text((zx(6.3),yy(6.2)),' +2.8 m よじ登って\n #67 の屋根へ',13,GREEN,'la',bg='white')
A.man(zx(-8.2),yy(4.2),S); A.man(zx(-7.6),yy(0),S,(150,150,150)); A.text((zx(-7.6),yy(2.05)),'人 1.8 m',12,GRAY,'md',bg=(253,232,205))
# 上の注記（動画のコマ）
tag=lambda z,t,col=GREEN: A.text((zx(z),yy(8.75)),t,14,col,'mm')
tag(-7.6,'①・①b 動画 5:18〜5:29 の「窓の下の鉄の棚」＋ 5:04 の「窓から窓へ跳ぶ」'); tag(0.1,'② 5:01 の木のバルコニー'); tag(6.4,'③ 5:31〜5:36 の窓台の帯')
A.text((zx(-14),yy(-0.55)),'紫＝見た目だけ：2階の窓と閉めた鎧戸 9つ（約 2.4 m おき。動画の「窓の列」）／看板の板 4つ（5:39）／雨どい 4本（5:27）。どれも壁からの出 0.15 m 以下で、体に当たらない。',14,PURP)
for z in range(-14,15,2):
    d.line((zx(z),yy(0),zx(z),yy(0)+6),fill=INK); A.text((zx(z),yy(0)+8),str(z),12,GRAY,'ma')
A.text((zx(14)+8,yy(0)+8),'z (m)',12,GRAY)
A.text((zx(-14),yy(-1.05)),'足場はすべて上面 4.2 m（北と南の台と同じ高さ）。下りの段は作らない（このゲームは縁で止まり、跳ぶと 4 m 飛ぶので、下りの段には乗れない）。',14,INK)
A.text((zx(-14),yy(-1.5)),'はしごは棚の切れ目に残す。爆風樽 (−18.5, −2.5) から 3.5 m 以内には置かない。短い棚 ①b に降りられるのは着地の補助があるから。地面の壁走りは頭が約 3.6 m で、棚の下面 4.0 m に届かない。',14,INK)
A.im.save('docs/street-blueprint-1-wallA-2026-12-06.png')

# ---------- 図2：平面図 ----------
S=30; X0=60; Y0=90
P=Fig(1500,1060); d=P.d
px=lambda x: X0+(x+36.5)*S; pz=lambda z: Y0+(z+15.5)*S
R=lambda x0,z0,x1,z1:(px(x0),pz(z0),px(x1),pz(z1))
P.text((20,14),'図2　平面図（旧市街・西の町の東半分）　上＝北',20)
d.rectangle(R(-36.5,-15.5,-11,15.5),fill=(248,248,246),outline=GRAY)
def bld(x0,z0,x1,z1,name,fill=(215,215,215)):
    d.rectangle(R(x0,z0,x1,z1),fill=fill,outline=INK); P.text(((px(x0)+px(x1))/2,(pz(z0)+pz(z1))/2),name,13,INK,'mm')
bld(-31.5,-12,-22,-6.5,'家 #12\n屋根 4.2 m'); bld(-34,-1,-29,5,'家 #24\n5.5 m'); bld(-29,-1,-24,5,'家 #25\n6.4 m'); bld(-20,3,-16,8,'家 #67\n7.0 m')
bld(-33.5,-3.5,-31.1,-1.1,'塔\n12.8',(190,190,190)); bld(-33.5,-8,-31.1,-5.6,'塔\n13.3',(190,190,190))
bld(-14,-14,-11,14,'中\n央\nの\n建\n物\n\n屋上\n8.0 m',(200,200,200))
bld(-32.4,5,-29.2,6.6,'積み荷',(225,215,200)); bld(-31.8,6.6,-30.2,8.4,'',(225,215,200))
# 階段・台
for a,b in ((-13,-7.4),(7.4,13)):
    d.rectangle(R(-22,a,-20.6,b),fill=(250,225,190),outline=BROWN)
    for k in range(14): d.line((px(-22),pz(a+(b-a)*k/14),px(-20.6),pz(a+(b-a)*k/14)),fill=BROWN)
P.text((px(-21.3),pz(-10.2)),'階\n段',12,BROWN,'mm'); P.text((px(-21.3),pz(10.2)),'階\n段',12,BROWN,'mm')
d.rectangle(R(-20.6,-12.9,-17.6,-11.1),fill=BFILL,outline=BROWN,width=2); P.text((px(-19.1),pz(-12)),'北の台 4.2',12,BROWN,'mm')
d.rectangle(R(-16,11,-14,13),fill=BFILL,outline=BROWN,width=2); P.text((px(-15),pz(12)),'南の台\n4.2',12,BROWN,'mm')
d.rectangle(R(-22,13,-15.2,15.5),fill=BFILL,outline=BROWN); d.rectangle(R(-27.2,-15.5,-21.5,-13),fill=BFILL,outline=BROWN)
# 今ある板の坂・はしご・ジップ・樽
for r,t in ((R(-27.3,-6.5,-26.7,-1),'板の坂'),(R(-24,1,-14,1.8),'板の坂（頭上 6.2〜7.9 m）')):
    d.rectangle(r,fill=(205,225,248),outline=BLUE); 
P.text((px(-19),pz(1.4)),'板の坂（頭上 6.2〜7.9 m）',12,BLUE,'mm'); P.text((px(-27),pz(-4.2)),'板\nの\n坂',11,BLUE,'mm')
d.rectangle(R(-18.55,2.75,-17.45,3),fill=INK); P.text((px(-18),pz(2.35)),'はしご',12,INK,'mm')
P.dash((px(-12),pz(12)),(px(-36),pz(8)),INK,1,10,6); P.text((px(-26.5),pz(9.25)),'ジップの綱（頭上）',12,INK,'mm',bg=(248,248,246))
bx,bz=px(-18.5),pz(-2.5); r=3.5*S
for k in range(48):
    a0=k*math.tau/48; a1=a0+math.tau/96; d.line((bx+r*math.cos(a0),bz+r*math.sin(a0),bx+r*math.cos(a1),bz+r*math.sin(a1)),fill=RED,width=2)
d.ellipse((bx-9,bz-9,bx+9,bz+9),fill=RED); P.text((bx,bz+14),'爆風樽\n周り 3.5 m は空ける',12,RED,'ma')
# 壁走り
for a,b in ((-14,-1.5),(1.5,7)): d.line((px(-14)-3,pz(a),px(-14)-3,pz(b)),fill=ORANGE,width=7)
P.text((px(-14)-10,pz(-12.2)),'壁走り',12,(170,90,0),'rm'); 
# 前の試作：残す
def keep(x0,z0,x1,z1,t,dy=0):
    d.rectangle(R(x0,z0,x1,z1),fill=BFILL,outline=BROWN,width=2); P.text(((px(x0)+px(x1))/2,(pz(z0)+pz(z1))/2+dy),t,11,BROWN,'mm')
keep(-26.2,5,-24,6.4,'物置'); keep(-24,5.7,-20,6.3,''); P.text((px(-22),pz(6.75)),'梁 4.2',11,BROWN,'ma')
keep(-30.3,-6.5,-29.7,-1,''); P.text((px(-30.45),pz(-4.6)),'梁\n4.2',11,BROWN,'rm',bg=(248,248,246))
keep(-25.2,-2.3,-22.7,-1,'物干し台 4.4'); keep(-24,-1,-22.7,.6,'')
keep(-24,.9,-22.8,2.5,'屋台',0); keep(-24,2.8,-22.7,5,'庇\n3.5'); keep(-21.3,3.2,-20,5.4,'庇\n4.6'); keep(-22.8,-6.4,-21.6,-5.2,'荷車')
# 前の試作：外す
def drop(x0,z0,x1,z1,t):
    P.drect(R(x0,z0,x1,z1),RED,2); P.cross(R(x0,z0,x1,z1)); 
drop(-29.1,-2.4,-27.5,-1,''); drop(-29.3,-6.5,-27.95,-5,''); drop(-25.9,-6.5,-23.2,-5.2,''); drop(-27,-2.4,-25.3,-1,''); drop(-31.6,10.2,-30.4,11.4,'')
P.text((px(-31),pz(11.6)),'柱の頭（外す）',11,RED,'ma')
# 足す：第1期（壁A）
for z0,z1,t in ((-10.4,-6.2,'①'),(-4.85,-3.4,''),(-1.2,1.4,'②'),(4.0,8.4,'③')):
    d.rectangle(R(-15.1,z0,-14,z1),fill=GFILL,outline=GREEN,width=3); P.text((px(-14.55),(pz(z0)+pz(z1))/2),t,16,GREEN,'mm')
for c in (-9.6,-7.2,-4.1,-2.05,0,2.4,4.8,7.2,9.6): d.rectangle((px(-14)-1,pz(c-.55),px(-14)+5,pz(c+.55)),fill=PURP)
d.rectangle(R(-14.25,-6.05,-14,-4.95),fill=INK); P.text((px(-15.3),pz(-5.5)),'はしご',12,INK,'rm',bg=(248,248,246))
# 足す：第2期（北の通り）
d.rectangle(R(-29.4,-2.5,-25.3,-1),fill=GFILL,outline=GREEN,width=3); P.text((px(-27.35),pz(-1.75)),'④ 差し掛け 3.0',12,GREEN,'mm')
d.rectangle(R(-26.2,-6.5,-23.0,-5.2),fill=GFILL,outline=GREEN,width=3); P.text((px(-24.6),pz(-5.85)),'⑤ 差し掛け 3.0',12,GREEN,'mm')
# 道順
P.arrow((px(-17.7),pz(-11.4)),(px(-15.0),pz(-10.1)),GREEN,2,True)
P.arrow((px(-14.55),pz(-3.3)),(px(-14.55),pz(-1.3)),GREEN,2,True); P.arrow((px(-14.55),pz(1.5)),(px(-14.55),pz(3.9)),GREEN,2,True); P.arrow((px(-14.55),pz(8.5)),(px(-14.55),pz(10.9)),GREEN,2,True)
P.arrow((px(-15.2),pz(6.2)),(px(-16.4),pz(6.2)),GREEN,2); 
P.arrow((px(-25.7),pz(-5.3)),(px(-25.7),pz(-2.4)),GREEN,2,True); P.arrow((px(-24.2),pz(-5.3)),(px(-24.2),pz(-2.2)),GREEN,2)
P.arrow((px(-22.9),pz(-5.8)),(px(-23.1),pz(-5.8)),GREEN,2)
P.text((px(-25.7)+4,pz(-3.9)),'2.7',11,GREEN,'la',bg=(248,248,246))
for x in range(-36,-10,2): P.text((px(x),pz(15.5)+4),str(x),12,GRAY,'ma')
for z in range(-14,16,2): P.text((px(-36.5)-6,pz(z)),str(z),12,GRAY,'rm')
P.text((px(-11)+6,pz(15.5)+4),'x (m)',12,GRAY); P.text((px(-36.5)-6,pz(-15.5)-14),'z',12,GRAY,'rm')
P.text((px(-18),pz(-8.5)),'東の通り\n（幅 6〜10 m・長さ 28 m）',14,GRAY,'mm'); P.text((px(-35.1),pz(-4.6)),'北の通り\n幅 5.5 m',12,GRAY,'mm')
# 右：断面と凡例
SX=44; cx0=880; cy0=110
P.text((cx0-30,70),'図3　壁Aの断面（z = −7 で切り、北を見る）',18)
sx=lambda x: cx0+(x+18.5)*SX; sy=lambda y: cy0+(9.0-y)*SX
d.line((sx(-18.5),sy(0),sx(-11.5),sy(0)),fill=INK,width=2)
d.rectangle((sx(-14),sy(8),sx(-13),sy(0)),fill=WALL,outline=INK,width=2); d.rectangle((sx(-13),sy(4.0),sx(-11.5),sy(3.6)),fill=(215,215,215),outline=INK); d.rectangle((sx(-14),sy(8),sx(-11.5),sy(7.6)),fill=(215,215,215),outline=INK)
P.text((sx(-12.2),sy(4.3)),'2階の床',12,GRAY,'mm'); P.text((sx(-12.3),sy(1.8)),'建物の中',12,GRAY,'mm'); P.text((sx(-16.6),sy(0.25)),'通り',12,GRAY,'mm')
d.rectangle((sx(-14)-7,sy(6.6),sx(-14),sy(4.9)),fill=(214,200,232),outline=PURP,width=2); P.text((sx(-14)-12,sy(6.85)),'窓と鎧戸',12,PURP,'rm')
d.rectangle((sx(-14)-7,sy(3.8),sx(-14),sy(3.25)),fill=(232,224,242),outline=PURP,width=2); P.text((sx(-14.8),sy(3.1)),'看板の板',12,PURP,'rm')
d.rectangle((sx(-15.1),sy(4.2),sx(-14),sy(4.0)),fill=GFILL,outline=GREEN,width=3); d.line((sx(-15.0),sy(4.0),sx(-14),sy(3.45)),fill=GREEN,width=3)
P.man(sx(-14.55),sy(4.2),SX); P.man(sx(-14.36),sy(1.76),SX,(170,170,170))
P.dash((sx(-18.2),sy(3.56)),(sx(-14),sy(3.56)),ORANGE,1); P.text((sx(-18.4),sy(3.56)-3),'壁走りの頭 最大 約 3.6 m',12,(170,90,0),'ld')
P.arrow((sx(-15.1),sy(4.55)),(sx(-14),sy(4.55)),GREEN,1,True); P.text((sx(-15.3),sy(4.62)),'出 1.1 m',12,GREEN,'rm')
P.text((sx(-15.3),sy(4.15)),'上面 4.2 m',12,GREEN,'rm'); P.text((sx(-16.9),sy(1.6)),'壁走り中の人\n（今のまま）',12,GRAY,'mm')
P.dash((sx(-14.2),sy(4.0)),(sx(-12.8),sy(4.0)),ORANGE,2,5,4)
P.text((sx(-13.5),sy(8.35)),'8.0 m',12,GRAY,'mm')
P.text((cx0-30,sy(-0.5)),'壁を 4.0 m で上下に分け、上の箱だけ壁走りを切る（wr=false）。\n下の箱は今の決まりのまま（地面の壁走り 11 通りが前後で同じ）。',13,(170,90,0))
ly=sy(-0.5)+70
P.text((cx0-30,ly),'凡例',18); ly+=34
for col,fill,t in ((GREEN,GFILL,'足す足場（当たりあり）。①〜③＝壁A、④⑤＝北の通り'),(PURP,(214,200,232),'足す見た目だけの物（壁に貼る。出 0.15 m 以下）'),(BROWN,BFILL,'今ある物・前の試作で残す物'),(RED,'white','前の試作から外す物（✕）：屋台2・庇2・柱の頭1'),(BLUE,(205,225,248),'今ある板の坂（頭上。当てない）'),(ORANGE,ORANGE,'壁走りが効く壁（地面は今のまま）')):
    d.rectangle((cx0-30,ly,cx0+6,ly+20),fill=fill,outline=col,width=3); P.text((cx0+16,ly+1),t,14); ly+=32
ly+=14; P.text((cx0-30,ly),'このゲームの寸法（動画の寸法からの読み替え）',18); ly+=34
for t in ('・全力で走って跳ぶ：約 4.3 m 飛ぶ／止まって跳ぶ：3.0 m／よじ登り：約 3.2 m まで',
          '・歩きは縁で止まる → 足場は「続けて走れる長さ」か「2.6〜3.0 m 空けて跳ぶ」のどちらか',
          '・動画の鉄の棚は出 0.6〜0.8 m・窓ごと。このゲームでは掴む動きが無いので、',
          '　棚に板を渡して出 1.1 m の続いた足場にする（追手の経路の点 x = −15 も乗る）',
          '・動画は 3 階（約 6 m）。この壁は 2 階建てなので 2 階の窓の下（4.2 m）'):
    P.text((cx0-30,ly),t,14); ly+=24
P.im.save('docs/street-blueprint-2-plan-2026-12-06.png')

# ---------- 図4：北の通りの立面図（第2期） ----------
S=46
N=Fig(1500,640); d=N.d
N.text((20,14),'図4　北の通りの立面図　　第2期＝動画 1:44〜1:51 の写し（荷車 → 家の前の板葺きの差し掛け → 路地を跳んで向かいの差し掛け）',20)
# 左：#24・#25 の北の面（北から見る。左＝東）
X0=50; Y0=110
ax=lambda x: X0+(-21.6-x)*S; ay=lambda y: Y0+(8.6-y)*S
R=lambda x0,y0,x1,y1:(ax(x0),ay(y1),ax(x1),ay(y0))
N.text((X0,70),'(a) 家 #24・#25 の北の面　北の通りから見る（左＝東・交差点側）',16)
d.line((ax(-21.6),ay(0),ax(-34.6),ay(0)),fill=INK,width=2)
d.rectangle(R(-24,0,-29,6.4),fill=WALL,outline=INK,width=2); N.text((ax(-26.5),ay(5.9)),'家 #25（6.4 m）',13,GRAY,'mm')
d.rectangle(R(-29,0,-34,5.5),fill=WALL,outline=INK,width=2); N.text((ax(-30.05),ay(5.2)),'家 #24（5.5）',12,GRAY,'mm')
d.rectangle(R(-31.1,0,-33.5,8.6),fill=(200,200,200),outline=INK,width=2); N.text((ax(-32.3),ay(7.4)),'塔\n（12.8 m。\n通りへ\n2.5 m 出る）',12,INK,'mm')
d.rectangle(R(-26.7,6.0,-27.3,6.3),fill=(205,225,248),outline=BLUE); N.text((ax(-27),ay(6.75)),'板の坂の上端（今ある）',12,BLUE,'mm')
N.dash((ax(-27),ay(6.0)),(ax(-27),ay(3.1)),BLUE,1)
d.rectangle(R(-29.7,4.0,-30.3,4.2),fill=BFILL,outline=BROWN,width=2); N.text((ax(-30.0),ay(4.45)),'梁 4.2（残す）',12,BROWN,'md')
d.rectangle(R(-22.7,4.2,-25.2,4.4),fill=BFILL,outline=BROWN,width=2); N.text((ax(-22.6),ay(4.3)),'物干し台 4.4\n（残す）',12,BROWN,'rm')
# 外す
for r in (R(-27.5,0,-29.1,2.4),R(-25.3,3.35,-27,3.5)): N.drect(r,RED,2); N.cross(r)
N.text((ax(-28.3),ay(1.2)),'屋台\n（外す）',12,RED,'mm',bg='white')
# 足す ④
d.rectangle(R(-25.3,0,-29.4,3.0),fill=GFILL,outline=GREEN,width=3)
d.rectangle(R(-25.2,2.85,-29.5,3.0),fill=GREEN)
for x in (-26.0,-26.7,-27.35,-28.0,-28.7): d.line((ax(x),ay(0.1),ax(x),ay(2.8)),fill=(120,190,150),width=1)
d.line((ax(-27.35),ay(0.1),ax(-27.35),ay(2.85)),fill=GREEN,width=2)
N.text((ax(-27.35),ay(1.7)),'④ 板葺きの差し掛け（閉めた物置 2 軒）\n屋根 3.0 m・出 1.5 m・長さ 4.1 m\n当たりは地面まで（追手も登れる）',13,GREEN,'mm',bg=GFILL)
N.arrow((ax(-24.9),ay(0.05)),(ax(-24.9),ay(2.95)),GREEN,2); N.text((ax(-24.7),ay(1.5)),'地面から\n+3.0',12,GREEN,'rm',bg='white')
N.arrow((ax(-25.6),ay(3.1)),(ax(-25.0),ay(4.15)),GREEN,2); N.text((ax(-24.7),ay(3.6)),'+1.4',12,GREEN,'la',bg=WALL)
N.arrow((ax(-29.2),ay(3.1)),(ax(-29.8),ay(3.95)),GREEN,2); N.text((ax(-29.0),ay(3.55)),'+1.2',12,GREEN,'ra',bg=WALL)
N.arrow((ax(-23.6),ay(4.5)),(ax(-24.6),ay(6.35)),GREEN,2); N.text((ax(-23.75),ay(5.6)),'+2.0 で屋根へ',12,GREEN,'rm')
for x in range(-34,-21,2): N.text((ax(x),ay(0)+6),str(x),12,GRAY,'ma')
N.text((ax(-34.6)+4,ay(0)+6),'x (m)',12,GRAY)
# 右：#12 の南の面（南から見る。左＝西）
X1=720
bx_=lambda x: X1+(x+32.3)*S
R2=lambda x0,y0,x1,y1:(bx_(x0),ay(y1),bx_(x1),ay(y0))
N.text((X1,70),'(b) 向かいの家 #12 の南の面　北の通りから見る（右＝東・交差点側）',16)
d.line((bx_(-32.3),ay(0),bx_(-20.4),ay(0)),fill=INK,width=2)
d.rectangle(R2(-31.5,0,-22,4.2),fill=WALL,outline=INK,width=2); N.text((bx_(-29.5),ay(3.2)),'家 #12（屋根 4.2 m）',13,GRAY,'mm')
N.drect(R2(-25,4.2,-22,6.4),GRAY,1); N.text((bx_(-23.5),ay(5.3)),'奥の2階\n（6.4 m）',12,GRAY,'mm')
d.rectangle(R2(-30.3,4.0,-29.7,4.2),fill=BFILL,outline=BROWN,width=2); N.text((bx_(-30),ay(4.55)),'梁 4.2',12,BROWN,'md')
d.rectangle(R2(-27.3,4.0,-26.7,4.3),fill=(205,225,248),outline=BLUE); N.text((bx_(-27),ay(4.7)),'板の坂の下端',12,BLUE,'md')
d.rectangle(R2(-27.62,0,-26.38,4.0),fill=(240,246,253)); N.drect(R2(-27.62,0,-26.38,4.0),BLUE,1); N.text((bx_(-27),ay(2.0)),'置けない\n（頭上が\n4.0 m）',12,BLUE,'mm')
for r in (R2(-29.3,0,-27.95,2.4),R2(-25.9,3.25,-23.2,3.4)): N.drect(r,RED,2); N.cross(r)
N.text((bx_(-28.6),ay(2.7)),'屋台（外す）',12,RED,'mm',bg=WALL)
d.rectangle(R2(-26.2,0,-23.0,3.0),fill=GFILL,outline=GREEN,width=3); d.rectangle(R2(-26.3,2.85,-22.9,3.0),fill=GREEN)
for x in (-25.6,-25.0,-24.2,-23.6): d.line((bx_(x),ay(0.1),bx_(x),ay(2.8)),fill=(120,190,150),width=1)
N.text((bx_(-24.6),ay(1.6)),'⑤ 差し掛け（物置 1 軒）\n屋根 3.0 m・出 1.3 m\n長さ 3.2 m',13,GREEN,'mm',bg=GFILL)
d.rectangle(R2(-22.8,0,-21.6,1.2),fill=BFILL,outline=BROWN,width=2); N.text((bx_(-22.2),ay(0.6)),'荷車\n1.2',12,BROWN,'mm')
N.arrow((bx_(-22.4),ay(1.3)),(bx_(-22.95),ay(2.95)),GREEN,2); N.text((bx_(-22.2),ay(2.2)),'+1.8',12,GREEN,'la',bg='white')
N.arrow((bx_(-24.6),ay(3.1)),(bx_(-24.6),ay(4.15)),GREEN,2); N.text((bx_(-24.4),ay(3.6)),'+1.2 で屋根へ',12,GREEN,'la',bg=WALL)
for x in range(-32,-20,2): N.text((bx_(x),ay(0)+6),str(x),12,GRAY,'ma')
yb=ay(0)+46
for t in ('道順：荷車（1.2 m）→ ⑤（3.0 m）→ 路地を 2.7 m 跳ぶ → ④（3.0 m）→ 物干し台（4.4 m）→ 家 #25 の屋根（6.4 m）。⑤の東半分からまっすぐ跳ぶと、物干し台の縁をつかむ。',
          '④から西へは、通りをまたぐ梁（4.2 m）と家 #24 の屋根（5.5 m、+2.5 m よじ登り）へ上がれる。',
          '動画との違い：動画の差し掛けは 8 m 以上続く。ここは塔・板の坂・梁に挟まれて ④ 4.1 m・⑤ 3.2 m が上限。地面は、④と⑤が向き合う 0.9 m の区間だけ幅 2.7 m に狭まる。',
          '前の試作4回めの屋台 2・庇 2 は、高さも形もばらばらだったので外し、この 2 つにまとめる。東の面（屋台・庇 2・物干し台）は、東の通りの「向かいの店」として残す。'):
    N.text((40,yb),t,14); yb+=25
N.im.save('docs/street-blueprint-3-north-2026-12-06.png')
print('ok')
