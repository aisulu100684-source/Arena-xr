from gb import *
import pats as q_p
from pats import *
G=Glove(); out=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None
dors=ss(-side,-.15,.1); fd=np.abs(fs)   # тыл
fing=(k>=1)&(k<=4)
# ---- основа: гладкая синтетика боков, мелкий рубчик
G.lay(np.ones(n),'side'); G.H+=.05*twill(UU,VV,1.1)+.035*suede()
# ---- ладонь: замша с накладками
palm=1-ss(-side,-.28,-.02); pt=cov(.0-side*10+1.2,.8)   # граница по боку кисти
pm=ss(side,.02,.10); G.lay(pm,'palm',0); G.H+=pm*.10*suede()
def patch(c,mat,d,al,h=.35): G.lay(c,mat,h); G.seam(d,al,ss(side,.0,.15),gap=1.6,roll=.25,groove=.4)
zp=ss(z,-6,-1)   # сторона ладони по глубине
for pts in ([(15,4),(27,10),(37,26),(41,44),(34,56),(22,50),(13,32),(10,14)],[(-34,8),(-16,4),(-11,26),(-16,56),(-35,62),(-41,36)]):
    d,al=field(spline(pts,True),x,y,True); patch(cov(d)*pm,'palm2',d,al)
d,al=field(straight([(-38,70),(31,73),(31,89),(-39,83)],r=6),x,y,True); patch(cov(d)*pm*(k!=5),'palm2',d,al)
pf=np.pi*fr-np.abs(fs)   # дуга от середины ладони пальца
for a,b in ((3.,20.),(29.,48.)):
    d=box(pf,fl,0,(a+b)/2,5.,(b-a)/2,3.); c=cov(d)*fing; G.lay(c,'palm2',.35); G.H-=.3*np.exp(-(d/.35)**2)*fing
# ---- сетчатая панель: от манжеты по тылу и по пальцам до последнего сустава
e_th,al1=field(spline([(14,-60),(13,-30),(9,-8),(11,14),(19,40),(27,64),(31.5,84),(33,100)]),x,y,False); e_pk,al2=field(spline([(-27,-60),(-27,-28),(-31,-5),(-35,22),(-40,52),(-44,84),(-45,100)]),x,y,False)
s1=e_th if e_th[np.argmin(np.hypot(x-0,y-30)+1e3*(side>0))]<0 else -e_th; s2=e_pk if e_pk[np.argmin(np.hypot(x-0,y-30)+1e3*(side>0))]<0 else -e_pk
hand=inter(s1,s2); fw=np.where(k==1,7.6,7.4); fsd=np.maximum(fd-fw+1.2*ss(ft,1.2,2.2),(ft-2.05)*24); m=ss(y,88,97); panel=np.where(fing,np.maximum(fsd,np.where(ft<.25,hand,-9)),hand); panel=np.where(k==5,9.,panel); inp=cov(panel)*dors
# рисунок сетки: «плетёнка» из плашек разной высоты
u,v=xs/1.75,y/2.7; row=np.floor(v); cu=u+.5*(row%2); ci=np.floor(cu); r1=hnoise(ci,row,1); r2=hnoise(np.floor(cu*.5+.25*(row%3)),np.floor(v*.5),2); fu,fv=np.abs(cu-ci-.5),np.abs(v-row-.5); tile=ss(.5-np.maximum(fu*1.0,fv*1.05),.05,.16); lift=.35+.65*(r1>.34); lines=np.abs(((u*2)%1)-.5)*2
mh=tile*lift*(.72+.28*ss(lines,.2,.8)); G.lay(inp,'mesh',-.15); G.H+=inp*(.62*mh); G.lay(inp*ss(r2,.72,.78)*tile*.9,'mesh2'); G.lay(inp*(1-tile)*.85,'gap')
# ---- светлая вставка-«лепесток» вдоль большого пальца и малая у мизинца
for pts in ([(15,6),(20,20),(27,42),(33,68),(34.5,80),(29.5,72),(21,48),(14.5,24)],[(-34,-2),(-31,8),(-34,30),(-39,48),(-41,40),(-39,18)]):
    d,al=field(spline(pts,True),x,y,True); c=cov(d)*dors*(k!=5); G.lay(c,'ins',.55*1); G.H+=c*(.35*ss(-d,0,2.5)+.06*weave(UU,VV,.9)); q=np.exp(-((d-.9)/.55)**2)*dors*(k!=5); G.H+=.35*q; G.lay(np.clip(q*1.2,0,1),'pipe')
# ---- кант панели
q=np.exp(-((panel-.4)/.75)**2)*dors*(k!=5)*(ft<2.03); G.H+=.55*q; G.lay(ss(q,.35,.6),'pipe'); G.stitch(panel-2.3,np.where(fing,fl,y),dors*(k!=5)*(ft<2.)*.9)
# ---- прорези-полоски вдоль лучей кисти
for nm,x0,x1,seg in (('m',-1.5,4.,0),('r',-12,-13.5,1),('p',-21.5,-31.,0),('i',7.,20.,1)):
    c_=x0+(x1-x0)*ss(y,-20,92); xr=D['x_'+nm]; isf=k=={'i':1,'m':2,'r':3,'p':4}[nm]; off=np.where(isf,xr,x-c_); L_=np.where(isf,93+fl,y); ph_=((L_+seg*11)%27)/27; gate=ss(ph_,.10,.14)*(1-ss(ph_,.74,.78))*(1-ss(ft*isf,1.72,1.8))*((~fing)|isf)*(y>-14)*(1-np.exp(-((L_-94)/5)**4)); c=ss(-np.abs(off)+1.35,-.25,.25)*gate*inp; G.lay(c,'slotb',-.35); c2=ss(-np.abs(off)+.62,-.2,.2)*gate*inp; G.lay(c2,'slot',.75)
# ---- значок-треугольник у запястья
d,al=field(straight([(13.5,-8),(28.5,-4),(21.,15)],r=2.2),x,y,True); c=cov(d)*dors*(k!=5); G.lay(c,'pipe',.5); G.lay(cov(d+1.5)*dors*(k!=5),'side',-.35); d2=d+3.4; G.lay(cov(d2)*dors*(k!=5),'ins',.35)
# ---- кончики пальцев и большой палец
tip=cov((2.06-ft)*24)*fing*dors; G.lay(tip,'tip',.22); G.H+=.16*np.exp(-((ft-2.06)*24/.7)**2)*fing*dors
th=(k==5); dt=(1.15-tt)*30; c=cov(dt)*th*ss(-np.abs(tph)+1.95,-.1,.1); G.lay(c,'tip',.25); G.seam(dt,ts,th*ss(-np.abs(tph)+2.1,-.1,.1)*1.,gap=1.6)
# ---- боковой шов пальцев, складка у сгибов
for a in (1.75,-1.75): G.seam((np.abs(fph)-1.75)*fr if a>0 else -(np.abs(fph)-1.75)*fr,fl,.55*fing*(np.sign(fph)==np.sign(a))*ss(ft,.1,.3),stitch=False)
# ---- манжета: трикотажная кайма с кантом
cu=-12.5; yc=y; c=cov(yc-cu); G.lay(c*(1-inp*0),'cuff',.5); G.H+=c*.22*np.abs(np.sin(np.pi*hs/1.7)); q=np.exp(-((yc-cu)/.9)**2); G.H+=.5*q; G.lay(ss(q,.4,.6),'pipe')
def s(a,b,c,e,pipe,slot,mesh,mesh2,cuff,thr,tip=None,f=None,side=None,dk=.45,lt=1.35):   # f — рисунок на сетке, side — рисунок боковины
    o=s0(a,b,c,e,pipe,slot,mesh,mesh2,cuff,thr)
    if f: o['mesh']['c']=f; o['mesh2']['c']=times(f,lt); o['gap']['c']=times(f,dk)
    if side: o['side']['c']=side
    if tip: o['tip']['c']=tip
    return o
s0=lambda a,b,c,e,pipe,slot,mesh,mesh2,cuff,thr: dict(side=dict(c=a,r=.55,w=.35),palm=dict(c=e,r=.92),palm2=dict(c=c,r=.8),mesh=dict(c=mesh,r=.42,w=.5),mesh2=dict(c=mesh2,r=.3),gap=dict(c='#0c0d0e',r=.9),ins=dict(c=b,r=.6),pipe=dict(c=pipe,r=.5),slotb=dict(c='#0a0a0b',r=.8),slot=dict(c=slot,r=.35),tip=dict(c=a,r=.34,w=.3),cuff=dict(c=cuff,r=.85),thread=dict(c=thr,r=.7))
SK=dict(miami=s('#d01f78','#e9e4dc','#22a9b0','#3a2733','#22c3c6','#5ff0ee','#4b4f55','#8a8f96','#e6e2da','#f3b6d6'),
 night=s('#1f2023','#55585e','#8d1620','#17181a','#c41f2b','#ff3b3b','#3c3f44','#72767d','#2a2b2f','#a8202a'),
 ocean=s('#1f4488','#e8ecef','#7f9cc0','#1a2c50','#e8ecef','#f4faff','#43536b','#8fa4c2','#dfe3e6','#c9d8ea',f=caustic('#14307c','#2b66bd','#9cd3f2'),side=caustic('#14307c','#2b66bd','#9cd3f2'),dk=.6),
 maze=s('#2f9a3c','#cfc9c0','#a9a39a','#8fbf3a','#d9d3ca','#8fe0e6','#3a4a44','#5f7a70','#d9d3ca','#bfe8a8',f=maze('#26332f','#4f8f86','#8fd6cf'),side=maze('#1f6f2c','#45b84f','#7fdc77'),tip='#2f9a3c',dk=.6),
 volt=s('#1b1d20','#b9bec4','#2f7f9f','#15171a','#c9ced3','#6cc4f0','#2a2e33','#8a929a','#d5d9dd','#a9b0b7',f=cells(('#1d2125','#2b3036','#3c434b','#59636d'),'#0b0c0e',4.2,2),dk=.5),
 chest=s('#4a1f92','#1b1a20','#2b2833','#1f3a5c','#1b1a20','#cdb8ff','#2b2340','#6d5aa0','#1d1c22','#9a78e0',f=trigrid('#17122a','#5a43a0',4.6,.25),side=trigrid('#4a1f92','#8d5be0',4.6,.3),dk=.6),
 frog=s('#5a2018','#7a1f1a','#8d8a78','#3a1a18','#8b2a22','#d8ffd0','#5a2018','#7a3a2a','#7a1f1a','#c9624a',f=spots('#5c241a','#5fc75a','#34170f'),side=spots('#5c241a','#5fc75a','#34170f'),tip='#3c1614',dk=.55),
 signal=s('#1b1c1e','#e0a81c','#3a3c40','#17181a','#e0a81c','#ffffff','#24292e','#6a737c','#e0a81c','#8a8f96',f=trigrid('#14191d','#56626d',5.2,.22),side=trigrid('#14191d','#56626d',5.2,.22),tip='#191a1c',dk=.6),
 ruby=s('#7c1820','#dcd3cc','#8a7358','#6e5a45','#dcd3cc','#fff1ec','#7c1820','#b03a40','#dcd3cc','#e0a8a4',f=snake('#8a1c26','#2c0a0d',3.4),side=snake('#8a1c26','#2c0a0d',3.4),tip='#6e141b',dk=.55),
 shemagh=s('#1a1719','#2b282b','#7a1c26','#1c1b1d','#2f2c2f','#5a5558','#3a1519','#7a1c26','#1e1c1e','#5a2a30',f=hound('#9a1f2c','#151315'),side=hound('#9a1f2c','#151315'),tip='#161415',dk=.5,lt=1.15),
 forest=s('#2a221b','#171614','#c07a2c','#1b1917','#1d1b19','#b9c4bc','#3a2a1c','#7a5a34','#1b1a18','#8a5a2a',f=leaves('#17120e',('#c56a16','#8d4512','#3c2a1a','#e09a34','#2a2018'),'#8f9d94',nl=1300),side=leaves('#17120e',('#c56a16','#8d4512','#3c2a1a','#e09a34','#2a2018'),'#8f9d94',nl=1300),tip='#1c1a18',dk=.5,lt=1.15),
 midnight=s('#101012','#0c0c0e','#1a1718','#0e0e10','#161618','#26262a','#131315','#222226','#0d0d0f','#2a2a2e',f=wood(('#121214','#1d1a1a','#0a0a0b'),9.),side=wood(('#121214','#1a1718','#0a0a0b'),9.),tip='#0e0e10',dk=.5),
 blaze=s('#17130f','#e8741a','#b3350f','#171310','#ffb02e','#fff0b0','#3a1a10','#8a3a14','#141110','#f08a24',f=flame('#150e0c',('#7a1009','#c2350b','#e67812','#f7b52e')),side=flame('#150e0c',('#7a1009','#c2350b','#e67812','#f7b52e')),tip='#15110f',dk=.5,lt=1.2),
 cream=s('#d9ccb0','#6b4630','#a88a66','#cbbd9f','#6b4630','#fff6e0','#d9ccb0','#efe6d0','#6b4630','#8a6242',f=pin('#dccfb4','#6b4630',5.2,.35,'#a88a66'),side=pin('#dccfb4','#6b4630',5.2,.35,'#a88a66'),tip='#6b4630',dk=.6,lt=1.1),
 frosty=s('#86b9d8','#eef5f9','#c3d9e6','#5f8fb4','#f4fafc','#ffffff','#7fb0d0','#d6eaf5','#eaf3f8','#e2f0f8',f=frost('#2f78b4','#86bfe0','#f2fafe'),side=frost('#2f78b4','#86bfe0','#f2fafe'),tip='#3a7fb6',dk=.65,lt=1.15),
 occult=s('#1a1422','#3b2456','#4a2f6b','#15121b','#c9a04a','#f2d68a','#1a1422','#3b2456','#17121e','#c9a04a',f=runes('#17101f','#d2a84e','#8a5fc0'),side=runes('#17101f','#d2a84e','#8a5fc0'),tip='#17121e',dk=.6,lt=1.2),
 racer=s('#b3161c','#f0efec','#22232a','#8a1217','#f0efec','#ffffff','#b3161c','#d8464a','#1b1c20','#f0d0d0',f=racer('#b3161c','#f0efec','#16171a'),tip='#1b1c20',dk=.6,lt=1.1),
 ultra=s('#3b0f9c','#f02fc0','#7a1fc0','#1f0f4a','#ff4fd0','#ffe0ff','#3b0f9c','#8a3ff0','#1c0f3c','#ff7fe0',f=bolts(('#12074a','#2f0c94','#5a14c0','#9a1cc0','#d02a9a'),'#d78cff'),side=bolts(('#12074a','#2f0c94','#5a14c0','#9a1cc0','#d02a9a'),'#d78cff'),tip='#e02fb4',dk=.55,lt=1.25),
 beads=s('#3b2a66','#cbbfe6','#6a58a0','#2a2244','#cbbfe6','#ffffff','#3b2a66','#8a78c8','#2a2244','#b8a6e6',f=beads(('#2f1c70','#5233a6','#7d5ccc','#d9ccf6','#5233a6','#1f1150'),'#1a1233'),tip='#33245c',dk=.4,lt=1.05),
 sahara=s('#b08a52','#d9c7a0','#7a5a34','#5b442a','#4c311a','#f0d89a','#6e6048','#a3906c','#4c311a','#e6d2a4'),
 toxic=s('#2c2f34','#8e959c','#7fb324','#1c1e21','#9ee22e','#c8ff4a','#454a50','#7b828a','#25282c','#a9d84f'))
SK={a:b for a,b in SK.items() if not only or a in only}
if __name__=='__main__': os.makedirs(out,exist_ok=True); bake(G,out,'sport',SK)
