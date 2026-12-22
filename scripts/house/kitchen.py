"""Freestanding pieces for the family kitchen, plus fixtures shared upstairs."""
from kit import *
sage='painted_sage'
cream='painted_cream'
both=(-1,1)

def fridge():
    box('mint',(0,.035,-.046),(.65,1.665,.558),.049,3,omit=('back',))
    box('iron',(0,0,0),(.567,.05,.55),.012,omit=('bottom',))
    for y,h in ((.056,.452),(.516,1.177)):
        box('iron',(0,y+.013,.231),(.616,h-.026,.016),.007)
        box('mint',(0,y,.269),(.647,h,.083),.04,4)
        box('chrome',(-.168,y+(.33 if y<.1 else .15),.314),(.206,.03,.028),.013,3)
        for s in both:
            box('chrome',(-.168+.079*s,y+(.325 if y<.1 else .145),.305),(.024,.037,.023),.009)
            box('chrome',(.308,y+.06+(h-.16)*(s+1)/2,.23),(.033,.048,.041),.009)
    with pose((.073,1.22,.313),matrix=Matrix.Rotation(-.11,4,'Z')):
        cloth('atlas',lambda u,v:((u-.5)*.222,(v-.5)*.285,.009*(1-v)**6+.001*sin(u*5)),5,6,cell=15)
    for i,(x,y) in enumerate([(.04,1.339),(-.21,1.43),(-.115,1.39),(.204,1.52),(-.145,1.13),(.154,.947)]):
        rod('atlas',(x,y,.311),(x,y,.324),.024 if i<2 else .018,16,cell=16+i)
    box('chrome',(.16,1.583,.31),(.115,.021,.006),.002)

def cupboards(left,right,count,drawers=(),z=.267,mat=sage,top=.873):
    w=(right-left)/count
    for i in range(count):
        x=left+w*(i+.5)
        if i in drawers:
            for j in range(3):
                h=(top-.103)/3
                y=.103+(j+.5)*h
                panel(mat,(x,y,z),w-.005,h-.005,.036)
                handle((x,y,z-.01))
        else:
            panel(mat,(x,(top+.103)/2,z),w-.005,top-.103,.057)
            s=1 if i%2==0 else -1
            knob((x+s*(w/2-.033),top-.091,z))
            for y in (.178,top-.12):
                k=x-s*(w/2-.008)
                rod('brass',(k,y,z),(k,y+.049,z),.005)

def base(w):
    # Continuous recessed toe kick, with joints at the sink unit.
    spans=[(-1.2585,2.167),(.075,.5),(1.3335,2.017)] if w>4 else [(0,w-.066)]
    for x,length in spans:
        box(sage,(x,0,-.045),(length,.115,.48),.003,omit=('bottom',))
    box(sage,(0,.093,-.028),(w,.782,.544),.005,omit=('back','top','front','left','right') if w>4 else ('back','top','left','right'))
    box(sage,(0,.09,.241),(w,.013,.034),.004)
    box('brass',(0,.871,.251),(w,.009,.031))
    for s in both:
        box(sage,(s*(w/2-.014),.094,-.009),(.028,.78,.578),.004)

def oven():
    # Enamel inset range with a folded, striped tea towel.
    box('iron',(0,.105,.251),(.594,.765,.024),.006,omit=('back',))
    box('iron',(0,.231,.266),(.578,.522,.022),.01,2,omit=('back',))
    box('atlas',(0,.297,.278),(.468,.332,.005),.002,cell=27)
    box('glass',(0,.298,.281),(.463,.33,.002))
    for y in (.23,.751,.862):
        box('brass',(0,y,.269),(.566,.004,.006))
    for i in range(6):
        x=(i-2.5)*.09
        rod('brass',(x,.808,.26),(x,.808,.274),.032,16)
        rod('iron',(x,.808,.274),(x,.808,.294),.026,16)
        box('linen',(x,.815,.295),(.003,.013,.002))
    handle((0,.689,.271),.49,'brass',.009)
    def drape(u,v):
        return ((u-.5)*(.238-.039*v)+.047+.006*sin(v*6+u),
                .336+.353*v+.008*sin(9*u+v*4)*(1-v),
                .307+(.008*sin(18*u+2*v)+.002*cos(11*v+u*6))*(1-v**6))
    cloth('linen',drape,30,18)
    def wrap(u,v):
        x,y,z=drape(u,1)
        return (x,y+.012*sin(pi*v),z-.012+.012*cos(pi*v))
    cloth('linen',wrap,30,10)
    cloth('linen',lambda u,v:(wrap(u,1)[0],.689-.17*v,.285),30,2)
    for y,h in [(.04,.012),(.093,.04),(.16,.013),(.88,.028)]:
        def stripe(u,v):
            x,b,z=drape(u,y+v*h)
            return x,b,z+.001
        cloth('atlas',stripe,30,2,cell=18)
    tube('linen',[drape(i/30,0) for i in range(31)],.0026,5)

def counter_north():
    base(4.75)
    for x,w in [(-1.31,2.13),(1.39,1.97)]:
        box(sage,(x,.101,.239),(w,.77,.01),omit=('back',))
    box(sage,(.075,.101,.239),(.66,.607,.01),omit=('back',))
    cupboards(-2.343,-1.5,2,(0,))
    with pose((-1.2,0,0)):
        oven()
    cupboards(-.9,-.259,1,(0,))
    cupboards(.41,1.743,3,(1,))
    box(sage,(1.795,.096,.266),(.104,.776,.045),.004,omit=('back',))
    box(sage,(1.852,0,.26),(.066,.098,.073),omit=('bottom','back'))
    for x,w in [(-1.31,2.13),(1.39,1.97)]:
        box('slate',(x,.875,0),(w,.045,.6),.007,2,omit=('back',))
    for s in both:
        panel(sage,(.075+s*.158,.405,.267),.31,.595,.044)
        knob((.075+s*.044,.64,.267))
    # Apron and hollow bowl. Remove the intersecting base panels inside the sink.
    for s in both:
        box('china',(.075+s*.285,.708,0),(.07,.212,.58),.01,2)
        box('china',(.075,.708,s*.25),(.508,.212,.10),.013,2)
    box('china',(.075,.707,0),(.528,.033,.423),.012)
    turned('chrome',(.075,.74,0),[(0,.033),(.002,.031)],20)
    for s in both:
        x=.075+s*.126
        turned('brass',(x,.92,-.245),[(0,.029),(.009,.029),(.02,.016),(.085,.019),(.09,.009),(.118,.01)],16)
        rod('brass',(x-.037,1.037,-.245),(x+.037,1.037,-.245),.007)
        rod('brass',(x,1.037,-.282),(x,1.037,-.208),.007)
        turned('china',(x,1.04,-.245),[(0,.014),(.008,.015),(.011,.012)],12)
    rod('brass',(-.051,.986,-.245),(.201,.986,-.245),.012)
    tube('brass',[(.075,.98,-.245)]+[(.075,1.084+.091*sin(t),-.154-.091*cos(t)) for t in np.linspace(0,pi,13)]+[(.075,1.053,-.063)],.013,12)
    rod('brass',(.075,1.043,-.063),(.075,1.075,-.063),.018,16)
    box('iron',(-1.2,.918,0),(.594,.004,.496),.0018)
    for x in (-1.34,-1.06):
        for z in (-.12,.12):
            turned('chrome',(x,.922,z),[(0,.095),(.001,.094),(.001,.091)],32,caps=False)

def counter_east():
    base(1.6); cupboards(-.77,.77,3,(0,))
    box('slate',(0,.875,0),(1.6,.045,.6),.007,2,omit=('back',))

def wall_cabinets():
    box('oak',(0,.035,-.156),(1.23,.63,.018),omit=('back',))
    for x in (-.632,0,.632):box(sage,(x,0,-.01),(.036,.7,.31),.004)
    for y in (0,.32,.661):box(sage,(0,y,-.011),(1.23,.039,.308),.005) # the board and the shelves end inside the sides: level with them, both would show at once
    for s in both:
        x=s*.311
        panel(sage,(x,.35,.165),.615,.682,.048,True)
        knob((s*.059,.096,.164),r=.012)
        box(sage,(x,.062,.153),(.019,.575,.017),.002)
        box(sage,(x,.33,.153),(.52,.02,.017),.002)
        for i in both:
            for j in range(5 if i==s else 3):
                turned('china',(x+.138*i,.04+j*.027,0),[(0,.062),(.009,.079),(.034,.113),(.04,.114),(.043,.109),(.013,.062)],16)
            X=x+.141*i
            turned('china',(X,.361,-.03),[(0,.065),(.018,.069),(.104,.09),(.154,.061),(.167,.043),(.211,.045),(.223,.052),(.224,.04)],16)
            turned('atlas',(X,.361,-.03),[(.086,.087),(.098,.091)],16,caps=False,cell=18)
            tube('china',[(X+.065+.053*sin(t),.457+.047*cos(t),-.03) for t in np.linspace(0,pi,10)],.009)

def shelf_good():
    box('oak',(0,.17,0),(1.7,.03,.26),.006,2,omit=('back',))
    for x in (-.661,0,.661):
        box('brass',(x,0,-.12),(.035,.17,.02),.005)
        box('brass',(x,.153,-.018),(.024,.017,.213),.004)
        tube('brass',[(x,.023+.133*sin(t),.02-.13*cos(t)) for t in np.linspace(0,pi/2,9)],.007)
        for y in (.018,.129):rod('brass',(x,y,-.11),(x,y,-.103),.006)

def chair():
    box('oak',(0,.41,0),(.42,.04,.45),.019,3)
    for s in both:
        for t in both:
            turned('oak',(.185*s,0,.2*t),[(0,.02),(.008,.024),(.03,.024),(.045,.018),(.09,.015),(.19,.022),(.21,.024),(.226,.017),(.302,.014),(.33,.024),(.35,.023),(.36,.019),(.41,.025)],10,caps=False)
        rod('oak',(.185*s,.165,-.2),(.185*s,.165,.2),.012,10,caps=False)
        rod('oak',(-.185,.123,.2*s),(.185,.123,.2*s),.011,10,caps=False)
        turned('oak',(s*.185,.45,-.205),[(0,.02),(.06,.018),(.14,.015),(.28,.019),(.396,.019),(.425,.014)],10)
    for x in (-.185,.185):
        rod('walnut',(x,.427,.223),(x,.427,.225),.006,10)
        rod('walnut',(x,.846,-.187),(x,.846,-.184),.007,10)
    for i in range(-2,3):
        turned('oak',(i*.055,.45,-.205),[(0,.01),(.043,.009),(.075,.014),(.111,.011),(.282,.007),(.352,.011),(.377,.01)],8,caps=False)
    box('oak',(0,.809,-.205),(.42,.071,.04),.014,2)
    box('oak',(0,.477,-.205),(.35,.033,.029),.008)

def dining_table():
    for j in range(5):box('oak',(0,.71,(j-2)*.17),(1.5,.04,.17),.004,2)
    for s in both:
        for t in both:
            x=.68*s;z=.36*t
            turned(cream,(x,0,z),[(0,.032),(.014,.035),(.037,.034),(.053,.023),(.079,.032),(.114,.024),(.351,.03),(.393,.035),(.405,.026),(.42,.033),(.45,.025),(.49,.035),(.555,.032),(.571,.024),(.59,.034),(.62,.034)],16,caps=False)
            box(cream,(x,.602,z),(.07,.108,.07),.004)
        for y,h in [(.629,.082),(.624,.012)]:
            box(cream,(0,y,s*.36),(1.31,h,.033),.004)
            box(cream,(s*.68,y,0),(.033,h,.664),.004)

def bowls():
    box('atlas',(0,0,0),(.5,.01,.28),.004,cell=18,omit=('bottom',))
    for s in both:
        box('atlas',(0,.01,s*.127),(.476,.0007,.004),cell=25)
        box('atlas',(s*.238,.01,0),(.004,.0007,.258),cell=25)
    for x,r in [(-.12,.085),(.13,.075)]:
        turned('china',(x,.01,0),[(0,r),(.009,r),(.046,r-.01),(.05,r-.014),(.048,r-.02),(.014,r-.029),(.009,r-.036)],28)
        turned('atlas',(x,.01,0),[(.02,r-.002),(.028,r-.004)],28,caps=False,cell=18)
        if x>0:
            turned('atlas',(x,.043,0),[(0,.054),(.001,.054)],24,cell=19)
            turned('glass',(x,.044,0),[(0,.054),(.001,.054)],24)

def sideboard():
    for x in (-.68,.68):
        for z in (-.15,.15):
            turned('walnut',(x,0,z),[(0,.032),(.023,.028),(.057,.044),(.09,.034),(.11,.045)])
    box('walnut',(0,.095,0),(1.46,.65,.365),.01)
    box('walnut',(0,.09,0),(1.49,.042,.397),.008)
    box('oak',(0,.741,0),(1.5,.039,.42),.008,2)
    for i in (-1,0,1):
        x=.472*i
        panel('walnut',(x,.36,.206),.464,.43)
        knob((x+.158,.49,.206),r=.014)
        box('walnut',(x,.583,.195),(.464,.145,.024),.005)
        handle((x,.655,.196),.105)

def floor_plant():
    turned('atlas',(0,0,0),[(0,.126),(.028,.131),(.302,.17),(.306,.18),(.355,.18),(.36,.174),(.36,.155),(.332,.154)],32,cell=24)
    turned('atlas',(0,.358,0),[(0,.155),(.002,.155)],24,cell=26)
    for y in (.08,.273,.29,.332):
        r=.128+.14*y if y<.3 else .18
        turned('atlas',(0,y,0),[(0,r+.002),(.007,r+.003)],32,caps=False,cell=25)
    for j in range(3):
        t=j*2.4
        a=V((0,.35,0));b=V((.103*cos(t),1.38-.196*j,.103*sin(t)))
        rod('walnut',a,b,.013,end=.006)
        for i in range(9):
            k=t+i*2.4; v=V((cos(k),0,sin(k))); u=V((-sin(k),0,cos(k)))
            p=a.lerp(b,.26+.088*i); q=p+.061*v+V((0,.04,0))
            rod('atlas',p,q,.004,5,cell=20)
            def leaf(f,g):
                l=g*2-1
                w=.092*(sin(f*pi)**.59)*(.8+.22*cos(f*9))
                return q+v*f*.235+u*w*l+V((0,.107*sin(f*2.8)-.094*f+.013*i*f+w*(.4*abs(l)+.11*sin(19*f)*l),0))
            cloth('atlas',leaf,9,4,cell=[20,21,23,20][i%4])
            tube('atlas',[leaf(f,.5) for f in np.linspace(0,.94,7)],.0018,4,22)
            for f in (.2,.41,.65):
                for side in (0,1):
                    rod('atlas',leaf(f,.5),leaf(f+.14,.11+.78*side),.0013,4,end=.0004,caps=False,cell=22)

def pendant():
    rod('iron',(0,.25,0),(0,.89,0),.006)
    turned('brass',(0,.859,0),[(0,.018),(.025,.046),(.041,.05)])
    turned('china',(0,.048,0),[(0,.019),(.023,.045),(.062,.046),(.108,.021),(.16,.019)],16)
    profile=[(0,.19),(.035,.198),(.101,.195),(.185,.166),(.254,.083),(.27,.041)]
    for i in range(40):
        a=2*pi*i/40
        tube('wicker',[(r*cos(a),h,r*sin(a)) for h,r in profile],.003,5)
    for i in range(26):
        y=.005+.01*i;r=np.interp(y,*zip(*profile))
        turned('wicker',(0,y,0),[(-.003,r),(.003,r)],40,caps=False)

def ceiling_lamp():
    turned('brass',(0,0,0),[(.104,.174),(.12,.18),(.143,.18),(.15,.16),(.18,.16)],32)
    turned('china',(0,0,0),[(0,.052),(.01,.088),(.035,.126),(.07,.151),(.111,.163)],32)

def picture(id):
    cell=[f['id'] for f in HOUSE['furniture'] if f['model'].startswith('picture')].index(id)
    w,h,d=HOUSE['models'][next(f['model'] for f in HOUSE['furniture'] if f['id']==id)]['size']
    box('linen',(0,0,-.007),(w,h,.016),omit=('back',))
    for s in both:
        box('walnut',(s*(w-.023)/2,0,0),(.023,h,d),.003)
        box('walnut',(0,(h-.023)*(1+s)/2,0),(w-.046,.023,d),.003)
    cloth('atlas',lambda u,v:((u-.5)*(w-.126),.063+v*(h-.126),.002),1,1,cell=cell)

PIECES={fn.__name__:fn for fn in (fridge,counter_north,counter_east,wall_cabinets,shelf_good,chair,bowls,dining_table,sideboard,floor_plant,pendant,ceiling_lamp)}
PIECES.update(rug_dining=lambda:rug('rug_rust',(2.3,.012,1.8)),picture_wide=picture,picture_tall=picture)
