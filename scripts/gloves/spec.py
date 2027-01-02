from gb import *
out=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None
dors=ss(-side,-.15,.1); fing=(k>=1)&(k<=4); th=(k==5); pm=ss(side,.02,.10); nf=(~fing)&(~th)
def make():
    G=Glove(); G.lay(np.ones(n),'fab'); G.H+=.10*weave(UU,VV,1.05); G.lay(pm,'palm'); G.H+=pm*(leather(1.)-.08*weave(UU,VV,1.05))
    hand=dors*nf
    def trim(d,al,m,w=2.6):   # окантовка тесьмой
        c=ss(-np.abs(d)+w/2,-E_,E_)*m; G.lay(c,'trim',.55); G.H+=c*.14*np.abs(np.sin(np.pi*al/1.15)); G.stitch(np.abs(d)-.55*w/2*0-.0,al,m*.0); G.sh*=1-.4*np.exp(-np.maximum(np.abs(d)-w/2,0)/.9)*(np.abs(d)>w/2)*m
    # резиновая панель костяшек: косые рёбра и площадка с эмблемой
    pl=straight([(-43,42),(-30,40),(-8,46),(16,58),(33,68),(33,90),(12,93),(-16,92),(-38,87),(-44,70)],r=4.); d,al=field(pl,xs,y,True); m=nf*ss(-side,-.3,.0); c=cov(d)*m; G.hard(c); G.lay(c,'rub',1.1); u=(y-.42*xs); rb=np.abs((((u-41)/5.2)%1)-.5)*2; zone=c*ss(-d,1.2,2.4)*(1-ss(u,66.5,67.5)); G.H+=zone*(.95*ss(rb,.25,.7)-.5); G.sh*=1-.35*zone*(1-ss(rb,.1,.5)); G.H+=.35*c*ss(-d,0,1.)
    trim(d-1.,al,m)
    u2=(y-.18*xs); pz=box(xs,u2,-3.,79.,31.,5.6,2.2); G.lay(cov(pz)*c,'rub2',.5); G.H+=.3*cov(pz+1.)*c
    for j in range(5):   # эмблема: ряд шевронов
        xx=xs-(-19.+j*8.); w=np.abs(xx-np.abs(u2-79.)*.7)-1.15; G.lay(cov(np.maximum(w,np.abs(u2-79.)-3.2))*c,'logo',.35)
    # язычок у запястья
    d,al=field(straight([(-34,-24),(-8,-24),(-4,-12),(-17,10),(-31,17),(-36,2)],r=4.),xs,y,True); c=cov(d)*hand; G.hard(c); G.lay(c,'rub',1.3); G.H+=c*(.5*ss(-d,0,1.6)); i_=cov(d+4.2)*hand; G.lay(i_,'rub2',-.35); rb=np.abs(((y/3.6)%1)-.5)*2; G.H+=i_*.35*ss(rb,.3,.6); trim(d-.8,al,hand,2.2)
    # кант вдоль большого пальца
    d,al=field(spline([(17,-60),(17,-20),(18,0),(23,18),(29,34),(33,50),(35,64)]),x,y,False); trim(d,al,hand*(y<64),2.4)
    # резиновые накладки на пальцах: гребни и две светлые клипсы
    fm=fing*dors
    L2=np.where(k==4,40.,46.); d=box(fs,fl,0,(1.5+L2)/2,4.9,(L2-1.5)/2,2.4); c=cov(d)*fm; G.hard(c); G.lay(c,'rub',1.05); G.H+=.35*c*ss(-d,0,.9); cz=cov(d+1.7)*fm; seg=np.abs(((fl/3.5)%1)-.5)*2; G.H+=cz*(.55*ss(seg,.3,.65)-.4); G.sh*=1-.35*cz*(1-ss(seg,.1,.5))
    for a in (10.,30.): q=box(fs,fl,0,a,4.3,3.5,.9); G.lay(cov(q)*fm,'clip',.75); G.H-=.55*cov(np.abs(fl-a)-.55)*cov(q)*fm
    trim(d-.9,fl,fm*(fl<L2+2),1.7)
    # кончики и бока пальцев — тёмная кожа, оверлок
    d=(51.-fl)-np.where(k==4,5.,0); G.lay(cov(d)*fm,'palm',.2); G.H+=cov(d)*fm*leather(.8); trim(d,fs,fm,1.8)
    for a in (1.,-1.): d=(np.abs(fph)-1.62)*fr; m=fing*(np.sign(fph)==a)*ss(fl,0,3)*(1-ss(ft,2.75,2.9)); trim(d,fl,m,1.9)
    # большой палец
    d=box(ts,tl,0,22.,6.3,19.,4.); m=th*ss(-np.abs(tph)+2.,0,.2); G.lay(cov(d)*m,'rub',.8); G.H+=.3*cov(d)*m*ss(-d,0,1.); seg=np.abs(((tl/4.2)%1)-.5)*2; G.H+=cov(d+2.)*m*(.5*ss(seg,.3,.65)-.35); trim(d-.9,tl+ts,m,1.8)
    d=(np.abs(tph)-1.85)*tr; m=th*ss(tl,-4,2)*(1-ss(tt,2.7,2.9)); trim(d,tl,m,1.9)
    d=43.-tl; G.lay(cov(d)*th*ss(-np.abs(tph)+2.,0,.2),'palm',.1)
    # ладонь: накладки с перфорацией
    for pts in ([(14,2),(27,8),(38,26),(42,46),(35,57),(23,50),(13,32),(9,14)],[(-34,2),(-16,2),(-11,24),(-15,48),(-35,54),(-41,30)]):
        d,al=field(spline(pts,True),x,y,True); m=pm*(~fing); G.lay(cov(d)*m,'pad',.7); G.H+=m*cov(d)*leather(.8); trim(d,al,m,1.7)
    d=box(x,y,-3.,77.,36.,11.,5.); m=pm*nf; G.lay(cov(d)*m,'pad',.6); trim(d,x+y,m,1.7)
    for cx in (-22,-3,16): G.H-=.5*np.exp(-((x-cx)/.7)**2)*cov(d+2.)*m
    pf=np.pi*fr-np.abs(fs)
    for a,b in ((2.,19.),(27.,48.)): d=box(pf,fl,0,(a+b)/2,5.4,(b-a)/2,2.5); G.lay(cov(d)*fing,'pad',.5); G.H-=.35*np.exp(-(d/.4)**2)*fing
    cy=-26.; d=cy-y; trim(y-cy-1.2,hs,np.ones(n)*(y<0),2.8); G.H+=.4*ss(-d,0,.5); G.lay(ss(d,-.15,.15),'liner'); G.sh*=1-.55*np.exp(-np.maximum(d,0)/1.6)*(d>0)
    return G
# --- рисунки ткани (свои): камуфляж пятнами-пикселями, соты, изолинии
def camo(a,b,c,d_,px=1.9):
    def f(m):
        u,v=np.floor(xs/px),np.floor(y/px); w=np.floor(z/px/2); Q=np.c_[u,v,w]*px; h=hnoise(u+w*7,v,3)*.5; r=np.stack([hexc(q) for q in (a,b,c,d_)]); i=np.zeros(m,int); i[noise(8.,21,Q)+h>.55]=1; i[noise(6.5,22,Q)+h>.9]=2; i[noise(5.,23,Q)+h>1.35]=3; return r[i].astype(np.float32)
    return f
def honey(a,b,c):
    def f(m):
        s=6.2; u,v=xs/s,y/s/np.sqrt(3); d1=np.hypot((u-np.round(u)),(v-np.round(v))*np.sqrt(3)); u2,v2=u-.5,v-.5; d2=np.hypot(u2-np.round(u2),(v2-np.round(v2))*np.sqrt(3)); A=np.where(d1<d2,np.round(u)*13.+np.round(v)*7,np.round(u2)*5.+np.round(v2)*31+.5); px_=np.where(d1<d2,u-np.round(u),u2-np.round(u2)); py=np.where(d1<d2,(v-np.round(v)),(v2-np.round(v2)))*np.sqrt(3); e=.5-np.maximum(np.abs(px_),np.abs(px_)*.5+np.abs(py)*.866); r=hnoise(A,A*.37,9)[:,None]; C=mix(hexc(a),hexc(b),ss(r,.25,.95)); return mix(hexc(c)*np.ones((m,3)),C,ss(e,.03,.07)[:,None])
    return f
def topo(a,b,c):
    def f(m): q=noise(15.,31)*2.3+.25*noise(6.,32); l=np.abs(((q*1.25)%1)-.5); w=np.abs(((q*1.25/4)%1)-.5)*4; C=mix(hexc(a),hexc(b),ss(q,-3,3.)[:,None]); return mix(hexc(c)*np.ones((m,3)),C,ss(l,.05,.11)[:,None])
    return f
S=lambda fab,rub,rub2,trim,palm,pad,logo,clip,r=.62: dict(fab=dict(c=fab,r=.86,w=.25),rub=dict(c=rub,r=r,w=.3),rub2=dict(c=rub2,r=r+.05,w=.3),trim=dict(c=trim,r=.85,w=.3),palm=dict(c=palm,r=.5,w=.55),pad=dict(c=pad,r=.55,w=.55),logo=dict(c=logo,r=.5),clip=dict(c=clip,r=.45,w=.3),thread=dict(c=trim,r=.7),liner=dict(c='#17181a',r=.9))
SK={'tactical':S(camo('#5b6138','#3c4226','#857f54','#272a1c'),'#646b3c','#4b5130','#2b2b20','#2f2419','#3e3021','#a5a374','#8f8a62'),'spec-amber':S(honey('#d98414','#f2b03c','#1c1d1f'),'#dc8a16','#2a2b2e','#1b1c1e','#1e1f21','#2d2e31','#e9a13a','#b9bdc3',.5),'spec-violet':S(topo('#33225e','#6b45c4','#b8a4f2'),'#5f3bb0','#2a2140','#1b1924','#1c1a22','#2b2733','#c9b8ff','#9d95b5',.5)}
if __name__=='__main__': os.makedirs(out,exist_ok=True); bake(make(),out,'spec',{a:b for a,b in SK.items() if not only or a in only})
