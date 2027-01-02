from gb import *
out=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None
fing=(k>=1)&(k<=4); th=(k==5); nf=(~fing)&(~th); dors=ss(-side,-.15,.1)
def make():
    G=Glove(); G.lay(np.ones(n),'under'); G.H+=.16*weave(UU,VV,1.3)
    L0=per/2; ph=hs/per   # −.5..+.5 вокруг ладони
    top=np.full(n,-9.,np.float32)
    def strip(d,hw,al,m,mat,h,seed,frame=True):   # лента: d — поперёк, al — вдоль; ложится поверх прежних
        d=d+.45*noise(9.,60+seed)+.12*noise(2.,80+seed); e=np.abs(d)-hw; c=cov(e,.16)*m; lvl=blur(G.H,2.2); un=mix(G.H,lvl,.75); edge=ss(-e,0,1.3); fold=.20*np.sin(d/hw*4.3+noise(16.,90+seed)*1.6)*ss(-e,.5,3)+.13*noise(5.,95+seed); G.H=mix(G.H,un+h*(.55+.45*edge)+fold,c); G.L.append((c.astype(np.float32),mat))
        G.sh*=mix(1-.5*np.exp(-np.maximum(e,0)/1.5)*(e>0)*m,1,c); G.sh=mix(G.sh,1-.10*np.exp(-(e/.5)**2),c); G.H+=c*(.5*leather(1.) if mat!='under' else .16*weave(d,al,1.1)); q=np.exp(-((e+.45)/.33)**2)*m*ss(np.abs(((al/.9)%1)-.5),.1,.35); G.L.append(((q*.35).astype(np.float32),mat+'e'))
    # ткань у основания пальцев и запястья
    zz=ss(-np.abs(z-0),-99,0)
    for i,y0 in enumerate((98.,)): strip(y-y0-1.5*np.sin(x/7.),6.5,x,(~th)*ss(1.-0*x,0,1),'under',.5,1+i)
    strip(y+22.+1.2*np.cos(hp),7.,hs,nf*1.,'under',.5,4)
    # витки: наклонные ленты вокруг кисти, через один в другую сторону; на большом пальце — свои
    A=np.cos(hp-.5); B=np.cos(hp+.9)
    seq=[(6.,11.,A,9.,'band'),(76.,-9.,B,9.5,'band'),(22.,12.,A,9.,'band'),(58.,-15.,B,9.5,'band'),(-9.,5.,A,8.,'band'),(40.,16.,A,9.5,'band'),(88.,4.,B,7.5,'band'),(30.,-19.,B,9.,'band'),(70.,15.,A,8.5,'band'),(10.,-8.,B,8.,'band')]
    for i,(y0,a,f,hw,mat) in enumerate(seq): strip(y-y0-a*f,hw,hs,(~fing)*(1-th*ss(tl,-3,2)),mat,.62,10+i)
    for i,(t0,a) in enumerate(((2.,3.),(12.,-3.5),(21.,3.))): strip(tl-t0-a*np.cos(tph-.4),6.6,ts,th*1.+(~th)*(~fing)*0,'band' if i else 'band',.55,30+i)
    strip(tl-28.5,2.6,ts,th*1.,'under',.35,35)
    # хвост бинта с надрывом поверх тыла
    u=(xs*.83+y*.55),(-xs*.55+y*.83); strip(u[1]-22.,6.2,u[0],dors*nf*ss(u[0],-22.,-21.)*(1-ss(u[0]+1.2*np.sin(u[1]*3.1),33.,33.6)),'band',.6,40)
    # первая фаланга обмотана тканью: рваный край
    for i,(a,b) in enumerate(((3.,5.5),(9.,4.6))): strip(fl-a-1.1*np.cos(fph+kk_*1.3),b,fs,fing*1.,'under' if i else 'band',.5,50+i)
    cut=13.2+.35*noise(1.3,70)+1.0*np.cos(fph+kk_); d=np.where(fing,fl-cut,np.where(th,tl-30.5-.3*noise(1.3,71),-9)); c=ss(d,-.15,.15); G.sh*=1-.5*np.exp(-np.maximum(d,0)/1.5)*(d>0); bare(G,c)
    # запястье: край бинта, дальше кожа
    d=-28.5-y+.3*noise(1.5,72); c=ss(d,-.15,.15)*(k==0); G.H*=1-c; G.lay(c,'skin',-.6); G.sh*=1-.5*np.exp(-np.maximum(d,0)/1.5)*(d>0)
    return G
kk_=k.astype(np.float32)
def old(a,b,s=1.): return lambda m:mix(hexc(a),hexc(b),np.clip(.5+.35*s*noise(7.,51)+.2*noise(2.,52)+.10*GR,0,1)[:,None]).astype(np.float32)
def lin_(a,b,c): return lambda m:mix(old(a,b)(m),hexc(c)*np.ones((m,3)),(ss(np.abs(((y+15.*np.cos(hp-.5))/17.)%1-.5),.43,.455)*.9)[:,None]).astype(np.float32)
def blot(a,b,c): 
    def f(m): q=noise(10.,53)+.35*noise(4.,54); return mix(mix(hexc(a),hexc(b),ss(q,.15,.25)[:,None]),hexc(c),ss(q,-.75,-.85)[:,None]).astype(np.float32)
    return f
S=lambda band,under,edge,r: dict(band=dict(c=band,r=r,w=.55),under=dict(c=under,r=.9,w=.1),bande=dict(c=edge,r=.8,w=0),undere=dict(c='#efe7d4',r=.95,w=0),**SKM)
SK={'wrap-leather':S(old('#3f2a1d','#75523a'),old('#b9ad93','#ddd2ba'),'#8f6b4e',.52),'wrap-linen':S(lin_('#bdb298','#e3dac5','#9c2f27'),old('#a59b83','#cdc3ab'),'#f0e9d8',.9),'wrap-ash':S(blot('#33373c','#62696f','#17191b'),old('#26282b','#3a3d41'),'#7c838a',.75)}
if __name__=='__main__': os.makedirs(out,exist_ok=True); bake(make(),out,'wrap',{a:b for a,b in SK.items() if not only or a in only})
