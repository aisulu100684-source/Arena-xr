# coords2.py RES — растеризация развёртки + координаты каждого текселя → b/c<RES>.npz (мм)
import numpy as np,sys,time,pickle
from scipy.ndimage import gaussian_filter,gaussian_filter1d,map_coordinates
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
RES=int(sys.argv[1]); t0=time.time(); MM=1.35e-3; globals().update(pickle.load(open('b/pre.pkl','rb'))); SW=np.load('b/pre.npz')['SW']; ar=np.load('../gbake/arms.npz'); H=np.load('../gbake/hand.npz'); pos,uv=ar['position'],ar['uv']; nF=len(R); n=len(W0)
nz=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12); ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# атлас — тот же, что у стандартных (std.bin): правая и левая делят место
SC=1.0/.612; U0,V0=.373,.308
def atlas(u):
    o=np.empty_like(u); c=u[:,0]<.30; o[:,0]=(u[:,0]-U0)*SC+.004; o[:,1]=(u[:,1]-V0)*SC+.004; o[c,0]=.80+(u[c,1]-.276)*SC; o[c,1]=.03+(u[c,0])*SC; return o
au=np.zeros((len(pos),2)); au[vr]=atlas(uv[vr])
b=open('/home/user/vr-shooter/public/assets/gloves/std.bin','rb').read(); N_,m=np.frombuffer(b,np.uint32,2); ids=np.frombuffer(b,np.uint16,m,8); gu=np.frombuffer(b,np.uint16,m*2,8+m*2+m*12).reshape(-1,2)/65535.; au2=np.zeros((len(pos),2)); au2[ids]=gu; print('атлас сходится',abs(au2[vr]-au[vr].clip(0,1)).max()); au=au2
fid=np.full((RES,RES),-1,np.int32); bc=np.zeros((RES,RES,3),np.float32); px=au[R]*RES-.5
for i in range(nF):
    a,b_,c=px[i]; x0,y0=np.floor(px[i].min(0)).astype(int); x1,y1=np.ceil(px[i].max(0)).astype(int); x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,RES-1),min(y1,RES-1); d=(b_[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b_[1]-a[1])
    if abs(d)<1e-9 or x1<x0 or y1<y0: continue
    X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); w1=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w2=((b_[0]-a[0])*(Y-a[1])-(X-a[0])*(b_[1]-a[1]))/d; w0=1-w1-w2; k=(w0>=-.02)&(w1>=-.02)&(w2>=-.02); fid[Y[k],X[k]]=i; bc[Y[k],X[k]]=np.c_[w0[k],w1[k],w2[k]]
ms=fid>=0; f=fid[ms]; w=np.clip(bc[ms].astype(float),0,1); w/=w.sum(1,keepdims=True); wl=w.copy(); hf=f.copy(); m_=nF
for lv in range(2):
    ch=np.where(w[:,0]>.5,0,np.where(w[:,1]>.5,1,np.where(w[:,2]>.5,2,3))); q=w.copy()
    for j in range(3): z_=ch==j; q[z_]=2*w[z_]; q[z_,j]-=1
    z_=ch==3; q[z_]=np.c_[1-2*w[z_,2],1-2*w[z_,0],1-2*w[z_,1]]; w=np.clip(q,0,1); hf=hf+ch*m_; m_*=4
hi=lambda x:(x[FQ[hf]]*(w[:,:,None] if x.ndim>1 else w)).sum(1)
lo_=W[:mp.max()+1]; pP,pN,pg,pg2,pside=(lo_[Fw[f]]*wl[:,:,None]).sum(1),nz(hi(Nh)),hi(gd),hi(gd2),hi(side)
# --- ось каждого пальца: сечения вдоль направления
F=dict(i=(30,31,32),m=(33,34,35),r=(39,40,41),p=(36,37,38),t=(42,43,44)); VW=W[:len(SW)]; G0=gd[:len(SW)]
def coords(P,Gp,Tw):
    """P — точки, возвращает: k (0 ладонь,1..4 пальцы,5 большой), t (0 костяшка,1,2 суставы,3 кончик), l мм от костяшки, phi, r мм"""
    out=[]
    for name,bs in F.items():
        w1=[SW[:,j] for j in bs]; fw=sum(w1); mem=fw>.5; X=VW[mem]; d=nz(np.array((X*w1[2][mem][:,None]).sum(0)/w1[2].sum()-(X*w1[0][mem][:,None]).sum(0)/w1[0][mem].sum())); d=nz(d)
        o=X.mean(0); u=(X-o)@d; U=np.linspace(u.min(),u.max(),22); cs=[]; rr=[]
        for c_ in U:
            ww=np.exp(-((u-c_)/(3.5*MM))**2)[:,None]; cs.append((X*ww).sum(0)/ww.sum()); 
        cs=np.array(cs); cs=gaussian_filter1d(cs,1.2,axis=0,mode='nearest'); cs=cs+d*(U-((cs-o)@d))[:,None]   # точки оси ровно на своих U
        lo=np.polyfit(U[2:9],cs[2:9],1); ext=np.array([lo[0]*(U[0]-s_)+lo[1] for s_ in (60*MM,40*MM,20*MM,8*MM)]); ue=U[0]-np.array([60,40,20,8])*MM; cs=np.r_[ext,cs]; U=np.r_[ue,U]
        # суставы: где вес переходит
        def cross(a_,b_): 
            ww=np.minimum(a_[mem],b_[mem]); return (u*ww).sum()/max(ww.sum(),1e-9)
        hw=1-fw; near=(fw>.15)&(fw<.85)&(SW[:,bs[0]]>.1); j0=(((VW-o)@d)*near).sum()/near.sum(); j1,j2=cross(w1[0],w1[1]),cross(w1[1],w1[2]); tip=u.max(); J=np.array([j0,j1,j2,tip]); 
        dor=-az if name!='t' else nz(ax*.80-az*.55-ay*.0); dor=nz(dor-d*(dor@d)); lat=np.cross(d,dor); lat=lat*np.sign(lat@ax if name!='t' else -(lat@ay)+1e-9)
        up=(P-o)@d; C=np.stack([np.interp(up,U,cs[:,i]) for i in range(3)],1); q=P-C; x=q@lat; y=q@dor; r=np.hypot(x,y)/MM; ph=np.arctan2(x,y); t=np.interp(up,J,[0,1,2,3]); t=np.where(up<J[0],(up-J[0])/(J[1]-J[0]),t); out.append((t,(up-J[0])/MM,ph,r)); print(name,'длины мм',(np.diff(J)/MM).round(1),'ось',np.round([d@ax,d@ay,d@az],2))
    return out
C=coords(pP,pg,None); wf=np.stack([SW[:,list(b_)].sum(1) for b_ in F.values()],1); wfd=np.zeros((n,5)); 
# веса пальцев на плотной сетке: по ближайшей исходной вершине, сглаженно
dd,jj=cKDTree(VW).query(W,k=4); ww=1/(dd+1e-5)**2; wfd=(wf[jj]*ww[:,:,None]).sum(1)/ww.sum(1)[:,None]; pw=hi(wfd)
b_=pg[:,1]; k=np.zeros(len(pP),np.int8); j=pw[:,:4].argmax(1); fing=(b_>.96)&(pw[:,4]<.5); k[fing]=j[fing]+1; k[pw[:,4]>.5]=5
pick=lambda q:np.choose(np.maximum(k-1,0),[c[q] for c in C]); ft,fl,fph,frr=[pick(q) for q in range(4)]
tt,tl,tph,tr=C[4]
# --- развёртка вокруг ладони: (s, y) мм; s=0 — середина тыла, + к большому пальцу, край ± половина обхвата
hm=(gd2[:,0]<.25)&(gd[:,1]<1.0); hx,hy,hzz=[(W-W.mean(0))@v/MM for v in (ax,ay,az)]; yb=np.linspace(gd[:,1].min(),1.0,44); nphi=96; Rr=np.zeros((44,nphi)); cen=np.zeros((44,2)); ya=(gd[:,1]@np.ones(1) if 0 else gd[:,1])
for i,y_ in enumerate(yb):
    z_=hm&(abs(ya-y_)<.03); X,Z=hx[z_],hzz[z_]; cen[i]=[(X.min()+X.max())/2,(np.percentile(Z,3)+np.percentile(Z,97))/2]
cen=gaussian_filter1d(cen,2,axis=0,mode='nearest')
for i,y_ in enumerate(yb):
    z_=hm&(abs(ya-y_)<.03); p_=np.arctan2(hx[z_]-cen[i,0],-(hzz[z_]-cen[i,1])); r_=np.hypot(hx[z_]-cen[i,0],hzz[z_]-cen[i,1]); q_=np.linspace(-np.pi,np.pi,nphi,endpoint=False); dp=np.abs(np.angle(np.exp(1j*(q_[:,None]-p_[None])))); ww=np.exp(-(dp/.09)**2)+1e-9*np.exp(-dp); Rr[i]=(ww*r_).sum(1)/ww.sum(1)
Rr=gaussian_filter1d(gaussian_filter1d(Rr,1.5,axis=0,mode='nearest'),1.,axis=1,mode='wrap'); q_=np.linspace(-np.pi,np.pi,nphi,endpoint=False); Xc,Yc=Rr*np.sin(q_),Rr*np.cos(q_); seg=np.hypot(np.diff(np.c_[Xc,Xc[:,:1]],axis=1),np.diff(np.c_[Yc,Yc[:,:1]],axis=1)); cum=np.c_[np.zeros(44),np.cumsum(seg,1)]; zero=cum[:,nphi//2]; cum=cum-zero[:,None]; per=seg.sum(1); print('обхват мм',per[[0,10,20,30,43]].round(0))
bi=np.interp(b_,yb,np.arange(44)); qx,qz=(pP-W.mean(0))@ax/MM,(pP-W.mean(0))@az/MM; cx,cz=np.interp(bi,np.arange(44),cen[:,0]),np.interp(bi,np.arange(44),cen[:,1]); hp=np.arctan2(qx-cx,-(qz-cz)); hs=map_coordinates(cum,[bi,(hp+np.pi)/(2*np.pi)*nphi],order=1,mode='nearest')
# --- производные развёртки (1/м) по базовой форме
low=W[:len(SW)]; a,b1,c=[low[Fw[:,i]] for i in range(3)]; ua,ub,uc=[au[R[:,i]] for i in range(3)]; e1,e2=b1-a,c-a; nn=np.cross(e1,e2); ar2=(nn**2).sum(1,keepdims=True)+1e-30; gb=np.cross(e2,nn)/ar2; gc=np.cross(nn,e1)/ar2; gU=gb*(ub-ua)[:,:1]+gc*(uc-ua)[:,:1]; gV=gb*(ub-ua)[:,1:]+gc*(uc-ua)[:,1:]
f32=lambda x:np.asarray(x,np.float32); D=dict(ms=ms,f=f.astype(np.int32),wl=f32(wl),P=f32(pP/MM),N=f32(pN),g=f32(pg),side=f32(pside),tw=f32(pw[:,4]),k=k,ft=f32(ft),fl=f32(fl),fph=f32(fph),fr=f32(frr),tt=f32(tt),tl=f32(tl),tph=f32(tph),tr=f32(tr),hs=f32(hs),hp=f32(hp),per=f32(np.interp(bi,np.arange(44),per)),tU=f32(gU[f]),tV=f32(gV[f]),au=au,LA=LA)
for i,nm in enumerate('imrp'): D['t_'+nm]=f32(C[i][0]); D['x_'+nm]=f32(C[i][2]*C[i][3]); 
np.savez(f'b/c{RES}.npz',**D); print('текселей',ms.sum(),'мм/тексель',(1/np.linalg.norm(gU,axis=1).mean()/MM/RES).round(3),round(time.time()-t0,1))
