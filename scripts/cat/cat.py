"""Build Rodger. Run from the project root with Blender 5.3, see docs/cat.md."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import clay as c
from clay import (bpy, np, V, Matrix, scene, mesh, material, select, points, loft, oval,
                  skin, join, colors, shapes, split, tint, ramp, pi, sin, cos, math)

work = c.ROOT/'concepts/cat'
work.mkdir(parents=True, exist_ok=True)
draft = '--draft' in sys.argv
sides = [(1,'l'),(-1,'r')]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene.render.engine='CYCLES'
scene.render.fps=30
coat=material('coat',(.34,.28,.23))
eye=material('eye',(.2,.2,.2),.135)
mouth=material('mouth',(.08,.01,.02),.43)
pad=material('paw',(.26,.09,.08),.52)
leather=material('nose',(.59,.19,.16),.38)
ivory=material('whisker',(.86,.82,.71),.48)

# Sculpt in millimetres. Pivot positions are also the inputs to the IK solver.
body=[(0,125,196),(0,47,196),(0,-29,194),(0,-99,191),
      (0,-133,203),(0,-164,226),(0,-196,250),(0,-257,247)]
front=[(36,-91,228),(36,-146,178),(36,-114,116),(36,-134,23),(36,-161,10)]
hind=[(38,125,196),(38,84,126),(38,164,74),(38,151,20),(38,123,9)]
orb=(20,-239.5,257)
tail=c.resample([(0,173,210),(0,213,201),(0,244,167),(0,274,107),
                 (2,304,62),(11,337,39),(30,361,43),(51,373,57)],8)
tail=tail[0]+(tail-tail[0])*278/np.linalg.norm(np.diff(tail,axis=0),axis=1).sum()
bones={}
def skeleton():
    data=bpy.data.armatures.new('Skeleton')
    c.rig=bpy.data.objects.new('Rodger',data)
    scene.collection.objects.link(c.rig)
    select(c.rig)
    bpy.ops.object.mode_set(mode='EDIT')
    def chain(parent,names,path):
        for name,a,b in zip(names,path[:-1],path[1:],strict=True):
            bone=data.edit_bones.new(name)
            bone.head,bone.tail=V(a)*.001,V(b)*.001
            if parent:
                bone.parent=data.edit_bones[parent]
            bones[name]=(parent,V(a),V(b))
            parent=name
    chain(None,['root'],[(0,0,0),(0,0,50)])
    chain('root',['pelvis'],[body[0],tail[0]])
    chain('pelvis',['spine_1','spine_2','spine_3','chest','neck_1','neck_2','head'],body)
    chain('head',['jaw','tongue'],[(0,-218,230),(0,-241,226),(0,-262,225)])
    chain('pelvis',[f'tail_{i+1}' for i in range(8)],tail)
    for s,k in sides:
        for part,parent,path in [('eye','head',[orb,(20,-252,257)]),
              ('ear','head',[(33,-204,277),(41,-201,304),(52,-195,330)]),
              ('front','chest',front),('hind','pelvis',hind)]:
            names=[f'{part}_{k}_{i+1}' for i in range(len(path)-1)]
            chain(parent,['eye_'+k] if part=='eye' else names,np.array(path)*[s,1,1])
    bpy.ops.object.mode_set(mode='OBJECT')
    return c.rig

def lip(x,y):
    return 225.8+1.55*np.exp(-(x/5)**2)-.89*np.exp(-((abs(x)-12)/5)**2)+3.4*ramp(y,-256,-233)

def sculpt():
    pitch=1.25
    field=c.Clay((-85,-280,-10),(85,215,310),pitch)
    d=field.dab
    # Rib basket, tuck, lumbar arch, sacrum, sternum, neck.
    d((0,-53,174),(59,117,69),9,1)
    d((0,52,186),(51,113,57),18,4)
    d((0,37,151),(45,84,38),14,5)
    d((0,126,191),(53,66,60),16,9)
    d((0,-117,181),(51,58,65),13)
    d((0,-148,211),(44,46,73),14,38)
    d((0,-173,231),(40,41,56),12,41)
    # Skull, bridge, chin and split whisker pads.
    d((0,-207,256),(49,46,43),9)
    d((0,-224,242),(40,32,29),6)
    d((0,-248,248),(12,19,15),4,37)
    d((0,-245,225),(21,18,12),3,5)
    for s,k in sides:
        def dab(x,y,z,a,b,h,f=6,angle=0):
            d((s*x,y,z),(a,b,h),f,angle)
        dab(28,-216,244,24,31,25,7,12)
        dab(23,-231,271,20,18,12,6,-8)
        dab(12,-249,236,15,18,12,3,7)
        dab(26,-232,237,15,17,14,4)
        d((s*21,-248,257),(11.6,12,9.1),2,0,True,s*16)
        # Shoulder blade, deltoid, triceps, elbow and wrist.
        dab(35,-106,199,23,37,49,9,-29)
        dab(37,-129,167,22,31,47,8,21)
        dab(36,-117,138,19,24,41,7,14)
        dab(36,-114,111,16,19,26,6,-9)
        dab(36,-121,84,14.8,16.2,47,7,-10)
        dab(36,-129,48,12.3,13,36,5,-12)
        dab(36,-133,27,12.5,13,20,4,-18)
        # Haunch and patella sit forward of the Achilles tendon.
        dab(33,124,174,31,53,68,11,-13)
        dab(37,100,148,25,37,56,10,-24)
        dab(38,89,125,20,26,31,7,-15)
        dab(38,119,108,18,24,52,7,54)
        dab(38,143,93,14,17,43,7,49)
        dab(38,164,75,12,14,19,5,16)
        dab(38,158,50,11.8,12.4,39,6,-14)
        dab(38,151,27,12,14,23,4,-17)
        for u,y in [(36,-136),(38,149)]:
            dab(u,y,14,16.5,18,14,5,-22)
            for i in (-1.5,-.5,.5,1.5):
                dab(u+i*8.3,y-18+abs(i)*4,9,5.9,12,10.9-abs(i),1.3,-13)
    x,y,z=np.ogrid[-85:85:pitch,-280:-220:pitch,210:240:pitch]
    f=field.field[:,:48,176:200]
    end=-229-y-.021*x*x
    f[:]=np.maximum(f,np.minimum(end,2.34*ramp(end,0,7)-abs(z-lip(x,y))))
    o=field.surface('Coat',coat,0,3)
    c.apply(o,'DECIMATE',ratio=24400/(len(o.data.polygons)*2),use_collapse_triangulate=True)
    # One small relaxation redistributes skinny triangles on the long bones.
    c.apply(o,'SMOOTH',factor=.23,iterations=1)
    # Remove nearly coplanar three-triangle fans. A very thin fan can
    # fold back across itself in planar projection at the wrist.
    bm=c.bmesh.new()
    bm.from_mesh(o.data)
    for v in list(bm.verts):
        if not v.is_valid or len(v.link_edges)!=3:
            continue
        a,b,d=[e.other_vert(v).co.copy() for e in v.link_edges]
        normal=(b-a).cross(d-a).normalized()
        if abs((v.co-a).dot(normal))<.00029:
            c.bmesh.ops.dissolve_verts(bm,verts=[v])
    bm.to_mesh(o.data)
    bm.free()
    p=points(o)
    x,y,z=p.T
    z[:]=np.maximum(.65,z-.7*ramp(z,12,1))
    dz=z-lip(x,y)
    z-=np.tanh(dz/1.6)*1.92*ramp(-229-y-.021*x*x,0,7)*ramp(abs(dz),10,2)
    o.data.vertices.foreach_set('co',(p*.001).ravel())
    o.data.update()
    return o

def plume():
    # Hermite centre line with rounded end cap.
    rings=[]
    for t in np.linspace(0,8,41):
        i=min(7,int(t))
        u=t-i
        b,d=tail[i:i+2]
        m=np.gradient(tail,axis=0)
        rings.append(b+(d-b)*u*u*(3-2*u)+u*(1-u)*((1-u)*m[i]-u*m[i+1]))
    radii=[np.interp(i,[0,5,18,35,38,39,40],[16,14,12.5,11,10,8,3]) for i in range(41)]
    return c.sweep('Tail',rings,[(r,r) for r in radii],coat,steps=16)

def ear(s):
    rings=[]
    lining=[]
    for t in np.linspace(0,.975,22):
        w=(19+6*sin(t*pi))*(1-t**1.37)**.65
        depth=13*(1-t**1.52)**.64
        ring=[]
        for a in np.arange(26)*pi/13:
            u,v=cos(a),sin(a)
            bowl=max(0,-v)**2.2*ramp(t,.12,.43)*ramp(t,1,.73)
            nick=4.35*max(0,u)**4*max(0,1-abs(t-.52)*12) if s<0 else 0
            ring.append((s*(30+23*t+w*u-nick),-206+10*t+depth*(v+1.58*bowl)+w*.46*u,270+61*t))
            lining.append((t,u,v))
        rings.append(ring)
    # Close the tapered ear with a pole instead of a nearly collinear fan.
    faces=[(j+i,j+(i+1)%26,j+26+(i+1)%26,j+26+i)
           for j in range(0,21*26,26) for i in range(26)]
    faces.append(tuple(reversed(range(26))))
    pts=np.reshape(rings,(-1,3)).tolist()
    for i in range(26):
        faces.append((21*26+i,21*26+(i+1)%26,len(pts)))
    pts.append((s*53,-196,331))
    lining.append((1,0,0))
    o=mesh('Ear',pts,faces,coat)
    c.orient(o)
    return o,np.array(lining)

def eyes(s,side):
    center=V((s*orb[0],*orb[1:]))
    out=V((s*.345,-.939,0))
    across=V((s*.939,.345,0))
    up=V((0,0,1))
    gaze=V((s*.166,-.986,.028)).normalized()
    u=up.cross(gaze).normalized()
    v=gaze.cross(u)
    rings=[]
    palette=[]
    for i,(width,height,rgb) in enumerate([
            (.1,.2,(.002,.001,.001)),(1.85,4.93,(.004,.003,.004)),
            (2.22,5.34,(.09,.082,.04)),(3.2,8,(.25,.232,.129)),
            (5.8,8.6,(.46,.56,.365)),(8.6,9.4,(.235,.365,.221)),
            (9.85,9.85,(.138,.165,.08)),(10.4,10.4,(.022,.015,.01)),
            (11.6,11.6,(.056,.039,.025)),(12,12,(.19,.12,.095)),
            (10,10,(.16,.09,.07)),(6,6,(.14,.08,.06)),(.4,.4,(.1,.07,.06))]):
        ring=[]
        for a in np.arange(64)*pi/32:
            x=width*cos(a)*(1-.29*sin(a)**2 if i<4 else 1)
            z=height*sin(a)
            h=math.sqrt(max(0,144-x*x-z*z))*(-1 if i>9 else 1)
            ring.append(center+x*u+z*v+h*gaze)
            palette.append(np.array(rgb)*(1+(.19*sin(25*a)+.13*cos(17*a+.6*i)+.14*cos(29*a+i)-.4*sin(a) if 2<=i<=6 else 0)))
        rings.append(ring)
    globe=loft('Eye '+side,rings,eye)
    colors(globe,palette)
    skin(globe,'eye_'+side)
    # Lids slide on a slightly larger concentric sphere, rolling into the orbit.
    n=40
    steps=[-.12,0,.06,.16,.31,.5,.73,1]
    def lid(shut):
        rings=[]
        for t in steps:
            f=max(0,t)
            ring=[]
            for a in np.arange(n)*2*pi/n:
                u,v=cos(a),sin(a)
                x=(10.35+7.6*f)*u
                z=(1-f)*(1.85*u+(6.17 if v>0 else 5.2)*v*(1-.39*u*u)*(1-1.024*shut*(1-ramp(f,.07,.6)))
                         +shut*(2.2*(1-u*u)-1.4))+f*18*v
                h=max(math.sqrt(max(0,12.64**2-x*x-z*z)),8.7-5*f-2*u*u)-max(0,f-.53)*28+min(t,0)*19
                ring.append(center+float(x)*across+float(z)*up+float(h)*out)
            rings.extend(ring)
        return np.array(rings)
    faces=[(j+i,j+(i+1)%n,j+n+(i+1)%n,j+n+i) for j in range(0,n*(len(steps)-1),n) for i in range(n)]
    o=mesh('Lid',lid(0),faces if s>0 else [f[::-1] for f in faces],coat)
    return o,lid(1),lid(.55),np.repeat(steps,n)

def weights(p,part):
    x,y,z=p.T
    w={'trunk':np.ones(len(p))}
    for s,side in sides:
        for leg,path,start,end in [('front',front,-44,-91),('hind',hind,24,80)]:
            mask=ramp(y,start,end)*ramp(s*x,6,40)*ramp(z,241,141)
            mask=np.maximum(mask,ramp(z,124,98)*(s*x>0)*ramp(y,start,end))
            key=leg+'_'+side+'_'
            split(w,'trunk',key+'1',mask*(part==0))
            for j,r in enumerate(([34,26,13] if leg=='front' else [30,21,12]),1):
                height=path[j][2]
                h=z if leg=='front' or j==3 else z-.44*(y-path[j][1])
                split(w,key+str(j),key+str(j+1),ramp(h,height+r,height-r))
    split(w,'trunk','tail',1.*(part==1))
    a=c.chain_position(p,tail)
    for i in range(-2,10):
        d=abs(a-.5-i)
        f=np.where(d<1,4-6*d*d+3*d**3,np.maximum(0,2-d)**3)/6
        name='tail_'+str(min(8,max(1,i+1)))
        w[name]=w.get(name,0)+w['tail']*f
    del w['tail']
    q=z-.95*(y+162)
    split(w,'trunk','neck_1',ramp(q,151,218)*ramp(y,-100,-151))
    split(w,'neck_1','neck_2',ramp(q,192,254))
    split(w,'neck_2','head',np.maximum(ramp(q,231,277),ramp(y,-177,-205)))
    split(w,'head','jaw',ramp(-229-y-.021*x*x,0,8)*ramp(z-lip(x,y),.33,-.33))
    for s,k in sides:
        split(w,'head','ear_'+k+'_1',(part==2)*(x*s>0)*ramp(z,272,288))
        split(w,'ear_'+k+'_1','ear_'+k+'_2',ramp(z,291,315))
    for name,lo,hi in [('pelvis',29,136),('spine_1',-21,91),('spine_2',-80,22),('spine_3',-138,-46)]:
        split(w,'trunk',name,ramp(y,lo,hi))
    w['chest']=w.pop('trunk')
    return w

def make_coat():
    parts=[sculpt(),plume()]
    lining=[]
    lids=[]
    for s,k in sides:
        o,data=ear(s)
        parts.append(o)
        lining.extend(data)
    for s,k in sides:
        o,*data=eyes(s,k)
        parts.append(o)
        lids.append(data)
    for o in parts[1:]:
        c.apply(o,'TRIANGULATE')
    part=np.repeat([0,1,2,2,3,3],[len(o.data.vertices) for o in parts])
    o=join(parts,'Coat')
    p=points(o)
    x,y,z=p.T
    changes=[]
    for i in range(2):
        q=p.copy()
        if i:
            cheek=ramp(y,-202,-239)*np.exp(-((z-239)/13)**2)*ramp(abs(x),7,23)
            q[:,2]+=2.4*cheek+2*ramp(y,-230,-248)*ramp(abs(x),8,17)*np.exp(-((z-226)/6)**2)
            q[:,0]+=np.sign(x)*cheek
        q[part==3]=np.concatenate([row[i] for row in lids])
        changes.append(q)
    shapes(o,changes)
    skin(o,weights(p,part))
    detail=np.zeros_like(p)
    detail[part==2]=lining
    detail[part==3,0]=np.concatenate([row[2] for row in lids])
    return o,part,detail


def small_parts():
    nose=c.nose((0,-266,239.6),16.2,leather)
    p=points(nose)
    x,y,z=p.T
    x*=.59+.48*ramp(z,234,242)
    z+=1.2*ramp(abs(x),3,8)
    nose.data.vertices.foreach_set('co',(p*.001).ravel())
    rim=np.maximum(ramp(y,-270.2,-268.7),ramp(abs(x),5.8,7.1))
    colors(nose,tint((.68,.31,.285),(.074,.031,.027),rim))
    parts=[]
    def bead(name,loc,radii,mat,rgb,bone,n=9,m=5,angle=0):
        o=oval(name,loc,radii,mat,n,m,angle)
        colors(o,np.tile(rgb,(n*m,1)))
        return skin(o,bone)
    for i,bone in enumerate(['head','jaw']):
        parts.append(bead('Gum',(0,-244,228-i*3.5),(16,16.4,1.65),mouth,(.026,.006,.008),bone,14,6,5))
        for s,_ in sides:
            for y,h in [(-256,6),(-247,3)]:
                parts.append(c.tooth((s*(9+2*i),y+2*i,228.6-i*5),h*(1.6*i-1),(1.35,1.65),mouth,bone))
    parts.append(c.tongue((0,-246,226.2),(10.6,14,2.15),mouth,droop=.02))
    join(parts,'Mouth')
    parts=[]
    for s,k in sides:
        for leg,u,y in [('front',36,-136),('hind',38,149)]:
            bone=leg+'_'+k+'_4'
            parts.append(bead('Pillow',(s*u,y,2.94),(11,8,3),pad,(.33,.133,.125),bone,10,5))
            for i in [-1.5,-.5,.5,1.5]:
                x=s*(u+i*8.3)
                v=y-19+abs(i)*4
                parts.append(bead('Bean',(x,v,2.45),(3.65,5.4,2.5),pad,(.48,.209,.18),bone,7,4))
                parts.append(bead('Claw',(x,v-9.9,6),(1,2.6,1.35),pad,(.68,.53,.36),bone,5,3,27))
    join(parts,'Feet')
    rng=np.random.default_rng(481)
    parts=[]
    for s,k in sides:
        for j in range(15):
            brow=j>=12
            a,b,d=rng.uniform(-1,1,3)
            row=j%4
            start=V((s*(21+j%3*3),-241,273+j%3)) if brow else V((s*(12+row*2),-263+row*1.8,230+j%3*3))
            delta=V((s*(15+12*a),-24+7*b,33+8*d)) if brow else V((s*(58+13*a),-14+24*b,(j-6)*4+4*d))
            line=[start+delta*t+V((0,-10,9))*sin(t*pi) for t in np.linspace(0,1,8)]
            parts.append(c.sweep('Vibrissa',line,[(r,r) for r in np.linspace(.233,.032,8)],ivory,(0,0,1),3))
    skin(join(parts,'Whiskers'),'head')

rig=skeleton()
cat,part,detail=make_coat()
small_parts()
meshes=[o for o in scene.objects if o.type=='MESH']
print('Triangles',[(o.name,sum(len(f.vertices)-2 for f in o.data.polygons)) for o in meshes],flush=True)

import review, fur, motion
length,comb=fur.groom(cat,part,detail,tail,lip)
tri,uv=fur.bake(cat,part,detail,tail,lip,length,comb,work,1024 if draft else 2048)
if not draft or '--export' in sys.argv:
    motion.export(work/'cat.raw.glb',bones)
if '--quick' not in sys.argv:
    groom=review.groom_preview(cat,tri,uv,length,comb,draft)
    review.turntable(work,cat,rig,draft)
    groom.hide_render=True
    review.strips(work,cat,rig,bones,draft,length,comb)
