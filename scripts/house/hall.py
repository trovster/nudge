"""Joinery, hall stand and textiles by the front door."""
from kit import *
green='painted_green'
both=(-1,1)

def console():
    for s in both:
        for t in both:
            x,z=.37*s,.11*t
            turned(green,(x,0,z),[(0,.013),(.016,.016),(.032,.013),(.055,.01),
                (.136,.018),(.154,.014),(.165,.019),(.203,.019),(.219,.015),
                (.226,.019),(.24,.018),(.276,.012),(.605,.019),(.621,.016),
                (.638,.02),(.651,.019),(.66,.015),(.673,.02),(.697,.02)],10,caps=False)
            turned('brass',(x,0,z),[(0,.014),(.012,.016),(.016,.016)],10,caps=False)
            box(green,(x,.695,z),(.04,.045,.04),.003,omit=('top',))
    box('oak',(0,.18,0),(.74,.02,.24),.004)
    box('oak',(0,.74,0),(.8,.04,.28),.007,2,omit=('back',))
    box(green,(0,.712,0),(.702,.031,.201),.003,omit=('top','back'))
    for s in both:
        x=.175*s
        box(green,(x,.699,.112),(.343,.04,.021),.003,omit=('back',))
        knob((x,.718,.122),r=.01)
        box(green,(s*.37,.7,0),(.019,.04,.184),.002,omit=('top',))
    box('brass',(0,.739,.124),(.767,.004,.006))

def shoe_rack():
    # Pegged oak, one solid top for the ball and slatted shelves below.
    box('oak',(0,.335,0),(.62,.025,.28),.006,2,omit=('back',))
    for s in both:
        for t in both:
            box('oak',(s*.29,0,t*.116),(.03,.335,.035),.004,omit=('top','bottom'))
        for y in (.034,.177,.302):
            box('oak',(s*.29,y,0),(.026,.033,.211),.003,omit=('front','back'))
            rod('walnut',(s*.29,y+.016,.132),(s*.29,y+.016,.135),.0055,8)
    for y in (.048,.192):
        for i in range(5):
            box('oak',(0,y,(i-2)*.054),(.559,.017,.042),omit=('left','right'))
        box('oak',(0,y-.011,.108),(.558,.016,.03))
    for y in (.072,.216):
        box('oak',(0,y,-.123),(.552,.023,.014),.002,omit=('back',))

def doormat():
    box('iron',(0,0,0),(.8,.006,.5),.002,omit=('bottom',))
    box('sisal',(0,.005,0),(.791,.01,.491),.004,omit=('bottom',))
    # Stencilled double border and a trail of muddy prints.
    for edge,width in [(.024,.012),(.042,.004)]:
        for s in both:
            box(green,(0,.0144,s*(.25-edge)),(.8-2*edge+width,.001,width),omit=('bottom',))
            box(green,(s*(.4-edge),.0144,0),(width,.001,.5-2*edge-width),omit=('bottom',))
    for x,z,angle in [(-.252,.105,133),(-.119,.128,114),(-.082,-.016,129),
                       (.077,.034,126),(.124,-.126,101),(.261,-.098,121)]:
        with pose((x,.015,z),turn=angle):
            for dx,dz,r in [(0,-.014,.024),(-.018,-.023,.014),(.018,-.023,.014),
                            (-.035,.007,.01),(.035,.007,.01),(-.014,.028,.011),(.014,.028,.011)]:
                height=.0005 if r>.02 else .0003
                grid(green,[[(dx+k*r*cos(t),height,dz-r*sin(t)) for k in both]
                            for t in np.linspace(-1.41,1.41,6)])

def mirror():
    # Arched overmantel with a stepped brass ogee and a silvered bevel.
    def outline(w,b):
        return [(w,b)]+[(w*cos(t),.5+w*sin(t)) for t in np.linspace(0,pi,25)]+[(-w,b)]
    def mould(mat,profile):
        rows=[]
        for w,z in profile:
            ring=[(x,y,z) for x,y in outline(w,.30-w)]
            rows.append(ring+[ring[0]])
        grid(mat,rows)
    mould('brass',[(.296,-.015),(.30,-.011),(.30,.006),(.296,.013),
                   (.288,.015),(.278,.01),(.274,.006),(.271,.009),(.266,.009),(.264,.003)])
    mould('chrome',[(.265,.003),(.253,-.002)])
    # Split above the spring line, keeping both charts flat.
    grid('chrome',[[(-.253,y,-.002),(.253,y,-.002)] for y in (.047,.5)])
    ring=outline(.253,.047)[1:-1]
    cap=[[(*ring[24-j],-.002),(*ring[j],-.002)] for j in range(12)]
    grid('chrome',cap+[[(-.001,.753,-.002),(.001,.753,-.002)]])

def coat_hooks():
    box('oak',(0,.768,-.063),(.8,.132,.034),.008,2,omit=('back',))
    for i in range(5):
        x=(i-2)*.16
        rod('brass',(x,.831,-.047),(x,.831,-.038),.031,10)
        tube('brass',[(x,.83,-.041),(x,.805,.012),(x,.81,.036),(x,.84,.047)],.007,6)
        rod('brass',(x,.834,.045),(x,.847,.049),.011)
    # A small mustard raincoat suspended by its loop, with gathered hem,
    # raglan sleeves and folded hood.
    with pose((-.16,0,0)):
        def drape(profile,n=14):
            rows=[]
            for y,x,z,w,d in profile:
                row=[]
                for i in range(n+1):
                    a=-2*pi*i/n
                    roll=sin(5*a+y*4)
                    row.append((x+w*cos(a),y+.006*roll,z+(d+.007*roll)*sin(a)))
                rows.append(row)
            grid('wool_mustard',rows)
        tube('wool_mustard',[(0,.751,.01),(-.025,.811,.029),(0,.831,.027),(.021,.77,.014)],.005,5)
        drape([(.061,.016,.003,.149,.046),(.07,.014,.003,.15,.05),
               (.229,.005,.002,.127,.057),(.494,0,.002,.104,.041),
               (.631,0,0,.126,.047),(.692,0,.007,.072,.029),(.754,0,.013,.023,.017)])
        for s in both:
            drape([(.221,s*.143,.013,.042,.033),(.24,s*.142,.013,.043,.036),
                   (.406,s*.136,.006,.037,.041),(.427,s*.14,.008,.045,.044),
                   (.571,s*.124,.007,.047,.043),(.649,s*.107,.001,.046,.037),
                   (.699,s*.056,.004,.019,.019)],10)
            with pose((s*.075,.238,.05),matrix=Matrix.Rotation(.31*s,4,'Z')):
                box('wool_mustard',(0,0,0),(.065,.033,.014),.004,omit=('back',))
                rod('brass',(0,.014,.007),(0,.014,.011),.005,6)
        drape([(.566,0,.041,.051,.012),(.599,.003,.03,.097,.043),
               (.651,.01,.022,.108,.05),(.727,0,.021,.068,.048),(.775,0,.012,.023,.018)])
        # Turned-up cuffs and a facing inside the hem, seen from the mat.
        for s in both:
            drape([(.219,s*.143,.013,.045,.037),(.248,s*.142,.013,.046,.039)],10)
        drape([(.136,.012,.003,.133,.038),(.061,.016,.003,.149,.046)])
        tube('brass',[(.017,.068,.052),(.012,.226,.059),(0,.493,.048),(0,.589,.054)],.0026,5)
        for y in (.112,.227,.34,.45,.534):
            rod('brass',(.019,y,.039),(.019,y,.062),.007,6)
    # Two unequal tails of a striped wool scarf, over the right-hand peg.
    for s in both:
        def scarf(u,v):
            return (.277+.044*s+.024*sin(v*5+s)*(1-v)+(.094-.05*v)*(u-.5),
                    (.701+.074*s)*v+.111-.074*s+.006*cos(u*6),
                    .005+.025*s+.01*sin(u*10+3*v)+.019*sin(v*11+s))
        cloth('velvet',scarf,8,10)
        for y in (.057,.101,.121):
            def stripe(u,v):
                x,b,z=scarf(u,y+v*.011)
                return x,b,z+.0025
            cloth('linen',stripe,8,1)
        for i in range(11):
            x,y,z=scarf(i/10,0)
            rod('velvet',(x,y,z),(x+.009*sin(i),y-.031,z),.003,4,caps=False)
    tube('velvet',[(.236,.733,-.02),(.279,.819,.004),(.317,.834,.024),(.347,.786,.038)],.034,8)

PIECES={fn.__name__:fn for fn in (console,shoe_rack,doormat,mirror,coat_hooks)}
