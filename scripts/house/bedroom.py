"""Linen, olive wool and English oak in the pink room."""
from kit import *

both=(-1,1)
cream='painted_cream'
wool='wool_olive'


def pillow(x,tilt,turn):
    # Two stuffed faces pinched into a single corded Oxford edge.
    with pose((x,.677,-.805),turn):
        with pose(matrix=Matrix.Rotation(tilt,4,'X')):
            def case(u,v,s=1):
                a,b=2*u-1,2*v-1
                fill=((1-a*a)*(1-b*b))**.48
                crease=(cos(19*a+3*b)*b**4+sin(16*b+4*a)*a**6)*.021
                return (.333*a*(1-.043*b**2)+.007*sin(7*b+3*a),
                        .193*b*(1-.068*a*a)+.009*cos(7*a+2*b),
                        .012*sin(a*6+b*4)+s*(.107+crease)*fill)
            cloth('linen',case,24,16)
            cloth('linen',lambda u,v:case(1-u,v,-1),12,8)
            line=[]
            for i in range(4):
                for t in np.arange(16)/16:
                    line.append(case(*[(t,0),(1,t),(1-t,1),(0,1-t)][i]))
            tube('linen',line+[line[0]],.003,5)


def duvet():
    # Sweep an uneven piped hem up and over the shoulders of the duvet.
    # All compression is at the sides. The centre is a plane at 520 mm.
    def level(z):
        # Sink the duvet under the wool, leaving both walking surfaces flush.
        return .52-.004*min(1,max(0,(z-.33)/.04))
    rows=[]
    for y,inset,ruffle in [(.314,.048,.73),(.294,.03,1),(.301,.012,1),
                            (.328,.004,.94),(.391,.008,.82),(.45,.002,.6),
                            (.483,.009,.36),(.508,.034,.21),(.52,.079,0)]:
        row=[]
        for i in range(129):
            side,j=divmod(i%128,32)
            a=j/32
            p,q=[(2*a-1,1),(1,1-2*a),(1-2*a,-1),(-1,2*a-1)][side]
            # Shoulder creases fan out towards the floor.
            t=2*pi*i/128
            f=sin(19*t+6*y+1.7*sin(5*t))+.54*sin(33*t-9*y)+.72*sin(9*t+4*y)
            fall=.017*sin(5*t)+.012*cos(11*t)+.012*f-.029*(p*q)**8
            k=(p**16+q**16)**(-1/16)
            z=.03+q*k*(.98-inset+.014*f*ruffle)
            row.append((p*k*(.731-inset+.006*f*ruffle-.016*min(1,max(0,(q-.27)*9))),
                        y+ruffle*fall if ruffle else level(z),z))
        rows.append(row)
    grid('linen',rows)
    tube('linen',rows[2],.0038,5)
    # A tucked edge under the throw. Follow the same outline on the flat.
    rim=rows[-1][:-1]
    def edge(i):return V(rim[i%128])
    def corner(x,z):return (x,level(z),z)
    ends=[V(corner(x,z)) for x,z in [(-.54,.79),(.54,.79),(.54,-.73),(-.54,-.73)]]
    # Put a sample on either side of the tuck, away from both rest points.
    stations=np.linspace(.79,-.73,33)
    stations[8:10]=(.37,.33)
    for i in range(4):
        arc=[edge(i*32+j) for j in range(33)]
        inner=[ends[i].lerp(ends[(i+1)%4],j/32) for j in range(33)]
        if i in (1,3):
            inner=[V(corner(inner[0].x,z)) for z in (stations if i==1 else stations[::-1])]
        grid('linen',[arc,[corner(v.x,v.z) for v in inner]])
    grid('linen',[[corner(x,z) for x in (-.54,.54)] for z in stations])


def throw():
    # Knitted bed runner. Give the two hanging ends different lengths.
    path=[(.744,.177),(.744,.238),(.744,.311),(.739,.394),(.738,.451),
          (.73,.489),(.718,.513),(.69,.52),(.642,.52)]
    run=[(-x,y-.029 if i==0 else y) for i,(x,y) in enumerate(path)]
    run+=[(x,.52) for x in np.linspace(-.6,.6,9)]+path[::-1]
    def weave(v):
        row=[]
        for x,y in run:
            k=min(1,(.52-y)*6)
            f=sin(17*v+4*x+4*y)+.54*cos(34*v+5*y)
            z=.886-.49*v+.019*x+.009*sin(x*6+v*7)
            row.append((x+math.copysign(1,x)*k*(.001+.0038*f),
                        y+k*(.015*sin(7*v+x)+.01*f),z))
        return row
    # Ticking stripes are part of the surface, so the bands cannot flicker.
    vs=[0,.036,.052,.079,.118]+[i/24 for i in range(4,21)]+[.88,.92,.948,.964,1]
    rows=[weave(v) for v in vs]
    for i,(a,b) in enumerate(zip(vs,vs[1:])):
        t=(a+b)/2
        stripe=.036<t<.052 or .079<t<.118 or .88<t<.92 or .948<t<.964
        grid('linen' if stripe else wool,rows[i:i+2])
    for row in (rows[0],rows[-1]):tube(wool,[(x,y-.003,z) for x,y,z in row],.004,6)
    for j in (0,-1):
        tube(wool,[row[j] for row in rows],.005,5)
        for i in range(22):
            p=V(weave((i+.5)/22)[j])
            q=p+V((.003*sin(i*3),-.019,.003*cos(i)))
            rod(wool,p,q,.005,5,caps=False)
            rod(wool,q,q+V((.006*cos(i),-.031+.007*cos(9*i),.007*sin(i))),.006,5,end=.003,caps=False)


def bed():
    # Solid divan with a low, recessed toe and pegged oak end rails.
    box('walnut',(0,0,.03),(1.393,.1,1.89),.009,omit=('bottom','back','top'))
    box('oak',(0,.079,.03),(1.48,.222,1.97),.009,omit=('back','top'))
    box('oak',(0,.072,.03),(1.494,.032,1.988),.006,omit=('back','top'))
    box('linen',(0,.274,.03),(1.37,.171,1.86),.03,2,omit=('top','bottom','back'))
    box('oak',(0,0,-.998),(1.5,1.067,.048),.005,omit=('bottom','back'))
    for s in both:
        box('oak',(.712*s,0,-.995),(.073,1.063,.06),.005,omit=('bottom','back','top'))
        box('oak',(.701*s,.061,.979),(.084,.24,.09),.007,omit=('top',))
        for y in (.139,.228,.972):
            z=1.024 if y<.9 else -.965
            rod('walnut',(.706*s,y,z-.004),(.706*s,y,z+.0007),.009,10)
    for j in range(7):
        box('oak',((j-3)*.192,.42,-.975),(.191,.57,.02),.004,omit=('bottom','top','back'))
    box('oak',(0,.967,-.995),(1.376,.094,.06),.005,omit=('back',))
    box('oak',(0,1.054,-.995),(1.5,.046,.06),.009,2,omit=('back',))
    duvet()
    # Folded-back top sheet with a soft rolled edge.
    def fold(u,v):
        x=u*2-1
        return (.694*x,.513-.078*x**12+.027*sin(v*pi)**.6+.006*sin(x*14+v*3),
                -.369+.038*sin(4*x)-v*.221)
    cloth('linen',fold,32,9)
    tube('linen',[fold(i/32,.085) for i in range(33)],.004,5)
    pillow(-.345,-.53,-3)
    pillow(.345,-.66,4)
    throw()


def chest(w,h,d,rows):
    # Graduated drawers, cockbeaded fronts and brass mushroom pulls.
    box('walnut',(0,0,-.012),(w-.084,.084,d-.08),.006,omit=('top','bottom','back'))
    box('oak',(0,.067,-.009),(w-.01,.041,d-.034),.007,omit=('back',))
    box('walnut',(0,.101,-.032),(w-.046,h-.127,d-.057),omit=('back','bottom','top'))
    for s in both:
        box('oak',(s*(w/2-.029),.096,-.019),(.032,h-.124,d-.035),.004,
            omit=('bottom','top','back'))
    box('oak',(0,h-.034,0),(w,.034,d),.007,2,omit=('back',))
    box('oak',(0,h-.046,-.011),(w-.026,.015,d-.032),.004,omit=('back','top'))
    z=d/2-.025
    bottom=.111
    for i,f in enumerate(rows):
        rise=(h-.157)*f
        half=i==len(rows)-1 and w>.6
        for s in both if half else (0,):
            span=(w-.1)/(2 if half else 1)
            x=s*span/2
            box('oak',(x,bottom,z-.015),(span-.005,rise-.005,.03),.004,omit=('back',))
            box('oak',(x,bottom+.012,z-.001),(span-.027,rise-.029,.006),.0025,omit=('back',))
            for a in both if span>.5 else (0,):
                knob((x+a*.187,bottom+rise*.52,z+.005),r=.0125)
        bottom+=rise


def nightstand():
    chest(.42,.5,.38,[.57,.43])


def tallboy():
    chest(.8,1.34,.45,[.237,.218,.202,.186,.157])


def wardrobe():
    box(cream,(0,0,-.018),(1.007,.14,.512),.007,omit=('back','top','bottom'))
    box(cream,(0,.098,-.012),(1.08,.047,.548),.009,omit=('back',))
    box(cream,(0,.143,-.027),(1.042,1.698,.525),.006,omit=('back','bottom','top'))
    for s in both:
        x=s*.249
        panel(cream,(x,1.235,.259),.493,1.147,.061)
        panel(cream,(x,.407,.259),.493,.51,.061)
        for y in (.233,.881,1.681):
            rod('brass',(s*.496,y,.255),(s*.496,y+.066,.255),.007,10)
        knob((s*.049,.914,.259),r=.019)
        for y,h in [(.407,.35),(1.235,.984)]:
            box(cream,(x,y-h/2,.244),(.333,h,.019),.009,omit=('back',))
    for y,w,h,d in [(1.812,1.058,.032,.549),(1.844,1.049,.051,.541),
                    (1.889,1.078,.03,.56),(1.916,1.1,.034,.58)]:
        box(cream,(0,y,0),(w,h,d),.007,omit=('back',))


def bench():
    box('oak',(0,.39,0),(.9,.06,.4),.009,2)
    for s in both:
        x=.4*s
        box('oak',(x,.036,0),(.06,.354,.349),.007,omit=('top',))
        box('oak',(x,0,0),(.06,.056,.36),.008,omit=('bottom',))
        for z in (-.112,.112):
            rod('walnut',(x,.315,z),(s*.431,.315,z),.011,10)
        box('oak',(0,.332,.112*s),(.748,.058,.039),.005,omit=('top',))


def laundry_basket():
    # Willow stakes, bands of waling and a rolled lip.
    def ring(a,b,y):
        row=[]
        for t in np.linspace(0,-2*pi,33):
            k=(cos(t)**6+sin(t)**6)**(-1/6)
            row.append((a*k*cos(t),y,b*k*sin(t)))
        return row
    grid('wicker',[ring(a,a-.06,y) for y,a in
            [(0,.222),(.015,.226),(.236,.243),(.279,.24),(.279,.224),(.184,.218)]])
    for y in (.018,.224,.269):
        a=.225+.071*y if y<.25 else .24
        tube('wicker',ring(a,a-.06,y),.009 if y>.25 else .0055,5)
    for p,q in zip(ring(.226,.166,.021)[:-1:2],ring(.243,.183,.265)[:-1:2]):
        rod('wicker',p,q,.0038,5,caps=False)
    # Fold the washing level across the cat's sleeping spot.
    box('linen',(0,.184,-.013),(.406,.116,.248),.042,2,omit=('bottom',))
    # Striped sleeve tumbling over the near edge.
    def sleeve(u):
        x=-.074+.169*(u-.5)
        f=sin(12*u)+.6*cos(17*u)
        return [(x+.012,.14+.019*f,.191+.004*f),
                (x+.01,.176+.015*f,.192+.003*f),
                (x+.004,.229+.006*f,.193+.003*f),
                (x,.269,.195+.002*f),(x,.287,.179),
                (x,.293+.004*f,.147),(x,.299,.093)]
    rows=list(zip(*(sleeve(i/14) for i in range(15))))
    grid(wool,rows)
    tube(wool,rows[0],.0045,5)
    for v in (.54,.81):
        grid('linen',[[V(a).lerp(V(b),v+k)+V((0,0,.001)) for a,b in zip(*rows[:2])]
                      for k in (0,.094)])
    for s,mat in [(-1,'linen'),(1,'wool_mustard')]:
        def wash(u,v):
            return (s*(.135+.075*u+.01*sin(13*v+2*u)),
                    .3-.042*u+.018*sin(15*v+u)*u,.125-.26*v)
        cloth(mat,lambda u,v:wash(u if s==1 else 1-u,v),6,16)
        tube(mat,[wash(.1,i/16) for i in range(17)],.003,5)


def rug_bedroom():
    rug('rug_blue',(1.47,.02,1))


PIECES={fn.__name__:fn for fn in (bed,nightstand,wardrobe,tallboy,bench,rug_bedroom,laundry_basket)}
