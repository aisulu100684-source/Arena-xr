from gb import *
out=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None
dors=ss(-side,-.15,.1); fing=(k>=1)&(k<=4); th=(k==5); pm=ss(side,.02,.10); nf=(~fing)&(~th)
def make():
    G=Glove(); G.lay(np.ones(n),'lea'); G.H+=leather(1.); G.lay(pm,'palm')
    hand=dors*nf
    # боковина у мизинца и клин у большого пальца — другая кожа
    d,al=field(spline([(-20,-60),(-22,-20),(-27,10),(-32,40),(-33,66)]),x,y,False); d=d*np.where(d[np.argmin(np.hypot(x+10,y-20)+1e3*(side>0))]<0,1,-1); c=cov(-d)*hand*cov(y-70,.5); G.lay(c,'dark'); G.seam(d,al,hand*(y<66)*(y>-2),gap=1.9)
    # цветная полоса-росчерк поперёк тыла
    d,al=field(spline([(-37,37),(-22,47),(-4,53),(14,52),(31,44),(15,47.5),(-4,46.5),(-22,40)],True),xs,y,True); c=cov(d)*hand; G.lay(c,'strip',.25); q=np.exp(-((d-.7)/.55)**2)*hand; G.H+=.4*q; G.lay(np.clip(q*1.1,0,1),'dark'); d1,al1=field(spline([(-42,30),(-22,41),(-4,47.5),(14,48.5),(33,42)]),xs,y,False); G.stitch(d1-3.6,al1,hand)
    # щиток на костяшках: литая накладка с двумя пологими выпуклостями и рамкой
    sh=straight([(-41,60),(-33,57),(-8,62),(16,65),(30,70),(34,80),(29,91),(9,93),(-15,92),(-37,86),(-43,74)],r=6.); d,al=field(sh,xs,y,True); m=nf*ss(-side,-.35,.0); inn=-d; frame=ss(inn,0,1.2); G.hard(cov(d)*m); G.lay(cov(d)*m,'shield'); base=1.5*frame+.5*ss(inn,1.,5.)
    for cx,cy,rx,ry,h in ((-26.5,74.5,10.5,10.,1.35),(2.,79,14.5,9.5,1.5),(25.5,80.5,6.,8.,1.1)):
        e=np.hypot((xs-cx)/rx,(y-cy)/ry)**1; r4=(np.abs((xs-cx)/rx)**3+np.abs((y-cy)/ry)**3)**(1/3); base+=h*(1-ss(r4,.55,1.))-.45*np.exp(-((r4-1.06)*6.)**2)*ss(inn,1.,3.)
    G.H+=cov(d)*m*base; G.H-=.5*np.exp(-((d-.3)/.5)**2)*m; G.sh*=1-.45*np.exp(-np.maximum(d,0)/1.3)*(d>0)*m; G.stitch(d-2.,al,m)
    # прорези-вентиляция у запястья на боковине
    for i in range(6): e=box(xs*np.cos(.0)+y*.0,y,-29.,-1.+i*3.4,6.5-.35*i,.62,.6); G.lay(cov(e)*hand,'gap',-.7); G.H+=.3*np.exp(-((e-.7)/.5)**2)*hand
    # манжета с застёжкой
    cy=-25.; cu=np.where(True,-9.5+2.*np.cos(hp),0); c=cov(y-cu); G.lay(c,'cuff',.55); q=np.exp(-((y-cu+.6)/.8)**2); G.H+=.35*q; G.stitch(y-cu+2.4,hs,np.ones(n)); G.stitch(y-cy-2.5,hs,np.ones(n)*(y<0))
    d,al=field(straight([(-2,-23.5),(-2,-11.5),(60,-10.),(60,-21.5)],r=3.5),hs,y,True); G.lay(cov(d),'strap',.8); G.H+=cov(d)*(.30*ss(-d,0,1.)+.12*knit(hs,y,1.5)*ss(-d,1.5,2.2)); G.stitch(d+1.6,al,np.ones(n)); G.sh*=1-.5*np.exp(-np.maximum(d,0)/1.2)*(d>0)
    e=box(hs,y,6.5,-17.3,5.,3.3,1.); G.lay(cov(e),'strip',.45); G.lay(cov(e+1.3),'strap',-.3)
    # пальцы: указательный — светлая вставка с шевроном; средний и безымянный — резиновые рамки; мизинец — гармошка
    fm=fing*dors
    G.lay(cov(np.maximum(np.abs(fs)-6.3,np.abs(fl-25.)-22.5),.3)*(k==1)*dors,'light',.25); d=box(fs,fl,0,25.,6.3,22.5,3.); G.seam(d,fl+fs,(k==1)*dors,gap=1.7,roll=.3)
    for j in range(3): w=np.abs(fl-13.5-j*4.2+np.abs(fs)*.75)-.95; G.lay(cov(np.maximum(w,np.abs(fs)-4.))*(k==1)*dors,'strip' if j==1 else 'dark',.22)
    for kk in (2,3):
        for a,b in ((8.,19.5),(29.,42.)):
            d=box(fs,fl,0,(a+b)/2,5.4,(b-a)/2,2.); m=(k==kk)*dors; G.hard(cov(d)*m); G.lay(cov(d)*m,'shield',1.15); G.H+=m*cov(d)*.35*ss(-d,0,1.1); i_=box(fs,fl,0,(a+b)/2,2.7,(b-a)/2-2.7,1.2); G.lay(cov(i_)*m,'pad',-1.); G.H-=.35*np.exp(-((d-.3)/.45)**2)*m; G.stitch(d-1.6,fl+fs,m)
    for kk,(a,b) in ((4,(6.,19.)),(1,(-99,-99)),(4,(28.,37.))): u=ss(fl,a,a+1)*(1-ss(fl,b-1,b)); G.H+=(k==kk)*dors*u*(.75*np.abs(np.sin(np.pi*(fl-a)/3.1))**.7-.2); G.sh*=1-(k==kk)*dors*u*.4*(1-np.abs(np.sin(np.pi*(fl-a)/3.1)))**2
    # усиленные кончики
    d=(50.5-fl); d=np.where(k==4,d-5,d); G.lay(cov(d)*fm,'dark',.25); G.seam(d,fs,fm,gap=1.5,roll=.3)
    for a in (1.,-1.): d=(np.abs(fph)-1.66)*fr; m=fing*(np.sign(fph)==a)*ss(fl,0,3)*(1-ss(ft,2.7,2.9)); G.H+=m*.45*np.exp(-(d/.6)**2); G.stitch(d-1.5,fl,m*.8)
    # большой палец: накладка
    d=box(ts,tl,0,31.,5.6,13.,3.5); m=th*ss(-np.abs(tph)+2.,0,.2); G.lay(cov(d)*m,'dark',.5); G.seam(d,tl+ts,m,gap=1.7); 
    for j in range(4): G.H-=.35*np.exp(-((tl-24.-j*3.6)/.5)**2)*cov(d+1.8)*m
    d=(np.abs(tph)-1.75)*tr; m=th*ss(tl,-4,2)*(1-ss(tt,2.7,2.9)); G.H+=m*.45*np.exp(-(d/.6)**2)
    # ладонь: мягкие подушки, тиснение
    for pts in ([(15,4),(27,10),(37,26),(41,44),(34,56),(22,50),(13,32),(10,14)],[(-34,4),(-14,4),(-10,26),(-15,54),(-35,60),(-41,34)]):
        d,al=field(spline(pts,True),x,y,True); m=pm*(~fing); G.lay(cov(d)*m,'palm2',.9); G.H+=m*cov(d)*.5*ss(-d,0,4); G.seam(d,al,m,gap=1.7,roll=.2)
    d=box(x,y,-3.,80.,35.,7.5,4.); m=pm*nf; G.lay(cov(d)*m,'palm2',.6); hx=np.abs(((x/3.4)%1)-.5); G.H-=m*cov(d+1.5)*.5*np.exp(-((hx*3.4)/.5)**2); G.seam(d,x+y,m,gap=-1.6)
    pf=np.pi*fr-np.abs(fs)
    for a,b in ((2.,19.),(27.,47.)): d=box(pf,fl,0,(a+b)/2,5.2,(b-a)/2,3.); G.lay(cov(d)*fing,'palm2',.45); G.H-=.35*np.exp(-(d/.4)**2)*fing
    d=cy-y; G.H+=.4*ss(-d,0,.5); G.lay(ss(d,-.15,.15),'liner'); G.H+=ss(d,0,.3)*.1*knit(hs,y,1.6); G.sh*=1-.55*np.exp(-np.maximum(d,0)/1.6)*(d>0)
    return G
S=lambda lea,dark,palm,palm2,strip,light,cuff,strap,thr,shield='#141518',pad='#24262a': dict(lea=dict(c=lea,r=.46,w=.6),dark=dict(c=dark,r=.5,w=.5),palm=dict(c=palm,r=.62,w=.4),palm2=dict(c=palm2,r=.55,w=.5),strip=dict(c=strip,r=.45,w=.3),light=dict(c=light,r=.5,w=.5),shield=dict(c=shield,r=.3,w=.35),pad=dict(c=pad,r=.75),gap=dict(c='#060606',r=.9),cuff=dict(c=cuff,r=.6,w=.4),strap=dict(c=strap,r=.8,w=.3),thread=dict(c=thr,r=.7),liner=dict(c='#17181a',r=.9))
SK={'moto':S('#3a3e45','#1c1d20','#232529','#2f3237','#ef8418','#555b64','#232529','#17181a','#8d939b'),'moto-ice':S('#cfd6dc','#22252a','#b9c0c7','#8f98a2','#2b7ad2','#eef1f4','#262a30','#1b1e23','#7fa9dc'),'moto-lava':S('#74181b','#1a1516','#241c1d','#4b1517','#f0bd2c','#2a2122','#1d1819','#131112','#d8a93a')}
if __name__=='__main__': os.makedirs(out,exist_ok=True); bake(make(),out,'moto',{a:b for a,b in SK.items() if not only or a in only})
