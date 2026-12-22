"""Absolute pose planner and analytic two-link IK. Angles in degrees, paths in mm."""
from math import pi, sin, cos, atan2, sqrt, degrees, radians
from mathutils import Vector as V, Matrix, Quaternion
import json, struct
import numpy as np

clips=dict(idle=4,sit=4,walk=.8,trot=.44,jump_ready=.35,jump_up=.5,land_light=.4,
           drop_ready=.35,drop=.4,land_heavy=.6,paw_l=.6,paw_r=.6,eat=1.6,meow=1,
           peer=3,curl=2.4,sleep=5,wake=3)
loops={'idle','sit','walk','trot','eat','peer','sleep'}
def rot(a,axis='X'):
    return Matrix.Rotation(radians(a),3,axis)
def yaw(a):
    return rot(a,'Z')
def roll(a):
    return rot(a,'Y')
I=Matrix.Identity(3)
def smooth(t,a=0,b=1):
    f=min(1,max(0,(t-a)/(b-a)))
    return f*f*(3-2*f)
def mix(a,b,t):
    return a*(1-t)+b*t

def link(a,b,pole,l1,l2):
    # Project the preferred bend into the plane normal to the end-to-end axis.
    v=b-a
    axis=v.normalized()
    d=min(l1+l2-.3,max(abs(l1-l2)+.3,v.length))
    x=(l1*l1-l2*l2+d*d)/(2*d)
    return a+axis*(x+.5*(v.length-d))+(pole-axis*pole.dot(axis)).normalized()*sqrt(max(0,l1*l1-x*x))

def gait(phase,trot,front):
    duty=.414 if trot else .65
    stride=660 if trot else 440
    center=(-148 if front else 166) if trot else (-156 if front else 174)
    u=max(0,(phase-duty)/(1-duty))
    # The derivative of smoothstep vanishes at contact and lift, matching belt speed.
    y=center+stride*(phase-duty/2-smooth(u))
    arc=sin(pi*u)
    return y,(48 if trot else 34)*arc**1.4,(32 if front else 24)*arc*(1.1-u),arc

# Pelvis height, rear offset, trunk pitch, spinal arch, neck pitch, gaze pitch,
# front reach/lift, rear reach/lift, tail elevation. Positive reach is forward.
stand=(196,0,0,0,0,0,0,0,0,0,0)
coil=(111,17,-5,12,2,-29,0,0,0,0,13)
flight=(188,-4,-3,9,22,4,66,58,69,83,18)
ledge=(150,4,12,11,41,39,53,-35,0,0,35)
fall=(225,0,8,16,16,17,14,16,-7,53,79)
paths={
 'jump_ready':[(0,stand),(1,coil)],
 'jump_up':[(0,coil),(.32,(222,4,-24,1,14,-23,56,166,-37,0,2)),
            (.56,(226,-6,-19,-3,14,-12,113,159,-84,36,-1)),(1,flight)],
 'land_light':[(0,flight),(.29,(186,-6,9,6,23,14,0,0,52,54,43)),
               (.53,(143,-7,6,12,17,10,0,0,0,0,55)),(1,stand)],
 'drop_ready':[(0,stand),(1,ledge)],
 'drop':[(0,ledge),(.51,(203,3,18,9,22,25,44,-47,-35,23,61)),(1,fall)],
 'land_heavy':[(0,fall),(.16,(197,0,4,8,14,13,0,0,0,0,66)),
               (.36,(104,-4,3,11,27,18,0,0,0,0,49)),(.74,(199,1,-1,2,-2,-3,0,0,0,0,11)),(1,stand)]}

def toe_scale(name,time):
    t=time/clips[name]
    return 1+.19*smooth(t,.43,.58)*smooth(t,.84,.69) if name=='wake' else 1

def plan(bones,name,time):
    t=time/clips[name]
    if name in loops and t>=1-1e-7:
        t=0
    a=2*pi*t
    hip,back,pitch,arch,neck,nod,reach,lift,step,raise_h,fan=stand
    turn=fold=lean=look=ears=jaw=lick=breath=sway=bend=wag=shake=stretch=0
    walking=name in ('walk','trot')
    trot=name=='trot'
    sit=name=='sit'
    if name in paths:
        for (ta,p),(tb,q) in zip(paths[name],paths[name][1:]):
            if t<=tb+1e-7:
                hip,back,pitch,arch,neck,nod,reach,lift,step,raise_h,fan=[mix(x,y,smooth(t,ta,tb)) for x,y in zip(p,q)]
                break
        if name=='jump_ready':
            sway=9*sin(5*pi*t)*sin(pi*t)**2
        ears=fan*.19
        wag=sin(pi*t)*11
    elif name=='idle':
        breath=sin(2*a)*1.8
        sway=4*sin(a)
        bend=1.5*sin(a)
        nod=1.2*sin(a)-.6*sin(a*2)
        look=5*sin(a)**3
        wag=19*sin(a)
        ears=8*sin(4*a)*smooth(t,.32,.39)*smooth(t,.51,.44)
    elif walking:
        hip=(178 if trot else 174)+(10 if trot else 3.5)*cos(2*a-.13)
        pitch=(1.4 if trot else 0)*sin(2*a)
        sway=(3 if trot else 6)*sin(a)
        bend=(2 if trot else 4)*cos(a)
        neck=(9 if trot else 4)+(4 if trot else 2)*cos(2*a)
        nod=2*sin(2*a)
        fan=31+(5 if trot else 3)*sin(2*a)
        wag=9*sin(a)
    elif name=='meow':
        f=smooth(t,.04,.35)*smooth(t,.94,.56)
        nod=-14*f
        neck=-5*f
        jaw=26*smooth(t,.14,.37)*smooth(t,.84,.52)
        ears=16*f
        wag=11*sin(a)
    elif name.startswith('paw'):
        f=smooth(t,0,.27)*smooth(t,1,.51)
        s=1 if name=='paw_l' else -1
        sway=-11*s*f
        nod=33*f
        look=13*s*f
        neck=13*f
        pitch=5*f
        wag=-14*s*sin(pi*t)
    elif name=='peer':
        hip=174+2*sin(a)
        back=11
        pitch=8
        neck=54+3*sin(2*a)
        nod=51+5*sin(a)
        look=13*sin(a)
        fan=46+3*cos(a)
        wag=12*sin(a)
    elif name=='eat':
        hip=161
        pitch=10
        neck=64+2*sin(4*a)
        nod=44+4*sin(4*a)
        jaw=6+5*sin(4*a)
        lick=11*max(0,sin(4*a-.5))**3
        wag=6*sin(a)
        fan=13
    elif sit:
        hip=67
        back=-61
        pitch=-36
        arch=8
        neck=-16
        nod=3*sin(2*a)
        look=22*sin(a)+6*sin(2*a)
        breath=2*sin(a*2)
        step=160
        reach=-23
        ears=6*cos(3*a)
    elif name in ('sleep','curl','wake'):
        u=t if name=='curl' else 1 if name=='sleep' else 1-t*2.37
        turn=180*smooth(u,0,.65)
        fold=smooth(u,.45,1)
        lean=smooth(u,.36,.87)
        hip=196-95*lean-31*fold
        look=27*sin(pi*max(0,u))
        if name=='sleep':
            breath=2.5*sin(a)
            wag=17*sin((t-.57)*9*pi)*smooth(t,.56,.64)*smooth(t,.82,.68)
        if name=='wake':
            stretch=smooth(t,.37,.58)*smooth(t,.86,.69)
            shake=sin(12*pi*t)*smooth(t,.74,.82)*smooth(t,1,.91)
            nod=-19*sin(pi*min(1,t/.25))+22*stretch
            neck=25*stretch
            pitch=25*stretch
            hip+=8*stretch
            reach=103*stretch
            back=18*stretch
            fan=37*stretch
            wag=24*shake
            ears=-16*shake
    # Each pose maps a rest pivot to (new pivot, rotation relative to rest).
    pose={'root':(V((0,0,0)),I)}
    world=yaw(turn)
    def put(key,pos,r):
        pose[key]=pos,r
    def child(key):
        parent,p,_=bones[key]
        origin,r=pose[parent]
        return origin+r@(p-bones[parent][1])
    base=world@V((sway-20*fold,125+back-34*fold,hip))
    put('pelvis',base,world@yaw(bend-60*fold+(-17*cos(a-.53) if walking else 0))@rot(pitch*.36)@roll(-67*fold))
    for j,key in enumerate(['spine_1','spine_2','spine_3','chest','neck_1','neck_2','head']):
        angles=[pitch-arch-breath,pitch-breath*.24,pitch+arch+breath*.57,pitch*.6,
                neck+22*fold,neck*.88+18*fold,nod+9*fold]
        heading=[-bend,-bend*.6,bend,bend*.75,look*.25,look*.65,look][j]
        heading+=[-60,-13,30,69,103,128,137][j]*fold
        tilt=[-67,-72,-69,-61,-54,-46,-32][j]*fold
        if j==6:
            tilt+=shake*19
        p=child(key)
        put(key,p,world@yaw(heading)@rot(angles[j])@roll(tilt))
    head=pose['head'][1]
    put('jaw',child('jaw'),head@rot(jaw))
    put('tongue',child('tongue')+head@V((0,-lick,0)),head@rot(jaw-lick*.72))
    for s,k in [(1,'l'),(-1,'r')]:
        put('eye_'+k,child('eye_'+k),head@yaw(look*.17))
        for j in (1,2):
            key=f'ear_{k}_{j}'
            put(key,child(key),head@rot(-ears*(.7+j*.3))@roll(s*(ears*.46+fold*9)))
        for front in (True,False):
            leg=('front_' if front else 'hind_')+k+'_'
            one,two,three,four=[leg+str(j) for j in range(1,5)]
            A,B,C,D=[bones[key][1] for key in (one,two,three,four)]
            y=D.y-(reach if front else step)
            z=D.z+(lift if front else raise_h)
            x=D.x
            toe=arc=0
            footturn=turn
            if walking:
                offset=(.5 if s<0 else 0)+((.5 if trot else .25) if front else 0)
                y,h,toe,arc=gait((t-offset)%1,trot,front)
                z+=h
                x=s*(34+8*arc)
            if name=='paw_'+k and front:
                y-=120*smooth(time,.015,.2)*smooth(time,.55,.25)+9*sin(pi*smooth(time,.2,.32))
                z+=80*smooth(time,0,.151)*smooth(time,.54,.2)
                toe=23*sin(pi*smooth(time,.19,.42))
                x-=s*12*smooth(time,0,.2)*smooth(time,.54,.29)
            if 0<turn<180:
                # Stagger the feet as the body turns, pivoting over each support.
                phase=(0 if front else .5)+(.25 if s<0 else 0)
                q=turn/30+phase
                u=q%1
                footturn=30*(int(q)+smooth(u,.29,.91)-phase)
                footturn=mix(turn,footturn,smooth(turn,0,22)*smooth(turn,180,158))
                z+=24*sin(pi*smooth(u,.29,.91))*sin(pi*turn/180)
            d=yaw(footturn)@V((x,y,z))
            # Rolled-up pose: fold the paws into the hollow between chest and thighs.
            folded=V((14 if front else 26,-11 if front else 31,58+s*24))
            d=d.lerp(world@folded,fold)
            r=world@yaw((69 if front else -60)*fold)@roll(-64*fold)
            a0=child(one)
            if front:
                # The scapula translates along the ribcage as it rotates. The elbow
                # pole points caudally, while the stifle pole points cranially.
                drive=(-134-y) if walking or name.startswith('paw') else reach*.53
                blade=rot(-.17*drive-5*arc+pitch*.4)
                # Rotation about X maps a downward vector toward +Y.
                b=a0+r@blade@(B-A)
                shift=world@V((s*arc*3,-drive*.24,8*arc-.045*abs(drive)))
                a0+=shift
                b+=shift
                length=(C-B).length+(D-C).length
                extra=max(0,(d-b).length-length+2)
                b+=(d-b).normalized()*extra
                a0+=(d-b).normalized()*extra*.58
                c=link(b,d,r@V((0,1,0)),(C-B).length,(D-C).length)
            else:
                angle=13.54+.28*(151-y)+arc*16+lean*21
                if sit:
                    angle=84
                if name in paths or name in ('eat','peer'):
                    angle+=max(0,196-hip)*.46
                # Keep the calcaneus above the ankle; aim it more vertically on extension.
                axis=r.inverted()@(a0-d)
                mid=degrees(atan2(axis.y,axis.z))
                limit=(B-A).length+(C-B).length-2
                radius=(D-C).length
                bound=(axis.length_squared+radius*radius-limit*limit)/(2*max(1,axis.length)*radius)
                half=degrees(math_acos(bound))
                # Unfold the hock progressively before the chain hits its limit.
                if walking:
                    angle=mix(angle,mid,smooth(axis.length,169,229))
                angle=max(mid-half,min(angle,mid+half))
                c=d+r@V((0,radius*sin(radians(angle)),radius*cos(radians(angle))))
                b=link(a0,c,r@V((0,-1,0)),(B-A).length,(C-B).length)
            for key,old,new,start in [(one,B-A,b-a0,a0),(two,C-B,c-b,b),(three,D-C,d-c,c)]:
                put(key,start,(r@old).rotation_difference(new).to_matrix()@r)
            put(four,d,yaw(footturn)@yaw((114 if front else -77)*fold+s*stretch*12)@rot(toe)@roll(-67*fold))
    for i in range(8):
        key='tail_'+str(i+1)
        old=bones[key][2]-bones[key][1]
        theta=degrees(atan2(old.x,old.y))
        phi=degrees(atan2(old.z,sqrt(old.x**2+old.y**2)))
        u=(i+1)/8
        heading=theta+wag*u*u
        elev=phi+fan*(1.05-.32*u)+max(0,196-hip)*.17
        if name=='idle':
            elev+=u*u*(23*sin(a-i*.32)+23*sin(i*.32))
        if walking:
            elev+=u*6*sin(a-i*.43)
        if sit:
            heading=[74,103,137,161,173,182,191,205][i]
            elev=[-49,-34,-13,0,0,0,0,3][i]+u*u*4*sin(a)
        heading=mix(heading,[83,121,147,163,175,194,212,224][i]+wag*u**3,fold)
        elev=mix(elev,[-38,-26,-13,1,2,9,14,21][i],fold)
        pos=child(key)
        elev=max(elev,-degrees(math_asin((pos.z-16)/old.length)))
        put(key,pos,world@yaw(-heading)@rot(elev-phi)@yaw(theta))
    return pose

def math_acos(x):
    from math import acos
    return acos(max(-1,min(1,x)))
def math_asin(x):
    from math import asin
    return asin(max(-1,min(1,x)))


def export(raw,bones):
    """Bake keys directly into the GLB. This preserves subframe endpoints, which
    Blender's whole-frame action sampler would round for .35 and .44 seconds."""
    import bpy
    bpy.ops.export_scene.gltf(filepath=str(raw),export_animations=False,
        export_morph_normal=True,export_image_format='WEBP',export_image_quality=85,
        export_vertex_color='ACTIVE',export_yup=True,export_attributes=True)
    bake_keys(raw,bones)

def bake_keys(raw,bones):
    data=raw.read_bytes()
    n=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+n])
    buf=bytearray(data[28+n:])
    nodes=doc['nodes']
    ids={n['name']:i for i,n in enumerate(nodes)}
    parents={j:i for i,n in enumerate(nodes) for j in n.get('children',[])}
    def basis(i):
        x,y,z,w=nodes[i].get('rotation',[0,0,0,1])
        m=Quaternion((w,x,y,z)).to_matrix()
        return basis(parents[i])@m if i in parents else m
    to_gl=rot(-90)
    bind={k:to_gl.transposed()@basis(ids[k]) for k in bones}
    def accessor(values,kind):
        values=np.asarray(values,'<f4')
        assert np.isfinite(values).all()
        view={'buffer':0,'byteOffset':len(buf),'byteLength':values.nbytes}
        buf.extend(values.tobytes())
        acc={'bufferView':len(doc['bufferViews']),'count':len(values),'type':kind,'componentType':5126}
        if kind=='SCALAR':
            acc.update(min=[float(values.min())],max=[float(values.max())])
        doc['bufferViews'].append(view)
        doc['accessors'].append(acc)
        return len(doc['accessors'])-1
    doc['animations']=[]
    for name,duration in clips.items():
        # Include precise contact and release points in addition to the frame grid.
        times=[i/30 for i in range(round(duration*30)+1) if i/30<duration]+[duration]
        if name in ('walk','trot'):
            # Subframe compensation for joint-space interpolation on the
            # planted arcs. Linear local interpolation otherwise makes the feet
            # trace a chord several mm inside the IK path at trot speed.
            div=3 if name=='walk' else 5
            times.extend(j/(30*div) for j in range(1,round(duration*30*div)) if j%div)
            for i in range(4 if name=='walk' else 2):
                for f in (0,.65 if name=='walk' else .414):
                    times.append(round(duration*((i/(4 if name=='walk' else 2)+f)%1),8))
        times=sorted(set(round(t,8) for t in times))
        poses=[plan(bones,name,t) for t in times]
        anim={'name':name,'channels':[],'samplers':[]}
        start=accessor(times,'SCALAR')
        for k,(parent,_,_) in bones.items():
            if not parent:
                continue
            ts,qs=[],[]
            for pose in poses:
                p,r=pose[k]
                origin,frame=pose[parent]
                inv=(frame@bind[parent]).transposed()
                ts.append(tuple(inv@(p-origin)*.001))
                q=(inv@r@bind[k]).to_quaternion()
                v=np.array((q.x,q.y,q.z,q.w))
                qs.append(-v if qs and v@qs[-1]<0 else v)
            channels=[('translation',ts,'VEC3'),('rotation',qs,'VEC4')]
            if k in ('front_l_4','front_r_4'):
                channels.append(('scale',[(toe_scale(name,t),1,1) for t in times],'VEC3'))
            for path,values,kind in channels:
                anim['channels'].append({'sampler':len(anim['samplers']),'target':{'node':ids[k],'path':path}})
                anim['samplers'].append({'input':start,'output':accessor(values,kind),'interpolation':'LINEAR'})
        doc['animations'].append(anim)
    doc['buffers'][0]['byteLength']=len(buf)
    text=json.dumps(doc,separators=(',',':')).encode()
    text+=b' '*(-len(text)%4)
    raw.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(text)+len(buf),len(text),b'JSON')
                    +text+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
