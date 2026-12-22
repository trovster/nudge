"""Walnut, old brass and cloth bindings for the upstairs study."""
from kit import *

both=(-1,1)
wood='walnut'
green='painted_green'
cream='painted_cream'
wool='wool_mustard'


def border(mat,at,w,h,profile):
    """Four mitred strips, from (inset, projection) pairs, facing +Z."""
    x,y,z=at
    rings=[]
    for d,r in profile:
        rings.append([(x+s*(w/2-d),y+t*(h/2-d),z+r)
                      for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))])
    for i in range(4):
        grid(mat,[[row[i-1],row[i]] for row in rings])


def field(mat,at,w,h,rail):
    # A raised and fielded door. Its carcase closes the back of the rebate.
    x,y,z=at
    border(mat,at,w,h,[(0,-.019),(0,-.004),(.004,0),(rail-.005,0),
                        (rail,-.005),(rail+.003,-.012),(rail+.019,-.006)])
    grid(mat,[[(x+s*(w/2-rail-.019),y+t*(h/2-rail-.019),z-.006)
               for s in both] for t in both])


def pull(x,y,z):
    # Bowed drop handles hanging from a pair of stamped rosettes.
    for s in both:
        k=x+.051*s
        rod('brass',(k,y,z-.002),(k,y,z+.005),.013,10)
        rod('brass',(k,y,z+.004),(k,y,z+.017),.006,8)
    tube('brass',[(x+a,y+b,z+c) for a,b,c in
         [(-.051,0,.013),(-.049,-.018,.021),(-.039,-.028,.025),
          (-.024,-.031,.026),(.024,-.031,.026),(.039,-.028,.025),
          (.049,-.018,.021),(.051,0,.013)]],.0045,6)


def keyhole(x,y,z):
    rod('brass',(x,y,z-.001),(x,y,z+.003),.014,12)
    rod('atlas',(x,y+.003,z+.003),(x,y+.003,z+.004),.004,7,cell=27)
    box('atlas',(x,y-.008,z+.0035),(.005,.009,.001),cell=27,omit=('back',))


def desk():
    # The hide, its gilt rules and the surround all finish in one plane.
    box(wood,(0,.71,0),(1.5,.04,.7),.007,2,omit=('top','back'))
    with pose((0,.75,0),matrix=Matrix.Rotation(-pi/2,4,'X')):
        border(wood,(0,0,0),1.486,.686,[(-.005,-.002),(0,0),(.057,0)])
        for d,r,mat in ((0,.011,'leather'),(.011,.015,'brass'),(.015,.02,'leather'),(.02,.0215,'brass')):
            border(mat,(0,0,0),1.372,.572,[(d,0),(r,0)])
        grid('leather',[[(x,y,0) for x in (-.6645,.6645)] for y in (-.2645,.2645)])
    box('brass',(0,.72,.3495),(1.478,.002,.001),omit=('back',))
    # Deep left pedestal. The opposite end is a thin, panelled slab.
    box(wood,(-.55,.056,-.031),(.384,.654,.574),omit=('back','top'))
    for x,w in ((-.55,.4),(.71,.05)):
        box(wood,(x,0,0),(w-.014,.044,.616),.004,omit=('bottom','back','top'))
        box(wood,(x,.034,0),(w,.034,.64),.006,omit=('back',))
        box(wood,(x,.684,0),(w,.026,.64),.004,omit=('back','top'))
    box(wood,(.71,.068,0),(.022,.616,.632),omit=('back','top','bottom'))
    for s in both:
        for x,z in ((.71+.025*s,0),(-.55+.2*s,-.008)):
            with pose((x,.376,z),90*s):
                field(wood,(0,0,0),.626 if x>0 else .602,.611,.047)
        box(wood,(-.55+s*.178,.068,.272),(.033,.616,.046),.004,omit=('back','top','bottom'))
    box(wood,(.71,.068,.306),(.047,.616,.027),.004,omit=('top','back','bottom'))
    for x in (-.728,-.372,.71):
        for s in both:
            rod(wood,(x+.008*s,.093,.317 if x>0 else .294),
                (x+.008*s,.66,.317 if x>0 else .294),.004,6,caps=False)
    for i,(lo,hi) in enumerate(((.07,.266),(.27,.426),(.43,.566),(.57,.682))):
        y=(lo+hi)/2
        box(wood,(-.55,lo,.27),(.314,hi-lo,.036),.005,omit=('back',))
        border(wood,(-.55,y,.288),.291,hi-lo-.023,[(0,0),(.004,.003),(.008,0)])
        pull(-.55,y+.011,.288)
        if i==0 or i==3:keyhole(-.55,y+.029,.288)


def pad(w,h,d,mat):
    """Piped box cushion, local Y up. Keep the bearing surface level."""
    def ring(inset,y,fold=0):
        row=[]
        for k,(sx,sz) in enumerate(((1,-1),(-1,-1),(-1,1),(1,1))):
            a=w/2-.042; b=d/2-.042
            for i in range(5):
                t=-(k*4+i)*pi/8
                row.append((sx*a+(.042-inset)*cos(t),y,sz*b+(.042-inset)*sin(t)))
            for i in range(1,9):
                u=i/9
                ripple=fold*(sin(13*i+k)+.5*cos(3*k+i*7))
                x=sx*(a*(1-2*u) if k%2==0 else w/2-inset+ripple)
                z=sz*(b*(1-2*u) if k%2 else d/2-inset+ripple)
                row.append((x,y,z))
        return row+[row[0]]
    rows=[ring(*args) for args in ((.021,0),(.008,.003),(.003,.01),
          (.001,h*.45,.0006),(.003,h-.012,.0013),(.008,h-.004),(.021,h))]
    grid(mat,rows)
    for line in (rows[2],rows[-3]):tube(mat,line,.0028,5)
    # Opposing arcs include the tangency points on the two short sides.
    for line in (rows[0],rows[-1]):
        strip=[line[:18],line[26:44][::-1]]
        if line is rows[0]:strip.reverse()
        grid(mat,strip)


def desk_chair():
    # Low stepped swivel base and a bobbin column with brass ferrules.
    box(wood,(0,0,0),(.44,.036,.44),.012,2,omit=('bottom',))
    box('brass',(0,.035,0),(.416,.006,.416),.002,omit=('bottom',))
    box(wood,(0,.041,0),(.412,.019,.412),.009)
    # Central through-post, with a short spreading socket under the seat.
    turned(wood,(0,.06,0),[(-.06,.039),(0,.039),(.014,.041),(.026,.031),(.039,.035),
           (.057,.038),(.073,.033),(.087,.024),(.192,.029),(.202,.035),
           (.219,.035),(.224,.031),(.246,.039),(.27,.04),(.288,.031),
           (.324,.036),(.35,.04)],12,caps=False)
    turned(wood,(0,.391,0),[(0,.04),(.006,.067),(.012,.103),(.019,.107)],20,caps=False)
    turned('brass',(0,.4,0),[(0,.085),(.004,.103)],20,caps=False)
    for y,r in ((.065,.041),(.142,.031),(.267,.041),(.377,.041)):
        turned('brass',(0,y,0),[(0,r),(.01,r)],12)
    with pose((0,.41,0)):
        pad(.5,.06,.5,wool)
    for s in both:
        box(wood,(.2*s,.47,-.22),(.04,.457,.058),.009)
        for y in (.517,.894):
            rod('brass',(.2*s,y,-.248),(.2*s,y,-.252),.007,8)
        for z in (-.249,-.191):
            rod(wood,(.199*s,.535,z),(.199*s,.879,z),.004,6,caps=False)
    box(wood,(0,.47,-.22),(.396,.041,.056),.007)
    box(wood,(0,.909,-.22),(.44,.041,.06),.005,2)
    # An inlaid diamond between two fine brass strings in the crest rail.
    for facing in (0,180):
        with pose((0,.929,-.22),facing):
            for s in both:
                box('brass',(.093*s,-.0015,.03),(.152,.003,.001),omit=('back',))
            with pose(matrix=Matrix.Rotation(pi/4,4,'Z')):
                grid('brass',[[(x,y,.031) for x in (-.008,.008)] for y in (-.008,.008)])
    # The buttons pull the fabric into four small, radiating creases.
    for facing in (0,180):
        with pose((0,.71,-.22),facing):
            def tuft(u,v):
                x=(u-.5)*.37
                y=(v-.5)*.406
                a,b=abs(x)-.0925,abs(y)-.1015
                r=math.hypot(a,b)
                dart=.5+.5*math.cos(4*math.atan2(a,b))
                tuck=(.023*math.exp(-r*40)+.009*dart*math.exp(-r*21))
                edge=.021*((2*u-1)**8+(2*v-1)**8)
                return x,y,max(.001,.035-tuck-edge)
            cloth(wool,tuft,20,20)
            for x in (-.0925,.0925):
                for y in (-.1015,.1015):
                    rod('leather',(x,y,.002),(x,y,.019),.012,10,end=.011)
            for s in both:
                rod(wool,(s*.179,-.201,.021),(s*.179,.201,.021),.003,6,caps=False)
                rod(wool,(-.181,.198*s,.021),(.181,.198*s,.021),.003,6,caps=False)


def bindings(x,y,z,w,h,d,seed):
    """The four runs of fitted volumes are solids, unlike the loose books."""
    rng=np.random.default_rng(31+seed)
    widths=rng.uniform(.028,.065,round(w/.046))
    widths*=w/sum(widths)
    colors=[20,29,18,26,28,24,27,31,16,19,17]
    left=x-w/2
    for i,width in enumerate(widths):
        cell=colors[(i*7+seed*3)%len(colors)]
        if i in (3,4,5):cell=[29,18,20,26][seed]
        a=left+.0006; b=left+width-.0006
        front=z+d/2-rng.uniform(0,.007)
        rear=z-d/2
        # Rounded spine, cloth boards and the buff cut edges of the pages.
        def arc(t,extra=0):
            return [(a+(b-a)*u,y+t,front+off+extra)
                    for u,off in ((0,-.008),(.13,-.002),(.5,0),(.87,-.002),(1,-.008))]
        grid('atlas',[arc(0),arc(h)],cell=cell)
        for k,s in ((a,-1),(b,1)):
            ends=(front-.008,rear) if s>0 else (rear,front-.008)
            grid('atlas',[[(k,t,c) for c in ends] for t in (y,y+h)],cell=cell)
        grid('atlas',[[(b,t,rear),(a,t,rear)] for t in (y,y+h)],cell=cell)
        grid('atlas',[[(k,y+h,c) for k in (left,left+width)] for c in (front-.009,rear)],cell=30 if i%3 else 25)
        grid('atlas',[arc(h),[(u,y+h,front-.009) for u,_,_ in arc(h)]],cell=cell)
        # Foil tooling, occasional inset title labels and little lozenges.
        gold=25 if i%4==1 else 17
        for t in ((.022,h-.031,h-.022) if i%3 else (.015,.021,h*.56,h*.8)):
            grid('atlas',[arc(t,.0006),arc(t+.003,.0006)],cell=gold)
        m=(a+b)/2
        if i%3==0:
            grid('atlas',[arc(h*.58,.0007),arc(h*.78,.0007)],cell=27)
        for j in range(2+i%2):
            u=(b-a)*(.29-.065*j)
            v=y+h*.706-j*.008
            grid('atlas',[[(m-u,t,front+.001),(m+u,t,front+.001)] for t in (v,v+.0025)],cell=gold)
        if i%3!=1:
            with pose((m,y+.067,front+.0008),matrix=Matrix.Rotation(pi/4,4,'Z')):
                grid('atlas',[[(u,v,0) for u in (-.006,.006)] for v in (-.006,.006)],cell=gold)
        left+=width


def bookcase_wide():
    solids=HOUSE['models']['bookcase_wide']['solids']
    for x,y,z,w,h,d in solids[:2]:
        box(wood,(x,y,z),(w,h,d),.002,omit=('back','bottom'))
        for s in both:
            rod(wood,(x+.006*s,.424,.159),(x+.006*s,1.866,.159),.0035,6,caps=False)
    # Tongue and groove lining.
    box(green,(0,.4,-.152),(1.34,1.47,.016),omit=('back','left','right','bottom','top'))
    for i in range(12):
        box(green,((i-5.5)*1.34/12,.42,-.143),(1.34/12-.003,1.45,.007),omit=('back','bottom','top'))
    box(wood,(0,.038,-.018),(1.34,.352,.26),omit=('back','top','bottom','left','right'))
    box(wood,(0,0,.005),(1.34,.061,.295),.006,omit=('back','bottom'))
    box(wood,(0,.044,.14),(1.34,.023,.036),.004,omit=('back',))
    for i in range(4):
        x=(i-1.5)*.332
        field(wood,(x,.226,.13),.326,.31,.04)
        knob((x+(.118 if i%2==0 else -.118),.277,.13),r=.014)
        for y in (.112,.31):
            k=x+(-.16 if i%2==0 else .16)
            rod('brass',(k,y,.13),(k,y+.034,.13),.003,6)
    box(wood,(0,1.87,0),(1.34,.03,.32),.002,omit=('back','left','right'))
    box(wood,(0,1.851,.144),(1.396,.021,.032),.005,omit=('back','top'))
    for y in (.39,.78,1.15,1.52):
        box(wood,(0,y,.01),(1.34,.03,.3),.003,omit=('back','left','right'))
        box(wood,(0,y+.005,.157),(1.34,.01,.009),.003,omit=('back','left','right'))
    for i,solid in enumerate(solids[8:]):
        bindings(*solid,i)


def cabinet():
    sage='painted_sage'
    # An old filing cupboard with a pair of panelled doors.
    box(sage,(0,.056,-.02),(.672,1.059,.352),.005,omit=('back','bottom','top'))
    box(sage,(0,0,-.007),(.677,.07,.375),.006,omit=('bottom','back'))
    box(wood,(0,.055,-.002),(.697,.03,.39),.005,omit=('back',))
    box(wood,(0,1.113,0),(.7,.037,.4),.008,2,omit=('back',))
    box(sage,(0,1.084,-.004),(.69,.029,.383),.005,omit=('back',))
    for s in both:
        field(sage,(s*.157,.393,.174),.307,.6,.042)
        knob((s*.055,.578,.174),r=.016)
        for y in (.144,.586):
            rod('brass',(s*.311,y,.173),(s*.311,y+.056,.173),.005)
        for i in range(3):
            x=s*.157;y=.762+i*.127
            box(wood,(x,y-.06,.165),(.307,.12,.022),.004,omit=('back',))
            # Brass framed index cards with a projecting rolled lip beneath.
            box('brass',(x,y-.017,.178),(.115,.048,.008),omit=('back',))
            box('linen',(x,y-.01,.182),(.093,.032,.001),omit=('back',))
            box('brass',(x,y-.021,.188),(.115,.008,.021),omit=('back',))
            for k in both:
                rod('brass',(x+k*.051,y+.005,.18),(x+k*.051,y+.005,.185),.0035,6)
                length=.031+.012*math.sin(i*4+k+s)
                grid('atlas',[[(u,v,.183) for u in (x-.035,x-.035+length)]
                             for v in (y+.004*k,y+.004*k+.0025)],cell=26)
    box(wood,(0,.692,.174),(.661,.008,.022),omit=('back',))


def trunk():
    # A battened travelling chest. Straps and protectors are let into the lid.
    box(green,(0,.012,-.007),(.781,.266,.424),.012,2,omit=('back','bottom'))
    box(wood,(0,0,-.005),(.794,.036,.435),.007,omit=('bottom','back'))
    box('atlas',(0,.269,-.006),(.777,.024,.426),cell=27,omit=('back',))
    box(green,(0,.282,-.007),(.786,.11,.428),.007,omit=('back',))
    # Sections between the straps, with brass shoes fitted at the corners.
    def lid(mat,a,b,lo=-.219,hi=.202):
        grid(mat,[[(x,.4,z) for x in (a,b)] for z in (hi,lo)])
        if hi==.202:
            grid(mat,[[(x,y,z) for x in (a,b)] for y,z in
                      ((.378,.208),(.394,.208),(.4,.202))])
    lid(green,-.1865,.1865)
    grid(green,[[(x,y,z) for x in (.341,-.341)] for y,z in
                ((.382,-.221),(.398,-.221),(.4,-.219))])
    for y in (.246,.282):
        box(wood,(0,y,-.005),(.79,.027,.433),.005,omit=('back',))
    for s in both:
        x=s*.213
        lid(green,*sorted((.2395*s,.338*s)))
        lid(green,*sorted((.338*s,.387*s)),lo=-.164,hi=.158)
        lid('leather',x-.0265,x+.0265)
        box('leather',(s*.392,.028,-.004),(.011,.372,.333),.002,omit=('bottom',))
        for end in (-.194,.191):
            box('leather',(s*.392,.036,end),(.011,.312,.059),.002,omit=('bottom','top'))
        box('leather',(x,.008,.209),(.053,.39,.014),.005,omit=('back',))
        for k in both:
            rod('leather',(x+.022*k,.007,.215),(x+.022*k,.394,.215),.002,5,caps=False)
        for y in (.219,.284):
            rod('brass',(x-.032,y,.221),(x+.032,y,.221),.0045,8)
        rod('brass',(x,.25,.224),(x,.285,.224),.0028,6)
        for k in both:
            rod('brass',(x+.03*k,.218,.221),(x+.03*k,.285,.221),.0045,8)
        box('leather',(x,.153,.218),(.046,.093,.009),.004,omit=('back',))
        for y in (.17,.191,.212):
            rod('atlas',(x,y,.222),(x,y,.228),.003,7,cell=27)
        for y in (.051,.329,.374):
            rod('brass',(x,y,.214),(x,y,.219),.005,8)
        for y in (0,.347):
            box('brass',(.369*s,y,.191),(.062,.053,.068),.004,omit=('back',))
            box('brass',(.369*s,y,-.194),(.062,.053,.062),.003,omit=('back',))
            for a,b in ((.347,.026),(.38,.014),(.38,.039)):
                rod('atlas',(a*s,y+b,.221),(a*s,y+b,.226),.004,7,cell=26)
        for y in (.066,.266):
            box(wood,(s*.398,y,-.007),(.004,.027,.408),omit=('left' if s>0 else 'right',))
        # Small, faded landscape labels on the ends.
        with pose((s*.398, .178, -.01),90*s):
            with pose(matrix=Matrix.Rotation(.14*s,4,'Z')):
                box('linen',(0,-.047,0),(.142,.094,.001),omit=('back',))
                cloth('atlas',lambda u,v:((u-.5)*.13,(v-.5)*.072,.0011),1,1,cell=8 if s>0 else 11)
        box('brass',(.087*s,.116,.209),(.032,.05,.016),.006,omit=('back',))
    box('brass',(0,.213,.212),(.075,.097,.012),.005,omit=('back',))
    box('leather',(0,.251,.218),(.041,.085,.01),.004,omit=('back',))
    keyhole(0,.234,.219)
    rod('brass',(-.038,.309,.222),(.038,.309,.222),.006)
    tube('leather',[(x,y,.221) for x,y in ((-.088,.141),(-.076,.108),(-.059,.096),
         (0,.091),(.059,.096),(.076,.108),(.088,.141))],.011,8)


def shelf_study():
    box(wood,(0,.17,0),(3.6,.03,.25),.005,omit=('back',))
    box('brass',(0,.18,.125),(3.584,.003,.001),omit=('back',))
    # Leave the window and its curtain returns clear of brackets.
    for x in (-1.58,-.33,1.58):
        box(wood,(x,0,-.113),(.046,.17,.024),.004,omit=('back',))
        box(wood,(x,.15,-.01),(.04,.02,.217),.004,omit=('back','top'))
        tube('brass',[(x,.019+.136*sin(t),.081-.187*cos(t))
                      for t in np.linspace(0,pi/2,10)],.009,8)
        for y in (.014,.129):
            rod('brass',(x,y,-.102),(x,y,-.096),.006,7)


def radiator():
    # Close-pitched enamel sections under a flat header, wall returns at
    # the bottom so neither feed pipe continues through the floor gap.
    for y in (.025,.458):
        rod(cream,(-.422,y,.002),(.422,y,.002),.025,12)
    for i in range(-8,9):
        x=i*.048
        box(cream,(x,.002,0),(.038,.527,.096),.018,omit=('back',))
    box(cream,(0,.526,0),(.874,.024,.1),.007,omit=('back',))
    for s in both:
        x=.43*s
        rod('brass',(x,.029,-.05),(x,.029,.007),.013,10)
        turned('brass',(x,.008,.004),[(0,.013),(.009,.019),(.037,.019),
               (.044,.01),(.06,.01),(.064,.017)],10)
        turned(cream,(x,.072,.004),[(0,.019),(.034,.02),(.039,.017)],12)
        rod('brass',(.416*s,.458,0),(.436*s,.458,0),.013,6)


def rug_study():
    # Bound selvedge and three narrow woven guards, all flush with the pile.
    w,h,d=HOUSE['models']['rug_study']['size']
    box('rug_rust',(0,0,0),(w,h,d),.004,omit=('bottom','top'))
    with pose((0,h,0),matrix=Matrix.Rotation(-pi/2,4,'X')):
        border('rug_rust',(0,0,0),w,d,[(.0011,-.0011),(.004,0)])
        for mat,a,b in [('rug_rust',.004,.014),('linen',.014,.022),
                        ('rug_rust',.022,.034),(wool,.034,.04),
                        ('linen',.091,.097)]:
            border(mat,(0,0,0),w,d,[(a,0),(b,0)])
        # A narrow band of small indigo flowers, mitred at the corners.
        for i in range(4):
            with pose(matrix=Matrix.Rotation(i*pi/2,4,'Z')):
                a,b=(w,d) if i%2==0 else (d,w)
                repeats=(16 if i%2==0 else 23)/2
                grid('rug_blue',[[(s*(a/2-r),r-b/2,0) for s in both] for r in (.04,.091)],
                     uv=[(0,.119),(repeats,.119),(0,.381),(repeats,.381)])
        grid('rug_rust',[[(x,y,0) for x in (-.753,.753)] for y in (-1.103,1.103)],
             uv=[(0,0),(3,0),(0,4),(3,4)])
    for s in both:
        for i in range(111):
            x=(i-55)*.015
            a=(x,.005,s*1.198)
            b=(x+.002*sin(i*7),.0035,s*(1.214+.004*sin(i*1.72)))
            rod('linen',a,b,.0036,4,end=.0031,caps=False)


PIECES={fn.__name__:fn for fn in (desk,desk_chair,bookcase_wide,cabinet,trunk,
                                  shelf_study,radiator,rug_study)}
