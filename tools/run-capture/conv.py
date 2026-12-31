import numpy as np,json,sys
from bvh import load
src='cmu/data/078/78_12.bvh'; b=load(src); N={n:i for i,n in enumerate(b['names'])}; P=b['P'];R=b['R'];ft=b['ft']
leg=np.linalg.norm(b['off'][N['LeftLeg']])+np.linalg.norm(b['off'][N['LeftFoot']])
ARM=.74
U=1.055/leg   # 今の体（モデルの単位）へ：股関節から足首の長さを合わせる
RT=R[0]; PT=P[0]; R=R[1:];P=P[1:]
def q_of(M):
    # M(...,3,3) -> quat xyzw
    from numpy.linalg import eigh
    M=np.asarray(M); m=M.reshape(-1,3,3); K=np.zeros((len(m),4,4)); a=m
    K[:,0,0]=a[:,0,0]-a[:,1,1]-a[:,2,2];K[:,0,1]=a[:,0,1]+a[:,1,0];K[:,0,2]=a[:,0,2]+a[:,2,0];K[:,0,3]=a[:,2,1]-a[:,1,2]
    K[:,1,1]=a[:,1,1]-a[:,0,0]-a[:,2,2];K[:,1,2]=a[:,1,2]+a[:,2,1];K[:,1,3]=a[:,0,2]-a[:,2,0]
    K[:,2,2]=a[:,2,2]-a[:,0,0]-a[:,1,1];K[:,2,3]=a[:,1,0]-a[:,0,1];K[:,3,3]=a[:,0,0]+a[:,1,1]+a[:,2,2]
    K=(K+np.triu(K,1).transpose(0,2,1))/3; w,v=eigh(K); return v[:,:,-1].reshape(M.shape[:-2]+(4,))
def m_of(q):
    x,y,z,w=np.moveaxis(q,-1,0); return np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1).reshape(q.shape[:-1]+(3,3))
def align(u,v):
    u=u/np.linalg.norm(u);v=v/np.linalg.norm(v);c=np.cross(u,v);d=u@v;K=np.array([[0,-c[2],c[1]],[c[2],0,-c[0]],[-c[1],c[0],0]]);return np.eye(3)+K+K@K/(1+d)
h=P[:,N['Hips']]*U; d=h[-1]-h[0]; yaw=np.arctan2(d[0],d[2]); H=np.array([[np.cos(-yaw),0,np.sin(-yaw)],[0,1,0],[-np.sin(-yaw),0,np.cos(-yaw)]])
rest={1:dict(sh=[.265,1.90,-.075],el=[.352,1.55,-.11],ha=[.452,1.22,-.075],hi=[.105,1.20,-.01],kn=[.122,.63,.17],an=[.155,.17,.13]),-1:dict(sh=[-.315,1.90,-.075],el=[-.402,1.55,-.11],ha=[-.502,1.22,-.075],hi=[-.155,1.20,-.03],kn=[-.203,.63,-.13],an=[-.225,.17,-.25])}   # 今の体の関節（両腕を下ろした形。左足が前・右足が後ろに開いて立っている）
rest={k:{n:np.array(v) for n,v in d.items()} for k,d in rest.items()}
bones=[('pelvis','Hips',None,None),('spine','Spine',None,None),('chest','Spine1',None,None),('head','Head',None,None)]
for s,n in((1,'Left'),(-1,'Right')):
    r=rest[s]; bones+=[(f'thigh{s}',n+'UpLeg',r['kn']-r['hi'],n+'Leg'),(f'shin{s}',n+'Leg',r['an']-r['kn'],n+'Foot'),(f'foot{s}',n+'Foot',None,None),(f'upper{s}',n+'Arm',r['el']-r['sh'],n+'ForeArm'),(f'fore{s}',n+'ForeArm',r['ha']-r['el'],n+'Hand')]
Q={}
for k,j,u,ch in bones:
    A=np.eye(3) if u is None else align(u,PT[N[ch]]-PT[N[j]])
    Q[k]=q_of(H@R[:,N[j]]@RT[N[j]].T@A)
def mul(a,b): return q_of(m_of(a)@m_of(b))
def inv(a): return a*np.array([-1,-1,-1,1])
# 腕の振りは、平均の形のまわりで少し小さくする（銃を持ち、背のうを背負った体なので。元は肩の高さまで後ろへ上がる）
for s in(1,-1):
    for k in(f'upper{s}',f'fore{s}'):
        r=mul(inv(Q['chest']),Q[k]); r=np.where((r@r[0]<0)[:,None],-r,r); me=r.mean(0); me/=np.linalg.norm(me); f=ARM; o=np.arccos(np.clip(r@me,-1,1)); si=np.maximum(np.sin(o),1e-9); r=(np.sin((1-f)*o)/si)[:,None]*me+(np.sin(f*o)/si)[:,None]*r; Q[k]=mul(Q['chest'],r)
hip=(H@h.T).T; v=(hip[-1]-hip[0])/(len(hip)-1)
# 周期：全関節の角度の差が最小の長さ
def dist(T):
    n=len(hip)-T; e=0
    for k in Q: e=e+np.arccos(np.clip(abs((Q[k][T:]*Q[k][:n]).sum(-1)),0,1))
    return e/len(Q)
c=[(dist(T).mean(),T) for T in range(70,90)]; T=min(c)[1]; W=len(hip)-T
print('T',T,'重なり',W,'平均の角度差',np.degrees(2*min(c)[0]))
vz=(hip[T:]-hip[:-T])[:,2].mean(); stride=vz; print('速さ',vz/(T*ft)*.77,'m/s 歩幅(1周)',stride*.77)
def slerp(a,b,t):
    b=np.where(((a*b).sum(-1)<0)[...,None],-b,b); o=np.arccos(np.clip((a*b).sum(-1),-1,1)); s=np.sin(o)
    return np.where((s<1e-5)[...,None],a,(np.sin((1-t)*o)/np.maximum(s,1e-9))[...,None]*a+(np.sin(t*o)/np.maximum(s,1e-9))[...,None]*b)
t=np.arange(T); w=np.clip((t+1)/(W+1),0,1); w=w*w*(3-2*w)
L={}
for k in Q:
    q=Q[k][:T].copy(); m=min(W,T); a=Q[k][T:T+m]; q[:m]=slerp(a,Q[k][:m],w[:m]); L[k]=q
pos=hip.copy(); pos[:,2]-=np.arange(len(hip))*vz/T; pos[:,0]-=np.linspace(0,1,len(hip))*(pos[-1,0]-pos[0,0]); hp=pos[:T].copy(); m=W; hp[:m]=pos[T:T+m]*(1-w[:m,None])+pos[:m]*w[:m,None]; hp-=hp.mean(0)*np.array([1,0,1])
# 仮の体で足首の位置
def fk(L,hp,i):
    M={k:m_of(L[k][i]) for k in L}; o={}; pr=np.array([-.025,1.20,-.02]); 
    for s in(1,-1):
        r=rest[s]; hi=hp[i]+M['pelvis']@(r['hi']-pr); kn=hi+M[f'thigh{s}']@(r['kn']-r['hi']); an=kn+M[f'shin{s}']@(r['an']-r['kn']); toe=an+M[f'foot{s}']@np.array([0,-.165,.24]); heel=an+M[f'foot{s}']@np.array([0,-.165,-.10]); o[s]=(kn,an,toe,heel)
    return o
F=[fk(L,hp,i) for i in range(T)]
low=np.array([min(f[s][j][1] for s in(1,-1) for j in(2,3)) for f in F]); hp[:,1]-=np.percentile(low,8); F=[fk(L,hp,i) for i in range(T)]
# 位相0＝右足（-1）の着地
fy=np.array([min(f[-1][2][1],f[-1][3][1]) for f in F]); con=fy<.05; st=[i for i in range(T) if con[i] and not con[i-1]]; print('右足の接地',con.sum()/T,'始まり',st); s0=st[0]
fl=np.array([min(f[1][2][1],f[1][3][1]) for f in F])<.05; print('左足の接地',fl.sum()/T,[((i-s0)%T)/T for i in range(T) if fl[i] and not fl[i-1]])
z=np.array([f[-1][2][2] for f in F]); zz=np.roll(z,-s0)[:con.sum()]; print('接地中の足の速さ/体の速さ',(zz[0]-zz[-1])/(len(zz)-1)/(vz/T))
S=24; keys=list(L); out=[]
ph=(s0+np.arange(S)*T/S)%T
for x in ph:
    i=int(x);f=x-i;j=(i+1)%T; row=list(hp[i]*(1-f)+hp[j]*f)
    for k in keys: q=slerp(L[k][i][None],L[k][j][None],f)[0]; q=q*np.sign(q[3] if abs(q[3])>1e-6 else 1); row+=list(q)
    out.append(row)
O=np.array(out); np.save('run.npy',O); json.dump(dict(keys=keys,stride=float(stride),data=[[int(round(v*1000)) for v in r] for r in O]),open('run.json','w'),separators=(',',':')); print(keys,O.shape,len(open('run.json').read()))
def sole(k):
    v=[]
    for i in range(T-1):
        f=F[i][k]; g=F[i+1][k]
        for j in(2,3):
            if f[j][1]<.035 and g[j][1]<.035: v.append(f[j][2]-g[j][2])
    return np.array(v)
v=np.concatenate([sole(1),sole(-1)]); print('足が滑らない1周の長さ m',np.median(v)*T*.77,np.percentile(v,[20,80])*T*.77)
