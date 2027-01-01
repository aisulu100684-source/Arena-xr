# правая кисть (x<0), сглаженная, сваренная: вершины, грани, координаты кисти
import numpy as np
from scipy.spatial import cKDTree
d=np.load('arms.npz'); I,role=d['I'],d['role']; P=d['position']+d['aFlat']; G=d['aGlove']; G2=d['aGlove2']; uv=d['uv']
T=I[(role[I]==2).all(1)]; side=np.sign(d['position'][T][:,:,0].mean(1)); R=T[side<0]; L=T[side>0]
vr=np.unique(R); vl=np.unique(L)
# левая: какому месту правой развёртки соответствует (отражение + поворот uv)
dd,j=cKDTree(P[vr]).query(P[vl]*[-1,1,1]); print('mirror mm',np.percentile(dd*1000,[50,95,100]))
A=np.c_[uv[vl],np.ones(len(vl))]
ok=np.ones(len(vl),bool)
for _ in range(6):
    M=np.linalg.lstsq(A[ok],uv[vr][j][ok],rcond=None)[0]; e=np.linalg.norm(A@M-uv[vr][j],axis=1); ok=e<max(.003,np.median(e)*3)
print('affine L->R',M.round(4),'ok',ok.mean(),np.percentile(e,[50,90,99]))
q=np.round(P*1e5).astype(np.int64); key,inv=np.unique(q[vr],axis=0,return_inverse=True); inv=inv.ravel(); mp=np.full(len(P),-1); mp[vr]=inv
V=np.zeros((len(key),3)); V[inv]=P[vr]; F=mp[R]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
g=np.zeros((len(key),3)); g[inv]=G[vr,:3]; g2=np.zeros((len(key),3)); g2[inv]=G2[vr]
e=np.sort(np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1); ue,c=np.unique(e,axis=0,return_counts=True); b=np.unique(ue[c==1]); print('verts',len(V),'faces',len(F),'border verts',len(b),'b of border',np.round(np.sort(g[b][:,1])[[0,len(b)//2,-1]],2),'edge mm',np.linalg.norm(V[ue[:,0]]-V[ue[:,1]],axis=1).mean()*1000)
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
n,l=connected_components(coo_matrix((np.ones(len(ue)),(ue[:,0],ue[:,1])),shape=(len(V),)*2)); print('parts',n,[(int((l==k).sum()),g[l==k][:,1].min().round(2),g[l==k][:,1].max().round(2)) for k in range(n)])
print('size mm',(V.max(0)-V.min(0))*1000,'L mm', 1000*np.linalg.norm(V[np.argmin(abs(g[:,1]-1)+abs(g[:,0]))]-V[np.argmin(abs(g[:,1])+abs(g[:,0]))]))
np.savez('hand.npz',V=V,F=F,g=g,g2=g2,lab=l,border=b,M=M)
