# ткань перчатки: PBD по сетке, подразделённой 4→1 дважды; cloth.py out.npz iters k=v…
import numpy as np,sys,time
from scipy.sparse import coo_matrix,csr_matrix
d=np.load('hand.npz'); V,F,g,g2=d['V'],d['F'],d['g'],d['g2']; out,N=sys.argv[1],int(sys.argv[2]); K=dict(x.split('=') for x in sys.argv[3:]); k=lambda n,v:float(K.get(n,v)); rng=np.random.default_rng(int(k('seed',5)))
def sub(F,n,*A):
    e=np.sort(np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1); ue,inv=np.unique(e,axis=0,return_inverse=True); inv=inv.ravel().reshape(3,-1)+n
    a,b,c=F.T; ab,bc,ca=inv; return np.r_[np.c_[a,ab,ca],np.c_[ab,b,bc],np.c_[ca,bc,c],np.c_[ab,bc,ca]],[np.r_[x,(x[ue[:,0]]+x[ue[:,1]])/2] for x in A]
def edges(F): e=np.sort(np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1); return np.unique(e,axis=0)
def lap(E,n): A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)).tocsr(); A=A+A.T; dg=np.asarray(A.sum(1)).ravel(); return csr_matrix(A.multiply(1/np.maximum(dg,1)[:,None]))
def normals(P,F): f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); n=np.zeros_like(P); [np.add.at(n,F[:,i],f) for i in range(3)]; return n/np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
P=V; 
for l in range(int(k('lev',2))):
    F,(P,g,g2)=sub(F,len(P),P,g,g2); E=edges(F); A=lap(E,len(P)); keep=np.zeros(len(P),bool)
    deg=np.bincount(np.r_[F[:,0],F[:,1],F[:,2]],minlength=len(P)); eb,c=np.unique(np.sort(np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1),axis=0,return_counts=True); keep[np.unique(eb[c==1])]=True
    for lam in (.5,-.52)*3: Q=P+lam*(A@P-P); P=np.where(keep[:,None],P,Q)
n=len(P); nr=normals(P,F)
if (nr*(P-P.mean(0))).sum()<0: nr=-nr
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); mix=lambda a,b,t:a+(b-a)*t
x,b,z=g.T; th=ss(g2[:,0],.25,.6)
band=ss(b,-.115,-.085)*(1-ss(b,-.045,-.015)); puff=ss(b,-.05,0)*(1-ss(b,.1,.36)); cuff=1-ss(b,-.13,-.09); fing=ss(b,.95,1.1)*(1-th)
ex=np.full(n,k('base',.03)); ex=mix(ex,k('puff',.12),puff); ex=mix(ex,k('cuff',.08),cuff); ex=mix(ex,k('fing',.05),fing); ex=mix(ex,k('thumb',.06),th*ss(b,.2,.4)); tip=ss(b,1.6,1.78)*(1-th)+th*ss(x,.6,.68); ex=mix(ex,0,tip); ex=mix(ex,-k('band',.1),band); ex*=1-ss(-b,.4,.46)
ins=.0006+k('insb',.0045)*band; cap=.0009+mix(mix(mix(k('cap',.0035),k('capp',.0085),puff),k('capc',.008),cuff),k('capf',.003),np.maximum(fing,th)); cap=mix(cap,.0012,np.maximum(tip,ss(-b,.4,.46)))
# рёбра, вторые соседи (изгиб)
E=edges(F); L0=np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1); ee=(ex[E[:,0]]+ex[E[:,1]])/2
A=lap(E,n); cnt=np.bincount(E.ravel(),minlength=n).astype(float); M0=csr_matrix((np.r_[np.ones(len(E)),-np.ones(len(E))],(np.r_[E[:,0],E[:,1]],np.r_[np.arange(len(E))]*1 if 0 else np.r_[np.arange(len(E)),np.arange(len(E))])),shape=(n,len(E)))
X=P+nr*.0008; 
# затравка: плавный объёмный шум вдоль нормали
s=rng.normal(size=n)
for _ in range(int(k('ns',14))): s=A@s
s/=s.std(); X=X+nr*(s*k('na',.0005))[:,None]
fix=ss(-b,.44,.49); t0=time.time(); st=k('stiff',1.); be=k('bend',.25); vel=np.zeros_like(X); mu=k('mom',.9)
for it in range(N):
    r=ss(it/N,0,.45); Lr=L0*(1+ee*r); X0=X.copy(); X=X+vel
    D=X[E[:,0]]-X[E[:,1]]; l=np.linalg.norm(D,axis=1); cst=(l-Lr)/l*.5; C=D*cst[:,None]; X=X-(M0@C)*(st*1.6/cnt)[:,None]
    # изгиб: бигармоническое сглаживание смещения
    U=X-P; B=A@U-U; X=X-be*(A@B-B)
    U=X-P; h=(U*nr).sum(1); hc=np.clip(h,-ins,None); hc=np.where(hc>cap,cap+(hc-cap)*.8,hc); X=X+nr*(hc-h)[:,None]
    T=U-nr*h[:,None]; X=X-T*k('tan',.004); X=mix(X,P,fix[:,None]); vel=(X-X0)*mu
    if it%200==199: h=((X-P)*nr).sum(1); print(it+1,round(time.time()-t0,1),'h mm',(np.percentile(h,[2,25,50,75,98])*1000).round(2),'step',(np.abs(X-X0).max()*1e3).round(3),flush=True)
if N==0: X=P   # без складок
np.savez(out,W=X,W0=P,Q=F,g=g,g2=g2,nr=nr,band=band,puff=puff)
