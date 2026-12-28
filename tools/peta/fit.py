import json,math,heapq,collections,sys,numpy as np,scipy.sparse as sp,scipy.sparse.linalg as sl
from nodes import R,XY,NODES
G=collections.defaultdict(list); F={'trunk':1,'primary':1,'secondary':1,'tertiary':1.05,'unclassified':1.5,'residential':2.2,'living_street':3.5,'pedestrian':2,'service':5}
for r in R:
    if r['sub']!='road' or r['cls'] not in F: continue
    q=[XY(p) for p in r['pts']]; k=[(round(a,1),round(b,1)) for a,b in q]
    for a,b in zip(k,k[1:]): w=math.dist(a,b)*F[r['cls']]; G[a].append((b,w)); G[b].append((a,w))
V=np.array(list(G)); K=list(G)
big={k for k in G if any(w<=math.dist(k,b)*1.06 for b,w in G[k])}; BK=[i for i,k in enumerate(K) if k in big]; BV=V[BK]
def snap(p): i=((BV-p)**2).sum(1).argmin(); return tuple(BV[i])
SN={}; 
for k,p in NODES.items(): q=snap(p); SN[k]=q if math.dist(p,q)<90 else p
def route(a,b):
    a,b=snap(a),snap(b); D={a:0};P={};Q=[(0,a)]
    while Q:
        d,n=heapq.heappop(Q)
        if n==b: break
        if d>D[n]: continue
        for o,w in G[n]:
            if d+w<D.get(o,1e18): D[o]=d+w;P[o]=n;heapq.heappush(Q,(d+w,o))
    if b not in D: return None
    L=[b]
    while L[-1]!=a: L.append(P[L[-1]])
    return np.array(L[::-1],float)
plan=json.load(open('plan.json')); T=[]
for k,p in SN.items(): T.append((k[0],k[1],p[0],p[1],6.))
bad=[]
for x0,z0,x1,z1,n in plan['edges']:
    a,b=(x0,z0),(x1,z1)
    if a not in SN or b not in SN: continue
    L=route(SN[a],SN[b]); d=math.dist(SN[a],SN[b])
    if L is None or len(L)<2: continue
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(L,axis=0).T))]
    if s[-1]>d*1.45: bad.append((n,round(s[-1]/d,2))); continue
    m=max(2,int(math.dist(a,b)//45))
    for i in range(1,m): t=i/m; x=np.interp(t*s[-1],s,L[:,0]); y=np.interp(t*s[-1],s,L[:,1]); T.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,x,y,1.))
T=np.array(T); print('titik',len(T),'dilewati',bad)
C=40.; X0,Z0,NX,NZ=-920.,-1320.,47,67  # control points of a quadratic B-spline
def basis(t): return np.stack([.5*(1-t)**2,.5+t*(1-t),.5*t*t],-1)
def row(x,z):
    u,v=(x-X0)/C-.5,(z-Z0)/C-.5; i,j=int(math.floor(u)),int(math.floor(v)); a,b=basis(np.array(u-i)),basis(np.array(v-j)); return [((j+q)*NX+i+p,a[p]*b[q]) for q in range(3) for p in range(3)]
def build(lam,lam1):
    I=[];J=[];W=[];B=[]; n=0
    for x,z,X,Z,w in T:
        for c,k in row(x,z): I.append(n);J.append(c);W.append(k*w)
        B.append((X*w,Z*w)); n+=1
    l=math.sqrt(lam)
    for j in range(NZ):
        for i in range(NX):
            for d in ((1,0),(0,1)):
                if 0<i*d[0]+j*d[1]*1 and (i-d[0]>=0 and i+d[0]<NX and j-d[1]>=0 and j+d[1]<NZ):
                    for c,k in ((j*NX+i,-2),((j+d[1])*NX+i+d[0],1),((j-d[1])*NX+i-d[0],1)): I.append(n);J.append(c);W.append(k*l)
                    B.append((0,0)); n+=1
            if i+1<NX and j+1<NZ:
                for c,k in ((j*NX+i,1),(j*NX+i+1,-1),((j+1)*NX+i,-1),((j+1)*NX+i+1,1)): I.append(n);J.append(c);W.append(k*l*1.4)
                B.append((0,0)); n+=1
    A=sp.csr_matrix((W,(I,J)),(n,NX*NZ)); B=np.array(B,float); lu=sl.splu((A.T@A+sp.eye(NX*NZ)*1e-9).tocsc()); return np.stack([lu.solve(A.T@B[:,k]) for k in (0,1)],1).reshape(NZ,NX,2)
def ev(Cf,x,z,der=0):
    x=np.atleast_1d(np.asarray(x,float)); z=np.atleast_1d(np.asarray(z,float)); u,v=(x-X0)/C-.5,(z-Z0)/C-.5; i,j=np.floor(u).astype(int),np.floor(v).astype(int); t,s=u-i,v-j
    a=basis(t) if der!=1 else np.stack([t-1,1-2*t,t],-1)/C; b=basis(s) if der!=2 else np.stack([s-1,1-2*s,s],-1)/C; o=np.zeros((len(x),2))
    for q in range(3):
        for p in range(3): o+=Cf[j+q,i+p]*(a[:,p]*b[:,q])[:,None]
    return o
def report(Cf):
    P=[]
    for v,c,a,b,w,al,n in plan['roads']:
        if al: continue
        for t in np.arange(a+10,b-9,15): P.append((c,t) if v else (t,c))
    P=np.array(P); J=np.stack([ev(Cf,P[:,0],P[:,1],1),ev(Cf,P[:,0],P[:,1],2)],-1); det=np.linalg.det(J); out={}
    for r in (40,90,160):
        w=[]
        for k in range(0,len(P),3):
            d=np.hypot(*(P-P[k]).T); m=np.where(abs(d-r)<9)[0]
            if len(m): sv=np.linalg.svd(np.linalg.inv(J[k])@J[m],compute_uv=False); w+=[sv.max(),1/sv.min()]
        out[r]=np.percentile(w,[50,95,99.5]).round(2).tolist()
    e=ev(Cf,T[:,0],T[:,1])-T[:,2:4]; return dict(detmin=round(det.min(),2),detmax=round(det.max(),2),regang=out,meleset=np.percentile(np.hypot(*e.T),[50,90,100]).round().tolist())
if __name__=='__main__':
    for lam in (.3,3,20,100): print(lam,report(build(lam,0)))
