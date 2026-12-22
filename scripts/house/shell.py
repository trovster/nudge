"""Room boundaries, joinery and the two flights of guard rail."""
from kit import *

trim='painted_cream'
def face(mat,x0,x1,y0,y1,z=0,uv=None):
    if x1-x0>.0001 and y1-y0>.0001:
        grid(mat,[[(x,y,z) for x in (x0,x1)] for y in (y0,y1)],uv=uv)

def window(width,lo,hi,room):
    a=width/2; h=hi-lo
    # Set the view back from the glass for a little parallax.
    face('outside',-a-.65,a+.65,lo-.55,hi+.55,-.39,[(0,0),(1,0),(0,1),(1,1)])
    face('glass',-a,a,lo,hi,-.127)
    box(trim,(0,lo-.034,-.045),(width+.13,.035,.25),.006)
    box(trim,(0,lo-.077,.015),(width+.055,.043,.027),.005)
    count=3 if width>1.25 else 2
    for i in range(count+1):
        x=(width-.054)*(i/count-.5)
        box(trim,(x,lo,-.095),(.055,h,.089),.005)
        if width>=1.1:
            box(trim,((i+.5)*width/count-a,lo,-.115),(.017,h,.033),.003) if i<count else None
    for f in (0,.64,1):
        box(trim,(0,lo+f*(h-.055),-.092),(width,.055,.086),.005)
    for s in (-1,1):
        rod('brass',(s*.042,lo+.64*h,-.035),(s*.042,lo+.64*h+.035,-.035),.007)
    if room=='kitchen' and lo>1:
        # Raised Roman blind, stacked folds kept above the glazing.
        for i in range(3):
            def fold(u,v):
                return ((u-.5)*(width+.094),hi-.015+i*.053+.085*v+.009*cos(2*pi*u),
                        .043+.029*sin(pi*v)+.008*sin(19*u))
            cloth('linen',fold,24,6)
            tube('painted_sage',[fold(j/24,0) for j in range(25)],.004,5)
        rod('linen',(a+.023,hi+.07,.054),(a+.023,hi-.32,.054),.002)
        turned('brass',(a+.023,hi-.349,.054),[(0,.009),(.018,.008),(.033,.005)],10)
        return
    if room in ('bathroom','landing'):return
    rod('brass',(-a-.21,hi+.135,.088),(a+.21,hi+.135,.088),.014,12)
    for s in (-1,1):
        x=s*(a+.075)
        rod('brass',(x,hi+.135,0),(x,hi+.135,.09),.012)
        bottom=.024 if lo<.7 and room=='kitchen' else lo-.105
        def drape(u,v):
            t=u*9*pi
            return (x+(u-.5)*(.34-.09*v)+s*.012*sin(v*6+u),bottom+v*(hi+.112-bottom)+.008*cos(t),
                    .09+(.041-.014*v)*sin(t+.45*sin(v*4+u))+.008*cos(v*6))
        cloth('linen',drape,36,10)
        for v in (.025,.96):tube('linen',[drape(i/36,v) for i in range(37)],.004,4)
        for i in range(5):
            k=x-.105+i*.052
            tube('brass',[(k,hi+.13+cos(t)*.027,.09+sin(t)*.027) for t in np.linspace(0,2*pi,11)],.003,5)

def opening(op,depth,room,external):
    w=op['width'];a=w/2;l=op['sill'];h=op['head']
    for s in (-1,1):
        box(trim,(s*(a+.029),l,.009),(.062,h-l+.067,.02),.004,omit=('back',))
        box(trim,(s*(a+.051),l,.022),(.012,h-l+.066,.012))
        with pose((s*a,0,0),-s*90):
            face(trim,-depth if s>0 else 0,0 if s>0 else depth,l,h)
    grid(trim,[[(-a,h,z),(a,h,z)] for z in (-depth,0)])
    box(trim,(0,h,.01),(w+.12,.065,.022),.005,omit=('back',))
    box(trim,(0,h+.049,.024),(w+.12,.012,.01))
    if op['kind']=='window':window(w,l,h,room)
    elif op['kind']=='front':
        box('painted_green',(0,0,-.098),(w,h,.06),.008)
        for s in (-1,1):
            for y,height in ((.5,.78),(1.5,.96)):
                panel('painted_green',(s*.192,y,-.044),.333,height)
            for y in (.2,1,1.85):
                if s<0:rod('brass',(s*.429,y,-.04),(s*.429,y+.095,-.04),.011)
        knob((.35,1,-.04),r=.037)
        box('brass',(0,.895,-.039),(.29,.078,.025),.008)
        box('iron',(0,.913,-.025),(.24,.036,.005))
        rod('brass',(0,1.54,-.07),(0,1.54,-.033),.014)

def walls(room):
    name=room['id']
    paint={'study':'wall_green','bedroom':'wall_pink','bathroom':'wall_sea'}.get(name,'wall_cream')
    H=HOUSE['ceiling']
    for wall in HOUSE['walls']:
        if wall['floor']!=room['floor']:continue
        X=wall['axis']=='x'; p=wall['at']; ext=wall['thick']>.11
        for s in (-1,1):
            k=p+s*wall['thick']/2
            spans=[]
            for x,z,u,v in room['rects']:
                a,b,c,d=(x,z,u,v) if X else (z,x,v,u)
                if b<k+s*.002<d and (abs(k-(b if s==1 else d))<.051):
                    left,right=max(a,wall['from']),min(c,wall['to'])
                    if right>left:spans.append((left,right))
            if not spans:continue
            sign=s if X else -s
            with pose((0,0,k) if X else (k,0,0),(0 if s>0 else 180) if X else s*90):
                def segment(a,b,l,h):
                    face(paint,a,b,l,h)
                    if b-a<.014:return
                    if l==0:
                        for y,dy,dz in [(0,.119,.021),(.117,.019,.017),(.134,.013,.009)]:
                            box(trim,((a+b)/2,y,dz/2),(b-a,dy,dz),.002,omit=('back','bottom','left','right'))
                    if h==H:
                        for y,dy,dz in [(2.43,.07,.027),(2.465,.035,.061)]:
                            box(trim,((a+b)/2,y,dz/2),(b-a,dy,dz),.005,omit=('back','top','left','right'))
                for a,b in spans:
                    a,b=sorted((sign*a,sign*b))
                    for op in sorted(wall['openings'],key=lambda o:o['at']*sign):
                        t=op['at']*sign
                        if not a<t<b:continue
                        L,R=t-op['width']/2,t+op['width']/2
                        segment(a,L,0,H)
                        if op['sill']:segment(L,R,0,op['sill'])
                        segment(L,R,op['head'],H)
                        with pose((t,0,0)):opening(op,wall['thick'] if ext else .05,name,ext)
                        a=R
                    segment(a,b,0,H)
    if name=='kitchen':
        # The end of the wall behind the bowls, which no room's edge runs along.
        with pose((1.05,0,0),90):segment(.45,.55,0,H)
        for a,b,h in [(-.25,1.5,1.58),(1.5,2.9,1.087),(2.9,4.5,1.45)]:
            face('tile_metro',a,b,.92,h,-3.497)
            box('brass',((a+b)/2,h,-3.494),(b-a,.009,.013))
        with pose((4.497,0,0),-90):
            face('tile_metro',-3.5,-1.3,.92,1.45)
            box('brass',(-2.4,1.45,.003),(2.2,.009,.013))
            # Tongue-and-groove dado in the eating nook.
            for i in range(32):
                box('painted_sage',(-.5+(i+.5)*.125,.13,.005),(.124,.771,.011),.002,
                    omit=('back','top','bottom'))
            for y,h,d in ((.877,.046,.021),(.919,.019,.035),(.937,.013,.042)):
                box(trim,(1.5,y,d/2),(4,h,d),.004,omit=('back',))
        for x in (.21,3.058):
            box(trim,(x,1.21,-3.485),(.145,.087,.017),.005,omit=('back',))
            for a in (-.033,.033):
                for dx,y in ((0,1.258),(-.013,1.24),(.013,1.24)):
                    box('iron',(x+a+dx,y,-3.475),(.005,.008,.003))
                box(trim,(x+a,1.277,-3.474),(.015,.014,.007),.002)
    if name=='bathroom':
        face('tile_metro',-4.5,-1.05,0,1.18,-3.498)

def baluster(x,y,z,h,post=False):
    profile=[(0,.019),(.17,.019),(.19,.024),(.22,.016),(.27,.012),(.34,.021),(.4,.018),(.71,.011),(.76,.021),(.8,.013),(.82,.019),(1,.019)]
    if post:
        box(trim,(x,y,z),(.078,h,.078),.005)
        turned('oak',(x,y+h,z),[(0,.048),(.019,.048),(.029,.027),(.048,.041),(.071,.038),(.09,.018)],12)
    else:turned(trim,(x,y,z),[(a*h,r) for a,r in profile],8,caps=False)

def stairs(landing):
    st=HOUSE['stairs']; H=HOUSE['floors'][1]; rail=st['rail']
    a,b=st['x']; w=b-a; m=(a+b)/2; z=st['bottom']; d=st['tread']; n=st['steps']; rise=H/n
    if landing:
        for x1,z1,x2,z2 in [(.05,-.14,.05,z),(.05,z,b,z)]:
            for i in range(round((abs(x2-x1)+abs(z2-z1))/.12)):
                t=i/round((abs(x2-x1)+abs(z2-z1))/.12)
                baluster(x1+t*(x2-x1),0,z1+t*(z2-z1),rail-.03,i==0)
            rod('oak',(x1,rail-.03,z1),(x2,rail-.03,z2),.03,12)
            box(trim,((x1+x2)/2,0,(z1+z2)/2),(abs(x2-x1)+.065,.047,abs(z2-z1)+.065),.004)
        baluster(b,0,z,rail-.03,True)
        return
    for i in range(n):
        top=(i+1)*rise; edge=z-i*d
        # From behind the string, so that their faces don't share a plane.
        box(trim,(m+.02,top-rise,edge-.028),(w-.04,rise-.028,.024))
        if i<n-1:
            box('oak',(m,top-.034,edge-d/2),(w,.034,d),.006)
            box('rug_rust',(m,top-.007,edge-d/2),(.59,.01,d),.003)
        box('rug_rust',(m,top-rise,edge-.015),(.59,rise,.008))
        for s in (-1,1):
            x=m+s*.268
            box('linen',(x,top-rise,edge-.01),(.015,rise,.003))
            if i<n-1:box('linen',(x,top+.003,edge-d/2),(.015,.001,d))
        if i<n-1:
            rod('brass',(m-.315,top+.014,edge-d+.02),(m+.315,top+.014,edge-d+.02),.007)
            for j in (0,.5):baluster(a,top,edge-j*d,rail-.03+j*rise,i==j==0)
    rod('oak',(a,rise+rail-.03,z),(a,H+rail-.03,z-(n-1)*d),.03,16)
    # Closed string and tongue-and-groove under-stair cupboard.
    for i in range(n-1):
        t=(i+1)*rise-.035
        box(trim,(a+.022,0,z-(i+.5)*d),(.044,t,d),.003,omit=('bottom',))
    # The last panel, on to the kitchen wall. Without it there's a dark gap that looks like the way to a cellar.
    box(trim,(a+.022,0,-.295),(.044,H-.25,.31),.003,omit=('bottom',))
    grid(trim,[[(x,y,k) for x in (a,b)] for y,k in [(0,z),(H-rise-.04,-.14)]])
    with pose((.099,0,.2),-90):
        panel(trim,(0,.81,0),.62,1.53)
        knob((.24,.98,0))

def build(room):
    name=room['id']; ceiling=HOUSE['ceiling']
    floor='tile_floor' if room['surface']=='tile' else 'oak_floor'
    x,z,u,v=HOUSE['well']
    for top in (False,True):
        rects=room['rects']
        if (name=='hall' and top) or (name=='landing' and not top):
            a,b,c,d=rects[0]
            rects=[(a,b,c,z),(a,z,x,v),(u,z,c,v),(a,v,c,d)]
        for a,b,c,d in rects:
            y=ceiling if top else 0
            mat='wall_white' if top else floor
            coords=[(i,y,j) for j in ((b,d) if top else (d,b)) for i in (a,c)]
            grid(mat,[coords[:2],coords[2:]],uv=[(i/MATERIALS[mat][1],j/MATERIALS[mat][1]) for i,_,j in coords])
    walls(room)
    if name=='landing':
        for k,s in ((x,1),(u,-1)):
            with pose((k,0,0),s*90):face(trim,*sorted((-s*z,-s*v)),-.25,0)
        face(trim,x,u,-.25,0,z)
        with pose((0,0,v),180):face(trim,-u,-x,-.25,0)
    if name in ('hall','landing'):stairs(name=='landing')
