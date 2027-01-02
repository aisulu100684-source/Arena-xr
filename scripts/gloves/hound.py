from gb import *
out=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None
fing=(k>=1)&(k<=4); th=(k==5); nf=(~fing)&(~th); dors=ss(-side,-.15,.1); pm=ss(side,.02,.10); hand=dors*nf; kk_=k.astype(np.float32)
def scales(u,v,p=4.0):   # змеиная кожа: ромбовидные чешуйки внахлёст
    v=v/(p*1.15); r=np.floor(v); o=np.full(len(u),9.); H_=np.zeros(len(u))
    a,b_=u/p,v; best=np.full(len(u),1e9); cid=np.zeros(len(u))
    for dr in (0,1):
        rr=np.floor(b_)+dr; cu=np.round(a-.5*(rr%2))+.5*(rr%2); d=np.abs(a-cu)*1.0+np.abs(b_-rr)*.92; z_=d<best; best=np.where(z_,d,best); cid=np.where(z_,cu*17+rr*5,cid)
    return 1-best/.98,cid
def make(kind):
    G=Glove(); G.lay(np.ones(n),'lea'); G.H+=leather(1.25)+.12*noise(5.,61); G.H-=.20*np.clip(CZ-.8,0,2)
    # боковые вставки: чешуя
    d0,a0=field(spline([(14,-60),(13,-20),(13,0),(17,24),(23,44),(30,60)]),x,y,False); d0=d0*np.where(d0[np.argmin(np.hypot(x,y-30)+1e3*(side>0))]<0,1,-1)
    sc,cid=scales(xs,y); zone=cov(-d0-.0)*ss(-side,-.55,-.3)*(~fing)*(y<62)*(y>-9)*(1-th*ss(tl,12.,12.4))
    d1,a1=field(spline([(-44,64),(-20,66),(0,67),(22,64),(33,58)]),xs,y,False); d1=d1*np.where(d1[np.argmin(np.hypot(x,y-30)+1e3*(side>0))]<0,1,-1)
    kn=cov(-d1)*nf*ss(-side,-.4,-.1)*cov(y-97,.5)   # полоса над костяшками
    for c,(d,al) in ((zone,(d0,a0)),(kn,(d1,a1))): G.H*=1-c; G.lay(c,'alt'); G.H+=c*(.55*ss(sc,.02,.5)+.1*sc); G.sh*=1-.45*c*(1-ss(sc,.0,.16)); G.seam(d,al,(nf if c is kn else ~fing)*ss(-side,-.3,0)*((y>-9)&(y<66) if c is zone else 1.),gap=2.,roll=.55)
    # накладка на тыле с заклёпками по краю
    cx,cy_=-5.,33.; pl=straight([(-27,8),(17,8),(21,30),(21,48),(8,61),(-22,61),(-32,48),(-32,26)],r=5.); d,al=field(pl,xs,y,True); c=cov(d)*hand; G.H*=1-.75*c; G.lay(c,'plate',1.15); G.H+=.35*c*ss(-d,0,1.2)+.25*c*ss(-d,5,12); G.sh*=1-.45*np.exp(-np.maximum(d,0)/1.3)*(d>0)*hand; G.stitch(d+1.7,al,hand)
    def stud(u,v,m,s=2.5,h=2.1,mat='stud'):
        if kind=='hound': q=np.maximum(np.abs(u+v),np.abs(u-v))/1.25; q=np.maximum(np.abs(u),np.abs(v)) ; e=q-s; hh=h*np.clip(1-q/s,0,1)+.25
        else: q=np.hypot(u,v); e=q-s; hh=h*np.sqrt(np.clip(1-(q/s)**2,0,1))+.15
        c=cov(e,.15)*m; G.H=G.H*(1-c)+c*(blur(G.H,1.5)+hh); G.lay(c,mat); G.H-=.3*np.exp(-((e-.25)/.35)**2)*m; G.sh*=1-.55*np.exp(-np.maximum(e,0)/.9)*(e>0)*m
    C=straight([(-22.5,12.5),(12.5,12.5),(16.5,30),(16.5,46),(6,56.5),(-20,56.5),(-27.5,46),(-27.5,27)],step=.1); L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]
    for q in np.linspace(0,L_[-1],14,endpoint=False): px_,py=np.interp(q,L_,C[:,0]),np.interp(q,L_,C[:,1]); stud(xs-px_,y-py,hand,1.9,1.5)
    # эмблема — литой металл
    em=emblem('wolf-head' if kind=='hound' else 'hydra',xs,y,cx-.5,34.5,31.); c=cov(em,.15)*hand; G.H=G.H*(1-c)+c*(blur(G.H,2.)+.35+1.25*ss(-em,0,1.15)+.5*ss(-em,.9,3.2)); G.lay(c,'emb'); G.sh*=1-.6*np.exp(-np.maximum(em,0)/.9)*(em>0)*hand
    # костяшки: по одной заклёпке и на первых фалангах
    for px_,py in ((-34.,76.),(-15.,81.5),(3.5,84.5),(21.,83.)): stud(xs-px_,y-py,nf*dors,3.1,2.4)
    for a,m in ((8.,fing),): stud(fs,fl-a,m*dors,2.3,1.8)
    # ремень на запястье с клапаном и кнопкой
    c=cov(np.abs(y+17.5+.8*np.cos(hp))-9.2); G.H*=1-.6*c; G.lay(c,'belt',1.0); G.H+=c*.35*ss(-(np.abs(y+17.5)-9.2),0,1.2); G.stitch(np.abs(y+17.5+.8*np.cos(hp))-7.4,hs,np.ones(n)); G.sh*=1-.45*np.exp(-np.maximum(np.abs(y+17.5)-9.2,0)/1.3)*(np.abs(y+17.5)>9.2)*(y>-27)
    d,al=field(straight([(-90,-26.2),(-90,-8.8),(-4,-8.8),(3,-13),(3,-22),(-4,-26.2)],r=3.),hs,y,True); c=cov(d); G.lay(c,'flap',1.1); G.H+=.35*c*ss(-d,0,1.2); G.stitch(d+1.7,al,np.ones(n)); G.sh*=1-.5*np.exp(-np.maximum(d,0)/1.2)*(d>0)*(y>-27); q=np.hypot(hs+5.,y+17.5); c=cov(q-4.1,.15); G.H=G.H*(1-c)+c*(blur(G.H,2.)+.9*np.sqrt(np.clip(1-(q/4.5)**2,0,1))+.5-.35*np.exp(-((q-2.6)/.4)**2)); G.lay(c,'snap'); G.sh*=1-.6*np.exp(-np.maximum(q-4.1,0)/.9)*(q>4.1)
    # ладонь: морщинистая кожа, швы
    for pts in ([(8,-8),(8,8),(10,26),(18,42),(27,56)],[(-44,70),(-25,74),(0,75),(20,73),(33,66)]): d,al=field(spline(pts),x,y,False); G.seam(d,al,pm*nf,gap=2.,roll=.45)
    for i,y0 in enumerate((20.,44.,60.)): G.H-=.45*np.exp(-((y-y0-5*np.sin(x/13.+i)-noise(9.,70+i)*2)/.8)**2)*pm*nf
    for a in (1.,-1.): d=(np.abs(fph)-1.62)*fr; m=fing*(np.sign(fph)==a)*ss(fl,0,2); G.H+=m*.5*np.exp(-(d/.6)**2)
    # обрез пальцев: подвёрнутый толстый край
    cut=np.where(fing,20.+1.2*np.cos(fph),0.); ln=np.where(fing,fl,np.where(th,tl,-99)); cut=np.where(th,22.5+1.0*np.cos(tph),cut); d=ln-cut; m=(fing|th)*1.; G.H+=m*(1.0*np.exp(-((d+1.5)/1.25)**2)-.35*np.exp(-((d+3.6)/.45)**2)); G.stitch(d+4.6,np.where(th,ts,fs),m)
    c=ss(d,-.15,.15)*m; G.sh*=1-.6*np.exp(-np.maximum(d,0)/1.6)*(d>0)*m; bare(G,c)
    d=-27.5-y; G.lay(ss(d,-.15,.15)*nf,'liner'); G.sh*=1-.55*np.exp(-np.maximum(d,0)/1.6)*(d>0)
    return G
def pat(a,b,c=None): return lambda m:mix(hexc(a),hexc(b),np.clip(.5+.45*noise(6.,55)+.35*(hnoise(scales(xs,y)[1],scales(xs,y)[1]*.3,2)-.5),0,1)[:,None]).astype(np.float32)
S=lambda lea,plate,alt,belt,flap,metal,thr,mr=.22,r=.42: dict(lea=dict(c=lea,r=r,w=.9),plate=dict(c=plate,r=r-.02,w=.9),alt=dict(c=alt,r=.38,w=.5),belt=dict(c=belt,r=r,w=.9),flap=dict(c=flap,r=r,w=.9),stud=dict(c=metal,r=mr,m=1.),emb=dict(c=metal,r=mr+.05,m=1.),snap=dict(c=metal,r=mr+.05,m=1.),thread=dict(c=thr,r=.75),liner=dict(c='#17181a',r=.9),**SKM)
SK={'hound':{'hound-bronze':S('#4a2c19','#2a1a11','#6b4a2c','#2e1c12','#5a351d','#d8a648','#b58a55'),'hound-steel':S('#1b1b1e','#131315','#571318','#17171a','#4d1216','#cfd3da','#77262c')},
 'hydra':{'hydra-jade':S('#1a1b1c','#121314',pat('#0f4430','#2f8a60'),'#151617','#174a36','#d9ae52','#3b7a5c'),'hydra-ocean':S('#1b2a47','#121c30',pat('#31506f','#8fa9bd'),'#14203a','#101418','#d3d9e0','#5f7fae')}}
if __name__=='__main__':
    os.makedirs(out,exist_ok=True)
    for a,q in SK.items():
        q={i:j for i,j in q.items() if not only or i in only}
        if q: bake(make(a),out,a,q)
