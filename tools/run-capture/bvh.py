import numpy as np,re
def load(path):
    t=open(path,errors='ignore').read().split('MOTION'); names=[];par=[];off=[];ch=[];st=[];
    for l in t[0].splitlines():
        w=l.split()
        if not w: continue
        if w[0] in('ROOT','JOINT'): names.append(w[1]);par.append(st[-1] if st else -1);off.append(None);ch.append([]);cur=len(names)-1
        elif w[0]=='End': names.append(names[cur]+'_end');par.append(st[-1]);off.append(None);ch.append([]);cur=len(names)-1
        elif w[0]=='{': st.append(cur)
        elif w[0]=='}': st.pop()
        elif w[0]=='OFFSET': off[cur]=list(map(float,w[1:4]))
        elif w[0]=='CHANNELS': ch[cur]=w[2:]
    m=t[1].split('\n'); ft=float(re.search(r'Frame Time:\s*([\d.eE-]+)',t[1]).group(1)); rows=[l.split() for l in m if len(l.split())>20]; D=np.array(rows,float)
    n=len(names);F=len(D);R=np.zeros((F,n,3,3));P=np.zeros((F,n,3)); k=0
    def rot(a,ang):
        c,s=np.cos(ang),np.sin(ang);z=np.zeros_like(c);o=np.ones_like(c)
        return np.stack({'X':[o,z,z,z,c,-s,z,s,c],'Y':[c,z,s,z,o,z,-s,z,c],'Z':[c,-s,z,s,c,z,z,z,o]}[a],-1).reshape(-1,3,3)
    for i in range(n):
        L=np.tile(np.eye(3),(F,1,1)); T=np.tile(np.array(off[i]),(F,1))
        for c in ch[i]:
            v=D[:,k];k+=1
            if c.endswith('position'): T[:,'XYZ'.index(c[0])]=v if par[i]<0 else v
            else: L=L@rot(c[0],np.radians(v))
        if par[i]<0: R[:,i]=L;P[:,i]=T
        else: R[:,i]=R[:,par[i]]@L; P[:,i]=P[:,par[i]]+np.einsum('fij,fj->fi',R[:,par[i]],T)
    return dict(names=names,par=par,off=np.array(off),P=P,R=R,ft=ft)
