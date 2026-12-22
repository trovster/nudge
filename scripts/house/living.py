"""By the bay window. Dimensions are measured to the walking surfaces."""
from kit import *
from math import exp

cream='painted_cream'
both=(-1,1)

def pad(mat,at,size,r,*,back=False,buttons=(),seed=0):
    """Tailored foam. Keep the deck level, take up slack in the boxing
    below the welt, and pinch only the front of an upright pad."""
    w,h,d=size
    a,b,c=w/2,h/2,d/2
    centre=V(at)+V((0,b,0))
    limits=(a-r,b-r,c-r)
    def sample(q):
        x,y,z=q
        core=V([max(-l,min(l,v)) for l,v in zip(limits,q)])
        p=core+(V(q)-core).normalized()*r
        u=x/a
        load=(1-u*u)**2
        t=(y/b+1)*.5
        front=max(0,z/c)**4
        if back:
            # Tension lines at the bottom corners, gradually fading upwards.
            wave=sin(23*u+t*5+seed)*cos(8*u-4*t)
            p.z-=front*(.016*load*sin(t*pi)**2+.014*t*t+
                        .026*(1-t)**3*(1+wave)+.018*(abs(u)**6)*(1-t)**2)
            for bx,by in buttons:
                dx,dy=x-bx,y-by
                p.z-=front*.034*exp(-420*(dx*dx+dy*dy))*(1+.16*cos(4*math.atan2(dy,dx)))
        else:
            p.y-=.014*front*load*(1-t**6)
            p.z-=front*(.011*load+.018*(sin(15*u+seed+3*t)*cos(9*u-4*t))**6)
        return centre+p

    def axis(l,n):
        return [-l,-l+r*.54,*np.linspace(-l+r,l-r,n+1),l-r*.54,l]
    xs=axis(a,16 if back else 14)
    ys=axis(b,8 if back else 4)
    zs=axis(c,1 if back else 2)
    for s in both:
        grid(mat,[[sample((s*a,y,z)) for y in ys] for z in (zs if s==1 else zs[::-1])])
    grid(mat,[[sample((x,y,c)) for x in xs] for y in ys])
    if back:
        # The rear panel has no tucks. Keep its four rounded corners.
        grid(mat,[[sample((x,y,-c)) for x in xs[::-2]] for y in ys[::2]])
        grid(mat,[[sample((x,-b,z)) for x in xs[::2]] for z in zs])
    grid(mat,[[sample((x,b,z)) for x in xs] for z in zs[::-1]])
    if back:
        for x,y in buttons:
            q=sample((x,y,c))
            rod(mat,q-V((0,0,.006)),q+V((0,0,.016)),.013,10,end=.011)
        line=[]
        for sx,sy,start in [(1,1,0),(-1,1,1),(-1,-1,2),(1,-1,3)]:
            if start==2:
                line.extend(sample((-a+r*.4,y,c)) for y in ys[3:-3][::-1])
            if start==3:
                line.extend(sample((x,-b+r*.4,c)) for x in xs[3:-3])
            for t in np.linspace(start*pi/2,(start+1)*pi/2,5):
                line.append(sample(((a-r)*sx+r*.6*cos(t),(b-r)*sy+r*.6*sin(t),c)))
        line.extend(sample((a-r*.4,y,c)) for y in ys[3:-3])
        tube(mat,line+[line[0]],.0035,4)
    else:
        for y in (-b+r*.56,b-r*.56):
            seam=[sample((x,y,c)) for x in xs]
            for s in both:
                corner=[sample((s*a,y,z)) for z in zs[-2::-1]]
                if s==1:seam+=corner
                else:seam=corner[::-1]+seam
            tube(mat,seam,.0038,5)

def upholstery(chair):
    mat='wool_olive' if chair else 'wool_mustard'
    w,h,d=HOUSE['models']['armchair' if chair else 'sofa']['size']
    a=.14 if chair else .18
    arm=.60 if chair else .62
    depth=d-.2
    # A low shadow rail, turned bobbin feet and a stitched bottom hem.
    for s in both:
        x=s*(w/2-a/2)
        for t in both:
            turned('oak',(s*(w/2-a+.043),0,t*(d/2-.073)),[(0,.03),(.006,.034),(.015,.034),
                (.023,.027),(.052,.042),(.071,.041),(.077,.033),(.084,.045),(.105,.046)],12,caps=False)
        box(mat,(x,.195,.096),(a,arm-.195,depth+.008),.037,2,omit=('bottom',))
        box(mat,(x,.222,-depth/2-.009),(a-.008,arm-.232,.069),.019,
            omit=('bottom','front','back'))
        # Welt around the rolled end of each arm.
        path=[(x-a/2+.016,.21,d/2-.008)]
        for side in both:
            for t in np.linspace(0,pi/2,5)[::-side]:
                path.append((x+side*(a/2-.04+.025*cos(t)),arm-.04+.025*sin(t),d/2-.008))
        path.append((x+a/2-.016,.21,d/2-.008))
        tube(mat,path,.0035,5)
    box('oak',(0,.09,0),(w-.082,.029,d-.062),.007)
    box(mat,(0,.104,0),(w-.006,.129,d-.009),.024,1)
    rod(mat,(-w/2+.023,.123,d/2-.005),(w/2-.023,.123,d/2-.005),.004)
    box(mat,(0,.188,-d/2+.09),(w,.205,.18),.023,1,omit=('bottom','back'))
    count=1 if chair else 3
    width=(w-2*a)/count
    for i in range(count):
        pad(mat,((i-(count-1)/2)*width,.222,.1),(width-.007,.198,depth),.036,seed=i*2)
        studs=[(.0895*j,0 if j%2 else .086) for j in range(-2,3)] if chair else []
        pad(mat,((i-(count-1)/2)*w/count,.352,-depth/2),(w/count-.006,h-.352,.2),
            .042,back=True,buttons=studs,seed=i*3)
    box(mat,(0,.32,-d/2+.067),(w-.035,.061,.126),.011)
    # Shadow in the seam between back and seat.
    box(mat,(0,.226,-depth/2-.01),(w-2*a,.186,.05),.008,omit=('bottom','back'))

def sofa():upholstery(False)
def armchair():upholstery(True)

def coffee_table():
    box('oak',(0,.36,0),(1,.04,.55),.012,2)
    for s in both:
        for t in both:
            x,z=.45*s,.225*t
            turned('oak',(x,0,z),[(0,.018),(.009,.02),(.022,.02),(.028,.017),
                (.041,.021),(.237,.025),(.249,.021),(.258,.025),(.27,.025)],12,caps=False)
            box('oak',(x,.267,z),(.05,.093,.05),omit=('top',))
            rod('walnut',(x,.325,z+t*.024),(x,.325,z+t*.026),.005)
        for y,h in [(.319,.041),(.312,.009)]:
            box('oak',(0,y,s*.225),(.85,h,.021))
            box('oak',(s*.45,y,0),(.021,h,.4))
    # Incomplete water rings and the little checks in the varnish.
    for x,z,r,start,arc in [(-.31,.112,.037,1.1,4.9),(-.286,.131,.04,-2,2.54),(.34,-.124,.033,.6,4)]:
        def stain(u,v):
            t=start+u*arc
            k=r+.002*v*(.8+.32*cos(7*t))+.0004*cos(13*t)
            return x+k*cos(t),.40025,z+k*sin(t)
        cloth('walnut',stain,24,1)
    for i in range(6):
        x=.22*sin(i*23);z=.224*cos(19*i)
        cloth('linen',lambda u,v:(x+u*(.052+.04*sin(9*i)),.4003,z-.012*u-.001*v),1,1)

def tv_unit():
    for s in both:
        for t in both:
            x,z=s*.71,t*.146
            rod('brass',(x,0,z),(x,.029,z),.014,end=.016)
            rod('walnut',(x,.028,z),(s*.663,.17,t*.127),.016,10,end=.03)
        box('walnut',(s*.786,.173,-.005),(.028,.281,.39),.005,omit=('back','top','bottom'))
    box('walnut',(0,.152,-.006),(1.6,.027,.388),.005,omit=('back',))
    box('walnut',(0,.449,0),(1.6,.031,.4),.006,2,omit=('back',))
    box('atlas',(0,.179,.126),(1.552,.27,.022),cell=27,omit=('back',))
    for s in both:
        z=.162+.011*s
        box('walnut',(s*.385,.183,z),(.776,.262,.019),.003,omit=('back',))
        # Fluted end panels and brass-lined finger recesses.
        for j in range(12):
            box('walnut',(s*(.765-j*.014),.184,z+.011),(.008,.26,.005),omit=('back','top','bottom'))
        x=s*.553
        rod('brass',(x,.32,z+.009),(x,.32,z+.013),.027,16)
        rod('atlas',(x,.32,z+.012),(x,.32,z+.014),.021,16,cell=27)
        for t in both:
            rod('iron',(s*.373,.52,-.1),(s*.415,.484,-.1+.029*t),.008)
    box('iron',(0,.51,-.102),(1.1,.63,.056),.009,2,omit=('back',))
    box('atlas',(0,.533,-.072),(1.074,.594,.004),cell=27,omit=('back',))
    rod('atlas',(.491,.521,-.076),(.491,.521,-.072),.0025,6,cell=16)

def field(x,y,z,w,h,rail):
    # Mitred raised and fielded panel. Rings run anticlockwise, outside in.
    rows=[]
    for inset,depth in [(0,-.014),(0,-.003),(.003,0),(rail,0),
                        (rail+.004,-.006),(rail+.012,-.009)]:
        a,b=w/2-inset,h/2-inset
        rows.append([(x+i,y+j,z+depth) for i,j in [(a,b),(-a,b),(-a,-b),(a,-b),(a,b)]])
    for i in range(4):
        grid(cream,[row[i:i+2] for row in rows])
    grid(cream,[rows[-1][2:4],rows[-1][1::-1]])

def window_seat():
    box(cream,(0,0,-.005),(1.548,.058,.413),.005,omit=('bottom','back'))
    box(cream,(0,.047,-.013),(1.588,.288,.417),.006,omit=('back','top'))
    for i in range(4):
        field((i-1.5)*.394,.192,.208,.39,.266,.038)
    box('oak',(0,.326,0),(1.6,.027,.45),.005,omit=('back',))
    box('linen',(0,.351,0),(1.593,.109,.446),.024,3,omit=('back','bottom'))
    for y in (.371,.439):
        rod('linen',(-.776,y,.223),(.776,y,.223),.004)
    for i in range(6):
        for s in both:
            x,z=(i-2.5)*.25,.097*s
            turned('walnut',(x,.459,z),[(0,.015),(.0012,.015)],10)
            turned('linen',(x,.459,z),[(0,.013),(.002,.012)],10)

def bookcase():
    box(cream,(0,0,-.009),(.978,.398,.276),.006,omit=('bottom','back','top'))
    for s in both:
        box(cream,(s*.482,.056,-.005),(.032,1.894,.29),.004,omit=('back',)) # just behind the mouldings, not level with them
        field(s*.232,.231,.142,.458,.313,.041)
        knob((s*.042,.285,.134),r=.01)
    for y,h,d in [(0,.057,.3),(.054,.015,.294),(1.89,.016,.285),(1.905,.018,.294)]:
        box(cream,(0,y,0),(1,h,d),.004,omit=('back','bottom') if not y else ('back',))
    # V-grooved lining, and four fixed pigeonholes at the extra solids.
    for i in range(10):
        box(cream,((i-4.5)*.094,.415,-.14),(.092,1.509,.02),omit=('back','top','bottom'))
    for y in (.39,.78,1.17,1.56,1.92):
        box(cream,(0,y,-.007),(.946,.03,.286),.004,omit=('back',)) # set back from the sides, which hide its unlit ends
    for x,y,z,w,h,d in HOUSE['models']['bookcase']['solids'][8:]:
        for s in both:
            box('oak',(x+s*(w-.018)/2,y,z),(.018,h-.015,d),omit=('top','bottom'))
        box('oak',(x,y+h-.018,z),(w,.018,d),.003)

def side_table():
    box('walnut',(0,0,0),(.30,.03,.30),.009,2,omit=('bottom',))
    turned('walnut',(0,.03,0),[(-.03,.028),(0,.043),(.02,.043),(.031,.032),(.042,.035),
        (.076,.024),(.121,.034),(.135,.029),(.148,.022),(.315,.026),(.32,.032),
        (.335,.03),(.35,.022),(.384,.036),(.405,.03),(.422,.04),(.442,.04)],16,caps=False)
    for y in (.058,.349,.432):
        turned('brass',(0,y,0),[(0,.034),(.005,.034)],16)
    box('walnut',(0,.47,0),(.45,.03,.45),.01,2)

def fireplace():
    for x,w in [(0,.76),(-.5145,.269),(.5145,.269)]:
        box('slate',(x,0,-.037),(w,.053,.276),.005,omit=('back','bottom'))
    box('slate',(0,0,.138),(1.298,.053,.074),.006,omit=('bottom',))
    box(cream,(0,1.09,0),(1.3,.06,.35),.009,2,omit=('back',))
    box(cream,(0,1.068,-.014),(1.267,.025,.32),.005,omit=('back','top'))
    box(cream,(0,.78,-.04),(1.207,.29,.27),.005,omit=('back',))
    for y in (.802,1.026):
        box(cream,(0,y,.097),(.819,.019,.015),.004,omit=('back',))
    for s in both:
        x=s*.5
        box(cream,(x,.049,-.044),(.222,1.028,.262),.007,omit=('back','bottom','top'))
        for y,h,w in [(.05,.155,.24),(.2,.022,.238),(.862,.018,.236),(.88,.179,.232),(1.046,.031,.24)]:
            box(cream,(x,y,-.027),(w,h,.29),.005,omit=('back',))
        for j in range(-2,3):
            rod(cream,(x+j*.035,.216,.087),(x+j*.035,.868,.087),.009,6,caps=False)
        rod(cream,(x,.966,.115),(x,.966,.125),.071,16,end=.065)
        rod(cream,(x,.966,.124),(x,.966,.131),.042,16,end=.036)
    # A little cast sunburst centred on the lintel.
    rod('iron',(0,.912,.094),(0,.912,.103),.061,20)
    rod('brass',(0,.912,.103),(0,.912,.108),.046,20)
    for t in np.arange(12)*pi/6:
        rod('iron',(.033*cos(t),.912+.033*sin(t),.107),
            (.033*cos(t),.912+.033*sin(t),.11),.006,5)
    rod('iron',(0,.912,.107),(0,.912,.114),.021,14)
    # Iron canopy, glazed four-petal tiles and a recessed fire basket.
    box('iron',(0,.05,-.112),(.784,.742,.124),omit=('bottom','back'))
    box('iron',(0,.568,.019),(.766,.221,.133),.008,omit=('back','top'))
    for s in both:
        x=s*.318
        box('iron',(x,.049,.015),(.143,.741,.138),omit=('back',))
        for i in range(6):
            y=.119+i*.117
            box('atlas',(x,y-.057,.086),(.114,.114,.009),cell=18,omit=('back',))
            for j in range(4):
                with pose((x,y,.091),matrix=Matrix.Rotation(j*pi/2,4,'Z')):
                    grid('atlas',[[(-w,b,.001),(w,b,.001)] for b,w in [(.005,.002),(.031,.014),(.048,.002)]],cell=25)
            rod('atlas',(x,y,.091),(x,y,.094),.01,6,cell=17)
        for u in (.252,.383):rod('brass',(s*u,.054,.085),(s*u,.778,.085),.005,6)
        turned('iron',(s*.211,.053,.067),[(0,.019),(.028,.015),(.241,.011),(.251,.02),(.27,.017),(.282,.006)],10)
    for r in (.266,.28):
        tube('iron',[(r*cos(t),.493+r*.79*sin(t),.087) for t in np.linspace(.32,pi-.32,21)],.009,6)
    for i in range(3):
        y=.127+.043*i
        rod('iron',(-.215,y,.071),(.215,y,.071),.009)
    box('iron',(0,.054,.008),(.449,.061,.143),.006,omit=('bottom','back'))
    for i in range(5):
        a=V((.073*(i-2),.166,-.027))
        b=V((a.x+.058*sin(i*7),.237+.054*sin(17*i),.039))
        rod('walnut',a,b,.048,9)
        rod('oak',b,b+(b-a).normalized()*.003,.039,9)

def cat_tree():
    for x,y,z,w,h,d in HOUSE['models']['cat_tree']['solids']:
        if h<.06:
            box('sheepskin',(x,y,z),(w,h,d),.017,2,omit=('bottom',) if not y else ())
            rod('linen',(x-w/2+.017,y+.014,z+d/2),(x+w/2-.017,y+.014,z+d/2),.003)
        else:
            # Continuous helical ridges. Each groove is the next twist's root.
            turns=round(h/.017)
            rows=[]
            for j in range(turns*3+1):
                row=[]
                for i in range(9):
                    u=i/8
                    a=-2*pi*u
                    r=.046 if j%3 else .041
                    row.append((x+r*cos(a),y+h*(j/3+u-.5)/turns,z+r*sin(a)))
                rows.append(row)
            grid('sisal',rows)
    for i in range(6):
        x=-.17+.011*i
        tube('sisal',[(x,.408,.22),(x-.012,.422,.22),(x-.009,.432,.215),
                      (x-.018,.439,.197),(x-.021,.439,.178+.012*sin(i))],.002,4)

def pouf():
    # Softened square footprint. Cable pairs trade places over alternate ribs.
    box('linen',(0,0,0),(.454,.42,.454),.061,3,omit=('bottom',))
    for side in range(4):
        with pose(turn=side*90):
            for rib in (-.108,0,.108):
                tube('linen',[(rib,y,z) for y,z in [(.01,.193),(.052,.226),(.18,.229),
                                                      (.342,.226),(.381,.221),(.408,.196)]],.008,6)
            for j in range(4):
                for strand in both:
                    path=[]
                    for i in range(17):
                        t=i/16
                        a=4*pi*t
                        edge=max(0,abs(2*t-1)-.69)/.31
                        x=(j-1.5)*.108+strand*.026*cos(a)
                        path.append((x,.013+.394*t,.231+strand*.009*sin(a)-.031*edge**2))
                    tube('linen',path,.012,4)

def door_leaf():
    # Recessed brass cups fit the thin open leaf on both sides of the door.
    for x,w in [(-.368,.064),(0,.04),(.368,.064)]:
        box(cream,(x,0,0),(w,2,.04),.002)
    for s in both:
        x=s*.178
        for y,h in [(0,.125),(.874,.138),(1.883,.117)]:
            box(cream,(x,y,0),(.316,h,.026 if y==.874 else .04),omit=('left','right'))
        for y,h in ((.125,.749),(1.012,.871)):
            box(cream,(x,y,0),(.316,h,.017),omit=('left','right','top','bottom'))
    for s in both:
        with pose(turn=90+s*90):
            for x in (-.178,.178):
                for y,h in ((.125,.749),(1.012,.871)):
                    field(x,y+h/2,.02,.315,h,.022)
            x=.286*s
            rod('brass',(x,.943,.012),(x,.943,.015),.037,16)
            rod('walnut',(x,.943,.015),(x,.943,.017),.026,16)
            rod('brass',(x,.943,.017),(x,.943,.02),.017,12)
    for y in (.17,.91,1.73):
        rod('brass',(.394,y,0),(.394,y+.103,0),.007)

def rug_living():
    box('rug_blue',(0,0,0),(2.37,.012,1.7),.004,omit=('bottom',))
    for s in both:
        for inset,b in ((.014,.01),(.035,.004)):
            box('linen',(0,.0114,s*(.85-inset)),(2.37-2*inset,.001,b))
            box('linen',(s*(1.185-inset),.0114,0),(b,.001,1.7-2*inset+b))
        for i in range(78):
            z=(i-38.5)*.0214
            rod('linen',(s*1.183,.006,z),(s*(1.197+.003*sin(9*i)),.003,z+.003*cos(8*i)),.004,4,caps=False)

PIECES={fn.__name__:fn for fn in (sofa,coffee_table,tv_unit,window_seat,bookcase,
    armchair,side_table,fireplace,pouf,rug_living,cat_tree,door_leaf)}
