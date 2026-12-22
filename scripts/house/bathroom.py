"""Enamel, turned feet and wall-mounted brassware in the sea-green bathroom."""
import kit
from kit import *

both=(-1,1)
sea='painted_sea'


def rim(y,w,d,r,z=0,n=7):
    # Half extents and corner radius, walking clockwise from the front.
    row=[]
    for j,(a,b) in enumerate(((1,1),(1,-1),(-1,-1),(-1,1))):
        for t in np.linspace(j*pi/2,(j+1)*pi/2,n+1):
            row.append((a*(w-r)+r*sin(t),y,z+b*(d-r)+r*cos(t)))
    # Put the texture join at the back, out of the long window reflection.
    row=row[len(row)//2:]+row[:len(row)//2]
    return row+row[:1]


def cap(mat,row,up=True):
    # Planar fan. Reuse the exact boundary of the last section.
    edge=np.array(row[:-1] if up else row[:0:-1])
    verts=np.vstack((edge.mean(axis=0),edge))
    count=len(edge)
    uv=verts[:,[0,2]]
    extent=np.ptp(uv,axis=0)
    parts.append((mat,[tuple(kit.transform@V(p)) for p in verts],
                  [tuple(kit.transform.to_3x3()@V((0,1 if up else -1,0)))]*(count+1),
                  [(0,i+1,(i+1)%count+1) for i in range(count)],
                  uv/MATERIALS[mat][1],(uv-uv.min(axis=0))/extent,extent))


def mould(mat,profile,top=False,bottom=False):
    rows=[rim(*section) for section in profile]
    # Match both normals at the longitudinal texture seam.
    normals=[]
    for j,row in enumerate(rows):
        ns=[]
        for i in range(len(row)-1):
            prev=V(row[(i-1)%(len(row)-1)])
            point=V(row[i])
            u=(point-prev).normalized()+(V(row[i+1])-point).normalized()
            low=V(rows[max(j-1,0)][i])
            high=V(rows[min(j+1,len(rows)-1)][i])
            v=(point-low).normalized()+(high-point).normalized()
            ns.append(u.cross(v).normalized())
        normals.append(ns+ns[:1])
    grid(mat,rows,normal=normals)
    if top:cap(mat,rows[-1])
    if bottom:cap(mat,rows[0],False)


def mixer():
    # In-wall bridge mixer. Local +Z points into the bowl.
    for s in both:
        x=.079*s
        with pose((x,0,0),matrix=Matrix.Rotation(pi/2,4,'X')):
            turned('brass',(0,0,0),[(-.012,.031),(.008,.031),(.013,.023),(.018,.016),
                                   (.047,.016),(.055,.011),(.072,.01)],12)
            for a in (0,90):
                with pose(turn=a):
                    rod('brass',(-.029,.072,0),(.029,.072,0),.006,8)
            turned('china',(0,.073,0),[(0,.012),(.007,.012),(.01,.009)],10)
            rod('atlas',(0,.083,0),(0,.084,0),.004,10,cell=16 if s<0 else 18)
    rod('brass',(-.079,0,.038),(.079,0,.038),.011,10,caps=False)
    tube('brass',[(0,0,.035),(0,0,.076),(0,-.003,.091),(0,-.014,.101),(0,-.032,.103)],.013,12)
    rod('brass',(0,-.024,.103),(0,-.041,.103),.016,12)
    rod('atlas',(0,-.041,.103),(0,-.042,.103),.01,10,cell=27)


def drain(x,y,z):
    turned('brass',(x,y,z),[(0,.026),(.002,.024)],16)
    turned('atlas',(x,y+.002,z),[(0,.019),(.001,.019)],16,cell=27)
    for a in (0,90):
        with pose((x,y+.003,z),a):
            box('brass',(0,0,0),(.039,.001,.003),omit=('bottom',))


def bath():
    # Thin cast shell, with a continuous rolled china lip. The end tap
    # fittings sit inside the rim so all four ledges can carry objects.
    mould(sea,[(.104,.726,.25,.083),(.109,.77,.295,.09),
               (.128,.792,.317,.095),(.164,.805,.33,.097),
               (.24,.812,.336,.1),(.49,.827,.352,.103),(.526,.83,.356,.103)],bottom=True)
    mould('brass',[(.474,.826,.351,.102),(.476,.829,.354,.105),
                   (.482,.829,.354,.105),(.484,.826,.351,.102)])
    mould('china',[(.505,.829,.354,.102),(.51,.842,.367,.108),
                   (.521,.85,.375,.108),(.539,.85,.375,.108),
                   (.554,.845,.37,.103),(.56,.839,.364,.097),
                   (.56,.781,.306,.056),(.556,.774,.299,.051),
                   (.542,.77,.295,.047),(.511,.77,.295,.047),(.218,.767,.292,.051),
                   (.168,.76,.285,.055),(.147,.75,.275,.06),(.14,.733,.258,.064)],top=True)
    with pose((.768,.474,0),-90):mixer()
    drain(.595,.14,0)
    for s in both:
        for t in both:
            x,z=.772*s,.305*t
            turned('brass',(x,0,z),[(0,.038),(.007,.043),(.016,.041),(.024,.031),(.044,.026),
                                    (.073,.033),(.091,.049),(.113,.057),(.126,.065),(.134,.065)],16)
            for j in (-1,0,1):
                tube('brass',[(x+.022*j,.012,z+t*.028),(x+.019*j,.033,z+t*.027),
                              (x+.02*j,.068,z+t*.026),(x+.031*j,.105,z+t*.044),
                              (x+.033*j,.128,z+t*.048)],.007,6)
            turned('brass',(x,.066,z),[(0,.034),(.005,.039),(.011,.038)],16,caps=False)


def toilet():
    # Close-coupled pan with its lid shut. Keep the D-shaped seat and
    # separate lid on the same plan, with a dark gasket between them.
    mould('china',[(0,.129,.229,.083,-.049),(.012,.133,.234,.083,-.049),
            (.032,.133,.233,.083,-.049),(.047,.124,.226,.08,-.049),
            (.076,.111,.218,.08,-.049),(.155,.099,.202,.086,-.04),
            (.197,.106,.222,.094,-.024),(.241,.141,.267,.136,.004),
            (.29,.175,.305,.17,.007),(.331,.185,.315,.182,.007),
            (.356,.184,.314,.18,.007),(.367,.176,.308,.173,.007)],top=True)
    box('china',(0,.316,-.222),(.312,.087,.193),.024,2,omit=('back','bottom'))
    mould('china',[(.374,.139,.083,.034,-.228),(.412,.158,.09,.035,-.228),
            (.725,.182,.096,.033,-.228),(.755,.181,.095,.032,-.228)],bottom=True)
    box('china',(0,.755,-.23),(.38,.045,.2),.015,3,omit=('back',))
    rod('brass',(.172,.688,-.23),(.192,.688,-.23),.021,14)
    rod('brass',(.188,.688,-.23),(.188,.681,-.158),.009,10,end=.014)
    for s in both:
        x=s*.115
        rod('brass',(x,.368,-.114),(x,.397,-.114),.013,10)
        rod('brass',(x-.026,.397,-.114),(x+.026,.397,-.114),.011,12)
    for y,mat in [(.37,'walnut'),(.394,'oak')]:
        mould(mat,[(y,.177,.205,.154,.114),(y+.005,.186,.213,.16,.114),
                   (y+.017,.19,.216,.165,.114),(y+.023,.185,.211,.16,.114),
                   (y+.026,.176,.202,.153,.114)],top=True,bottom=True)


def vanity():
    box('walnut',(0,0,-.016),(.611,.097,.386),.006,omit=('bottom','top','back'))
    box('oak',(0,.069,-.014),(.674,.052,.42),.009,omit=('back',))
    box('oak',(0,.12,-.024),(.654,.57,.407),.005,omit=('back','top','bottom'))
    for s in both:
        panel('oak',(s*.154,.396,.204),.303,.532,.048)
        knob((s*.055,.595,.203),r=.016)
        for y in (.184,.552):
            rod('brass',(s*.304,y,.203),(s*.304,y+.046,.203),.0055)
        for j in range(-1,2):
            box('oak',(s*.154+j*.066,.188,.197),(.003,.416,.003))
    box('oak',(0,.668,-.009),(.67,.039,.427),.006,omit=('back','top'))
    # China sink with broad integral stone shelf and side ledges.
    mould('china',[(.697,.334,.214,.047),(.706,.35,.23,.054),
                   (.73,.35,.23,.054),(.736,.345,.225,.049)],bottom=True)
    mould('marble',[(.733,.344,.224,.049),(.742,.348,.228,.053),
                    (.82,.35,.23,.055),(.836,.345,.225,.052),
                    (.84,.337,.217,.049),(.84,.222,.182,.094)])
    # China drop-in bowl with a flush pop-up waste. The solid is uncut,
    # so the basin and the recessed waterfall mixer share 18 mm of depth.
    mould('china',[(.84,.222,.182,.094),(.84,.216,.176,.088),
                   (.838,.211,.171,.086),(.827,.199,.159,.082),
                   (.822,.19,.15,.078)],top=True)
    turned('brass',(0,.822,0),[(0,.039),(.003,.039),(.005,.035)],24)
    turned('atlas',(0,.827,0),[(0,.033),(.001,.033)],24,cell=27)
    turned('brass',(0,.828,0),[(0,.016),(.006,.016),(.008,.031),(.011,.031),(.012,.028)],24)
    box('brass',(0,.822,-.123),(.081,.012,.053),.004,omit=('bottom',))
    box('brass',(0,.833,-.099),(.067,.007,.093),.003)
    box('atlas',(0,.831,-.062),(.052,.002,.01),cell=27)
    for s in both:
        x=.093*s
        turned('brass',(x,.822,-.119),[(0,.026),(.003,.026),(.006,.021),(.014,.024),(.016,.021)],16)
        rod('china',(x,.838,-.119),(x,.8395,-.119),.015,12)
        rod('atlas',(x,.8395,-.119),(x,.84,-.119),.005,8,cell=16 if s<0 else 18)


def stool():
    box('oak',(0,.41,0),(.34,.04,.34),.016,3)
    for s in both:
        for t in both:
            x,z=.13*s,.13*t
            turned('oak',(x,0,z),[(0,.017),(.006,.02),(.024,.02),(.041,.014),(.131,.017),
                                   (.177,.019),(.188,.015),(.205,.018),(.302,.014),(.348,.021),
                                   (.36,.016),(.375,.021),(.41,.021)],12,caps=False)
            turned('brass',(x,.016,z),[(0,.0205),(.01,.0205)],12,caps=False)
        rod('oak',(.13*s,.152,-.13),(.13*s,.152,.13),.011,10,caps=False)
        rod('oak',(-.13,.128,.13*s),(.13,.128,.13*s),.011,10,caps=False)
        box('oak',(0,.365,.13*s),(.26,.046,.022),.004,omit=('top',))
        box('oak',(.13*s,.365,0),(.022,.046,.26),.004,omit=('top',))


def towel(x,y,w,h,cell):
    # Fold over the rail, easing the linen out into loose flutes below.
    def front(u,v):
        f=sin(19*u+2*v)+.38*cos(33*u-4*v)
        return (x+w*(u-.5)*(1-.108*v)+.008*cos(v*6+3*u),
                y-(h-.009*sin(u*11)-.006*f)*(1-v),
                .033+(.011+.009*f+.003*sin(u*9+v*8))*(1-v**4))
    cloth('linen',front,24,12)
    def over(u,v):
        a,b,c=front(u,1)
        return a,b+.022*sin(pi*v),c-.022+.022*cos(pi*v)
    cloth('linen',over,24,6)
    cloth('linen',lambda u,v:(over(u,1)[0],y-.67*h*v,-.011-.01*v*(1+sin(13*u))),24,2)
    for pos,width in ((.047,.012),(.084,.045),(.161,.011)):
        def band(u,v):
            a,b,c=front(u,pos+width*v)
            return a,b,c+.001
        cloth('atlas',band,24,1,cell=cell)
    tube('linen',[front(i/24,0) for i in range(25)],.0035,5)


def towel_ladder():
    for s in both:
        x=.229*s
        box('oak',(x,0,.011),(.042,1.5,.046),.01,2,omit=('back',))
        for y in (.127,1.345):
            rod('brass',(x,y,-.06),(x,y,0),.014,10)
            rod('brass',(x,y,-.06),(x,y,-.052),.021,12)
    for y in (.101,.337,.6,.855,1.096,1.356):
        rod('oak',(-.231,y,.011),(.231,y,.011),.018,12,caps=False)
        for s in both:rod('walnut',(.241*s,y,.011),(.25*s,y,.011),.009,10)
    towel(-.025,1.356,.329,.546,18)
    towel(.041,.6,.278,.422,24)


def bathmat():
    box('sheepskin',(0,0,0),(.8,.02,.5),.009,2,omit=('bottom',))
    for s in both:
        for x,w in ((.316,.009),(.341,.022),(.365,.006)):
            box('atlas',(s*x,.0185,0),(w,.002,.489),cell=19,omit=('bottom',))
        tube('linen',[(s*.39,.011,z) for z in (-.241,.241)],.007,8)
        for j in range(32):
            z=(j-15.5)*.015
            rod('linen',(s*.383,.008,z),(.398*s,.004,z+.003*cos(j)),.004,5,caps=False)


PIECES={fn.__name__:fn for fn in (bath,toilet,vanity,stool,towel_ladder,bathmat)}
