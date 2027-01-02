from gb import *
from pats import *
out=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None
dors=ss(-side,-.15,.1); fing=(k>=1)&(k<=4); th=(k==5); pm=ss(side,.02,.10); nf=(~fing)&(~th)
def make(kind='spec'):
    G=Glove(); G.lay(np.ones(n),'fab'); G.H+=.10*weave(UU,VV,1.05)
    if kind=='spec-quilt':   # стёганая кожа: подушки ромбом, строчка, пуговки на перекрестьях
        p_=8.6; u,v=(xs+y*.72)/p_,(xs-y*.72)/p_; a,b_=np.abs(u-np.round(u)),np.abs(v-np.round(v)); e=np.minimum(a,b_)*p_*.81; c=ss(-side,-.1,.25); G.H-=c*.10*weave(UU,VV,1.05); G.H+=c*(1.25*(1-np.exp(-e/1.25))-.25+leather(.9)); G.sh*=1-.4*c*np.exp(-e/.7); q=np.hypot(a,b_)*p_; j=c*cov(q-1.15,.15); G.H+=j*.75*np.sqrt(np.clip(1-(q/1.4)**2,0,1)); G.lay(j,'btn'); G.lay(c*(1-j)*ss(e,.28,.16)*ss(np.abs((((u+v)*3.2)%1)-.5),.12,.2)*.9,'thread')
    G.lay(pm,'palm'); G.H+=pm*(leather(1.)-.08*weave(UU,VV,1.05))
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
S=lambda fab,rub,rub2,trim,palm,pad,logo,clip,r=.62,thr=None,btn='#2a1a12': dict(fab=dict(c=fab,r=.86,w=.25),rub=dict(c=rub,r=r,w=.3),rub2=dict(c=rub2,r=r+.05,w=.3),trim=dict(c=trim,r=.85,w=.3),palm=dict(c=palm,r=.5,w=.55),pad=dict(c=pad,r=.55,w=.55),logo=dict(c=logo,r=.5),clip=dict(c=clip,r=.45,w=.3),thread=dict(c=thr or trim,r=.7),btn=dict(c=btn,r=.4),liner=dict(c='#17181a',r=.9))
def foil(q,quilt=False):   # металлик на резине и клипсах
    for a in ('rub','clip'): q[a].update(m=1.,r=.30)
    return q
def soft(q): q['fab'].update(r=.44,w=.7); q['rub'].update(r=.46); return q
dig=camo
SK={'spec':{'tactical':S(camo('#5b6138','#3c4226','#857f54','#272a1c'),'#646b3c','#4b5130','#2b2b20','#2f2419','#3e3021','#a5a374','#8f8a62'),
 'spec-web':S(web('#0e2410','#62d433',bg2='#16401a'),'#4fb02a','#2e7a1c','#55585c','#1e1f21','#45484c','#c2c6ca','#8d9298',.5),
 'spec-kimono':S(snake('#a3182a','#1d1014',5.2),'#2b1f26','#1b1418','#c2203a','#1b191b','#2f2c30','#d8283f','#c2203a',.5),
 'spec-base':S(topo('#85888c','#a4a7ab','#4a4d52'),'#e6e4df','#cfccc6','#d4551f','#1f2022','#2e2f32','#e0602a','#d4551f',.5),
 'spec-ranger':S(leaves('#2b2a1c',('#5b5f34','#6e3a22','#40482a','#847a4e','#3a2c1c'),nl=1500),'#6a6449','#4e4a36','#2e211b','#2a1f1a','#3a2b24','#9a4a2c','#857d5c'),
 'spec-net':S(web('#4a1012','#d83a30',((-30,-14),(24,44),(-20,86)),'#2c0b0d'),'#8d1d17','#5c1512','#4b4d50','#1d1e20','#3d3f43','#c9c4be','#8f9499',.5),
 'spec-slope':S(camo('#1f4fb0','#6cc3ec','#eef2f6','#152a5c',3.4),'#70757b','#4a4e54','#25272b','#4a4e54','#6a6f76','#f2c21c','#e8ecef',.52),
 'spec-tiger':S(tiger('#c8571a','#e6a86a','#1d1410'),'#2b2422','#1c1716','#e8dfce','#d8c9a8','#3a322e','#e0782a','#d0661f',.5,thr='#5a3a22'),
 'spec-captain':S(wood(('#5c6c80','#33404f','#8496a8','#1e262f'),9.,5),'#c8d2cc','#a4b0aa','#c79f2c','#6b573c','#85704f','#6d7a78','#2a2d30',.52),
 'spec-agent':S(memo(lambda m:ramp(.5+.35*noise(3.,141,P*[1,.25,1])+.2*noise(12.,142),('#0f1a38','#22345f'))),'#16234a','#0f1834','#e6e6e2','#12182a','#1c2540','#d9b92c','#d9b92c',.5,thr='#8f97ad'),
 'spec-wave':S(swell(('#12305e','#1d5a96','#2f8cc0','#0d2244'),'#eaf4f6'),'#1b4f88','#113560','#e6eef0','#10203a','#1b3458','#eaf4f6','#7cc4dc',.5,thr='#7fa9c4'),
 'spec-tag':S(scribble('#141416',('#ff3d7f','#26d0e0','#ffd02e','#7be03a','#f4f4f4','#ff7a1e')),'#1d1e21','#121315','#f0f0ee','#161719','#25262a','#ff3d7f','#26d0e0',.5,thr='#8c8f95'),
 'spec-cloud':S(clouds(('#3f8fd8','#a9d6f2'),('#ffffff','#c4dcee')),'#6fb2e4','#4a8cc8','#ffffff','#3d6ea0','#5b90c4','#ffffff','#e8f3fb',.55,thr='#cfe4f4'),
 'spec-lime':S(cells(('#9be01e','#6fae14','#c9f25a','#22261c','#3c4a22','#4a4f48'),'#14170f',11.,21,.05,.18),'#86c81c','#2a2f22','#1a1c17','#1c1e1a','#2f342a','#d8ff6a','#2a2f22',.5),
 'spec-sun':S(rays((('#ffb32e','#e8501a'),('#fff0c4','#f0903a')),'#ffe27a'),'#e0641c','#a83c12','#5a1f14','#3a1a14','#5c2a1e','#ffe6a0','#ffd057',.52,thr='#d88a4a'),
 'spec-amber':S(honey('#d98414','#f2b03c','#1c1d1f'),'#dc8a16','#2a2b2e','#1b1c1e','#1e1f21','#2d2e31','#e9a13a','#b9bdc3',.5),'spec-violet':S(topo('#33225e','#6b45c4','#b8a4f2'),'#5f3bb0','#2a2140','#1b1924','#1c1a22','#2b2733','#c9b8ff','#9d95b5',.5)},
 'spec-foil':{'spec-sunset':foil(S(memo(lambda m:ramp(.5+.3*noise(5.,151)+.25*weave(xs,y,2.4),('#1c2a66','#3f55a8'))),grad(('#ffb13c','#ff5a3c','#e8307c','#7a2fd0'),96.,40.),'#2a1740','#14152a','#1d1f22','#33363b','#ffe0b0',grad(('#ff9a3c','#e8307c','#6a3fe0'),96.,140.),thr='#6a74a8')),
  'spec-marble':foil(S(memo(lambda m:ramp(.5+.3*noise(3.,161,P*[1,.3,1]),('#121316','#2a2c33'))),marble(('#c01822','#e8b21c','#1c35c0','#c01822','#2a1a90'),'#ffe9a0',11.),'#16161a','#141416','#17181a','#8a2028','#f0e6d0',grad(('#e8b21c','#c01822','#2a3fd0'),92.,142.),thr='#55575c'))},
 'spec-quilt':{'spec-choco':soft(S(memo(lambda m:ramp(.5+.25*noise(8.,171),('#4a2814','#74441f'))),'#3a2012','#26150c','#d0a868','#2c1a10','#4a2c18','#d8b070','#c99a4e',.5,thr='#c99a5c',btn='#c99a4e')),
  'spec-pillow':soft(S(memo(lambda m:ramp(.5+.25*noise(8.,181),('#f0a8bc','#f8cfd8'))),'#e87f9e','#c85c80','#fff4f2','#c8748c','#e29cb0','#ffffff','#fff0ee',.5,thr='#fff4f2',btn='#fff0ee'))}}
if __name__=='__main__':
    os.makedirs(out,exist_ok=True)
    for kd,q in SK.items():
        q={a:b for a,b in q.items() if not only or a in only}
        if q: bake(make(kd),out,kd,q)
