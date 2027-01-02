from gb import *
out=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None
dors=ss(-side,-.15,.1); fing=(k>=1)&(k<=4); th=(k==5)
def make(pat):
    G=Glove(); pm=ss(side,.02,.10); G.lay(np.ones(n),'lea'); G.H+=leather(1.)
    G.lay(pm*(1-.0*th),'palm')
    # лёгкая припухлость кожи на фалангах, мягкие сгибы
    for c in (1.,2.): G.H-=.22*np.exp(-((ft-c)*25/1.1)**2)*fing*dors*(.6+.4*np.sin(fs*1.3)); 
    G.H+=.25*fing*dors*np.sin(np.pi*np.clip(ft%1,0,1))**2
    # тыл: вставка от манжеты до костяшек, заходит на бок
    e1,a1=field(spline([(-52,66),(-38,68),(-20,71),(0,72),(18,69),(30,60),(40,46)]),x,y,False); up=e1*np.where(e1[np.argmin(np.hypot(x,y-30)+1e3*(side>0))]<0,1,-1)
    # граница у большого пальца и на ладонной стороне
    e2,a2=field(spline([(19,-60),(18,-20),(19,0),(24,18),(30,34),(37,52)]),x,y,False); e2=e2*np.where(e2[np.argmin(np.hypot(x,y-30)+1e3*(side>0))]<0,1,-1); edge=np.where(side<0.15,e2,9); wrap=(side-.35)*14
    sd=inter(up,np.where(x>0,edge,-9),wrap); sd=np.where(th|fing,9,sd); inb=cov(sd)
    if pat=='weave':   # косая плетёнка полосками 7 мм
        u,v=(xs+y)/np.sqrt(2)/5.6,(y-xs)/np.sqrt(2)/5.6; iu,iv=np.floor(u),np.floor(v); o=(iu+iv)%2; fu,fv=u-iu-.5,v-iv-.5; a,b=np.where(o>0,fu,fv),np.where(o>0,fv,fu); hh=.55*np.cos(np.pi*b*.98)**.6*(1-.25*(2*a)**2)*ss(.5-np.maximum(abs(a),abs(b)),.0,.09); G.lay(inb,'back',-.2); G.H+=inb*hh; G.lay(inb*(o>0),'back2'); G.lay(inb*(1-ss(.5-np.maximum(abs(fu),abs(fv)),.0,.07))*.8,'gap')
    if pat=='quilt':   # стёганый ромб со строчкой
        u,v=(xs+y*.8)/9.,(xs-y*.8)/9.; fu,fv=np.abs(u-np.floor(u)-.5),np.abs(v-np.floor(v)-.5); e=np.minimum(.5-fu,.5-fv)*9*.78; G.lay(inb,'back',-.1); G.H+=inb*(1.05*ss(e,0,3.1)-.3*np.exp(-(e/.4)**2)); G.H+=inb*leather(.5)
        for f_,al in ((.5-fu,(xs-y*.8)),(.5-fv,(xs+y*.8))): G.stitch(f_*9*.78,al,inb,pitch=2.4,w=.34,mat='back2')
    if pat=='tweed':   # ёлочка
        u=xs/5.; iu=np.floor(u); fu=np.abs(u-iu-.5)*2; w=(y+fu*5.2*np.where(True,1,1))/2.1; t=.5+.5*np.sin(2*np.pi*w); G.lay(inb,'back',-.15); G.H+=inb*(.22*t+.12*weave(UU,VV,.8)); G.lay(inb*ss(t,.45,.62),'back2'); G.lay(inb*.55*(hnoise(np.floor(UU/.7),np.floor(VV/1.1),4)>.82),'gap')
    G.seam(sd,np.where(np.abs(up)<np.abs(edge),a1,a2),(1-ss(side,.05,.3))*(~th)*(~fing)*(y>-14),gap=-2.0,roll=.0,groove=.55); q=np.exp(-((sd-1.1)/.9)**2)*(1-ss(side,.1,.35))*(~fing); G.H+=.45*q
    # перфорация: три ряда на пальце, в шахматку
    for lo,hi_ in ((3.,23.),(28.,50.)):
        for j,c in enumerate((-3.6,0.,3.6)):
            v=(fl-(1.9 if j==1 else 0))/3.8; d=np.hypot(fs-c,(v-np.round(v))*3.8); cy=np.round(v)*3.8+(1.9 if j==1 else 0); on=fing*(cy>lo)*(cy<hi_)*dors; h_=cov(d-.55,.2)*on; G.lay(h_,'hole',-.6); G.H+=.12*np.exp(-((d-.95)/.3)**2)*on
    for c in (-3.5,1.0): v=tl/3.8; d=np.hypot(ts-c,(v-np.round(v))*3.8); cy=np.round(v)*3.8; on=th*(cy>6)*(cy<40)*ss(-np.abs(tph)+1.3,0,.1); G.lay(cov(d-.55,.2)*on,'hole',-.6)
    # боковые швы пальцев — кожа с изнанкой наружу
    for a in (1.,-1.): d=(np.abs(fph)-1.62)*fr; m=fing*(np.sign(fph)==a)*ss(fl,0,3)*(1-ss(ft,2.7,2.9)); G.H+=m*(.42*np.exp(-(d/.55)**2)); G.stitch(d-1.5,fl,m*.9,pitch=2.3)
    d=(np.abs(tph)-1.7)*tr; m=th*ss(tl,-4,2)*(1-ss(tt,2.7,2.9)); G.H+=m*.42*np.exp(-(d/.55)**2); G.stitch(d-1.5,tl,m*.9,pitch=2.3)
    # сетка в развилке большого пальца
    d,al=field(spline([(20,38),(32,46),(40,60),(36,72),(28,74),(22,56)],True),x,y,True); c=cov(d)*pm*(~fing); G.lay(c,'mesh',-.25); hx=np.minimum(np.abs(np.sin(np.pi*UU/1.6)),np.abs(np.sin(np.pi*(VV/1.6)))); G.H+=c*.5*(1-ss(hx,.2,.6)); G.lay(c*ss(hx,.45,.7),'gap'); G.seam(d,al,pm*(~fing),gap=-1.9,roll=.3)
    # ладонь: шов по линии жизни и поперечный
    for pts in ([(8,-60),(7,-15),(6,8),(8,26),(16,42),(24,56)],[(-44,74),(-25,78),(0,79),(20,77),(33,70)]): d,al=field(spline(pts),x,y,False); G.seam(d,al,pm*(~th)*(~fing),gap=2.)
    # подгиб у запястья: край перчатки и ремешок
    cy=-27.; d=cy-y; G.H-=.5*ss(d,-.1,.5)*0; G.stitch(y-(cy+3.2),hs,np.ones(n)*(y<0)); G.stitch(y-(cy+5.),hs,np.ones(n)*(y<0)); G.H+=.5*ss(-d,0,.4)*(1-ss(-d,2.,6.))+.5*ss(-d,0,.5)
    G.lay(ss(d,-.15,.15),'liner'); G.H+=ss(d,0,.3)*(.10*knit(hs,y,1.6)); G.sh*=1-.55*np.exp(-np.maximum(d,0)/1.6)*(d>0)
    return G
S=lambda lea,palm,back,back2,thr,mesh,r=.36,gap='#0b0a0a',rb=.5: dict(lea=dict(c=lea,r=r,w=.75),palm=dict(c=palm,r=.55,w=.6),back=dict(c=back,r=rb,w=.4),back2=dict(c=back2,r=rb,w=.4),gap=dict(c=gap,r=.85),hole=dict(c='#050505',r=.9),mesh=dict(c=mesh,r=.6),thread=dict(c=thr,r=.7),liner=dict(c='#17181a',r=.9))
SK=dict(cognac=('tweed',S('#7a4522','#5d3820','#b79f78','#5a4632','#d9b98a','#4b3a2a',gap='#8c2f1c',rb=.85)),noir=('weave',S('#1b1b1e','#131315','#34363b','#1c1c1f','#b0202c','#7d1420',r=.38,rb=.36)),emerald=('quilt',S('#0f4634','#0b3226','#0e3d2e','#cda64e','#cda64e','#1b2a24',r=.42,rb=.42)))
if __name__=='__main__':
    os.makedirs(out,exist_ok=True)
    for a,(p,m) in SK.items():
        if not only or a in only: bake(make(p),out,'driver-'+p,{a:m})
