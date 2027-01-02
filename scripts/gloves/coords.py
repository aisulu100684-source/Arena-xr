# coords.py RES — развёртка перчатки: для каждого текселя положение на кисти, пальце, вокруг ладони → b/c<RES>.npz
import numpy as np,sys,time
from scipy.ndimage import gaussian_filter,gaussian_filter1d
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix,csr_matrix
from scipy.sparse.csgraph import connected_components
G='../gbake/'; RES=int(sys.argv[1]); t0=time.time(); MM=1.35e-3
H=np.load(G+'hand.npz'); ar=np.load(G+'arms.npz'); fl_=np.load(G+'flat.npz'); V,g,g2=H['V'],H['g'],H['g2']; nV=len(V)
I,role=ar['I'],ar['role']; pos=ar['position']; uv=ar['uv']
nz=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12); ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
T=I[(role[I]==2).all(1)]; sd=np.sign(pos[T][:,:,0].mean(1)); R=T[sd<0]; L=T[sd>0]; vr,vl=np.unique(R),np.unique(L); Pp=pos+ar['aFlat']
q=np.round(Pp*1e5).astype(np.int64); key,inv=np.unique(q[vr],axis=0,return_inverse=True); inv=inv.ravel(); mp=np.full(len(pos),-1); mp[vr]=inv; Fw=mp[R]; ok=(Fw[:,0]!=Fw[:,1])&(Fw[:,1]!=Fw[:,2])&(Fw[:,0]!=Fw[:,2]); R=R[ok]; Fw=Fw[ok]; nF=len(R)
# --- плотная сетка (flat.npz) и сглаженный тыл, как у стандартных
W0,FQ,gd,gd2,nr=fl_['W0'],fl_['Q'],fl_['g'],fl_['g2'],fl_['nr']; n=len(W0); assert nF*16==len(FQ)
E=np.unique(np.sort(np.r_[FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,0]]],1),axis=0); A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)).tocsr(); A=A+A.T; A=csr_matrix(A.multiply(1/np.maximum(np.asarray(A.sum(1)).ravel(),1)[:,None]))
def sm(x,it):
    for _ in range(it): x=.5*x+.5*(A@x)
    return x
def vn(P,F): f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros_like(P); [np.add.at(N,F[:,i],f) for i in range(3)]; return nz(N)
Jm=np.linalg.lstsq(np.c_[gd,np.ones(n)],W0,rcond=None)[0]; ax,ay,az=nz(Jm[0]),nz(Jm[1]),nz(Jm[2]); LA=np.linalg.norm(Jm[:3],axis=1)/MM; print('L мм',LA.round(1))
sd0=(sm(nr,20)*az).sum(1); mk=ss(-sd0,.0,.45)*ss(gd[:,1],-.1,.1)*(1-ss(gd[:,1],.82,1.0))*(1-ss(gd2[:,0],.3,.7)); mk=sm(mk,20); S_=sm(W0,170); S_=S_+nr*.0006; W=W0+(S_-W0)*mk[:,None]
sg=1 if (vn(W,FQ)*nr).sum()>0 else -1; Nh=sg*vn(W,FQ); Ns=sm(Nh,14); side=(Ns*az).sum(1)
# --- пальцы: веса костей
sw,si=ar['skinWeight'],ar['skinIndex']; 
SW=np.zeros((nV,64)); 
for c in range(4): np.add.at(SW,(inv,si[vr][:,c].astype(int)),sw[vr][:,c]); 
SW/=np.maximum(SW.sum(1,keepdims=True),1e-9); used=np.where(SW.sum(0)>1)[0]
info=[(j,(SW[:,j,None]*g).sum(0)/SW[:,j].sum(),SW[:,j].sum()) for j in used]
for j,c,w in info: print(j,c.round(2),round(w,1))
np.savez('b/pre.npz',SW=SW,used=used)
ks='W0 FQ gd gd2 nr W Nh side ax ay az LA Jm R L vr vl inv mp Fw Pp'.split(); import pickle; pickle.dump({k:globals()[k] for k in ks},open('b/pre.pkl','wb')); print(time.time()-t0)
e=np.linalg.norm(V[Fw[:,0]]-V[Fw[:,1]],axis=1)/MM; print('ребро мм',np.percentile(e,[10,50,90]).round(2)); print('периметр',[ (y,np.ptp(gd[(abs(gd[:,1]-y)<.02)&(gd2[:,0]<.2)],axis=0)*LA) for y in (-.4,-.1,.3,.8)])
