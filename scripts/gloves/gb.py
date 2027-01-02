# gb.py — общая часть запекания перчаток: координаты, выкройки, фактуры, запись (мм)
import numpy as np,sys,time,pickle,os
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter,distance_transform_edt,map_coordinates
RES=int(os.environ.get('RES','1024')); MM=1.35e-3; t0=time.time()
D=np.load(f'b/c{RES}.npz'); pre=pickle.load(open('b/pre.pkl','rb')); ms=D['ms']; LA=D['LA']; P=D['P'].astype(np.float32); NB=D['N']; g=D['g']; side=D['side']; n=len(P)
Jm=pre['Jm']; q_=(P*MM-Jm[3])@np.linalg.inv(Jm[:3]); x,y,z=[(q_[:,i]*LA[i]).astype(np.float32) for i in range(3)]; k=D['k']; ft,fl,fph,fr=[D[q] for q in ('ft','fl','fph','fr')]; tt,tl,tph,tr,tw=[D[q] for q in ('tt','tl','tph','tr','tw')]; hs,hp,per=D['hs'],D['hp'],D['per']
fs=fph*fr; ts=tph*tr; bk=side<0      # fs — дуга от середины тыла пальца; bk — тыл
D_au=np.load('b/au.npy') if os.path.exists('b/au.npy') else D['au']
yy_,xx_=np.nonzero(ms); PX=RES/1024*1/.32   # текселей на мм (среднее)
UU,VV=xx_/RES*1024*.32,yy_/RES*1024*.32
ss=lambda v,a,b:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1)); mix=lambda a,b,t:a+(b-a)*t; nz=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
E_=.14 if RES>1024 else .22
cov=lambda sd,w=None:ss(-sd,-(w or E_),(w or E_))          # внутри (sd<0) → 1
lin=lambda c:np.where((c:=np.asarray(c,float))<=.04045,c/12.92,((c+.055)/1.055)**2.4); srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)
hexc=lambda s:lin([int(s[i:i+2],16)/255 for i in (1,3,5)])
rng=np.random.default_rng(3); ix=distance_transform_edt(~ms,return_distances=False,return_indices=True)
def full(a): m=np.zeros((RES,RES),np.float32); m[ms]=a; return m[ix[0],ix[1]]
Mw=None
def blur(a,mm_):
    s=mm_*PX; m=np.zeros((RES,RES),np.float32); m[ms]=a; w=gaussian_filter(ms.astype(np.float32),s); return (gaussian_filter(m,s)/np.maximum(w,1e-4))[ms]
def noise(scale,seed=0,Q=None):   # плавный 3D-шум, размер в мм, σ=1
    r=np.random.default_rng(seed); G=gaussian_filter(r.normal(size=(32,32,32)),1.,mode='wrap'); G/=G.std(); return map_coordinates(G,((Q if Q is not None else P)/scale%32).T,order=3,mode='grid-wrap').astype(np.float32)
def hnoise(u,v,seed=0): a=np.sin(u*127.1+v*311.7+seed*74.7)*43758.5453; return a-np.floor(a)
o_=np.median((hs-x)[(side<-.9)&(k==0)]); xs=x+(hs-o_-x)*(1-ss(y,55,90))*(side<.5)   # поперёк тыла — по дуге, к пальцам переходит в прямую
# --- фотоскан кожи
_tx={}
def photo(fn,hp_):
    if (fn,hp_) not in _tx: m=np.asarray(Image.open('../gbake/ph/'+fn).convert('L')).astype(np.float32)/255; m=m-gaussian_filter(m,hp_,mode='wrap'); _tx[(fn,hp_)]=m/m.std()
    return _tx[(fn,hp_)]
def samp(t,u,v,ppm,ang=0.):
    c,s=np.cos(ang),np.sin(ang); h,w=t.shape; return map_coordinates(t,[(u*s+v*c)*ppm%h,(u*c-v*s)*ppm%w],order=1,mode='grid-wrap')
GR=samp(photo('leather_white_disp.jpg',9),UU,VV,6.,.3); PB=samp(photo('brown_leather_disp.jpg',14),UU,VV,5.,1.1); CZ=np.clip(samp(photo('fabric_leather_02_diff.jpg',26)[0:760,30:880],UU,VV,3.1,.6),-2,3)
leather=lambda k_=1.:k_*(.030*np.clip(GR,-2.5,2.5)+.022*np.clip(PB,-2.5,2.5)-.016*np.clip(CZ,0,3))
def knit(u,v,p=1.0): a=np.abs(np.sin(np.pi*u/p)); return a*(.6+.4*np.sin(2*np.pi*(v/p+.25*np.sign(np.sin(2*np.pi*u/p/2)))))
def twill(u,v,p=.9): return .5+.5*np.sin(2*np.pi*(u+v)/p)
def weave(u,v,p=1.2): a,b_=np.floor(u/p),np.floor(v/p); o=(a+b_)%2; fu,fv=u/p-a-.5,v/p-b_-.5; return np.where(o>0,np.cos(np.pi*fu)*.9*(1-.35*fv*fv*4),np.cos(np.pi*fv)*.9*(1-.35*fu*fu*4))
suede=lambda:.5*noise(.5,11)+.35*noise(.9,12)
# --- выкройки: кривая или контур на плоскости (мм) → расстояние со знаком и длина вдоль
def spline(pts,closed=False,step=.2):
    from scipy.interpolate import CubicSpline,PchipInterpolator
    p=np.array(pts,float); 
    if closed: p=np.r_[p,p[:1]]
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1)**.5)]; c=CubicSpline(t,p,bc_type='periodic' if closed else 'natural'); u=np.linspace(0,t[-1],4000); q=c(u); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; m=int(L[-1]/step)+2; w=np.linspace(0,L[-1],m); return np.c_[np.interp(w,L,q[:,0]),np.interp(w,L,q[:,1])]
def straight(pts,closed=True,step=.2,r=0.):
    p=np.array(pts,float); m=len(p); o=[]
    for i in range(m if closed else m-1):
        a,b_=p[i],p[(i+1)%m]
        if r>0 and (closed or 0<i): # скруглённый угол в a
            a0,c0=p[i-1],b_; d1,d2=(a0-a)/np.linalg.norm(a0-a),(c0-a)/np.linalg.norm(c0-a); q=min(r,np.linalg.norm(a0-a)/2.1,np.linalg.norm(c0-a)/2.1); t=np.linspace(0,1,10)[:,None]; o.append((1-t)**2*(a+d1*q)+2*t*(1-t)*a+t*t*(a+d2*q))
        else: o.append(a[None])
    q=np.concatenate(o+([] if closed else [p[-1:]])); q=np.r_[q,q[:1]] if closed else q; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; ok=np.r_[True,np.diff(L)>1e-9]; q,L=q[ok],L[ok]; w=np.linspace(0,L[-1],int(L[-1]/step)+2); return np.c_[np.interp(w,L,q[:,0]),np.interp(w,L,q[:,1])]
def field(C,U,V,closed,pad=16.,s=.2):
    """C — точки кривой; → (sd, вдоль). closed: внутри <0; открытая: знак — сторона (слева <0)"""
    from scipy.spatial import cKDTree
    lo=C.min(0)-pad; hi_=C.max(0)+pad; w,h=((hi_-lo)/s).astype(int)+1; gx,gy=np.meshgrid(lo[0]+np.arange(w)*s,lo[1]+np.arange(h)*s); d,j=cKDTree(C).query(np.c_[gx.ravel(),gy.ravel()]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]
    T=nz(np.gradient(C,axis=0)); q=np.c_[gx.ravel(),gy.ravel()]-C[j]
    if closed: im=Image.new('L',(w,h)); ImageDraw.Draw(im).polygon([tuple(p) for p in (C-lo)/s],fill=1); sg=1-2*np.asarray(im).ravel().astype(float)
    else: sg=-np.sign(T[j][:,0]*q[:,1]-T[j][:,1]*q[:,0]); sg[sg==0]=1
    sd=(d*sg).reshape(h,w); co=[(V-lo[1])/s,(U-lo[0])/s]; o=map_coordinates(sd,co,order=1,mode='nearest'); out=(U<lo[0])|(U>hi_[0])|(V<lo[1])|(V>hi_[1]); o=np.where(out,pad if closed else np.sign(o)*pad,o); al=L[j].reshape(h,w)[np.clip(co[0].round().astype(int),0,h-1),np.clip(co[1].round().astype(int),0,w-1)]; return o.astype(np.float32),al.astype(np.float32)
union=lambda *a:np.minimum.reduce(a); inter=lambda *a:np.maximum.reduce(a)
box=lambda u,v,cu,cv,hu,hv,r=0.:(lambda a,b_:np.hypot(np.maximum(a,0),np.maximum(b_,0))+np.minimum(np.maximum(a,b_),0)-r)(np.abs(u-cu)-hu+r,np.abs(v-cv)-hv+r)
# --- сборка слоёв
class Glove:
    def __init__(s): s.H=np.zeros(n,np.float32); s.L=[]; s.sh=np.ones(n,np.float32); s.th=[]
    def lay(s,c,mat,h=0.,bev=0.,sd=None):   # слой: покрытие, материал, подъём мм
        s.L.append((c.astype(np.float32),mat)); s.H=s.H+c*h
    def hard(s,c): s.H*=1-c   # литая деталь: фактура кожи под ней не видна
    def seam(s,d,al,m=1.,gap=2.2,roll=.38,groove=.5,both=False,stitch=True,pitch=3.,w=1.):   # шов: валик на стороне d<0, канавка, стежки
        a=np.abs(d); puck=.5+.5*np.sin(al*2*np.pi/pitch); s.H+=m*(roll*np.exp(-((d+1.0*w)/(.8*w))**2)-groove*np.exp(-(a/(.34*w))**2)+.07*puck*np.exp(-((a-2.)/1.2)**2)); s.sh*=1-.5*m*np.exp(-(a/(.4*w))**2)
        if stitch: s.stitch(d+gap,al,m)
        if both: s.stitch(d-gap,al,m)
    def stitch(s,d,al,m=1.,pitch=2.6,w=.30,mat='thread'):
        q=np.abs(((al/pitch)%1)-.5); c=np.exp(-(np.abs(d)/w)**4)*ss(q,.40,.30)*m; s.H+=.16*c-.14*np.exp(-(d/.55)**2)*(1-c)*m*.8; s.L.append((np.clip(c*1.1,0,1).astype(np.float32),mat))
def skin_colors(G,S,key):
    """S: материал → dict(c=цвет|функция, r=шероховатость, m=металл, w=потёртость)"""
    C=np.zeros((n,3),np.float32); R=np.full(n,.7,np.float32); M=np.zeros(n,np.float32); W=np.zeros(n,np.float32)
    for c,mat in G.L:
        q=S[mat]; col=q['c'](n) if callable(q['c']) else np.broadcast_to(hexc(q['c']) if isinstance(q['c'],str) else q['c'],(n,3)); r=q.get('r',.6); r=r() if callable(r) else r
        C+=(col-C)*c[:,None]; R+=(r-R)*c; M+=(q.get('m',0.)-M)*c; W+=(q.get('w',.3)-W)*c
    return C.astype(np.float32),R,M,W
# --- запись: рельеф (нормаль, шероховатость/металл) и форма
def finish(G,out,name,rough_metal,lowmm=1.3,q=86):
    H=full(G.H); H=gaussian_filter(H,.35*RES/1024); h=H[ms]; c1=blur(h,.6)-h; c2=blur(h,2.2)-h; G.cav=(c1,c2)
    if out is None: return
    R,Fw,au,vr,vl,mp,W,FQ,Pp,jm=[pre.get(k_) for k_ in ('R','Fw')]+[D_au]+[pre[k_] for k_ in ('vr','vl','mp','W','FQ','Pp','Jm')]; H_=pre['W']; nV=mp.max()+1; V0=W[:nV]; Nv=nz(pre['Nh'][:nV])
    Hl=gaussian_filter(full(h),lowmm*PX); px=np.clip((au*RES-.5),0,RES-1); hv=map_coordinates(Hl,[px[:,1],px[:,0]],order=1); vh=np.bincount(mp[vr],hv[vr],nV)/np.maximum(np.bincount(mp[vr],minlength=nV),1); low=V0+Nv*(vh*MM)[:,None]
    def vn(Pq,F): f=np.cross(Pq[F[:,1]]-Pq[F[:,0]],Pq[F[:,2]]-Pq[F[:,0]]); N=np.zeros_like(Pq); [np.add.at(N,F[:,i],f) for i in range(3)]; return nz(N)
    Nl=vn(low,Fw); Nl*=1 if (Nl*Nv).sum()>0 else -1
    def grads(Pq):
        a,b_,c=[Pq[Fw[:,i]] for i in range(3)]; ua,ub,uc=[au[R[:,i]] for i in range(3)]; e1,e2=b_-a,c-a; nn=np.cross(e1,e2); ar=(nn**2).sum(1,keepdims=True)+1e-30; gb_=np.cross(e2,nn)/ar; gc=np.cross(nn,e1)/ar; return gb_*(ub-ua)[:,:1]+gc*(uc-ua)[:,:1],gb_*(ub-ua)[:,1:]+gc*(uc-ua)[:,1:]
    f,wl=D['f'],D['wl']; gU,gV=grads(V0); dv,du=np.gradient(H*MM); dv*=RES; du*=RES; gr=gU[f]*du[ms][:,None]+gV[f]*dv[ms][:,None]; gm=np.linalg.norm(gr,axis=1,keepdims=True); gr*=np.minimum(1,2.2/np.maximum(gm,1e-6)); N=nz(NB-gr)
    pNl=nz((Nl[Fw[f]]*wl[:,:,None]).sum(1)); gU,gV=grads(low); tU,tV=gU[f],gV[f]; tU=tU-pNl*(tU*pNl).sum(1,keepdims=True); tV=tV-pNl*(tV*pNl).sum(1,keepdims=True); sc=1/np.sqrt(np.maximum((tU**2).sum(1),(tV**2).sum(1)))[:,None]; tn=np.linalg.solve(np.stack([tU*sc,tV*sc,pNl],2)+np.eye(3)*1e-9,N[:,:,None])[:,:,0]; tn=nz(tn); tn[:,2]=np.maximum(tn[:,2],.15); tn=nz(tn)
    save(np.c_[tn[:,0]*.5+.5,tn[:,1]*.5+.5,rough_metal],f'{out}/{name}_n',q)
    # форма: правая и левая (через развёртку)
    ids=np.r_[vr,vl]; disp=np.zeros((len(au),3)); nrm=np.zeros((len(au),3)); hb=pre['W0'][:nV]; disp[vr]=(low-hb)[mp[vr]]; nrm[vr]=Nl[mp[vr]]
    fid=np.full((RES,RES),-1,np.int32); fid[ms]=f; fid=fid[ix[0],ix[1]]; yx=np.clip((au[vl]*RES-.5).round().astype(int),0,RES-1); fi=fid[yx[:,1],yx[:,0]]; A_,B_,C_=[au[R[fi][:,i]] for i in range(3)]; u=au[vl]; dd=(B_[:,0]-A_[:,0])*(C_[:,1]-A_[:,1])-(C_[:,0]-A_[:,0])*(B_[:,1]-A_[:,1]); w1=((u[:,0]-A_[:,0])*(C_[:,1]-A_[:,1])-(C_[:,0]-A_[:,0])*(u[:,1]-A_[:,1]))/dd; w2=((B_[:,0]-A_[:,0])*(u[:,1]-A_[:,1])-(u[:,0]-A_[:,0])*(B_[:,1]-A_[:,1]))/dd; w_=np.clip(np.c_[1-w1-w2,w1,w2],-.1,1.1); w_/=w_.sum(1,keepdims=True); mr=np.array([-1,1,1]); disp[vl]=((low-hb)[Fw[fi]]*w_[:,:,None]).sum(1)*mr; nrm[vl]=nz((Nl[Fw[fi]]*w_[:,:,None]).sum(1)*mr)
    _,iv=np.unique(np.round(Pp[vl]*1e5).astype(np.int64),axis=0,return_inverse=True); iv=iv.ravel(); cn=np.bincount(iv)
    for a in (disp,nrm): a[vl]=np.c_[[np.bincount(iv,a[vl][:,i])/cn for i in range(3)]].T[iv]
    nrm[vl]=nz(nrm[vl]); hdr=np.array([len(au),len(ids)],np.uint32).tobytes(); open(f'{out}/{name}.bin','wb').write(hdr+ids.astype(np.uint16).tobytes()+np.round(disp[ids]*2e6).clip(-32767,32767).astype(np.int16).tobytes()+np.round(nrm[ids]*32767).astype(np.int16).tobytes()+np.round(au[ids].clip(0,1)*65535).astype(np.uint16).tobytes()); print(name,'макс. подъём',np.abs(vh).max().round(2),'мм')
def save(a,path,q):
    im=np.zeros((RES,RES,3),np.float32); im[ms]=a; im=im[ix[0],ix[1]]; I=Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8))
    for r,sx in ((2048,''),(1024,'_s')):
        if r<=RES: I.resize((r,r),Image.LANCZOS).save(path+sx+'.webp',quality=q if r>1024 else q-4,method=6 if RES>1024 else 2)
        elif r==2048: I.save(path+sx+'.webp',quality=q,method=2)   # черновик
def bake(G,out,rel,skins):
    """rel — имя рельефа; skins: имя → материалы"""
    first=True
    for nm,S in skins.items():
        C,R,M,W=skin_colors(G,S,nm)
        if first: finish(G,None,rel,None)
        c1,c2=G.cav; hole=np.clip(c1*1.5+c2*.5,0,1.6); ridge=np.clip(-c1*2.2-c2*.35,0,1); nb=noise(14,5); wear=np.clip(ridge*W*(.8+.35*nb),0,.75)*(1-M)
        v=1+.05*nb+.035*noise(4,6)+.03*np.clip(GR,-2,2)*(1-M); ao=np.exp(-.62*hole)*G.sh; Cw=C.mean(1,keepdims=True)*.35+C*.65; C=C*v[:,None]; C=mix(C,Cw*1.5+.02,wear[:,None])*ao[:,None]
        R=np.clip(R+.10*(1-ao)-.08*wear+.02*GR*.5,.06,.98); enc=np.where(M>.5,np.clip(R,.0,.8)*.5,.46+.54*R)   # <.43 — металл
        save(srgb(C),f'{out}/{nm}_c',86)
        if first and not os.environ.get('NOREL'): finish(G,out,rel,enc)
        first=False
    print(rel,list(skins),round(time.time()-t0,1),'с')

# --- эмблема: маска → расстояние до края (мм)
def emblem(fn,U,V,cu,cv,size,flip=False):
    m=np.asarray(Image.open('b/'+fn+'.png').convert('L').resize((1200,1200),Image.LANCZOS))>127; px=size/1024; sd=(distance_transform_edt(~m)-distance_transform_edt(m))*px; a=(U-cu)/px+600; b_=600-(V-cv)/px
    return np.where((a<1)|(a>1198)|(b_<1)|(b_>1198),9.,map_coordinates(sd,[b_,a],order=1,mode='nearest')).astype(np.float32)
# --- голые пальцы: кожа, складки на сгибах, ногти
SKIN=hexc('#c8946f')
def bare(G,c,nail=True):   # c — где кожа видна
    G.H*=1-c; G.lay(c,'skin',-.9); fing=(k>=1)&(k<=4); th=(k==5); dors=ss(-side,-.15,.1); ln=np.where(th,tl,fl); a=np.where(th,tph,fph); r=np.where(th,tr,fr); s_=a*r; T_=np.where(th,tt,ft); dd=np.abs(a)<1.5
    G.H+=c*(.035*noise(.9,41)+.05*noise(2.3,42)); w=.5*noise(3.,43)
    for j in (1.,2.):
        L0=(T_-j)*np.where(j==1,26.,25.)
        for o,q in ((-2.2,.16),(0.,.24),(2.,.17)): G.H-=c*q*np.exp(-((L0-o-w-.06*s_*s_*.2)/.38)**2)*np.clip(1.25-np.abs(a)/1.2,0,1)
        G.H-=c*.5*np.exp(-((L0)/.6)**2)*ss(np.abs(a),1.9,2.3); G.L.append(((c*.35*np.exp(-(L0/3.6)**2)*np.clip(1.3-np.abs(a)/1.1,0,1)).astype(np.float32),'skin2'))
    G.L.append((c*.45*ss(T_,2.35,2.95)*1.,'skin2'))
    if nail:
        tip=np.zeros(n,np.float32)
        for kk in range(1,6): m_=k==kk; tip[m_]=np.percentile(ln[m_],99.7)
        hw=np.where(th,6.3,np.where(k==4,4.0,4.9)); hl=np.where(th,6.6,np.where(k==4,4.5,5.4)); e=box(s_,ln,0,tip-hl-.6,hw,hl,2.6); cc=c*(k>0)*(np.abs(a)<1.45)
        G.H+=cc*(.28*cov(e,.25)-.45*np.exp(-((e-.35)/.4)**2)*(ln<tip-1.6)+.25*np.exp(-((e-1.2)/.6)**2)*(ln<tip-3)); G.L.append(((cc*cov(e,.2)).astype(np.float32),'nail')); lun=np.hypot(s_/1.25,(ln-(tip-2*hl-.6)))-2.2; G.L.append(((cc*cov(e,.2)*cov(lun,.4)*.5).astype(np.float32),'nail2')); G.L.append(((cc*cov(e,.2)*ss(ln,tip-1.5,tip-1.)*.6).astype(np.float32),'nail2'))
SKM=dict(skin=dict(c='#c8946f',r=.56,w=.0),skin2=dict(c='#b9745a',r=.56,w=0.),nail=dict(c='#d9a58c',r=.3,w=0.),nail2=dict(c='#ecd0c0',r=.3,w=0.))
