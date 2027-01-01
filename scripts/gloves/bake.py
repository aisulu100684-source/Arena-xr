# bake.py sim.npz outdir [RES] — запекание перчатки: нормали, шероховатость, цвет + смещения вершин
import numpy as np,sys,time
from scipy.ndimage import gaussian_filter,distance_transform_edt,map_coordinates,zoom
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix,csr_matrix
from PIL import Image
sim,out=sys.argv[1],sys.argv[2]; RES=int(sys.argv[3]) if len(sys.argv)>3 else 2048; K=dict(x.split('=') for x in sys.argv[4:]); k=lambda n,v:float(K.get(n,v)); import os; os.makedirs(out,exist_ok=True); t0=time.time()
H=np.load('hand.npz'); s=np.load(sim); ar=np.load('arms.npz'); V=H['V']; nV=len(V); W,P0,FQ,g,g2,nr=s['W'],s['W0'],s['Q'],s['g'],s['g2'],s['nr']; n=len(W)
I,role=ar['I'],ar['role']; pos=ar['position']; fl=ar['aFlat']; uv=ar['uv']
T=I[(role[I]==2).all(1)]; sd=np.sign(pos[T][:,:,0].mean(1)); R=T[sd<0]; L=T[sd>0]; vr,vl=np.unique(R),np.unique(L)
Pp=pos+fl; q=np.round(Pp*1e5).astype(np.int64); key,inv=np.unique(q[vr],axis=0,return_inverse=True); mp=np.full(len(pos),-1); mp[vr]=inv.ravel(); Fw=mp[R]; okf=(Fw[:,0]!=Fw[:,1])&(Fw[:,1]!=Fw[:,2])&(Fw[:,0]!=Fw[:,2]); R=R[okf]; Fw=Fw[okf]; nF=len(R); assert nF*16==len(FQ)
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); mix=lambda a,b,t:a+(b-a)*t; nz=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
def vn(P,F): f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros_like(P); [np.add.at(N,F[:,i],f) for i in range(3)]; return nz(N)
E=np.unique(np.sort(np.r_[FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,0]]],1),axis=0); A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)).tocsr(); A=A+A.T; A=csr_matrix(A.multiply(1/np.maximum(np.asarray(A.sum(1)).ravel(),1)[:,None]))
sg=1 if (vn(W,FQ)*nr).sum()>0 else -1; Nh=sg*vn(W,FQ); D=W-P0
def sm(x,it): 
    for _ in range(it): x=.5*x+.5*(A@x)
    return x
if k('flat',0):
    sd0=(sm(nr,20)*nz(np.linalg.lstsq(np.c_[g,np.ones(n)],P0,rcond=None)[0][2])).sum(1); mk=ss(-sd0,.0,.45)*ss(g[:,1],-.1,.1)*(1-ss(g[:,1],.82,1.0))*(1-ss(g2[:,0],.3,.7)); mk=sm(mk,20); S_=sm(P0,int(k('flat',0))); S_=S_+nr*.0006; D=(S_-P0)*mk[:,None]; W=P0+D; Nh=sg*vn(W,FQ); print('тыл: сдвиг мм',np.percentile(np.linalg.norm(D[mk>.5],axis=1)*1000,[50,98]).round(2))
Dl=sm(D,int(k('low',26))); Wl=(P0+Dl); low=Wl[:nV]; Nl=sg*vn(low,Fw); print('hi-low mm',np.percentile(np.linalg.norm(W-Wl,axis=1)*1000,[50,98]).round(2),'low-orig',np.percentile(np.linalg.norm(low-V,axis=1)*1000,[50,98]).round(2))
# кривизна/впадины в трёх масштабах
hh=((W-P0)*nr).sum(1); cav=[((sm(W,i)-W)*Nh).sum(1)*1000 for i in (4,14,40)]   # >0 — впадина, мм
# ---------- атлас
SC=1.0/.612; U0,V0=.373,.308
def atlas(u): 
    o=np.empty_like(u); c=u[:,0]<.30
    o[:,0]=(u[:,0]-U0)*SC+.004; o[:,1]=(u[:,1]-V0)*SC+.004
    o[c,0]=.80+(u[c,1]-.276)*SC; o[c,1]=.03+(u[c,0])*SC; return o
au=np.zeros((len(pos),2)); M=np.array([[0,-1],[-1,0],[.83365,1.1370]]); uL=np.zeros((len(vl),2))
from scipy.sparse.csgraph import connected_components
mi=np.full(len(pos),-1); mi[vl]=np.arange(len(vl)); Li=mi[L]; nc,lb=connected_components(coo_matrix((np.ones(len(Li)*2),(np.r_[Li[:,0],Li[:,1]],np.r_[Li[:,1],Li[:,2]])),shape=(len(vl),)*2)); dd_,jn=cKDTree(Pp[vr]).query(Pp[vl]*[-1,1,1])
for c_ in range(nc):
    m_=np.where(lb==c_)[0]; X_=np.c_[uv[vl][m_],np.ones(len(m_))]; Y_=uv[vr][jn[m_]]; bestn=-1
    rg=np.random.default_rng(0)
    for _ in range(400):
        p_=rg.choice(len(m_),3,replace=False)
        try: M_=np.linalg.solve(X_[p_],Y_[p_])
        except np.linalg.LinAlgError: continue
        ok=np.linalg.norm(X_@M_-Y_,axis=1)<.004
        if ok.sum()>bestn: bestn=ok.sum(); bo=ok
    M_=np.linalg.lstsq(X_[bo],Y_[bo],rcond=None)[0]; uL[m_]=X_@M_; print('кусок',len(m_),'совпало',(bestn/len(m_)).round(2),M_.round(3).tolist())
au[vr]=atlas(uv[vr]); au[vl]=atlas(uL); print('atlas R',au[vr].min(0).round(3),au[vr].max(0).round(3),'L',au[vl].min(0).round(3),au[vl].max(0).round(3))
# ---------- растеризация: грань + барицентрики → точка плотной сетки
fid=np.full((RES,RES),-1,np.int32); bc=np.zeros((RES,RES,3),np.float32); px=au[R]*RES-.5
for i in range(nF):
    a,b,c=px[i]; x0,y0=np.floor(px[i].min(0)).astype(int); x1,y1=np.ceil(px[i].max(0)).astype(int); x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,RES-1),min(y1,RES-1)
    d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
    if abs(d)<1e-9 or x1<x0 or y1<y0: continue
    X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); w1=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w2=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; w0=1-w1-w2; m=(w0>=-.02)&(w1>=-.02)&(w2>=-.02)
    yy,xx=Y[m],X[m]; fid[yy,xx]=i; bc[yy,xx]=np.c_[w0[m],w1[m],w2[m]]
ms=fid>=0; f=fid[ms]; w=np.clip(bc[ms].astype(float),0,1); w/=w.sum(1,keepdims=True); wl=w.copy(); print('fill',ms.mean().round(3),round(time.time()-t0,1))
hf=f.copy(); m_=nF
for lv in range(2):   # дети: [a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]
    ch=np.where(w[:,0]>.5,0,np.where(w[:,1]>.5,1,np.where(w[:,2]>.5,2,3))); q=w.copy()
    for j in range(3): z_=ch==j; q[z_]=2*w[z_]; q[z_,j]-=1
    z_=ch==3; q[z_]=np.c_[1-2*w[z_,2],1-2*w[z_,0],1-2*w[z_,1]]; w=np.clip(q,0,1); hf=hf+ch*m_; m_*=4
hi=lambda x:(x[FQ[hf]]*(w[:,:,None] if x.ndim>1 else w)).sum(1); lo=lambda x:(x[Fw[f]]*(wl[:,:,None] if x.ndim>1 else wl)).sum(1)
pP,pN,pNl,pg,pg2,pnr=hi(P0),nz(hi(Nh)),nz(lo(Nl)),hi(g),hi(g2),nz(hi(nr))
# градиенты развёртки (м⁻¹) по низкой сетке
a,b,c=[low[Fw[:,i]] for i in range(3)]; ua,ub,uc=[au[R[:,i]] for i in range(3)]; e1,e2=b-a,c-a; nn=np.cross(e1,e2); ar2=(nn**2).sum(1,keepdims=True)+1e-30; gb=np.cross(e2,nn)/ar2; gc=np.cross(nn,e1)/ar2; gU=gb*(ub-ua)[:,:1]+gc*(uc-ua)[:,:1]; gV=gb*(ub-ua)[:,1:]+gc*(uc-ua)[:,1:]
tU,tV=gU[f],gV[f]; tU=tU-pNl*(tU*pNl).sum(1,keepdims=True); tV=tV-pNl*(tV*pNl).sum(1,keepdims=True)
# ---------- швы
MM=1.35e-3   # 1 мм настоящей руки в метрах модели
J=np.linalg.lstsq(np.c_[g,np.ones(n)],P0,rcond=None)[0]; az=nz(J[2]); Ns=sm(nr,20); side=(Ns*az).sum(1)
def curve(pts,sgn):
    p=np.array(pts,float); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; u=np.linspace(0,t[-1],int(t[-1]*260)); from scipy.interpolate import PchipInterpolator,CubicSpline; c=np.c_[CubicSpline(t,p[:,0])(u),CubicSpline(t,p[:,1])(u)]
    m=np.where((side*sgn>.02)&(g2[:,0]<1.1))[0]; tr=cKDTree(g[m,:2]); d,j=tr.query(c,k=6); ww=1/(d+.004)**2; X=(P0[m][j]*ww[:,:,None]).sum(1)/ww.sum(1)[:,None]
    for _ in range(120): X[1:-1]=.25*X[:-2]+.5*X[1:-1]+.25*X[2:]
    return X
seams=[curve([(.405,1.02),(.38,.88),(.335,.7),(.25,.5),(.12,.3),(-.02,.14),(-.12,-.02),(-.17,-.2),(-.18,-.44)],-1),
       curve([(.2,-.44),(.205,-.2),(.235,-.03),(.28,.08),(.35,.21),(.43,.33),(.5,.408)],-1),
       curve([(.33,.8),(.2,.7),(.1,.52),(.07,.3),(.1,.1),(.12,-.1),(.12,-.44)],1),
       curve([(-.40,.84),(-.25,.9),(0,.93),(.2,.91),(.33,.86)],1)]
ends=np.ones(len(pP)); best=np.full(len(pP),1e9); along=np.zeros(len(pP)); sgnd=np.zeros(len(pP))
for X in seams:
    L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]; u=np.arange(0,L_[-1],.25e-3); Y=np.c_[[np.interp(u,L_,X[:,i]) for i in range(3)]].T; tg=nz(np.gradient(Y,axis=0)); d,j=cKDTree(Y).query(pP,distance_upper_bound=.012); m=np.isfinite(d)&(d<best); jj=j[m]; best[m]=d[m]; along[m]=u[jj]; ends[m]=ss(np.minimum(u[jj],u[-1]-u[jj])/MM,0.,7.); sgnd[m]=np.sign((np.cross(tg[jj],pP[m]-Y[jj])*pnr[m]).sum(1))
# швы-кольца: поперёк большого пальца; по краям пальцев — по наклону нормали
def level(fv,l0,mask,at=None):
    global best,along,sgnd
    G=np.zeros((n,1)); d_=np.abs(fv[E[:,0]]-fv[E[:,1]])/np.linalg.norm(P0[E[:,0]]-P0[E[:,1]],axis=1); cn=np.zeros(n); np.maximum.at(cn,E[:,0],d_); np.maximum.at(cn,E[:,1],d_); cn=sm(cn,6); x=hi(fv); gr=np.maximum(hi(cn),1e-6); d=np.abs(x-l0)/gr; m=(hi(mask)>.5)&(d<best)&(d<.012); best[m]=d[m]; ends[m]=1; along[m]=(hi(at) if at is not None else pP@nz(np.array([1.,.3,.7])))[m]; sgnd[m]=np.sign(x-l0)[m]
thx=g[:,0]*.80+g[:,1]*.60; th=ss(g2[:,0],.25,.6); thP=P0[(g2[:,0]>.9)]; level(sm(thx,3),k('ring',.645),(g2[:,0]>.55)*1.)
fing=((g[:,1]>1.03)&(g[:,1]<1.74)&(g2[:,0]<.1))*1.; S1=sm(side,10)
level(S1,-.42,fing,g[:,1]*.13); level(S1,.5,fing,g[:,1]*.13)
mm=best/MM; x=sgnd*mm; puck=.5+.5*np.sin(along/MM*2*np.pi/4.3+2*np.sin(along/MM*.37)); fgr=hi(fing); amp=(1-.35*fgr)*ends
rng=np.random.default_rng(1)
roll=np.exp(-((mm-1.35)/.85)**2); groove=np.exp(-(mm/.42)**2); pk=np.exp(-((mm-2.6)/1.7)**2)*puck
stm=(np.abs(x-2.5)<.28)*(ss(np.abs(((along/MM)%3.1)/3.1-.5),.5,.42)) ; stz=np.exp(-((x-2.5)/.6)**2)
hs=k('seam',1.45)*(.46*roll-.62*groove+.13*pk)*amp+.13*stm-.10*stz*(1-stm)*amp
# ---------- фактура: фотоскан кожи (Poly Haven, CC0): мелкое зерно и заломы
def tex(fn,ch=None): m=np.asarray(Image.open('ph/'+fn).convert('L')).astype(float)/255; return m
def hp(m,s): return m-gaussian_filter(m,s,mode='wrap')
tl=np.roll(tex('fabric_leather_02_diff.jpg'),0); crop=tl[0:760,30:880]; cr=hp(crop,26); cr/=cr.std(); gr_=hp(tex('leather_white_disp.jpg'),9); gr_/=gr_.std(); pb=hp(tex('brown_leather_disp.jpg'),14); pb/=pb.std()
def samp(t,uu,vv,px_mm,mir=True):
    h,w_=t.shape; X=uu*px_mm; Y=vv*px_mm
    X=np.abs((X%(2*(w_-1)))-(w_-1)) if mir else X%w_; Y=np.abs((Y%(2*(h-1)))-(h-1)) if mir else Y%h; return map_coordinates(t,[Y,X],order=1,mode='wrap' if not mir else 'nearest')
Lmm=1/(np.linalg.norm(tU,axis=1).mean()*MM); UU=np.nonzero(ms)[1]/RES*Lmm; VV=np.nonzero(ms)[0]/RES*Lmm; print('atlas mm',Lmm.round(1),'px/mm',(RES/Lmm).round(2))
Q3=pP/MM; w3=np.abs(pnr)**5; w3/=w3.sum(1,keepdims=True); nw=np.sqrt((w3**2).sum(1))
def tri(tx,ppm,mir):
    o=0
    for a_,(u_,v_) in enumerate(((1,2),(0,2),(0,1))):
        c_,s_=np.cos(.6+a_),np.sin(.6+a_); X_=Q3[:,u_]*c_-Q3[:,v_]*s_+137.*a_+400; Y_=Q3[:,u_]*s_+Q3[:,v_]*c_+71.*a_+400; o=o+w3[:,a_]*samp(tx,X_,Y_,ppm,mir)
    return o/nw
crz=tri(cr,k('cz',3.1),True); grz=tri(gr_,7.,False); pbz=tri(pb,5.2,False)
def n3(size): 
    G3=rng.normal(size=(24,24,24)); G3=gaussian_filter(G3,1.,mode='wrap'); G3/=G3.std(); return map_coordinates(G3,(Q3/size%24).T,order=3,mode='grid-wrap')
hf_=.030*np.clip(grz,-2.5,2.5)+.020*np.clip(pbz,-2.5,2.5)-.045*k('crease',1.)*np.clip(crz,0,3)
Ht=np.zeros((RES,RES)); Ht[ms]=(hs+hf_)*MM
ix=distance_transform_edt(~ms,return_distances=False,return_indices=True); dil=lambda im:im[ix[0],ix[1]]
Ht=dil(Ht); Ht=gaussian_filter(Ht,.6*RES/2048); dv,du=np.gradient(Ht); dv*=RES; du*=RES
gr3=tU*du[ms][:,None]+tV*dv[ms][:,None]; N=nz(pN-gr3*k('hk',1.))
sc=1/np.sqrt(np.maximum((tU**2).sum(1),(tV**2).sum(1)))[:,None]; B3=np.stack([tU*sc,tV*sc,pNl],2); tn=np.linalg.solve(B3+np.eye(3)*1e-9,N[:,:,None])[:,:,0]; tn=nz(tn); tn[:,2]=np.maximum(tn[:,2],.15); tn=nz(tn)
# ---------- цвет: потёртость на выступах, темнее во впадинах
c1,c2,c3=[hi(c_) for c_ in cav]; cv=np.clip(c1*1.6+c2*.55+c3*.16,-1.6,1.8); ridge=np.clip(-cv,0,1.6); hole=np.clip(cv,0,1.8)
big=n3(11.); mid=n3(3.5)
wear=np.clip(.42*ridge+.30*np.exp(-((mm-1.25)/.7)**2)*amp+.10*np.clip(big,-1,2)+.07*mid,0,1); wear*=.75+.25*ss(crz,-.6,1.2)
v=1+k('spot',.11)*big+.06*mid+.07*k('crease',1.)*np.clip(crz,-1.5,3)+.035*grz
base=np.array([k('r',.083),k('g',.085),k('b',.094)]); worn=np.array([.215,.212,.214])
col=base*v[:,None]; col=mix(col,worn*(.9+.1*v[:,None]),(wear*k('wear',.62))[:,None]); ao=np.exp(-.55*hole)*(1-.62*groove*amp)*(1-.18*np.exp(-((mm-.0)/2.2)**2)*amp); col=col*ao[:,None]; col=mix(col,np.array([.17,.17,.175]),(stm*.55)[:,None])
ro=np.clip(k('ro',.74)-.10*wear+.10*(1-ao)+.03*grz*.5+.03*np.clip(-crz,0,2)-.05*ridge*.5,.38,.9)
srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)
def save(a,nm,q):
    im=np.zeros((RES,RES,3)); im[ms]=a; im=dil(im); I_=Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8)[::1]); 
    for r,sx in ((2048,''),(1024,'_s')):
        if r<=RES: I_.resize((r,r),Image.LANCZOS).save(f'{out}/{nm}{sx}.webp',quality=q,method=6)
save(np.c_[tn[:,0]*.5+.5,tn[:,1]*.5+.5,ro],'std_n',88); save(srgb(col),'std_c',86)
# ---------- вершины: смещение и нормаль для правой и левой (через развёртку)
ids=np.r_[vr,vl]; disp=np.zeros((len(pos),3)); nrm=np.zeros((len(pos),3)); disp[vr]=(low-V)[mp[vr]]; nrm[vr]=Nl[mp[vr]]
y=np.clip((au[vl]*RES-.5).round().astype(int),0,RES-1); fi=dil(fid)[y[:,1],y[:,0]]; bb=np.stack([dil(bc[:,:,i])[y[:,1],y[:,0]] for i in range(3)],1).astype(float)
qx=au[vl]; A_,B_,C_=[au[R[fi][:,i]] for i in range(3)]; dd=(B_[:,0]-A_[:,0])*(C_[:,1]-A_[:,1])-(C_[:,0]-A_[:,0])*(B_[:,1]-A_[:,1]); w1=((qx[:,0]-A_[:,0])*(C_[:,1]-A_[:,1])-(C_[:,0]-A_[:,0])*(qx[:,1]-A_[:,1]))/dd; w2=((B_[:,0]-A_[:,0])*(qx[:,1]-A_[:,1])-(qx[:,0]-A_[:,0])*(B_[:,1]-A_[:,1]))/dd; w_=np.clip(np.c_[1-w1-w2,w1,w2],-.1,1.1); w_/=w_.sum(1,keepdims=True)
mr=np.array([-1,1,1]); PL=(low[Fw[fi]]*w_[:,:,None]).sum(1)*mr; VL=(V[Fw[fi]]*w_[:,:,None]).sum(1)*mr; disp[vl]=PL-VL; nrm[vl]=nz((Nl[Fw[fi]]*w_[:,:,None]).sum(1)*mr); print('L check mm',np.percentile(np.linalg.norm(VL-Pp[vl],axis=1)*1000,[50,95,100]).round(3))
# сварка левой: одинаковые точки — одинаковые смещение и нормаль
qq=np.round(Pp[vl]*1e5).astype(np.int64); _,iv=np.unique(qq,axis=0,return_inverse=True); iv=iv.ravel(); cn=np.bincount(iv); 
for arr in (disp,nrm): arr[vl]=np.c_[[np.bincount(iv,arr[vl][:,i])/cn for i in range(3)]].T[iv]
nrm[vl]=nz(nrm[vl])
hdr=np.array([len(pos),len(ids)],np.uint32).tobytes(); open(out+'/std.bin','wb').write(hdr+ids.astype(np.uint16).tobytes()+np.round(disp[ids]*1e6/ .5).clip(-32767,32767).astype(np.int16).tobytes()+np.round(nrm[ids]*32767).astype(np.int16).tobytes()+np.round(au[ids].clip(0,1)*65535).astype(np.uint16).tobytes())
print('disp max mm',np.abs(disp).max()*1000,'готово',round(time.time()-t0,1)); [print(f_,os.path.getsize(out+'/'+f_)//1024,'KB') for f_ in sorted(os.listdir(out))]
