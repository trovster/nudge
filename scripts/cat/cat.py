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
              ('ear','head',[(34,-205,273),(42,-201,296),(51,-197,318)]),
              ('front','chest',front),('hind','pelvis',hind)]:
            names=[f'{part}_{k}_{i+1}' for i in range(len(path)-1)]
            chain(parent,['eye_'+k] if part=='eye' else names,np.array(path)*[s,1,1])
    bpy.ops.object.mode_set(mode='OBJECT')
    return c.rig

def lip(x,y):
    return 227.05+1.87*np.exp(-(x/5.4)**2)-.34*np.exp(-((abs(x)-8)/3.5)**2)+.3*ramp(y,-256,-233)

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
    d((0,-207,256),(45,46,43),15)
    d((0,-224,242),(34,31,26),9)
    d((0,-248,248),(12,19,15),4,37)
    d((0,-245,225),(14.4,15.8,10.2),5,5)
    for s,k in sides:
        def dab(x,y,z,a,b,h,f=6,angle=0):
            d((s*x,y,z),(a,b,h),f,angle)
        dab(25,-215,251,20,31,21,10,10)
        dab(21,-230,269,18,18,13,9,-8)
        dab(10,-250,236,14,18,12.8,3,8)
        dab(22,-232,241,14,17,14,7)
        d((s*21,-248,257),(11.65,12,10.35),3.8,0,True,s*9)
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
    end=-231-y-.054*x*x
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
    # At the corners of the mouth that can leave a triangle attached to nothing.
    c.bmesh.ops.delete(bm,geom=[f for f in bm.faces if all(e.is_boundary for e in f.edges)],context='FACES')
    # Ease out the folds where the slit of the mouth pinches shut.
    for _ in range(12):
        bm.normal_update()
        tight={v for e in bm.edges if len(e.link_faces)==2 and e.verts[0].co.y<-.24
               and e.link_faces[0].normal.dot(e.link_faces[1].normal)<-.3 for v in e.verts}
        if not tight:
            break
        c.bmesh.ops.smooth_vert(bm,verts=list(tight),factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    print('Mouth folds left',len(tight))
    bm.to_mesh(o.data)
    bm.free()
    p=points(o)
    x,y,z=p.T
    z[:]=np.maximum(.65,z-.7*ramp(z,12,1))
    dz=z-lip(x,y)
    z-=np.tanh(dz/1.6)*2.06*ramp(-231-y-.054*x*x,0,7)*ramp(abs(dz),10,2)
    # Tuck the mandible behind the pads and round over the vermilion.
    # Preserve the two banks of the slit for skinning, even when the
    # rolled upper edge overlaps the lower one in the closed pose.
    jaw=ramp(-231-y-.054*x*x,0,8)*ramp(dz,1,-1)
    z-=.79*ramp(y,-246,-261)*ramp(abs(x),17,8)*ramp(dz,0,2)*ramp(dz,8,3)
    y+=1.8*ramp(y,-243,-260)*ramp(dz,0,-1)*ramp(abs(x),4,14)
    o.data.vertices.foreach_set('co',(p*.001).ravel())
    o.data.update()
    return o,jaw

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

def pinna(s,t,u,v):
    # Flare out of a buried root. The concha rolls into a thinner outer helix.
    w=(14+8*ramp(t,0,.47))*(1-t**1.8)**.53
    depth=(9+4*ramp(t,0,.32))*(1-t**1.45)**.58
    bowl=max(0,-v)**2*ramp(t,.18,.49)*ramp(t,1,.78)
    pocket=max(0,u)**5*math.exp(-((t-.378)/.055)**2)
    nick=3.65*max(0,u)**5*max(0,1-abs(t-.61)*15) if s<0 else 0
    fold=math.exp(-((t-.435-.08*u)/.048)**2)*max(0,-v)*ramp(u,-.35,.52)
    x=24+27*t**1.18+w*u-nick+1.45*pocket
    y=-211+13*t+depth*(v+1.61*bowl)+w*.64*u-3.6*pocket-3.2*fold-.55*nick
    z=257+61*t-2.4*pocket
    return V((s*x,y,z))

def ear(s):
    rings=[]
    lining=[]
    for t in np.linspace(0,.985,22):
        ring=[]
        for a in np.arange(26)*pi/13:
            u,v=cos(a),sin(a)
            ring.append(pinna(s,t,u,v))
            lining.append((t,u,v))
        rings.append(ring)
    # Close the tapered ear with a pole instead of a nearly collinear fan.
    faces=[(j+i,j+(i+1)%26,j+26+(i+1)%26,j+26+i)
           for j in range(0,21*26,26) for i in range(26)]
    faces.append(tuple(reversed(range(26))))
    pts=np.reshape(rings,(-1,3)).tolist()
    for i in range(26):
        faces.append((21*26+i,21*26+(i+1)%26,len(pts)))
    pts.append(pinna(s,1,0,0))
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
            (.1,.2,(.002,.001,.001)),(3.1,6.2,(.004,.003,.004)),
            (3.5,6.6,(.12,.11,.03)),(4.6,8.2,(.36,.35,.1)),
            (6.9,9.2,(.27,.36,.11)),(9.6,10.1,(.14,.22,.075)),
            (11.2,11.2,(.06,.09,.035)),(11.6,11.6,(.03,.04,.018)),
            (11.85,11.85,(.02,.022,.012)),(12,12,(.02,.018,.012)),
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
    steps=[-.12,0,.06,.16,.31,.5,.69,.84,1]
    def lid(shut):
        rings=[]
        for t in steps:
            f=max(0,t)
            ring=[]
            for a in np.arange(n)*2*pi/n:
                u,v=cos(a),sin(a)
                x=(10.35+7.6*f)*u
                z=(1-f)*(.9*u+(6.5 if v>0 else 7.1)*v*(1-.27*u*u)*(1-1.024*shut*(1-ramp(f,.07,.6)))
                         +shut*(3.2*(1-u*u)-1.8))+f*18*v
                h=max(math.sqrt(max(0,12.64**2-x*x-z*z)),10.55-3.75*f-3.05*u*u)-max(0,f-.62)*26+min(t,0)*19
                ring.append(center+float(x)*across+float(z)*up+float(h)*out)
            rings.extend(ring)
        return np.array(rings)
    faces=[(j+i,j+(i+1)%n,j+n+(i+1)%n,j+n+i) for j in range(0,n*(len(steps)-1),n) for i in range(n)]
    o=mesh('Lid',lid(0),faces if s>0 else [f[::-1] for f in faces],coat)
    return o,lid(1),lid(.75),np.repeat(steps,n)

def weights(p,part,jaw):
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
    split(w,'head','jaw',np.pad(jaw,(0,len(p)-len(jaw))))
    for s,k in sides:
        split(w,'head','ear_'+k+'_1',(part==2)*(x*s>0)*ramp(z,266,283))
        split(w,'ear_'+k+'_1','ear_'+k+'_2',ramp(z,284,305))
    for name,lo,hi in [('pelvis',29,136),('spine_1',-21,91),('spine_2',-80,22),('spine_3',-138,-46)]:
        split(w,'trunk',name,ramp(y,lo,hi))
    w['chest']=w.pop('trunk')
    return w

def make_coat():
    trunk,jaw=sculpt()
    parts=[trunk,plume()]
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
    skin(o,weights(p,part,jaw))
    detail=np.zeros_like(p)
    detail[part==2]=lining
    detail[part==3,0]=np.concatenate([row[2] for row in lids])
    return o,part,detail


def small_parts():
    nose=c.nose((0,-266.55,239.8),14.9,leather)
    p=points(nose)
    x,y,z=p.T
    x*=.59+.48*ramp(z,234,242)
    z[:]=239.8+.87*(z-239.8)+1.3*ramp(abs(x),3,7)
    y[:]=-266.55+.82*(y+266.55)
    nose.data.vertices.foreach_set('co',(p*.001).ravel())
    rim=np.maximum(ramp(y,-269.55,-268.65),ramp(abs(x),5.8,7.1))
    colors(nose,tint((.58,.287,.325),(.109,.049,.057),rim))
    parts=[]
    def bead(name,loc,radii,mat,rgb,bone,n=9,m=5,angle=0):
        o=oval(name,loc,radii,mat,n,m,angle)
        colors(o,np.tile(rgb,(n*m,1)))
        return skin(o,bone)
    for i,bone in enumerate(['head','jaw']):
        parts.append(bead('Gum',(0,-244,229-i*4.4),(11,12.6,1.52),mouth,(.026,.006,.008),bone,14,6,5))
        for s,_ in sides:
            for y,h in [(-255,4.7),(-247,2)]:
                parts.append(c.tooth((s*(7.4+i),y+2*i,229.1-i*4.1),h*(1.6*i-1),(1.35,1.65),mouth,bone))
    parts.append(c.tongue((0,-246.5,227.55),(8.6,13.55,2.35),mouth,droop=.02))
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
            delta=V((s*(12+10*a),-19+6*b,24+7*d)) if brow else V((s*(58+13*a),-14+24*b,(j-6)*4+4*d))
            bow=V((0,-3.2,1.6)) if brow else V((0,-7,6))
            line=[start+delta*t+bow*(4*t*(1-t)) for t in np.linspace(0,1,10)]
            parts.append(c.sweep('Vibrissa',line,[(r,r) for r in np.linspace(.199,.027,10)],ivory,(0,0,1),3))
    whiskers=skin(join(parts,'Whiskers'),'head')
    # Fine, tapered guard hairs, anchored to the moving front rim.
    tufts=[]
    for s,k in sides:
        verts,faces=[],[]
        for i in range(72):
            t=rng.uniform(.42,.8)
            u=rng.uniform(-.97,-.58)
            root=pinna(s,t,u,-math.sqrt(1-u*u))
            reach=rng.uniform(8,21)*(1-.67*ramp(t,.6,.85))
            delta=V((s*reach,reach*.57,rng.uniform(-1,12)))
            start=len(verts)
            for j in range(4):
                a=j/3
                center=root+delta*a+V((0,-1.9,1.35))*sin(pi*a)
                width=V((0,.02,.105))*(1-.9*a)
                verts.extend([center-width,center+width])
                if j:
                    b=start+j*2
                    faces.append((b-2,b-1,b+1,b) if s<0 else (b,b+1,b-1,b-2))
        o=mesh('Furnishings',verts,faces,ivory)
        z=points(o)[:,2]
        root=np.repeat(z[::8],8)
        blend=ramp(root,284,305)
        ear=ramp(root,266,283)
        tufts.append(skin(o,{'head':1-ear,'ear_'+k+'_1':ear*(1-blend),'ear_'+k+'_2':ear*blend}))
    join([whiskers,*tufts],'Whiskers')

rig=skeleton()
cat,part,detail=make_coat()
small_parts()
meshes=[o for o in scene.objects if o.type=='MESH']
print('Triangles',[(o.name,sum(len(f.vertices)-2 for f in o.data.polygons)) for o in meshes],flush=True)

import review, fur, motion
length,comb=fur.groom(cat,part,detail,tail,lip)
head_only='--head' in sys.argv
if head_only:
    work=c.ROOT/'preview'/Path(sys.argv[sys.argv.index('--head')+1]).name
    work.mkdir(parents=True,exist_ok=True)
tri,uv=fur.bake(cat,part,detail,tail,lip,length,comb,work,1024 if draft else 2048)
if head_only:
    review.head(work,cat,rig,tri,uv,length,comb,draft)
elif not draft or '--export' in sys.argv:
    motion.export(work/'cat.raw.glb',bones)
if not head_only and '--quick' not in sys.argv:
    groom=review.groom_preview(cat,tri,uv,length,comb,draft)
    review.turntable(work,cat,rig,draft,tri,uv,length,comb)
    groom.hide_render=True
    review.strips(work,cat,rig,bones,draft,tri,uv,length,comb)
