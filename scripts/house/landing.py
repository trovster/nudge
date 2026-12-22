"""A built-in reading seat and family storage at the stair ends."""
from kit import *

both=(-1,1)
green='painted_green'
wool='wool_mustard'


def window_seat_small():
    box(green,(0,0,-.02),(1.228,.074,.394),.005,omit=('bottom','top','back'))
    box(green,(0,.052,-.01),(1.292,.03,.427),.006,omit=('back',))
    box(green,(0,.077,-.024),(1.269,.218,.401),.005,omit=('top','bottom','back'))
    box('oak',(0,.29,0),(1.3,.031,.45),.007,omit=('back',))
    for i in (-1,0,1):
        x=.405*i
        box(green,(x,.087,.185),(.398,.193,.025),.005,omit=('back',))
        box(green,(x,.103,.196),(.365,.16,.014),.005,omit=('back',))
        # Recessed half-moon brass drawer cup.
        def cup(u,v):
            a=u*pi
            return (x+(.053-.011*v)*cos(a),.181+(.03-.019*v)*sin(a),.202+.022*sin(v*pi/2))
        cloth('brass',cup,12,4)
        for s in both:rod('brass',(x+s*.052,.185,.197),(x+s*.052,.185,.205),.005)
    # Piped box cushion. Ease in the boxing below the flat sleeping area.
    rows=[]
    for y,r,pull in [(.32,.018,0),(.332,.006,.4),(.361,0,1),(.397,.002,.7),(.42,.023,0)]:
        row=[]
        for i in range(65):
            side,j=divmod(i%64,16)
            a=2*j/16-1
            u,v=[(a,1),(1,-a),(-a,-1),(-1,a)][side]
            phase=i%64
            p=pull*(.003*sin(1.47*phase+32*y)+.002*sin(2.22*phase-17*y))
            row.append((u*(.645-r-.029*v**12+p),y+p,v*(.22-r-.021*u**12+p)))
        rows.append(row)
    grid(wool,rows)
    # Carry the face across the centre, matching the easing at all four edges.
    cloth(wool,lambda u,v:((2*u-1)*(.622-.029*(1-2*v)**12),.42,
                           (1-2*v)*(.197-.021*(2*u-1)**12)),16,16)
    for row in (rows[1],rows[3]):tube(wool,row,.0038,5)


def low_shelf():
    # A low oak pigeonhole unit with fitted cane-fronted pull-outs.
    box('walnut',(0,0,-.011),(.833,.066,.226),.004,omit=('top','bottom','back'))
    box('oak',(0,.049,0),(.894,.037,.278),.005,omit=('back',))
    box('walnut',(0,.086,-.125),(.852,.6,.024),omit=('back','bottom','top'))
    for x in (-.423,0,.423):
        box('oak',(x,.084,-.003),(.029,.605,.265),.004,omit=('top','bottom','back'))
    for y in (.371,.665):
        box('oak',(0,y,-.007),(.839,.026,.253),.004,omit=('back',))
    box('oak',(0,.687,0),(.9,.033,.28),.005,omit=('back',))
    for s in both:
        x=s*.2115
        for y in (.088,.399):
            box('wicker',(x,y,.003),(.378,.243,.231),.014,omit=('back','bottom'))
            for h in (.009,.209,.224):
                box('wicker',(x,y+h,.113),(.379,.011,.018),.003,omit=('back','bottom'))
            # Bowed walnut pull with brass sockets.
            tube('walnut',[(x+.058*cos(t),y+.167-.022*sin(t),.12+.014*sin(t))
                           for t in np.linspace(0,pi,10)],.006,7)
            for a in both:
                k=x+.058*a
                rod('brass',(k,y+.167,.117),(k,y+.167,.125),.012,10)


def runner():
    with pose(turn=90):
        rug('rug_rust',(2.17,.01,.7))


PIECES={fn.__name__:fn for fn in (window_seat_small,low_shelf,runner)}
