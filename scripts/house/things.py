"""Nudge still life. From the root, with Blender 5.3 and python3 + Pillow:
blender -b -t 5 --factory-startup --python-exit-code 1 -P scripts/house/things.py --
node scripts/compress.mjs things

--draft makes review sheets only. --only mug,urn previews a subset in isolation.
Modelling dimensions are mm, Z up and -Y forward. Atlas v runs bottom to top.
"""
import argparse
import json
from math import pi, sin, cos, sqrt, atan2, radians, ceil, hypot
from pathlib import Path
import random
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / 'concepts/things'
TAU = 2*pi


def illustrations():
    """Original flat artwork, before printing it onto the textured stocks."""
    from PIL import Image, ImageDraw
    cream, navy, rust, gold = '#fff1cc', '#233e60', '#bd482e', '#e7a434'
    for key, ground in [('cat','#8ba4a4'), ('sun','#edb039'), ('back','#f8d680'),
                        ('willow','#eee9d9'), ('buttons','#383741'), ('meadow','#245553'), ('rose','#963e38'),
                        ('dial','#f8ebce'), ('plate','#eeeada'), ('label','#efe4ca'),
                        ('leaf','#45622d'), ('stamp','#d3bd97')]:
        im = Image.new('RGB',(1024,1024),ground)
        d = ImageDraw.Draw(im)
        def oval(x,y,w,h,c):
            d.ellipse((x-w,y-h,x+w,y+h),fill=c)
        def line(points,c,w):
            d.line(points,c,w,joint='curve')
        def petal(x,y,a,w,h,c):
            d.polygon([(x+w*cos(t)*cos(a)-h*sin(t)*sin(a),
                        y+w*cos(t)*sin(a)+h*sin(t)*cos(a))
                       for t in [i*pi/12 for i in range(24)]],fill=c)
        def flower(x,y,r,c):
            for i in range(7):
                a=i*TAU/7
                petal(x+r*cos(a),y+r*sin(a),a,r*.85,r*.46,c)
            oval(x,y,.5*r,.5*r,gold)
        if key=='cat':
            oval(663,335,264,264,'#edb657')
            for i in range(3):
                oval(920-420*i,840,500,350-i*72,['#426369','#657650','#254650'][i])
            dark,fur='#3e342e','#a17148'
            oval(522,1010,338,412,fur)
            oval(530,1010,187,340,cream)
            for s in (-1,1):
                x=512+296*s
                d.polygon([(x,555),(x+s*23,124),(x-s*239,372)],fur)
                d.polygon([(x-s*32,440),(x-s*6,198),(x-s*165,342)],'#dc9279')
            oval(512,517,325,248,fur)
            for s in (-1,1):
                for j in range(3):
                    x=512+s*(315-j*15)
                    y=525+j*46
                    d.polygon([(x,y),(x-130*s,y+12),(x-20*s,y+39)],dark)
                    x=512+s*(30+j*53)
                    d.polygon([(x,269+j*10),(x+s*39,281+j*13),(x-s*15,422-j*33)],dark)
                x=512+s*135
                petal(x,478,-s*.29,76,48,dark)
                oval(x,478,53,42,'#adbd74')
                oval(x,478,14,42,dark)
                oval(x-15,464,8,8,cream)
                oval(512+s*58,614,86,69,cream)
                for j in range(3):
                    line([(512+s*105,593+14*j),(512+s*398,546+66*j)],cream,5)
            d.polygon([(472,558),(552,558),(512,601)],'#743c34')
        elif key in ('sun','back'):
            if key=='sun':
                for j in range(18):
                    a=j*TAU/18
                    d.polygon([(512+cos(a+t)*r,465+sin(a+t)*r) for r,t in [(200,-.14),(343,0),(200,.14)]],rust)
                oval(512,465,248,248,cream)
                oval(512,465,227,227,'#ffca43')
                for x in (413,611):
                    oval(x,432,18,37,navy)
                    oval(x,419,6,9,cream)
                    oval(512+(x-512)*1.5,509,37,16,'#f08843')
                d.arc((425,438,599,559),15,165,navy,13)
                # A made-up puffed-grain wordmark in outline lettering.
                glyphs=[[(0,0),(1,0),(0,1),(1,1)],[(0,0),(1,0),(.5,0),(.5,1),(0,1),(1,1)],
                        [(0,1),(0,0),(.5,.57),(1,0),(1,1)],[(0,1),(0,0),(1,0),(1,.55),(0,.55)],
                        [(0,0),(0,1),(1,1),(1,0),(0,0)]]
                for col,w in [(cream,70),(navy,41)]:
                    for i,g in enumerate(glyphs):
                        line([(145+156*i+100*x+12*(1-y),56+124*y+12*sin(i*2)) for x,y in g],col,w)
                oval(515,1063,900,336,navy)
                oval(515,788,379,105,cream)
                for i in range(55):
                    x=random.randint(183,844)
                    y=random.randint(704,806)
                    oval(x,y,44,28,'#a45428')
                    oval(x,y-7,42,26,'#f8bd57')
                    oval(x,y-6,19,10,'#913928')
                d.chord((132,597,898,993),0,180,'#d85d39')
                line([(131,795),(898,795)],cream,19)
            else:
                for i in range(8):
                    for j in range(8):
                        x,y=87+i*120,76+j*120
                        oval(x,y,47,47,[gold,rust,cream][(i*j+j)%3])
                        oval(x,y,22,22,ground)
        elif key in ('willow','meadow','rose'):
            ink={'willow':'#224681','meadow':'#d3d5a3','rose':'#edb666'}[key]
            for y in [55,76,150,858,930,970]:
                line([(0,y),(1024,y)],ink,11 if y!=930 else 34)
            for x in range(64,1024,128):
                for i in range(8):
                    y=185+i*86
                    dx=19*sin(i*pi/4)
                    line([(x+dx,y),(x+19*sin((i+1)*pi/4),y+86)],ink,5)
                    s=(-1)**i
                    petal(x+dx+s*20,y+27,s*.88,32,12,ink)
                    if i in (1,5):
                        flower(x+dx-21*s,y+33,20,ink if key=='willow' else cream)
                for y in (110,898):
                    petal(x,y,0,35,15,ink)
        elif key=='buttons':
            # Screen-printed legends. No text or device branding.
            for j in range(3):
                for i in range(3):
                    x,y=171+341*i,171+341*j
                    if i==0 and j==0:
                        d.rectangle((x-162,y-162,x+162,y+162),fill=rust)
                        d.arc((x-78,y-75,x+78,y+81),-60,240,cream,18)
                        line([(x,y-93),(x,y-6)],cream,17)
                    elif j==0:
                        line([(x-65,y),(x+65,y)],cream,17)
                        if i==2:
                            line([(x,y-65),(x,y+65)],cream,17)
                    elif j==1:
                        for a in (-1,1):
                            d.polygon([(x+a*36+s*(1 if i!=2 else -1),y+t) for s,t in
                                       [(-37,-74),(-37,74),(38,0)]],cream)
                    else:
                        for a in (-1,0,1):
                            oval(x+a*55,y,12,12,cream)
        elif key=='dial':
            for j in range(60):
                a=j*pi/30
                line([(512+r*sin(a),512-r*cos(a)) for r in (406,340 if j%5==0 else 380)],navy,20 if j%5==0 else 6)
            for j in range(12):
                a=j*pi/6
                oval(512+317*sin(a),512-317*cos(a),12,12,rust)
            flower(512,273,33,gold)
            for minutes,length,width in [(40,408,24),(23+1/3,292,37)]:
                a=minutes*pi/30
                line([(512+r*sin(a),512-r*cos(a)) for r in (-67,length)],navy,width)
            oval(512,512,40,40,rust)
            oval(512,512,18,18,gold)
        elif key=='plate':
            for r,w in [(505,15),(478,5),(379,8),(362,3)]:
                d.ellipse((512-r,512-r,512+r,512+r),outline=navy,width=w)
            for j in range(24):
                a=j*pi/12
                flower(512+428*sin(a),512+428*cos(a),random.randint(17,23),rust if j%3==0 else navy)
                petal(512+419*sin(a+.13),512+419*cos(a+.13),-a+.32,24,10,'#607454')
        elif key=='leaf':
            for s in (-1,1):
                for j in range(11):
                    y=235+j*72
                    for k,c in [(0,'#668336'),(14,'#8a993a')]:
                        line([(512,y+k),(512+s*310,y-130+k),(512+s*498,y-210+k)],c,18-k)
            line([(512,0),(512,1024)],'#acb25c',22)
        else:
            for i in (47,66):
                d.rectangle((i,i,1024-i,1024-i),outline=navy,width=8)
            if key=='label':
                flower(512,484,177,rust)
                for i in (180,830):
                    line([(246,i),(778,i)],navy,11)
            else:
                for i in range(4):
                    line([(158,247+163*i),(863,247+163*i)],'#92765b',9)
        im.save(WORK/(key+'.png'))


if __name__=='__main__' and sys.argv[1:2]==['paint']:
    random.seed(324)
    illustrations()
    sys.exit()

import bpy
import bmesh
import numpy as np
from mathutils import Vector as V, Matrix

scene=bpy.context.scene
spec=json.loads((ROOT/'src/sim/things.json').read_text())
parser=argparse.ArgumentParser()
parser.add_argument('--draft',action='store_true')
parser.add_argument('--only')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
kinds=args.only.split(',') if args.only else list(spec)
WORK.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
subprocess.run(['python3',__file__,'paint'],check=True)

# Tile, stock colour, roughness. Brass and enamel share the same packed ORM.
palette = {
    'china':('f5e7cf',.25),'jade':('307570',.23),'ink':('233044',.41),
    'gold':('d49a50',.32),'steel':('b4babe',.31),'cut':('ead6b8',.87),
    'glass':('93bcb8',.12),'water':('6fb1c9',.1),'tea':('8a4419',.18),
    'amber':('db9572',.12),'wine':('426337',.17),'milk':('fff6da',.28),
    'pot':('bc6444',.82),'soil':('50362a',.97),'cork':('c39864',.85),
    'wheat':('e6ab4e',.71),'stem':('697735',.72),'sage':('899d62',.63),
    'pine':('325849',.7),'petal':('e5ae71',.66),'pink':('cf6867',.58),
    'felt':('96857b',.93),'nose':('573934',.44),'yellow':('ffbd1a',.46),
    'bill':('ef691d',.5),'red':('bc3928',.38),'blue':('497793',.39),
    'card':('b5885b',.86),'tape':('c6965c',.42),'page':('e5d4b5',.8),
    'paper':('f7f1e5',.81),'cloth':('ede4db',.86),'linen':('f3d4a1',.85),
    'wood':('8c4c2f',.5),'rubber':('353339',.82),'black':('1f1f23',.53),
    'wax':('ffdba1',.56),'flute':('c09665',.2),'orange':('ef7913',.67),
    'yarn':('a53943',.92),'ball':('c1cb2e',.92),'glaze':('659898',.25),
    'petals':('f8ebce',.67),'flax':('b68a4a',.71),'moss':('608044',.62)
}
for tile in 'buttons cat sun back willow meadow rose dial plate label leaf stamp'.split():
    palette[tile]=('ffffff',.27 if tile in ('willow','meadow','rose','plate') else .61)
large='sun cat willow plate dial yarn ball orange meadow rose'.split()
medium='buttons wood leaf back label stamp glaze linen cloth paper page felt card pot soil flute'.split()
tiles={}
grid=np.zeros((16,16),bool)
for key in large+medium+list(palette):
    if key in tiles:
        continue
    n=4 if key in large else 2 if key in medium else 1
    y,x=next((i,j) for i in range(0,16,n) for j in range(0,16,n) if not grid[i,j])
    grid[y:y+n,x:x+n]=True
    tiles[key]=(x*128,y*128,n*128)


def bake():
    rng=np.random.default_rng(621)
    colour=np.zeros((2048,2048,3),'uint8')
    orm=np.zeros_like(colour)
    for key,(x,y,n) in tiles.items():
        base,rough=palette[key]
        yy,xx=np.mgrid[:n,:n]
        u,v=(xx-8)/(n-17),(yy-8)/(n-17)
        scratch=rng.random(u.shape)
        speck=rng.normal(size=u.shape)
        def noise(scale):
            a=rng.normal(size=(n//scale+2,n//scale+2))
            i,j=xx//scale,yy//scale
            p,q=xx/scale-i,yy/scale-j
            return ((1-p)*a[j,i]+p*a[j,i+1])*(1-q)+((1-p)*a[j+1,i]+p*a[j+1,i+1])*q
        grain=noise(4)
        drift=noise(32)
        rgb=np.array(list(bytes.fromhex(base)),float)
        path=WORK/(key+'.png')
        if base=='ffffff':
            # Load the drawings in sRGB byte space.
            img=bpy.data.images.load(str(path))
            img.colorspace_settings.name='Non-Color'
            img.scale(n-16,n-16)
            rgb=np.pad(np.array(img.pixels[:]).reshape(n-16,n-16,4)[:,:,:3]*255,((8,8),(8,8),(0,0)),mode='edge')
            bpy.data.images.remove(img)
        tint=1+.016*drift+.012*grain+.014*speck
        if rough<.4:
            tint-=.11*np.exp(-((v-.04)/.025)**2)+.09*np.exp(-((v-.96)/.02)**2)
        if key in ('glaze','pot','soil','cork','moss','wheat'):
            tint+=.053*grain+.035*speck-.32*(scratch>.977)+.04*np.sin(145*v+drift*.1)
        if key=='glaze':
            tint-=.33*((v<.15)|(v>.92))
            tint+=.53*((abs(v-.19)<.012)|(abs(v-.89)<.009))
        if key in ('linen','cloth','card','paper','felt','page','ball','yarn'):
            tint+=.044*speck+.032*np.cos(xx*2.5)+.037*np.cos(yy*2.71)
        if key=='linen':
            tint-=.22*((v<.038)|(v>.962))+.13*(abs(v-.065)<.006)
        if key=='page':
            tint+=.074*rng.normal(size=(n,1))
        if key=='wood':
            t=305*u+6*np.sin(v*5+u*39)+1.4*drift
            tint+=.063*np.sin(t)+.083*np.cos(t*.39)+.05*speck+.05*grain
        if key=='flute':
            tint+=.23*np.sin(36*TAU*u)
        if key in ('yarn','ball','orange'):
            # Two azimuthal disks, one per hemisphere, sharing an equator.
            a,b=2*u-1,np.where(v<.5,4*v-1,4*v-3)/.98
            r=np.hypot(a,b)
            f=np.sin(pi*.5*r)/np.maximum(r,1e-5)
            X,Y,Z=a*f,b*f,np.cos(pi*.5*r)*np.where(v<.5,1,-1)
            if key=='ball':
                t=Z-1.13*(X*X-Y*Y)
                seam=abs(t)<.079
                rgb=np.where(seam[:,:,None],np.array([242,236,202]),rgb)
                tint-=.33*np.exp(-((abs(t)-.078)/.022)**2)
                tint+=.06*grain
            elif key=='orange':
                pits=noise(2)
                tint+=.069*pits+.06*speck-.12*(pits< -1.1)
                rough=rough+.12*pits
            else:
                # Cross-wound bundles, changing direction at the edge of each band.
                for i in range(14):
                    t=i*2.4
                    h=sin(i*17)*.86
                    d=(cos(t)*X+sin(t)*Y)*sqrt(1-h*h)+Z*h
                    w=sin(t)*X-cos(t)*Y
                    phase=132*d+.12*grain+.23*np.sin(w*185)
                    yarn=.12*np.sin(phase)-.31*np.maximum(0,np.sin(phase+1.5))**4+.047*np.cos(phase*2+w*148)
                    tint=np.where((abs(d)<.186)|(i==0),1+yarn+.082*speck+.04*grain-.16*(abs(d)>.16),tint)
        scars=(np.mod(yy+.23*xx+.06*drift,37)<1)&(noise(16)>1)
        rough=np.clip(rough+.027*grain+.016*speck+.016*drift+.18*scars,.06,1)
        colour[y:y+n,x:x+n]=np.clip(rgb*tint[:,:,None],0,255)
        orm[y:y+n,x:x+n]=np.stack([np.full_like(u,255),rough*255,np.full_like(u,228 if key in ('gold','steel') else 0)],2)
    for name,data,q in [('paint',colour,90),('finish',orm,78)]:
        subprocess.run(['python3','-c',
            'from PIL import Image;import sys;Image.frombytes("RGB",(2048,2048),sys.stdin.buffer.read()).save(sys.argv[1],quality=int(sys.argv[2]),subsampling=0)',
            str(WORK/(name+'.jpg')),str(q)],input=data[::-1].tobytes())


bake()
paint,finish=[bpy.data.images.load(str(WORK/(k+'.jpg'))) for k in ('paint','finish')]
finish.colorspace_settings.name='Non-Color'
materials={}


def material(key):
    if key not in materials:
        m=bpy.data.materials.new(key)
        m.use_nodes=True
        # Meshopt's material deduplication ignores names, but preserves extras.
        m['surface']=key
        tree=m.node_tree
        bs=tree.nodes.get('Principled BSDF')
        for img in (paint,finish):
            t=tree.nodes.new('ShaderNodeTexImage')
            t.image=img
            if img==paint:
                tree.links.new(t.outputs[0],bs.inputs['Base Color'])
            else:
                split=tree.nodes.new('ShaderNodeSeparateColor')
                tree.links.new(t.outputs[0],split.inputs[0])
                for i,s in [(1,'Roughness'),(2,'Metallic')]:
                    tree.links.new(split.outputs[i],bs.inputs[s])
        materials[key]=m
    return materials[key]


def uv(key,p):
    x,y,n=tiles[key]
    return ((x+8.5+(n-17)*p[0])/2048,(y+8.5+(n-17)*p[1])/2048)


class Mesh:
    def __init__(self):
        self.points=[]
        self.faces=[]
        self.look=[]
        self.coords=[]
        self.ids={}

    def face(self,points,key,coords=None,mat='still_life'):
        ids=[]
        tex=[]
        for p,t in zip(points,coords or [(0,0),(1,0),(1,1),(0,1)]):
            k=tuple(round(float(x),5) for x in p)
            if k not in self.ids:
                self.ids[k]=len(self.points)
                self.points.append(k)
            i=self.ids[k]
            if i not in ids:
                ids.append(i)
                tex.append(uv(key,t))
        if len(ids)>=3:
            self.faces.append(ids)
            self.look.append(mat)
            self.coords.extend(tex)

    def build(self,name,center=(0,0,0),parent=None):
        data=bpy.data.meshes.new(name)
        data.from_pydata((np.array(self.points)-center)*.001,[],self.faces)
        data.update()
        names=list(dict.fromkeys(self.look))
        for k in names:
            data.materials.append(material(k))
        data.polygons.foreach_set('material_index',np.array([names.index(k) for k in self.look],'i'))
        layer=data.uv_layers.new()
        layer.data.foreach_set('uv',np.array(self.coords,'f').ravel())
        bm=bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        for f in bm.faces:
            f.smooth=True
        for e in bm.edges:
            e.smooth=e.calc_face_angle(0)<.94 and e.is_manifold
        bm.to_mesh(data)
        bm.free()
        o=bpy.data.objects.new(name,data)
        scene.collection.objects.link(o)
        o.parent=parent
        o.location=V(center)*.001
        return o

    def triangles(self):
        return sum(len(f)-2 for f in self.faces)


I=Matrix.Identity(3)
def rot(a,axis='Z'):
    return Matrix.Rotation(radians(a),3,axis)


def block(c,size,key,b=1,R=I,front=None,back=None,mat='still_life',segments=1,icon=None):
    bm=bmesh.new()
    bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts:
        for i in range(3):
            v.co[i]*=size[i]
    if b:
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(b,min(size)*.45),segments=segments,profile=.5)
    bm.normal_update()
    for f in bm.faces:
        a=max(range(3),key=lambda j:abs(f.normal[j]))
        side=f.normal[1]
        tile=front if front and side<-.99 else back if back and side>.99 else key
        p,q=[j for j in range(3) if j!=a]
        coords=[(.5+v.co[p]/size[p],.5+v.co[q]/size[q]) for v in f.verts]
        if icon and f.normal.z>.99:
            tile='buttons'
            coords=[((icon[0]+x)/3,1-(icon[1]+1-y)/3) for x,y in coords]
        M.face([V(c)+R@v.co for v in f.verts],tile,coords,mat)
    bm.free()


def lathe(profile,key,n=24,c=(0,0,0),R=I,mat='still_life',ratio=1,cap=None,planar=False,warp=None):
    """Outside from foot to lip, return down the inside. Close ends with flat disks."""
    lo=min(z for r,z in profile)
    hi=max(z for r,z in profile)
    radius=max(r for r,z in profile)
    def point(i,r,z):
        a=TAU*(i/n-.25)
        r=warp(a,r,z) if warp else r
        return V((r*sin(a),-r*cos(a)*ratio,z))
    def flat(p):
        return (.5+p.x/(2*radius),.5+p.y/(2*radius*ratio))
    def world(p):
        return V(c)+R@p
    for i in range(n):
        for j,((r,z),(s,h)) in enumerate(zip(profile,profile[1:])):
            pts=[point(i,r,z),point(i+1,r,z),point(i+1,s,h),point(i,s,h)]
            t,b=(z-lo)/(hi-lo),(h-lo)/(hi-lo)
            coords=[(i/n,t),((i+1)/n,t),((i+1)/n,b),(i/n,b)]
            tile=key(j) if callable(key) else key
            M.face(list(map(world,pts)),tile,list(map(flat,pts)) if planar or h==z else coords,mat)
    if profile[0]!=profile[-1]:
        for j in (0,-1):
            r,z=profile[j]
            if r:
                pts=[point(i,r,z) for i in range(n)]
                M.face(list(map(world,pts)),cap if cap and j else key(j) if callable(key) else key,list(map(flat,pts)),mat)


def cyl(r,z,h,key,n=20,b=1,**kw):
    b=min(b,r*.35,(h-z)*.44)
    lathe([(r-b,z),(r,z+b),(r,h-b),(r-b,h)] if b else [(r,z),(r,h)],key,n,**kw)


def oval(c,r,key,n=12,m=8,R=I,mat='still_life',warp=None):
    def sample(i,j,bottom):
        a=TAU*i/n
        t=j*pi/m
        x,y,z=cos(a)*sin(t),sin(a)*sin(t),cos(t)
        p=V((x*r[0],y*r[1],z*r[2]))
        if warp:
            p=V(warp(p,a))
        split=(m+1)//2
        radial=(m-j)/(m-split) if bottom else j/split
        return V(c)+R@p,(.5+.5*radial*cos(a),.25+.5*bottom+.245*radial*sin(a))
    for i in range(n):
        for j in range(m):
            pts,coords=zip(*(sample(k,l,j>=m/2) for k,l in [(i,j),(i,j+1),(i+1,j+1),(i+1,j)]))
            M.face(pts,key,coords,mat)


def tube(path,r,key,n=8,open_end=False,mat='still_life'):
    path=list(map(V,path))
    rings=[]
    up=V((0,1,0))
    for j,p in enumerate(path):
        t=(path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        if abs(t.dot(up))>.96:
            up=t.orthogonal()
        u=t.cross(up).normalized()
        up=u.cross(t)
        s=r[j] if isinstance(r,list) else r
        rings.append([p+s*(up*cos(TAU*i/n)+u*sin(TAU*i/n)) for i in range(n)])
    for j,(a,b) in enumerate(zip(rings,rings[1:])):
        for i in range(n):
            h=(i+1)%n
            M.face([a[i],a[h],b[h],b[i]],key,[(i/n,j/len(path)),((i+1)/n,j/len(path)),((i+1)/n,(j+1)/len(path)),(i/n,(j+1)/len(path))],mat)
    if open_end and n>=10:
        # Roll the spout over an actual return wall, down into the dark bore.
        last=rings[-1]
        rings.append([p+(v-p)*.73+t*.6 for v in last])
        rings.append([p+(v-p)*.67-t*7 for v in last])
        for a,b in zip(rings[-3:],rings[-2:]):
            for i in range(n):
                h=(i+1)%n
                M.face([a[i],a[h],b[h],b[i]],key,mat=mat)
    for ring in [rings[0],rings[-1]]:
        M.face(ring,'ink' if open_end and ring is rings[-1] else key,
               [(.5+.5*cos(i*TAU/n),.5+.5*sin(i*TAU/n)) for i in range(n)],mat)


def ring(r,z,w,key,n=24,m=6,**kw):
    p=[(r+w*cos(i*TAU/m),z+w*sin(i*TAU/m)) for i in range(m)]
    lathe(p+p[:1],key,n,**kw)


def extension():
    global M
    M=extra


def bouquet():
    extension()
    for j in range(10):
        a=j*2.4
        axis=V((cos(a),sin(a),0))
        side=V((-sin(a),cos(a),0))
        tip=axis*(20+12*(j%7))+V((0,0,465-17*(j%6)))
        foot=axis*10+V((0,0,226))
        elbow=foot.lerp(tip,.52)+V((0,0,19))
        tube([foot,elbow,tip],1.65,'stem' if j<7 else 'flax',5)
        for s in [(-1)**j]:
            root=elbow+V((0,0,12*s))
            leaf(root,axis*32+side*32*s,40,11)
        if j>=7:
            for i in range(6):
                p=elbow.lerp(tip,.45+.105*i)
                oval(p+side*(4*(-1)**i),(4,4,12),'wheat',5,2,rot(a*180/pi)@rot(32*(-1)**i,'X'))
        else:
            R=rot(a*180/pi+90)@rot(48,'X')
            for i in range(8):
                B=R@rot(i*45)
                v=tip+B@V((13,0,3))
                oval(v,(14,7,3),['petals','pink','petal'][j%3],4,3,B@rot(-19,'Y'))
            oval(tip+R@V((0,0,4)),(9,9,7),'flax',8,4,R)


def leaf(root,reach,height,width):
    side=V((-reach.y,reach.x,0)).normalized()
    rows=[]
    for i in range(6):
        t=i/5
        w=width*(sin(pi*t)**.65+.014)
        center=root+reach*t+V((0,0,t*height+width*.88*sin(t*pi)))
        rows.append([center+side*w*s+V((0,0,w*(.21 if s==0 else -.09))) for s in (-1,0,1)])
    for j in range(5):
        for i in range(2):
            M.face([rows[j][i],rows[j][i+1],rows[j+1][i+1],rows[j+1][i]],'leaf',
                   [(i/2,j/5),((i+1)/2,j/5),((i+1)/2,(j+1)/5),(i/2,(j+1)/5)])


def garden(k):
    r,h=(65,130) if k=='plant' else (40,75)
    lathe([(r*.61,0),(r*.66,2),(r*.87,h*.78),(r-2,h*.79),(r,h*.81),(r,h-2),
           (r-2,h),(r-6,h),(r-8,h-2),(r-9,h-13),(r*.55,9)],'pot',28)
    cyl(r-8,h-16,h-10,'soil')
    for i in range(16):
        a=2.4*i
        t=(r-15)*sqrt((i+1)/16)
        oval((t*cos(a),t*sin(a),h-10),(4,3,2),'cork' if i%3==0 else 'nose',6,3)
    extension()
    if k=='plant':
        for j in range(27):
            a=j*2.4
            axis=V((cos(a),sin(a),0))
            start=axis*15+V((0,0,h-12))
            t=j/26
            end=start+axis*(14+51*t)+V((0,0,106-71*t))
            tube([start,end],2.3,'stem',5)
            leaf(end,axis*(19+73*t),125.9-215*t,21+13*t)
    else:
        for j,(x,z,w,l,b) in enumerate([(0,109,22,44,2),(-21,94,11,24,-22),(21,86,12,19,18)]):
            R=rot(b,'Y')
            oval((x,0,z),(w,w,l),'moss',28,9,R,warp=lambda p,a:(p.x*(1+.082*cos(8*a)),p.y*(1+.082*cos(8*a)),p.z))
            for i in range(8):
                for a in (.65,1.13,1.6,2.1):
                    p=V((w*1.08*cos(i*pi/4)*sin(a),w*1.08*sin(i*pi/4)*sin(a),l*cos(a)))
                    q=V((x,0,z))+R@p
                    M.face([q+V((0,0,1.5)),q-V((0,0,1.5)),q+R@p.normalized()*4],'petal')
        for i in range(6):
            oval((8*cos(i*pi/3),8*sin(i*pi/3),155),(5,5,9),'pink',6,4)
        oval((0,0,156),(6,6,8),'yellow',8,4)


def kitchen(k):
    if k in ('glass','water_glass'):
        r,h=(35,120) if k=='glass' else (37.5,130)
        lathe([(r-9,0),(r-6,.5),(r-4,3),(r-4,10),(r,h-2),(r-.6,h),(r-2,h),
               (r-2.7,h-1),(r-6.7,13),(r-9,10),(r-14,9)],'glass',32,mat='glass_clear')
        if k=='water_glass':
            lathe([(21,9.2),(28,10),(30.6,13),(33.5,98),(33,99),(32,98),(29,97.7)],'water',32,mat='liquid_water')
        else:
            ring(30.9,9,.55,'glass',32,5,mat='glass_clear')
    elif k=='mug':
        lathe([(29,0),(33,0.5),(34,3),(38,5),(41,13),(42.5,88),(42,94),(41,95),
               (39,95),(38,94),(37,17),(35,12),(30,9)],lambda j:'glaze' if j<7 else 'china',28)
        lathe([(31,10),(36,15),(37.5,78),(37.3,80),(35,79)],'tea',24,mat='liquid_tea')
        extension()
        handle(k,14,9)
    elif k=='plate':
        lathe([(57,0),(61,0),(63,1),(64,4),(74,6),(92,13),(107,19),(110,22),(109,25),(106,25),
               (92,20),(73,12),(66,10),(58,9)],lambda i:'plate' if i>=7 or i==-1 else 'china',48,planar=True)
    elif k=='vase':
        lathe([(34,0),(39,1),(40,7),(51,28),(59,68),(60,98),(57,137),(43,172),(31,196),(29,217),
               (32,240),(36,246),(35,250),(30,250),(28,246),(25,216),(27,194),(39,170),(52,135),(55,94),(51,60),(35,12)],
              lambda j:'glaze' if j<13 else 'jade',24)
        bouquet()
    elif k=='urn':
        lathe([(53,0),(62,1),(64,6),(64,14),(78,49),(92,114),(95,164),(92,207),(81,231),
               (62,246),(51,250),(50,263),(46,265),(44,250),(76,227),(87,206),(89,158),(73,56),(58,11)],
              lambda j:'willow' if j<12 else 'china',24)
        lathe([(52,256),(57,258),(58,265),(52,270),(37,280),(14,287),(10,292),(16,301),
               (17,310),(12,317),(5,320)],lambda j:'ink' if j<2 or j>=6 else 'china',20)
    elif k=='teapot':
        lathe([(35,0),(42,1),(44,6),(61,17),(72,36),(75,58),(69,80),(57,96),(40,106),(39,111),
               (34,111),(34,104),(53,92),(65,78),(70,56),(67,39),(57,21),(37,8)],'meadow',24)
        lathe([(39,108),(42,111),(40,114),(19,122),(8,123),(12,130),(10,137),(4,140)],'jade',16)
        extension()
        handle(k,11,8)
        spout(12)
    elif k=='cereal_bowl':
        lathe([(29,0),(34,1),(35,6),(52,14),(64,27),(72,46),(75,63),(74,65),(71,65),
               (70,63),(66,46),(60,31),(49,19),(29,10)],lambda j:'rose' if j<8 else 'china',20)
        cyl(65.7,42,47,'milk',20,mat='liquid_milk')
        for j in range(15):
            a=j*2.4
            r=sqrt(j)*14
            ring(7,0,3.7,'wheat' if j%4 else 'cork',6,4,c=(r*sin(a),r*cos(a),49+j%3),R=rot(23*j)@rot(16*j%33,'X'))


def handle(k,m,n):
    x,z,w,h,s=(38,50,27,30,6) if k=='mug' else (45,55,66,37,8)
    tube([(x+w*sin(i*pi/m),0,z-h*cos(i*pi/m)) for i in range(m+1)],s,'jade',n)


def spout(n):
    tube([(-62,0,42),(-86,0,54),(-98,0,88),(-109,0,106),(-117,0,110)],
         [22,17,10,8,8],'jade',n,True)


def bottles(k):
    if k=='bottle':
        lathe([(27,0),(34,1),(37,4),(37.5,11),(37.5,177),(36,188),(31,198),(21,207),
               (14,216),(13,229),(13,275),(15,277),(15,284),(13,286),(10,286),(10,223),
               (11,214),(29,194),(34,180),(34,11),(25,8),(17,17),(9,23)],'wine',28,mat='glass_green')
        cyl(10,269,300,'cork',16)
        # Label follows the belly, leaving a narrow window at the back.
        for i in range(22):
            def p(j,z):
                a=(j/22-.5)*4.65
                return (37.72*sin(a),-37.72*cos(a),z)
            M.face([p(i,42),p(i+1,42),p(i+1,148),p(i,148)],'paper',
                   [(i/22,0),((i+1)/22,0),((i+1)/22,1),(i/22,1)])
    elif k=='perfume':
        lathe([(20,0),(25,1),(27.5,6),(27.5,55),(26,64),(21,69),(10,73),(8,78),(5,78),
               (5,70),(21,63),(23,56),(23,11),(20,8)],'amber',32,ratio=17.5/27.5,mat='glass_rose')
        cyl(10,71,82,'gold',24)
        lathe([(9,81),(15,86),(16,94),(13,99),(7,100)],'ink',12)
        block((0,-17.1,36),(21,1,28),'paper',.4,front='label')
    elif k=='snow_globe':
        lathe([(32,0),(35,1),(35,4),(32,6),(29,15),(33,20),(33,23),(29,25)],'wood',16)
        cyl(32,16,19,'gold',14,.7)
        cyl(29,23,27,'paper',14)
        outer=[(42.5*sin(i*pi/12),57.5+42.5*cos(i*pi/12)) for i in range(10,-1,-1)]
        inner=[(40*sin(i*pi/12),57.5+40*cos(i*pi/12)) for i in range(11)]
        lathe(outer+inner,'glass',16,mat='glass_snow')
        block((1,1,36),(21,17,20),'red')
        for s in [-1,1]:
            block((1+s*6,1,48),(17,22,3),'paper',.5,rot(s*39,'Y'))
            block((1+s*6,-7.6,38),(4,1,5),'wax',0)
        block((1,-8,32),(5,1,10),'wood',0)
        block((6,3,52),(3,4,9),'red',0)
        for x,y in [(-17,5),(18,10)]:
            lathe([(8,27),(5,36),(7,36),(4,43),(5,43),(0,56)],'pine',7,c=(x,y,0))


def toys(k):
    if k in ('ball','yarn','orange'):
        r=spec[k]['size'][0]*500
        def dent(p,a):
            x,y,z=p
            if k=='yarn':
                # Smooth towards the poles, where the bumps would fold over.
                p*=1-.007*(1-sin(14*a+z*.4))*min(1,hypot(x,y)/(r*.5))**2
            if k=='orange' and z>32:
                p.z-=2.3*((z-32)/6)**4
            return p
        oval((0,0,0),(r,r,r),k,32,22,warp=dent)
        if k=='orange':
            for i in range(5):
                a=i*TAU/5
                M.face([(0,0,36),(3*cos(a-.9),3*sin(a-.9),37),(7*cos(a),7*sin(a),37.6),
                        (3*cos(a+.9),3*sin(a+.9),37)],'stem')
            cyl(1.8,35,38,'nose',8,.5)
    elif k=='mouse':
        oval((0,3,14),(22.5,33,15),'felt',20,12,warp=lambda p,a:(p.x*(.79+.20*cos(p.y/17)+.009*p.y),p.y,max(-14,p.z)))
        oval((0,-27,13),(12,10,10),'felt')
        oval((0,-36,13),(4,3,3),'pink',10,6)
        for s in (-1,1):
            oval((9*s,-26,20),(2.3,2.5,2.5),'black',8,5)
            R=rot(s*24,'Y')@rot(-24,'X')
            oval((13*s,-14,26),(8,3,9),'felt',10,6,R)
            oval((13*s,-16,26),(6,2,7),'pink',10,6,R)
            for j in (-1,1):
                tube([(s*4,-33,13),(s*14,-37,13+j*2),(s*21,-44.7,13+j*4)],.38,'paper',4)
        tube([(0,31,11),(0,37,7),(6,42,3),(12,43,2),(17,39,2),(18,28,2),(15,21,2)],1.9,'pink')
    elif k=='duck':
        oval((0,6,24),(34,38,24),'yellow',20,10,
             warp=lambda p,a:(p.x,p.y,max(-24,p.z+16*max(0,p.y/38)**5)))
        oval((0,-14,52),(23,23,23),'yellow',20,10)
        for s in (-1,1):
            oval((30*s,6,26),(7.5,19,11),'yellow',10,6,rot(13,'X'))
            oval((14*s,-31,57),(3.2,3,3.4),'black',8,6)
            oval((14*s-1,-33.4,58),(1,1,1),'paper',6,4)
        oval((0,-35,46),(15,10,4),'bill',12,6)
        oval((0,-35,42),(12,9,2.5),'bill',12,6)
    elif k=='loo_roll':
        lathe([(20,0),(54,0),(55,1),(55,99),(54,100),(20,100),(20,0)],
              lambda j:'cork' if j==5 else 'paper',40)
        for r in [21,26,31,37,43,49]:
            lathe([(r,100.04),(r+.33,100.04),(r+.33,100.05),(r,100.04)],'page',20)
        for j in range(15):
            def p(i,z):
                a=i/15*1.65-1.3
                return (55.4*sin(a)+max(0,i-11)*6,-55.4*cos(a),z)
            M.face([p(j,0),p(j+1,0),p(j+1,100),p(j,100)],'paper')


def study(k):
    if k.startswith('book'):
        tall=k=='book_tall'
        w,d,h=(150,220,35) if tall else (150,210,30)
        R=rot(90,'Y')@rot(90) if tall else I
        # Long page direction becomes vertical. Spine faces the reader.
        def part(p,dims,tile,b=1,mat='still_life'):
            block(R@V(p)+V((0,0,d/2 if tall else h/2)),dims,tile,b,R,mat=mat,segments=2)
        part((2,0,0),(139,d-7,h-6),'page',1.7)
        for s in (-1,1):
            part((2,0,s*(h/2-1.5)),(146,d,3),'cloth',1.1,'cover')
        part((-70,0,0),(10,d,h),'cloth',4.8,'cover')
        for i in (-1,1):
            for j in (0,6):
                part((-74.8,i*(d/2-21-j),0),(.5,2,h-8),'gold',.2)
            part((-47,0,i*h/2),(1,d-38,.35),'gold',.14)
        part((12,0,h/2),(46,59,.36),'gold',.15)
        part((12,0,h/2+.21),(43,56,.36),'cloth',.15,'cover')
        # Punched brass star on the inset, matched by a smaller spine ornament.
        for i in range(8):
            a=i*pi/4
            def leafpoint(t,r):
                return R@V((12+r*cos(t),r*sin(t),h/2+.44))+V((0,0,d/2 if tall else h/2))
            M.face([leafpoint(a,2),leafpoint(a-.37,7),leafpoint(a,17 if i%2==0 else 12),leafpoint(a+.37,7)],'gold')
        part((-74.85,0,0),(.4,8,h-12),'gold',.15)
    elif k=='frame':
        block((0,-11,100),(157,11,198),'wood',3)
        block((0,-16.6,100),(140,1,180),'paper',.4)
        block((0,-17.2,100),(116,1,151),'paper',.25,front='cat')
        for s in [-1,1]:
            block((s*74,-13,100),(12,14,200),'wood',2,segments=2)
            block((0,-13,100+s*94),(138,14,12),'wood',2,segments=2)
            block((s*67,-17,100),(2,4,176),'gold',.6)
            block((0,-17,100+s*87),(134,4,2),'gold',.6)
        block((0,6,57),(44,6,114),'nose',2,rot(11,'X'))
        block((0,-3,112),(51,6,13),'gold',1)
    elif k=='box':
        block((0,0,152),(410,310,304),'card',4,segments=2)
        block((0,0,311.45),(420,320,57),'card',4,segments=2)
        block((-48,0,339.95),(61,315,.1),'tape',.3)
        for s in [-1,1]:
            block((-48,s*159.9,315),(61,1,42),'tape',.4)
            block((0,s*155.3,176),(152,1.3,72),'paper',.5,front='stamp',back='stamp')
        for s in [-1,1]:
            block((205*s,0,240),(1.2,94,23),'nose',.5)
            block((205.6*s,0,239),(1,85,16),'black',.4)
    elif k=='cereal_box':
        block((0,0,140),(190,65,279),'red',2,front='sun',back='back',segments=2)
        for s in (-1,1):
            block((0,-3,140+139.5*s),(186,57,1),'wheat',.4)
            block((s*94.7,0,136),(.8,49,197),'paper',.3)
            for j in range(7):
                block((s*95,0,52+26*j),(.7,36,2),'wheat',.3)
    elif k=='pen_pot':
        lathe([(33,0),(39,1),(40,4),(40,97),(39,100),(36,100),(35,98),(35,8),(33,5)],'meadow',32)
        ring(38,98,1.8,'gold',32,5)
        extension()
        for j in range(9):
            a=2.4*j
            t=V((cos(a),sin(a),0))
            h=176.99-7*(j%5)
            p=-t*5+V((0,0,6))
            q=t*(20+j*3)+V((0,0,h))
            tile=['yellow','blue','red','jade','ink'][j%5]
            tube([p,q if j%2 else q-t*2-V((0,0,10))],[4,4],tile,6)
            if j%2:
                tube([q-V((0,0,25)),q+V((0,0,2))],4.7,'gold',8)
            else:
                tube([q-t*2-V((0,0,10)),q],[4.1,1.3],'cork',6)
                tube([q,q+V((0,0,3))],[1.3,.2],'ink',6)
    elif k=='remote':
        block((0,0,8),(50,170,16),'black',6,segments=2)
        block((0,0,15),(46,164,3),'rubber',1.45)
        block((0,0,1),(38,76,2),'rubber',.9)
        for j in range(6):
            for i in range(3):
                block(((i-1)*14,-69+13*j,17),(11,9,5),'red' if i+j==0 else 'ink' if j<2 else 'black',1.5,icon=(i,j) if j<3 else None)
        cyl(16,16,19.5,'steel',16,c=(0,25,0))
        cyl(10,18,20,'black',12,c=(0,25,0))
        for i in range(4):
            block(((-1.5+i)*10,52,17),(8,6,5),['red','jade','yellow','blue'][i],2)
        for s in (-1,1):
            block((s*10,67,17),(16,9,5),'black',2)


def decor(k):
    if k=='lamp':
        lathe([(52,0),(58,1),(60,4),(60,23),(59,26),(56,29),(53,30),(44,30),(30,30),
               (24,30),(20,35),(21,47),(32,64),(37,82),(33,97),(17,115),(12,137),
               (10,160),(13,191),(17,204),(22,210),(22,217),(19,222),(14,225),(14,244)],'wood',16)
        cyl(16,220,251,'gold',16)
        oval((0,0,278),(29,29,41),'wax',10,6)
        lathe([(110,240),(110,244),(83,396),(83,400),(81,400),(108,240),(110,240)],'linen',32,mat='shade')
        for i in range(3):
            a=i*TAU/3
            tube([(10*sin(a),10*cos(a),246),(107*sin(a),107*cos(a),248)],1,'gold',5)
    elif k=='candle':
        lathe([(28,0),(33,1),(35,4),(35,85),(34,88),(32,88),(31,86),(31,9),(29,6)],
              'flute',64,mat='glass_honey',warp=lambda a,r,z:r-(.55+.55*cos(32*a)) if r==35 else r)
        lathe([(29,6),(30.7,10),(30.7,78),(29,80),(17,79),(6,76),(3,75)],'wax',20)
        tube([(0,0,74),(0,0,84),(2,0,90)],1.3,'nose')
    elif k=='clock':
        R=rot(90,'X')
        lathe([(42,-25),(50,-24),(54,-20),(55,-14),(55,15),(54,20),(51,24),(49,25),(46,24),(45,20)],
              'jade',32,c=(0,0,58),R=R,cap='dial')
        ring(46,22,1.6,'gold',32,5,c=(0,0,58),R=R)
        for s in (-1,1):
            tube([(s*23,0,16),(s*30,0,2)],3,'gold')
            tube([(s*22,0,101),(s*32,0,116)],3,'gold')
            lathe([(21,0),(21,3),(18,10),(12,15),(5,17),(4,20)],'jade',14,c=(s*29,0,105),R=rot(s*24,'Y'))
        tube([(0,0,109),(0,0,127)],2,'gold',6)
        block((0,0,126),(16,8,8),'gold',2)
    elif k=='tin':
        lathe([(46,0),(49,1),(49,5),(48,6),(48,115),(47,120)],'rose',32)
        cyl(50,114,129,'jade',32,1.4,cap='label')
        for z in [3,115,128]:
            ring(48.5,z,1.5,'gold',24,5)
    elif k=='pepper_mill':
        lathe([(22,0),(26,1),(27,4),(27,7),(24,10),(23,14),(25,18),(25,22),(21,27),
               (18,37),(14,57),(13,73),(14,87),(18,104),(24,118),(25,123),(22,128),
               (21,132),(23,134),(24,138),(23,142),(19,145),(16,146)],'wood',20)
        cyl(19,144,149,'gold',20)
        lathe([(16,148),(23,153),(27,162),(27.5,169),(26,178),(21,186),(12,191),(5,192)],'wood',20)
        cyl(6,191,200,'gold',14)


def model(k):
    global M,extra
    body=M=Mesh()
    extra=Mesh()
    if k in ('plant','cactus'):
        garden(k)
    elif k in ('snow_globe','perfume','bottle'):
        bottles(k)
    elif 'shards' in spec[k]:
        kitchen(k)
    elif k in ('mouse','ball','yarn','orange','duck','loo_roll'):
        toys(k)
    elif k in ('clock','pepper_mill','tin','lamp','candle'):
        decor(k)
    else:
        study(k)
    group=bpy.data.objects.new('thing_'+k,None)
    scene.collection.objects.link(group)
    body.build(k+'_body',parent=group)
    if extra.faces:
        extra.build(k+'_detail',parent=group)
    count=body.triangles()+extra.triangles()
    assert count <= (3000 if k in ('plant','vase','cactus') else 1500), (k,count)
    print(k,count,np.round(np.ptp(body.points,axis=0),2),np.max(extra.points,axis=0) if extra.points else '',flush=True)
    return group


def studio():
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.max_bounces=4
    scene.cycles.transparent_max_bounces=12
    scene.render.threads_mode='FIXED'
    scene.render.threads=5
    scene.cycles.samples=4 if args.draft else 12
    scene.cycles.use_denoising=True
    world=bpy.data.worlds.new('Window')
    scene.world=world
    world.use_nodes=True
    world.node_tree.nodes['Background'].inputs[0].default_value=(.18,.205,.22,1)
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    for name,vec,power,col,angle in [
        ('sun',(-5,-3,6),3.6,(1,.82,.65),.38),
        ('sky',(3,-4,1),.65,(.72,.86,1),.75),
        ('rim',(1,3,4),3.4,(1,.89,.74),.25)]:
        light=bpy.data.lights.new(name,'SUN')
        light.energy=power
        light.angle=angle
        light.color=col
        ob=bpy.data.objects.new(name,light)
        scene.collection.objects.link(ob)
        ob.rotation_euler=V(vec).to_track_quat('Z','Y').to_euler()
    for name,m in materials.items():
        if name.startswith(('glass','liquid_water')):
            tree=m.node_tree
            bs=tree.nodes.get('Principled BSDF')
            # Preview the runtime transparency with a grazing-angle reflection.
            mix=tree.nodes.new('ShaderNodeMixShader')
            clear=tree.nodes.new('ShaderNodeBsdfTransparent')
            fresnel=tree.nodes.new('ShaderNodeLayerWeight')
            fresnel.inputs['Blend'].default_value=.22
            bias=tree.nodes.new('ShaderNodeMath')
            bias.operation='ADD'
            bias.inputs[1].default_value={'glass_green':.55,'glass_honey':.46,'liquid_water':.48,'glass_rose':.27}.get(name,.035)
            tree.links.new(fresnel.outputs[1],bias.inputs[0])
            tree.links.new(bias.outputs[0],mix.inputs[0])
            tree.links.new(clear.outputs[0],mix.inputs[1])
            tree.links.new(bs.outputs[0],mix.inputs[2])
            tree.links.new(mix.outputs[0],tree.nodes.get('Material Output').inputs[0])
            bs.inputs['Coat Weight'].default_value=.8
    cam=bpy.data.cameras.new('Still life')
    scene.camera=bpy.data.objects.new('Camera',cam)
    scene.collection.objects.link(scene.camera)
    cam.type='ORTHO'
    scene.camera.location=(0,0,12)


def sheet(groups,name,columns):
    if not groups:
        return
    for o in scene.objects:
        if o.type=='MESH':
            o.hide_render=True
    # Use the full sheet, keeping the order of things.json.
    rows=max(1,len(groups)//columns)
    cols=ceil(len(groups)/rows)
    short=rows*cols-len(groups)
    for j,(k,group) in enumerate(groups.items()):
        tilt={'plate':58,'book':50,'remote':58,'cereal_bowl':47,'loo_roll':28,
              'clock':11,'frame':9,'cereal_box':10,'mug':27,'water_glass':26}.get(k,18)
        turn={'teapot':12,'mug':-12,'cereal_box':-17,'duck':-42,'mouse':-37,'book_tall':-28}.get(k,-23)
        R=rot(tilt-90,'X')@rot(turn)
        if name=='shards':
            for ob in group.children:
                ob.location*=2.25
                # Let back pieces fan out sideways so their broken edges stay visible.
                ob.location.x+=.22*ob.location.y
        points=np.array([R@(v.co+obj.location) for obj in group.children for v in obj.data.vertices])
        factor=.89/max(np.ptp(points,axis=0)[:2])
        center=V((np.min(points,axis=0)+np.max(points,axis=0))/2)
        if j<short*(cols-1):
            row,col=divmod(j,cols-1)
            x=(col-(cols-2)/2)*cols/(cols-1)
        else:
            row,col=divmod(j+short,cols)
            x=col-(cols-1)/2
        target=V((x,(rows-1)/2-row,0))
        group.rotation_euler=R.to_euler()
        group.scale=(factor,)*3
        group.location=target-center*factor
        for obj in group.children:
            obj.hide_render=False
    scene.camera.data.ortho_scale=max(cols,rows)
    px=290 if args.draft else (600 if name=='shards' else 512)
    scene.render.resolution_x=cols*px
    scene.render.resolution_y=rows*px
    scene.render.resolution_percentage=100
    prefix='preview-' if args.only or args.draft else ''
    scene.render.filepath=str(WORK/(prefix+name+'.png'))
    bpy.ops.render.render(write_still=True)





# Fracture blanks. Each station gives outer r,z and inner r,z. The inner
# floor rises independently of the foot (especially in the two tumblers).
# Last list places rows of jittered Voronoi sites (count, radius, height).
blanks={
    'glass':('glass',[(0,0,0,9),(31,0,28,10),(35,120,32,120)],[(2,16,4),(5,31,43),(5,34,99)]),
    'water_glass':('glass',[(0,0,0,9),(33.5,0,30,10),(37.5,130,35,130)],[(2,17,4),(5,33,52),(5,35,111)]),
    'mug':('glaze',[(0,0,0,9),(34,1,31,10),(41,13,37,17),(42.5,95,38,95)],[(1,5,4),(4,37,30),(4,41,78)]),
    'plate':('plate',[(0,4,0,9),(62,1,62,9),(76,7,75,13),(110,21,109,25)],[(3,32,6),(9,91,16)]),
    'vase':('glaze',[(0,0,0,12),(39,0,35,12),(57,56,52,58),(60,100,55,100),
                     (54,146,50,144),(29,203,25,201),(35,250,30,250)],[(1,10,7),(4,50,51),(5,55,122),(4,32,215)]),
    'urn':('willow',[(0,0,0,12),(63,0,57,12),(92,114,86,114),(95,168,89,168),
                     (87,222,81,218),(50,252,44,250),(50,263,44,263)],[(1,10,4),(5,77,60),(5,92,148),(4,66,225)]),
    'teapot':('meadow',[(0,0,0,8),(42,1,39,9),(67,24,62,27),(75,55,70,55),
                       (68,83,63,80),(40,110,34,108)],[(1,10,4),(4,62,33),(4,58,87)]),
    'snow_globe':('glass',[(0,22,0,25)]+[(42.5*sin(t),57.5+42.5*cos(t),40*sin(t),57.5+40*cos(t))
                    for t in [2.54,2.14,1.57,1,.5,0]],[(1,6,22),(4,36,46),(4,30,83)]),
    'perfume':('amber',[(0,0,0,8),(26,0,22,9),(27.5,55,23,55),(22,69,21,63),(8,75,5,72)],
               [(1,5,4),(4,23,24),(4,22,57)]),
    'bottle':('wine',[(0,4,0,14),(37,1,33,11),(37.5,181,34,180),(32,198,29,195),
                      (14,218,10,217),(14,286,10,286)],[(1,7,4),(4,34,46),(3,35,126),(3,32,187),(2,12,253)]),
    'plant':('pot',[(0,0,0,9),(42,0,36,9),(57,102,52,102),(65,105,56,106),(65,130,57,130)],
             [(2,22,4),(5,45,44),(5,58,107)]),
    'cactus':('pot',[(0,0,0,9),(26,0,22,9),(35,58,29,58),(40,60,31,60),(40,75,32,75)],
              [(1,7,4),(4,29,27),(5,36,65)]),
    'cereal_bowl':('rose',[(0,2,0,10),(34,1,30,10),(52,14,48,18),(65,28,61,31),(75,65,70,65)],
                   [(1,8,5),(5,45,17),(6,68,51)])
}


def cells(k,profile,rows):
    """Clip each mid-surface facet by 3D bisectors. Carry *both* offset
    surfaces through interpolation so the two sides of a cut coincide."""
    rng=random.Random(k)
    ratio=35/55 if k=='perfume' else 1
    sites=[]
    for count,r,z in rows:
        phase=rng.random()*TAU
        for i in range(count):
            t=phase+(i+rng.uniform(-.15,.15))*TAU/count
            sites.append(np.array((r*sin(t),-r*cos(t)*ratio,z+r*rng.uniform(-.31,.31))))
    n=20
    def at(i,row):
        r,z,s,h=row
        a=i*TAU/n
        x,y=sin(a),-cos(a)*ratio
        return np.array([r*x,r*y,z,s*x,s*y,h])
    panels=[]
    for a,b in zip(profile,profile[1:]):
        for i in range(n):
            panels.append([at(i,a),at(i+1,a),at(i+1,b),at(i,b)])
    verts=[]
    lookup={}
    triangles=[]
    def vertex(p):
        key=tuple(np.round(p,6))
        if key not in lookup:
            lookup[key]=len(verts)
            verts.append(p)
        return lookup[key]
    for cell,s in enumerate(sites):
        planes=[]
        for t in sorted(sites,key=lambda q:np.linalg.norm(q-s)):
            if t is not s:
                planes.append((np.tile(t-s,2),(t-s)@(t+s)))
        for face in panels:
            poly=face
            for normal,d in planes:
                prev=poly[-1]
                a=normal@prev-d
                out=[]
                for p in poly:
                    b=normal@p-d
                    if (a>0)!=(b>0):
                        out.append(prev+(p-prev)*(a/(a-b)))
                    if b<=0:
                        out.append(p)
                    prev,a=p,b
                poly=out
                if len(poly)<3:
                    break
            ids=list(dict.fromkeys(vertex(p) for p in poly))
            for j in range(2,len(ids)):
                triangles.append((cell,ids[0],ids[j-1],ids[j]))
    return verts,triangles


def simplify(verts,faces,count):
    """Collapse on the shared mid-surface, never independently on either
    side of a crack. A thickened triangulated disk has 4*V - 4 triangles."""
    p=[V((v[:3]+v[3:])*.5) for v in verts]
    outside=[V(v[:3]) for v in verts]
    inside=[V(v[3:]) for v in verts]
    def normal(a,b,c,points):
        return (points[b]-points[a]).cross(points[c]-points[a])
    while True:
        members=[set() for i in range(count)]
        cells=[set() for v in verts]
        adjacent=[set() for v in verts]
        incident=[[] for v in verts]
        opposite={}
        for i,a,b,c in faces:
            members[i].update((a,b,c))
            for x,y,z in [(a,b,c),(b,c,a),(c,a,b)]:
                incident[x].append((y,z))
                cells[x].add(i)
                adjacent[x].update((y,z))
                opposite.setdefault((min(x,y),max(x,y)),set()).add(z)
        for (a,b),opp in opposite.items():
            if len(opp)==1:
                cells[a].add(-1)
                cells[b].add(-1)
        over={i for i,s in enumerate(members) if len(s)>16}
        if not over:
            return faces
        choices=[]
        for a,ns in enumerate(adjacent):
            if not cells[a]&over:
                continue
            for b in ns:
                if not cells[a]<=cells[b] or not cells[a]&cells[b]&over:
                    continue
                if ns&adjacent[b]!=opposite[min(a,b),max(a,b)]:
                    continue
                score=(p[a]-p[b]).length_squared
                # Preserve silhouette and changes of slope on the profile.
                for y,z in incident[a]:
                    score+=14*normal(a,y,z,p).normalized().dot(p[b]-p[a])**2
                choices.append((score,a,b))
        for cost,a,b in sorted(choices):
            if any(normal(a,y,z,q).dot(normal(b,y,z,q))<=0 for y,z in incident[a]
                   if b not in (y,z) for q in (outside,inside)):
                continue
            new=[]
            for i,x,y,z in faces:
                f=(x,y,z)
                if a in f:
                    if b in f:
                        continue
                    f=tuple(b if t==a else t for t in f)
                new.append((i,*f))
            faces=new
            break
        else:
            raise ValueError(('Cannot simplify',list(map(len,members))))


def fracture(k):
    global M
    key,profile,rows=blanks[k]
    verts,triangles=cells(k,profile,rows)
    pieces=sum(n for n,r,z in rows)
    triangles=simplify(verts,triangles,pieces)
    mat={'glass':'glass_clear','water_glass':'glass_clear','snow_globe':'glass_snow',
         'bottle':'glass_green','perfume':'glass_rose'}.get(k,'still_life')
    edge=key if mat.startswith('glass') else 'cork' if key=='pot' else 'cut'
    height=max(z for r,z,s,h in profile)
    results=[]
    for i in range(pieces):
        M=Mesh()
        rim=set()
        for cell,a,b,c in triangles:
            if cell!=i:
                continue
            for x,y in ((a,b),(b,c),(c,a)):
                if (y,x) in rim:
                    rim.remove((y,x))
                else:
                    rim.add((x,y))
            for side in [0,3]:
                points=[verts[t][side:side+3] for t in (a,b,c)]
                tile='china' if side and key in ('willow','rose','meadow','plate','glaze') else key
                coords=[((atan2(x,-y)/TAU+.25)%1,z/height) for x,y,z in points]
                if key=='plate':
                    tile='plate' if side else 'china'
                    coords=[(.5+x/220,.5+y/220) for x,y,z in points]
                elif max(u for u,v in coords)-min(u for u,v in coords)>.5:
                    coords=[(1 if u<.25 else u,v) for u,v in coords]
                M.face(points,tile,coords,mat)
        for a,b in sorted(rim):
            M.face([verts[a][:3],verts[b][:3],verts[b][3:],verts[a][3:]],edge,mat=mat)
        results.append(M)
    M=Mesh()
    if k in ('mug','teapot'):
        handle(k,6,4)
        results.append(M)
        M=Mesh()
    if k=='teapot':
        spout(6)
        results.append(M)
        M=Mesh()
        lathe([(41,110),(39,115),(10,125),(10,139)],'jade',8)
    elif k=='urn':
        lathe([(57,256),(58,267),(13,290),(15,320)],'willow',8)
    elif k=='perfume':
        lathe([(10,72),(10,82),(16,89),(13,100)],lambda i:'gold' if i==0 else 'ink',8)
    elif k=='bottle':
        cyl(10,269,300,'cork',8)
    elif k=='snow_globe':
        lathe([(35,0),(29,16),(33,24)],'wood',10)
    if M.faces:
        results.append(M)
    assert len(results)==spec[k]['shards']
    group=bpy.data.objects.new('broken_'+k,None)
    scene.collection.objects.link(group)
    boxes=[]
    for i,piece in enumerate(results):
        assert 0<piece.triangles()<=60,(k,i,piece.triangles())
        lo,hi=np.min(piece.points,axis=0),np.max(piece.points,axis=0)
        x,y,z=center=(lo+hi)/2
        w,d,h=hi-lo
        boxes.append([round(float(t)*.001,7) for t in (x,z,-y,w,h,d)])
        ob=piece.build(f'{k}_shard_{i:02}',center)
        # Temporarily unparented during export so every shard is a scene root.
        ob.parent=group
    print('fractured',k,len(results),[piece.triangles() for piece in results],flush=True)
    return group,boxes


whole={k:model(k) for k in kinds}
broken={}
boxes={}
for k in kinds:
    if 'shards' in spec[k]:
        broken[k],boxes[k]=fracture(k)
if not args.draft and not args.only:
    for group in broken.values():
        for ob in group.children:
            ob.parent=None
    for ob in scene.objects:
        ob.select_set(not ob.name.startswith('broken_'))
    bpy.ops.export_scene.gltf(filepath=str(WORK/'things.raw.glb'),export_format='GLB',
        export_image_format='AUTO',export_yup=True,export_animations=False,export_cameras=False,
        export_lights=False,export_unused_images=False,export_apply=True,export_extras=True,use_selection=True)
    (ROOT/'src/sim/shards.json').write_text('{\n'+',\n'.join(
        f'  "{k}": [\n    '+',\n    '.join(map(json.dumps,rows))+'\n  ]' for k,rows in boxes.items())+'\n}\n')
    for k,group in broken.items():
        for i in range(len(boxes[k])):
            bpy.data.objects[f'{k}_shard_{i:02}'].parent=group
studio()
sheet(broken,'shards',4)
sheet(whole,'contact',6)

