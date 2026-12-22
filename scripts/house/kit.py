"""Nudge modelling kit (run in Blender via build.py).

Add scripts/house/<room>.py with e.g.
    from kit import box, turned, panel, knob
    def console(id):
        box('oak', (0,.74,0), (.8,.04,.28), .006)
        for x in (-.37,.37):
            for z in (-.11,.11):
                turned('oak',(x,0,z),[(0,.03),(.74,.03)])
    PIECES = {'console': console}

Functions receive the furniture id (or may take no arguments). Emit geometry
directly. No Blender context, parenting, transforms, export or join needed.
Use house.json metres, Y up, front +Z, at model origin. box takes the same
bottom centre and size as a solid. Omit faces by name with omit=('back',...).
with pose((x,y,z), turn=90): ... nests translations and degrees about Y.
turned/lathe profile is (height,radius), bottom to top, then back down inside
for hollow ware. rod joins arbitrary endpoints. panel and knob use front
centre (panel extends back, knob forward). cloth samples a parametric surface.
grid rows run along V, columns U, normal U cross V. UVs are automatic in
metres, atlas cells 0..15 are art and 16..31 solid swatches (see paint.py).
MATERIALS maps names to (hex, repeat metres, roughness, metallic).
Build with --room living (rebake this room and missing/changed rooms),
--draft for previews, --no-bake for geometry only. Check counts and inspect
your room in context. Keep the whole room including shell at 20 materials
or fewer. Names resolve in your own PIECES first, then across all modules.
Reuse fixtures such as ceiling_lamp, picture_tall and floor_plant by omitting
them. Shared surfaces can simply iterate the solids, e.g.
    for x,y,z,w,h,d in HOUSE['models']['low_shelf']['solids']:
        box('oak',(x,y,z),(w,h,d),.004)
cushion(mat,at,size) adds cord and compression folds. rug(mat,size,at) adds
binding and short fringe. For a custom throw, cloth('linen',fn,nu,nv) calls
fn(u,v) for u,v from 0 to 1. For pulls use handle((x,y,z),width) or knob.
For a solid accent use box('atlas',at,size,cell=18). Reserve new image cells
in paint.py and rerun python3 scripts/house/paint.py when changing artwork.
Each helper emits its own non-overlapping light charts. Limit tiny disconnected
details, especially on 1024 maps, since each chart needs 9 px of gutter.
Use --cached to reuse unchanged maps. A full bake without --room or --cached
refreshes indirect light across rooms after palette or lighting changes.
Texture generation uses system python3 with Pillow and ImageMagick (magick).
Delete a material's cached WebPs in concepts/house when editing its formula.
"""
import math, json, contextlib
from math import pi, cos, sin, sqrt
from pathlib import Path
import numpy as np
from mathutils import Vector as V, Matrix

ROOT = Path(__file__).resolve().parents[2]
HOUSE = json.loads((ROOT/'src/sim/house.json').read_text())
WORK = ROOT/'concepts/house'
WORK.mkdir(parents=True, exist_ok=True)
OUT = ROOT/'public/assets/models'
MATERIALS = {}
def register(scale,rough,metal=0,**names):
    for name,color in names.items():
        MATERIALS[name]=(color,scale,rough,metal)

register(1.8,.41,oak='b58660',walnut='80442a',oak_floor='c18d5c')
register(.8,.36,painted_cream='f4e7cc',painted_sage='8c9e83',painted_green='244e46',
         painted_pink='c98883',painted_sea='76aaa5')
register(1,.86,wall_cream='ede3d1',wall_white='fff5e4',wall_green='315348',
         wall_pink='eac0b4',wall_sea='9dc5b9')
register(.42,.88,wool_mustard='e4b449',wool_olive='838045',linen='ebd6b3',
         velvet='36636a',sheepskin='fff3da',wicker='c58649',sisal='bc955f')
register(.56,.89,rug_blue='515584',rug_rust='b85335')
register(1.6,.47,tile_floor='d9c5ad',slate='494440',marble='efece2',brick='a34b32')
register(.8,.24,tile_metro='f4f0e1',china='fdf4db',mint='94d7cf')
register(.5,.25,.88,brass='ecb666',chrome='e1e5e5',iron='312f32')
register(.5,.42,leather='9d502e',glass='bddee3',atlas='ffffff',outside='ffffff')
parts=[]
transform=Matrix.Identity(4)

@contextlib.contextmanager
def pose(at=(0,0,0),turn=0,*,matrix=None):
    global transform
    old=transform
    transform=old @ Matrix.Translation(at) @ (matrix if matrix is not None else Matrix.Rotation(math.radians(turn),4,'Y'))
    try: yield
    finally: transform=old

def grid(mat, rows, *, uv=None, normal=None, cell=None, weight=1):
    """One rectangular light island. uv is a grid in texture repeats."""
    h,w=len(rows),len(rows[0])
    p=[V(v) for row in rows for v in row]
    faces=[(a,a+1,a+1+w,a+w) for j in range(h-1) for a in range(j*w,j*w+w-1)]
    if normal is None:
        n=[V((0,0,0)) for _ in p]
        for a,b,c,d in faces:
            f=(p[c]-p[a]).cross(p[d]-p[b]).normalized()
            for i in (a,b,c,d): n[i]+=f
        n=[x.normalized() for x in n]
    else:
        n=[V(x) for row in normal for x in row]
    def distances(lines):
        steps=[max((l[i]-l[i-1]).length for l in lines) for i in range(1,len(lines[0]))]
        return np.cumsum([0]+steps)
    u=distances([p[i:i+w] for i in range(0,len(p),w)])
    v=distances([p[i::w] for i in range(w)])
    st=np.array([(x,y) for y in v for x in u])
    size=np.maximum([u[-1],v[-1]],.00001)
    tex=st/MATERIALS[mat][1] if uv is None else np.array(uv).reshape(-1,2)
    if cell is not None:
        tex=((st/size*.96+.02 if cell<16 else .5)+np.array([cell%4,7-cell//4]))/[4,8]
        tex=np.broadcast_to(tex,st.shape)
    r=transform.to_3x3()
    parts.append((mat,[tuple(transform@x) for x in p],[tuple(r@x) for x in n],faces,tex,st/size,size*weight))

def box(mat, at, size, bevel=0, seg=1, *, omit=(), cell=None, weight=1):
    """Rounded cuboid. Grain runs along the longer side. seg=1 costs 108 tris,
    use bevel=0 (12 tris) for small details. Omit left/right/top/bottom/back/front."""
    half=V(size)*.5
    center=V(at)+V((0,half.y,0))
    b=min(bevel,min(size)*.49)
    def coords(ext):
        if not b: return [-ext,ext]
        pos=[ext-b+b*i/seg for i in range(seg+1)]
        return [-x for x in reversed(pos)]+pos
    for k,labels in enumerate([('left','right'),('bottom','top'),('back','front')]):
        for s,label in zip((-1,1),labels):
            if label in omit: continue
            i,j=(k+1)%3,(k+2)%3
            if k==1: i,j=j,i; sign=-s
            else: sign=s
            rows=[]; normals=[]; tex=[]
            for y in coords(half[j]):
                row=[]; ns=[]; ts=[]
                for x in coords(half[i]):
                    q=V((0,0,0)); q[k]=s*half[k]; q[i]=x*sign; q[j]=y
                    if b:
                        t=V([max(b-e,min(e-b,z)) for e,z in zip(half,q)])
                        n=(q-t).normalized(); q=t+n*b
                    else:
                        n=V((0,0,0)); n[k]=s
                    row.append(center+q); ns.append(n)
                    a,c=(center+q)[i],(center+q)[j]
                    if size[j]>size[i] and mat in ('oak','walnut','oak_floor'): a,c=c,a
                    ts.append((a/MATERIALS[mat][1],c/MATERIALS[mat][1]))
                rows.append(row); normals.append(ns); tex.append(ts)
            grid(mat,rows,uv=tex,normal=normals,cell=cell,weight=weight)

def turned(mat,at,profile,n=12,*,caps=True,cell=None):
    x,y,z=at
    rings=[]; normals=[]
    for j,(h,r) in enumerate(profile):
        a,b=profile[max(0,j-1)],profile[min(j+1,len(profile)-1)]
        angles=[-2*pi*i/n for i in range(n+1)]
        rings.append([(x+cos(t)*r,y+h,z+sin(t)*r) for t in angles])
        normals.append([V((cos(t)*(b[0]-a[0]),a[1]-b[1],sin(t)*(b[0]-a[0]))).normalized() for t in angles])
    uv=None
    if mat in ('oak','walnut'):
        uv=[[(h/1.8,i*2*pi*r/n/1.8) for i in range(n+1)] for h,r in profile]
    grid(mat,rings,normal=normals,cell=cell,uv=uv)
    if caps:
        for sign,(h,r) in [(-1,profile[0]),(1,profile[-1])]:
            if r<.00001: continue
            # Disc as a single chart with radial UVs.
            points=[V((x+cos(t)*r,y+h,z+sin(t)*r)) for t in [-sign*2*pi*i/n for i in range(n)]]
            uv=np.array([((p.x-x)/r,(p.z-z)/r) for p in points])*.5+.5
            tex=uv*r*2/MATERIALS[mat][1] if cell is None else np.tile([(cell%4+.5)/4,(7.5-cell//4)/8],(n,1))
            parts.append((mat,[tuple(transform@p) for p in points],[tuple(transform.to_3x3()@V((0,sign,0)))]*n,
                          [(0,i,i+1) for i in range(1,n-1)],tex,uv,np.array([2*r]*2)))
lathe=turned

def rod(mat,a,b,r,n=8,*,end=None,caps=True,cell=None):
    d=V(b)-V(a)
    with pose(a,matrix=V((0,1,0)).rotation_difference(d).to_matrix().to_4x4()):
        turned(mat,(0,0,0),[(0,r),(d.length,end if end is not None else r)],n,caps=caps,cell=cell)

def tube(mat,points,r,n=8,cell=None):
    p=list(map(V,points)); rows=[]; norms=[]
    axis=V((0,0,1))
    for i,c in enumerate(p):
        t=(p[min(i+1,len(p)-1)]-p[max(i-1,0)]).normalized()
        if abs(t.dot(axis))>.99: axis=t.orthogonal()
        b=t.cross(axis).normalized(); axis=b.cross(t)
        ns=[axis*cos(2*pi*j/n)+b*sin(2*pi*j/n) for j in range(n+1)]
        rows.append([c+r*v for v in ns]); norms.append(ns)
    grid(mat,rows,normal=norms,cell=cell)

def knob(at,mat='brass',r=.017):
    with pose(at,matrix=Matrix.Rotation(pi/2,4,'X')):
        turned(mat,(0,0,0),[(h*r,w*r) for h,w in [(0,.8),(.22,.8),(.4,.35),(.82,.35),(1,1),(1.43,.94),(1.6,.53)]],12)

def handle(at,width=.13,mat='brass',r=.007):
    x,y,z=at
    tube(mat,[(x+u*width,y,z+d) for u,d in [(-.5,0),(-.5,.019),(-.45,.026),(.45,.026),(.5,.019),(.5,0)]],r)
    for s in (-1,1):
        rod(mat,(x+s*width/2,y,z),(x+s*width/2,y,z+.004),r*1.8)

def panel(mat,at,w,h,rail=.055,glass=False):
    x,y,z=at
    for s in (-1,1):
        box(mat,(x+s*(w-rail)/2,y-h/2,z-.011),(rail,h,.022),.0025,omit=('back',))
        box(mat,(x,y+s*(h-rail)/2-rail/2,z-.011),(w-rail*2,rail,.022),.0025,omit=('back',))
    box('glass' if glass else mat,(x,y-h/2+rail,z-.017),(w-2*rail,h-2*rail,.009))
    for s in (-1,1):
        box(mat,(x+s*(w/2-rail-.003),y-h/2+rail,z-.01),(.006,h-rail*2,.006))
        box(mat,(x,y+s*(h/2-rail-.003)-.003,z-.01),(w-rail*2,.006,.006))

def cloth(mat,fn,nu=24,nv=10,**kw):
    grid(mat,[[fn(i/nu,j/nv) for i in range(nu+1)] for j in range(nv+1)],**kw)

def cushion(mat,at,size,piping=True,wrinkles=.003):
    x,y,z=at; w,h,d=size
    # Project six grids onto one superellipsoid, including both broad
    # faces. Using the same samples along each seam keeps the shell closed.
    def point(q):
        a,b,c=q
        scale=(abs(a)**6+abs(b)**6+abs(c)**6)**(-1/6)
        t=math.atan2(c,a)
        pleat=wrinkles*sin(33*t+b*3)*cos(15*t-b)*(max(abs(a),abs(c))*scale)**9
        return (x+a*(w*.5*scale+pleat),y+h*.5+b*(h*.5*scale+pleat),z+c*(d*.5*scale+pleat))
    samples=(18,8,18)
    for k in range(3):
        i,j=(k+1)%3,(k+2)%3
        for sign in (-1,1):
            def patch(u,v):
                q=[0,0,0]
                q[k]=sign; q[i]=sign*(2*u-1); q[j]=2*v-1
                return point(q)
            cloth(mat,patch,samples[i],samples[j])
    if piping:
        for b in (-.76,.76):
            line=[]
            for i in range(97):
                t=i*pi/48
                a,c=cos(t),sin(t)
                m=max(abs(a),abs(c))
                line.append(point((a/m,b,c/m)))
            tube(mat,line,.003,5)

def rug(mat,size,at=(0,0,0),trim='linen'):
    x,y,z=at; w,h,d=size
    box(mat,at,size,.004,omit=('bottom',))
    for s in (-1,1):
        for j in range(3):
            box(trim if j!=1 else mat,(x,y+h-.002,z+s*(d/2-.018-j*.011)),(w-.03,.0026,.009))
            box(trim if j!=1 else mat,(x+s*(w/2-.018-j*.011),y+h-.002,z),(.009,.0027,d-.03))
        for i in range(int(d*72)):
            a=x+s*w/2; b=z-d/2+(i+.5)/72
            rod(trim,(a,y+h*.45,b),(a+s*(.012+.004*sin(i*9)),y+.003,b+.002*sin(i)),.003,4,caps=False)
