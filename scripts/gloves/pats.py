# pats.py — рисунки для перчаток (все свои): функции цвета по точкам кисти, мм
from gb import *
from PIL import ImageFilter
from scipy.spatial import cKDTree
one=lambda c:hexc(c) if isinstance(c,str) else c
def memo(f):
    b=[]
    def g_(m):
        if not b: b.append(f(m).astype(np.float32))
        return b[0]
    return g_
def times(f,k_,add=0.): return lambda m:f(m)*k_+add
def pal(cols): return np.stack([hexc(c) for c in cols])
def over(C,c,a): return C+(one(c)-C)*np.asarray(a)[:,None]
def ramp(t,cols):   # плавный переход по списку цветов, t 0..1
    A=np.stack([hexc(c)**.5 for c in cols]); u=np.clip(t,0,1)*(len(A)-1); i=np.minimum(u.astype(int),len(A)-2); w=(u-i)[:,None]; return (A[i]*(1-w)+A[i+1]*w)**2
_v={}
def vor(sp,seed=0,jit=.9):   # ячейки: номер, расстояние до центра и до границы
    if (sp,seed) not in _v:
        r=np.random.default_rng(seed); lo=P.min(0)-2*sp; hi_=P.max(0)+2*sp; G_=np.stack(np.meshgrid(*[np.arange(a,b_,sp) for a,b_ in zip(lo,hi_)],indexing='ij'),-1).reshape(-1,3); G_=G_+r.uniform(-.5,.5,G_.shape)*sp*jit; d,i=cKDTree(G_).query(P,k=2); e=(d[:,1]**2-d[:,0]**2)/(2*np.linalg.norm(G_[i[:,1]]-G_[i[:,0]],axis=1)+1e-9); _v[(sp,seed)]=(i[:,0],d[:,0],e,r.random(len(G_))[i[:,0]])
    return _v[(sp,seed)]
# холст: рисуем в мм на плоскости тыла и переносим на кисть
SC=10; X0,X1,Y0,Y1=-75,75,-60,200
def canvas(draw,blur_=.0):
    def f(m):
        I=Image.new('RGB',((X1-X0)*SC,(Y1-Y0)*SC)); d=ImageDraw.Draw(I); draw(d,lambda a,b_:((a-X0)*SC,(Y1-b_)*SC),np.random.default_rng(5),I)
        A=lin(np.asarray(I.filter(ImageFilter.GaussianBlur(.5+blur_*SC))).astype(np.float32)/255); u,v=(xs-X0)*SC,(Y1-y)*SC; return np.stack([map_coordinates(A[...,i],[v,u],order=1,mode='reflect') for i in range(3)],1)
    return memo(f)
def poly(d,T,pts,c): d.polygon([T(*p) for p in pts],fill=c)
def line(d,T,pts,c,w): q=[T(*p) for p in pts]; d.line(q,fill=c,width=int(w*SC),joint='curve'); [d.ellipse((a-w*SC/2,b_-w*SC/2,a+w*SC/2,b_+w*SC/2),fill=c) for a,b_ in (q[0],q[-1])]
def disc(d,T,a,b_,r,c): u,v=T(a,b_); d.ellipse((u-r*SC,v-r*SC,u+r*SC,v+r*SC),fill=c)
# --- рисунки
def maze(bg,ln,hi_,p=4.4,w=.55):
    def f(m):
        u,v=xs/p,y/p; i,j=np.floor(u),np.floor(v); a,b_=u-i,v-j; top=lambda i,j:hnoise(i,j,4)<.5; d=np.minimum.reduce([np.where(top(i,j),1-b_,9),np.where(top(i,j-1),b_,9),np.where(~top(i,j),1-a,9),np.where(~top(i-1,j),a,9)])*p; C=np.broadcast_to(hexc(bg),(m,3)).copy(); C=over(C,ln,ss(d,w+.25,w-.1)); return over(C,hi_,ss(d,.28,.1))
    return memo(f)
def cells(cols,edge,sp=6.,seed=1,w=.25,soft=.3):
    def f(m): i,d,e,r=vor(sp,seed); C=pal(cols)[(r*len(cols)*.9999).astype(int)]*(1+.18*(r[:,None]*7%1-.5)); return over(C,edge,ss(e,w+soft,w))
    return memo(f)
def spots(bg,c1,rim,sp=7.2,seed=3):   # кожа древолаза: округлые пятна с ободком, местами слитые
    def f(m): i,d,e,r=vor(sp,seed,1.); i2,d2,e2,r2=vor(sp*1.7,seed+1,1.); q=np.maximum(sp*(.30+.24*r)-d,sp*(.25+.5*r2)-d2)+.45*noise(3.4,7)+.15*noise(1.5,9); C=ramp(.5+.25*noise(5.,8),(bg,bg,rim)); C=over(C,rim,ss(q,-.75,-.45)); return over(C,c1,ss(q,-.1,.15))
    return memo(f)
def caustic(a,b_,w_):   # блики на воде
    def f(m): i,d,e,r=vor(7.5,11); i2,d2,e2,r2=vor(4.6,12); C=ramp(.5+.3*noise(14.,13),(a,b_)); C=over(C,b_,.55*ss(e2,.8,.1)); C=over(C,w_,.9*ss(e+.25*noise(2.5,14),.85,.25)); return over(C,w_,.8*(np.abs(d-1.3)<.28)*(r<.45))
    return memo(f)
def hound(a,b_,p=1.25):   # «гусиная лапка»
    def f(m): u,v=np.floor(xs/p),np.floor(y/p); w=(u%8)<4; h=(v%8)<4; return np.where((((u+v)%4)<2)[:,None],np.where(w[:,None],hexc(a),hexc(b_)),np.where(h[:,None],hexc(a),hexc(b_)))
    return memo(f)
def trigrid(bg,ln,p=5.,w=.35,dot=None):
    def f(m):
        d=np.full(m,9.)
        for a in (0,np.pi/3,-np.pi/3): q=(xs*np.cos(a)+y*np.sin(a))/p; d=np.minimum(d,np.abs(q-np.round(q))*p)
        return over(np.broadcast_to(hexc(bg),(m,3)).copy(),ln,ss(d,w+.25,w-.05))
    return memo(f)
def snake(a,b_,p=3.2):
    def f(m): u,v=(xs+y*.5)/p,(xs-y*.5)/p; e=np.minimum(np.abs(u-np.round(u)),np.abs(v-np.round(v)))*p; r=hnoise(np.floor(u),np.floor(v),6); return over(hexc(a)*(.75+.5*r)[:,None],b_,ss(e,.5,.25))
    return memo(f)
def leaves(bg,cols,branch=None,nl=420,size=(5.,10.)):
    def dr(d,T,r,I):
        d.rectangle((0,0,*I.size),fill=bg)
        def leaf(a,b_,L,t,c,v):
            e=np.array([np.cos(t),np.sin(t)]); o=np.array([-e[1],e[0]]); s=np.linspace(0,1,14); w=L*.26*np.sin(np.pi*s**.75)*(1+.25*np.sin(s*22)); pc=np.array([a,b_])+e*(s[:,None]*L); poly(d,T,np.r_[pc+o*w[:,None],(pc-o*w[:,None])[::-1]],c); line(d,T,[pc[0],pc[-1]],v,.25)
            for q in (4,6,8): line(d,T,[pc[q],pc[q]+o*w[q]*.8+e*L*.1],v,.14); line(d,T,[pc[q],pc[q]-o*w[q]*.8+e*L*.1],v,.14)
        for i in range(nl): c=cols[r.integers(len(cols))]; q=[int(int(c[j:j+2],16)*.6) for j in (1,3,5)]; leaf(r.uniform(X0,X1),r.uniform(Y0,Y1),r.uniform(*size),r.uniform(0,6.28),c,tuple(q))
        if branch:
            for i in range(13):
                p=np.array([r.uniform(X0,X1),r.uniform(Y0,Y1)]); t=r.uniform(0,6.28); pts=[p]
                for s in range(16): t+=r.normal()*.28; p=p+5*np.array([np.cos(t),np.sin(t)]); pts.append(p)
                line(d,T,pts,'#15120f',2.6); line(d,T,[a+[.2,.3] for a in pts],branch,1.5)
                for s in (4,8,12): t2=t+r.choice([-1,1])*.9; q=[pts[s]+5*w*np.array([np.cos(t2),np.sin(t2)]) for w in range(4)]; line(d,T,q,branch,.8)
    return canvas(dr,.03)
def flame(dark,cols,lo=-62.,hi_=122.):   # языки пламени от запястья к пальцам
    def f(m):
        Q=np.c_[P[:,0]*1.0,P[:,1]*.30,P[:,2]]; w=noise(5.,51,Q)+.45*noise(2.6,52,Q); t=(y-lo)/(hi_-lo); h=t+.13*w; C=np.broadcast_to(hexc(dark),(m,3)).copy()
        for c,a in zip(cols,(.86,.68,.50,.34)): C=over(C,c,ss(h,a,a-.035))
        return C
    return memo(f)
def pin(bg,ln,p=5.2,w=.35,l2=None):
    def f(m): q=np.abs(xs/p-np.round(xs/p))*p; C=np.broadcast_to(hexc(bg),(m,3)).copy(); C=over(C,ln,ss(q,w+.12,w-.08)); r=np.abs(xs/p-.5-np.round(xs/p-.5))*p; return over(C,l2 or ln,.6*ss(r,.25,.08))
    return memo(f)
def frost(a,b_,w_):
    def f(m): r1=np.abs(noise(9.,61)+.35*noise(3.,62)); r2=np.abs(noise(4.,63)+.3*noise(1.5,64)); t=np.clip((y+25)/120,0,1); C=ramp(t+.12*noise(8.,65),(w_,b_,a)); C=over(C,w_,.9*ss(r1,.16,.03)); return over(C,w_,.6*ss(r2,.16,.02)*(1-.6*t))
    return memo(f)
def runes(bg,c1,c2,p=12.5):   # свои знаки: месяц, звезда, глаз, треугольник, солнце
    def dr(d,T,r,I):
        d.rectangle((0,0,*I.size),fill=bg); k_=0
        for j,b_ in enumerate(np.arange(Y0,Y1,p*.9)):
            for a in np.arange(X0+(j%2)*p/2,X1,p):
                c=c1 if r.random()<.6 else c2; s=p*.30; t=r.integers(5)
                if t==0: disc(d,T,a,b_,s,c); disc(d,T,a+s*.45,b_+s*.15,s*.85,bg)
                elif t==1: poly(d,T,[(a+(s*1.15 if i%2==0 else s*.33)*np.cos(i*np.pi/4),b_+(s*1.15 if i%2==0 else s*.33)*np.sin(i*np.pi/4)) for i in range(8)],c)
                elif t==2:
                    u=np.linspace(-1,1,15); E=np.r_[np.c_[a+u*s*1.2,b_+s*.62*(1-u*u)],np.c_[a-u*s*1.2,b_-s*.62*(1-u*u)]]; poly(d,T,E,c); E2=np.array([a,b_])+(E-[a,b_])*[.78,.62]; poly(d,T,E2,bg); disc(d,T,a,b_,s*.3,c)
                elif t==3: q=[(a+s*1.1*np.cos(h),b_+s*1.1*np.sin(h)) for h in (np.pi/2,np.pi*7/6,np.pi*11/6)]; line(d,T,q+q[:1],c,.5); disc(d,T,a,b_,.5,c)
                else: disc(d,T,a,b_,s*.5,c); disc(d,T,a,b_,s*.28,bg); [line(d,T,[(a+s*.7*np.cos(h),b_+s*.7*np.sin(h)),(a+s*1.15*np.cos(h),b_+s*1.15*np.sin(h))],c,.45) for h in np.arange(8)*np.pi/4]
                disc(d,T,a+p/2,b_,.32,c2)
    return canvas(dr)
def beads(cols,bg,p=2.1):   # бисер: ряды бусин, узор ромбами
    def f(m): r=np.floor(y/(p*.87)); c=np.floor(xs/p+.5*(r%2)); u=(xs/p+.5*(r%2)-c-.5)*p; v=(y/(p*.87)-r-.5)*p*.87; q=(np.abs((c*1.+.5*(r%2)*-1)%12-6)+np.abs((r*.87)%12-6)); i=(q//2).astype(int)%len(cols); d=np.hypot(u,v); C=pal(cols)[i]*(1.15-.45*ss(d,0,p*.5))[:,None]; C=over(C,'#ffffff',.5*ss(np.hypot(u+.3,v-.3),.4,.1)); return over(C,bg,ss(d,p*.40,p*.48))
    return memo(f)
def racer(red,wh,bk):
    def f(m): C=np.broadcast_to(hexc(red),(m,3)).copy(); u=xs+6; C=over(C,bk,ss(np.abs(u),9.6,9.3)); C=over(C,wh,ss(np.abs(u),8.,7.7)*ss(np.abs(u),1.4,1.7)); q=(np.floor(xs/4.)+np.floor(y/4.))%2; b_=ss(np.abs(y-4),8.1,7.9); return C*(1-b_[:,None])+b_[:,None]*np.where(q[:,None]>0,hexc(wh),hexc(bk))
    return memo(f)
def bolts(cols,ln):
    def f(m): C=ramp(np.clip((y+20)/150+.14*noise(13.,71),0,1),cols); q=np.abs(noise(11.,72)+.28*noise(3.2,73)+.12*noise(1.4,74)); C=over(C,ln,.45*ss(q,.34,.05)); return over(C,'#f4e9ff',ss(q,.075,.03))
    return memo(f)
def web(bg,ln,cs=((20,-16),(-36,60),(34,78)),bg2=None):   # паутина от углов
    def f(m):
        D_=np.stack([np.hypot(xs-a,y-b_) for a,b_ in cs]); j=D_.argmin(0); A=np.array(cs,float)[j]; r=D_.min(0); t=np.arctan2(y-A[:,1],xs-A[:,0])+j*.3; q=t/(np.pi/8); s=q-np.round(q); w=np.abs(s)*np.pi/8*r; R_=r*(1+.16*(1-(2*s)**2))+.8*hnoise(np.round(q-.5*0),j,2); e=np.abs(R_/5.-np.round(R_/5.))*5.; C=ramp(.5+.25*noise(9.,81),(bg,bg2 or bg)); return over(C,ln,np.maximum(ss(w,.42,.18),ss(e,.38,.14)))
    return memo(f)
def tiger(bg,bg2,st):
    def f(m): q=y+.35*np.abs(xs)+5.5*noise(11.,91)+1.3*noise(4.,92); u=q/8.5; w=.20+.13*noise(7.,93)+.05*noise(2.5,94); C=ramp(.5+.28*noise(9.,95)+.2*ss(np.abs(xs),10,34),(bg,bg2)); return over(C,st,ss(np.abs(u-np.round(u)),w+.04,w-.03))
    return memo(f)
def wood(cols,sc=10.,sd=0):   # гладкий камуфляж
    def f(m):
        C=np.broadcast_to(hexc(cols[0]),(m,3)).copy()
        for i,c in enumerate(cols[1:]): q=noise(sc*(1-.12*i),101+sd+i)+.3*noise(sc*.35,111+sd+i); C=over(C,c,ss(q,.42+.12*i,.50+.12*i))
        return C
    return memo(f)
def marble(cols,ln,sc=13.):
    def f(m): w=np.stack([noise(sc,121+i) for i in range(3)],1)*sc*.55; q=noise(sc*.8,125,P+w)+.25*noise(4.,126,P+w); C=ramp(.5+.3*q,cols); return over(C,ln,.55*ss(np.abs(np.sin(q*5.)),.10,.02))
    return memo(f)
def grad(cols,lo,hi_,ax=(.35,1.),no=.04): return memo(lambda m:ramp((xs*ax[0]+y*ax[1]-lo)/(hi_-lo)+no*noise(6.,131),cols))
def swell(cols,foam):   # гребни волн рядами
    def dr(d,T,r,I):
        d.rectangle((0,0,*I.size),fill=cols[0]); u=np.linspace(X0,X1,500)
        for j,b_ in enumerate(np.arange(Y1+10,Y0-20,-8.5)):
            s=j*5.3; L=21.+3*np.sin(j); t=((u+s)/L)%1; h=b_+7.5*(t**2.2)*np.where(t>.9,(1-t)/.1,1)+1.2*np.sin(u/9+j); c=cols[j%len(cols)]; poly(d,T,np.r_[np.c_[u,h],[[X1,Y0-40],[X0,Y0-40]]],c); line(d,T,np.c_[u,h],foam,.7); line(d,T,np.c_[u,h-1.7],cols[(j+1)%len(cols)],.45)
            for q in np.arange(X0-s%L,X1,L):
                for _ in range(5): disc(d,T,q+L*.9+r.normal()*1.6,b_+7.5+r.normal()*1.1,r.uniform(.25,.7),foam)
    return canvas(dr)
def scribble(bg,cols):   # граффити: штрихи, стрелки, брызги, подтёки
    def dr(d,T,r,I):
        d.rectangle((0,0,*I.size),fill=bg)
        for i in range(430):
            c=cols[r.integers(len(cols))]; p=np.array([r.uniform(X0,X1),r.uniform(Y0,Y1)]); w=r.uniform(.5,1.9); t=int(r.integers(4)); s=r.uniform(5,11)
            if t==0: q=p+np.cumsum(np.c_[np.full(9,s*.28),np.where(np.arange(9)%2,1,-1)*s*.9],0); line(d,T,q,c,w)
            elif t==1: a=np.linspace(0,r.uniform(7,12),60); line(d,T,p+np.c_[a*s*.18+s*.4*np.cos(a),s*.5*np.sin(a)],c,w*.8)
            elif t==2: e=r.uniform(0,6.28); v=np.array([np.cos(e),np.sin(e)]); o=np.array([-v[1],v[0]]); line(d,T,[p,p+v*s*1.3],c,w); line(d,T,[p+v*s*.8+o*s*.4,p+v*s*1.3,p+v*s*.8-o*s*.4],c,w)
            else:
                disc(d,T,*p,s*.28,c); [disc(d,T,*(p+r.normal(size=2)*s*.5),r.uniform(.2,.7),c) for _ in range(12)]; line(d,T,[p,p-[0,s*1.1]],c,.5)
    return canvas(dr)
def clouds(sky,cl):
    def dr(d,T,r,I):
        for j in range(I.size[1]): t=j/I.size[1]; d.line((0,j,I.size[0],j),fill=tuple(int(int(sky[0][q:q+2],16)*(1-t)+int(sky[1][q:q+2],16)*t) for q in (1,3,5)))
        for b_ in np.arange(Y1,Y0,-12.):
            for a in np.arange(X0,X1,31.):
                a0=a+r.uniform(-9,9); b0=b_+r.uniform(-3,3); pf=[(r.uniform(-9,9),r.uniform(0,2.5),r.uniform(2.6,4.6)) for _ in range(8)]
                for c,o,k_ in ((cl[1],-1.1,1.),(cl[0],0,.93)): [disc(d,T,a0+u,b0+v*(1.3)+o,q*k_,c) for u,v,q in pf]
    return canvas(dr,.02)
def rays(cols,sun,c=(-6.,-16.),k_=26):
    def f(m): t=(np.arctan2(y-c[1],xs-c[0])/(2*np.pi)*k_); r=np.hypot(xs-c[0],y-c[1]); i=(np.floor(t)%2).astype(int); C=np.where(i[:,None]>0,ramp(r/150,cols[0]),ramp(r/150,cols[1])); C=over(C,sun,ss(r,21.2,20.8)); return over(C,cols[1][0],ss(np.abs(r-24),.9,.6))
    return memo(f)
