# точнее развёртка левой кисти: отражённая вершина → ближайшая точка на правой той же части развёртки
import numpy as np,pickle
from scipy.spatial import cKDTree
p=pickle.load(open('b/pre.pkl','rb')); R,Fw,Pp,vl,vr,mp=[p[k] for k in ('R','Fw','Pp','vl','vr','mp')]; D=np.load('b/c1024.npz'); au=D['au'].copy(); MM=1.35e-3
V=np.zeros((mp.max()+1,3)); V[mp[vr]]=Pp[vr]; X=Pp[vl]*[-1,1,1]; T=V[Fw]; cen=T.mean(1); tr=cKDTree(cen); _,J=tr.query(X,k=40); uc=au[R].mean(1)
def closest(P,A,B,C):
    ab,ac,ap=B-A,C-A,P-A; d1=(ab*ap).sum(-1);d2=(ac*ap).sum(-1);bp=P-B;d3=(ab*bp).sum(-1);d4=(ac*bp).sum(-1);cp=P-C;d5=(ab*cp).sum(-1);d6=(ac*cp).sum(-1); va,vb,vc=d3*d6-d5*d4,d5*d2-d1*d6,d1*d4-d3*d2; den=va+vb+vc+1e-30; w=np.stack([va,vb,vc],-1)/den[...,None]
    inside=(w>=0).all(-1); out=w.copy()
    def seg(t,i,j): z=np.zeros(t.shape+(3,)); t=np.clip(t,0,1); z[...,i]=1-t; z[...,j]=t; return z
    cand=[seg(d1/(d1-d3+1e-30),0,1),seg(d2/(d2-d6+1e-30),0,2),seg((d4-d3)/((d4-d3)+(d5-d6)+1e-30),1,2)]; best=np.full(w.shape[:-1],1e9)
    for c in cand: q=c[...,0:1]*A+c[...,1:2]*B+c[...,2:3]*C; d=((P-q)**2).sum(-1); u=(~inside)&(d<best); out[u]=c[u]; best=np.where(u,d,best)
    return out
P=X[:,None,:]; w=closest(P,T[J][:,:,0],T[J][:,:,1],T[J][:,:,2]); q=(w[...,None]*T[J]).sum(2); d=np.linalg.norm(P-q,axis=-1); uvq=(w[...,None]*au[R[J]]).sum(2); du=np.linalg.norm(uvq-au[vl][:,None],axis=-1); cost=d/MM+np.where(du>.03,50,0)+du*2; j=cost.argmin(1); i=np.arange(len(vl)); ok=cost[i,j]<5
new=au[vl].copy(); new[ok]=uvq[i,j][ok]; sh=np.linalg.norm(new-au[vl],axis=1)*1024*.32; print('точно',ok.mean().round(3),'до поверхности мм',np.percentile(d[i,j],[50,95,99]).round(5)/MM,'сдвиг развёртки мм',np.percentile(sh,[50,90,95,99]).round(2)); au[vl]=new; np.save('b/au.npy',au)
