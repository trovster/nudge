"""Surface nets and rig helpers adapted from can-i-pet-that-dawg/scripts/dogs/common.py."""
from pathlib import Path
import math
from math import sin, cos, pi
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
scene = bpy.context.scene
V = Vector


def select(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def mesh(name, points, faces, mat=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(np.asarray(points)*.001, [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    if mat:
        data.materials.append(mat)
        data.polygons.foreach_set('use_smooth', np.ones(len(data.polygons), bool))
    return o


def orient(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(o.data)
    bm.free()


def apply(o, kind, **kwargs):
    select(o)
    m = o.modifiers.new(kind, kind)
    for k,v in kwargs.items():
        setattr(m,k,v)
    bpy.ops.object.modifier_apply(modifier=m.name)


def smooth_min(a,b,k):
    return np.minimum(a,b) - np.maximum(k-np.abs(a-b),0)**2/(4*k)


class Clay:
    """Local implicit primitives with polynomial fillets. Surface nets put one
    vertex per crossed cell at the mean of its edge intersections."""
    def __init__(self, low, high, pitch):
        self.low = np.array(low)
        self.pitch = pitch
        self.field = np.full(np.ceil((np.array(high)-low)/pitch).astype(int), 1000, 'f')

    def dab(self, center, radii, blend=5, angle=0, cut=False, tilt=0):
        a,b = np.radians([angle,tilt])
        rot = np.array([[cos(b),-sin(b),0],[sin(b),cos(b),0],[0,0,1]]) @ np.array(
            [[1,0,0],[0,cos(a),-sin(a)],[0,sin(a),cos(a)]])
        extent = np.abs(rot) @ (np.array(radii)*(1+(blend+3*self.pitch)/min(radii)))
        lo = np.maximum(0, np.floor((center-extent-self.low)/self.pitch).astype(int))
        hi = np.minimum(self.field.shape, np.ceil((center+extent-self.low)/self.pitch).astype(int))
        region = tuple(map(slice,lo,hi))
        xyz = np.ix_(*[np.arange(i,j,dtype='f')*self.pitch+l-c
                       for i,j,l,c in zip(lo,hi,self.low,center)])
        d = 0
        for axis,r in zip(rot.T,radii):
            t = sum(p*float(v) for p,v in zip(xyz,axis) if v)
            d = d + (t/float(r))**2
        d = (np.sqrt(d)-1)*float(min(radii))
        f = self.field[region]
        f[:] = -smooth_min(-f,d,blend) if cut else smooth_min(f,d,blend)

    def surface(self,name,mat,limit=0,smoothing=3):
        f = self.field
        # Diagonally touching solids on a grid face would share a non-manifold
        # edge in the dual. Erode the shallower negative sample in each tie.
        for _ in range(12):
            inside = f < 0
            changed=False
            for i in range(3):
                plane=np.moveaxis(inside,i,0)
                a,b=plane[:,:-1,:-1],plane[:,1:,1:]
                c,d=plane[:,:-1,1:],plane[:,1:,:-1]
                ambiguous=np.argwhere((a==b)&(c==d)&(a!=c))
                field=np.moveaxis(f,i,0)
                for u,v,w in ambiguous:
                    square=field[u,v:v+2,w:w+2]
                    if ((square<0).sum()==2 and (square[0,0]<0)==(square[1,1]<0)):
                        j,k=np.unravel_index(np.where(square<0,square,-np.inf).argmax(),(2,2))
                        square[j,k]=self.pitch*.12
                        changed=True
            if not changed:
                break
        else:
            raise ValueError('Unresolved ambiguous voxels')
        edges = []
        # Four incident cells, wound around each axis.
        offsets = np.array([[0,0,0],[0,-1,0],[0,-1,-1],[0,0,-1]])
        for i in range(3):
            a,b = [tuple(slice(v,None if v else -1) if j==i else slice(None)
                         for j in range(3)) for v in (0,1)]
            ijk = np.array(np.nonzero(inside[a]!=inside[b])).T
            q = ijk[:,None,:]+np.roll(offsets,i,axis=1)
            idx = tuple(ijk.T)
            left,right = f[a][idx], f[b][idx]
            q[left>0] = q[left>0,::-1]
            p = ijk.astype(float)
            p[:,i] += left/(left-right)
            edges.append((np.ravel_multi_index(tuple(q.transpose(2,0,1)),f.shape),p))
        ids,inv = np.unique(np.concatenate([e[0] for e in edges]).ravel(),return_inverse=True)
        p = np.concatenate([e[1] for e in edges])
        pts = np.array([np.bincount(inv,np.repeat(v,4)) for v in p.T]).T / np.bincount(inv)[:,None]
        o = mesh(name,pts*self.pitch+self.low,inv.reshape(-1,4),mat)
        if smoothing:
            apply(o,'SMOOTH',factor=.64,iterations=smoothing)
        if limit and len(o.data.polygons)>limit:
            apply(o,'DECIMATE',ratio=limit/len(o.data.polygons),use_collapse_triangulate=True)
        return o


def loft(name,rings,mat=None):
    n = len(rings[0])
    faces = [(j+i,j+(i+1)%n,j+n+(i+1)%n,j+n+i)
             for j in range(0,(len(rings)-1)*n,n) for i in range(n)]
    faces += [tuple(reversed(range(n))),tuple(range((len(rings)-1)*n,len(rings)*n))]
    o = mesh(name,np.reshape(rings,(-1,3)),faces,mat)
    orient(o)
    return o


def ellipse(center,radii,n=16):
    x,y,z = center
    a,b = radii
    return [(x+a*cos(t*2*pi/n),y+b*sin(t*2*pi/n),z) for t in range(n)]


def oval(name,center,radii,mat,n=20,m=12,angle=0):
    a,b,c = radii
    r = Matrix.Rotation(math.radians(angle),3,'X')
    return loft(name,[[V(center)+r@V(p) for p in ellipse((0,0,c*sin(t)),(a*cos(t),b*cos(t)),n)]
                      for t in np.linspace(-1.52,1.52,m)],mat)


def join(parts,name):
    select(parts[0])
    for o in parts:
        o.select_set(True)
    bpy.ops.object.join()
    parts[0].name = name
    return parts[0]


def material(name,color,rough=.65):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*color,1)
    bs.inputs['Roughness'].default_value = rough
    return m


def colors(o,values):
    c = o.data.color_attributes.new(name='Paint',type='FLOAT_COLOR',domain='POINT')
    c.data.foreach_set('color',np.column_stack((values,np.ones(len(values)))).astype('f').ravel())
    m = o.data.materials[0]
    nt = m.node_tree
    if not nt.nodes.get('Paint'):
        v = nt.nodes.new('ShaderNodeVertexColor')
        v.name = v.layer_name = 'Paint'
        nt.links.new(v.outputs[0],nt.nodes.get('Principled BSDF').inputs['Base Color'])


def points(o):
    p = np.empty(len(o.data.vertices)*3,'f')
    o.data.vertices.foreach_get('co',p)
    return p.reshape(-1,3)*1000


def resample(path,segments=6):
    """Even spacing by arc length, including both endpoints."""
    path=np.asarray(path,float)
    arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]
    if arc[-1]<=0:
        raise ValueError('Zero length chain')
    return np.column_stack([np.interp(np.linspace(0,arc[-1],segments+1),arc,v) for v in path.T])


def chain_position(p,path):
    """Continuous bone index at the nearest point of a curved chain."""
    along=np.zeros(len(p))
    distance=np.full(len(p),np.inf)
    for i,(start,end) in enumerate(zip(path,path[1:])):
        axis=end-start
        t=np.clip(((p-start)@axis)/(axis@axis),0,1)
        d=np.sum((p-start-t[:,None]*axis)**2,axis=1)
        along=np.where(d<distance,i+t,along)
        distance=np.minimum(d,distance)
    return along


def sweep(name,path,radii,mat=None,across=(1,0,0),steps=24):
    """Closed loft with transported section axes for floppy ears or tails.
    Supply one pair of half-widths per path sample and the first width axis.
    """
    tangent=np.gradient(np.asarray(path,float),axis=0)
    u=V(across)
    rings=[]
    for center,d,(a,b) in zip(path,tangent,radii,strict=True):
        n=V(d).normalized()
        u=(u-n*u.dot(n)).normalized()
        if u.length<.01:
            raise ValueError('Choose a transverse width axis')
        v=n.cross(u)
        rings.append([V(center)+float(a)*cos(t)*u+float(b)*sin(t)*v for t in np.arange(steps)*2*pi/steps])
    return loft(name,rings,mat)


def skin(o,weights):
    if isinstance(weights,str):
        o.vertex_groups.new(name=weights).add(list(range(len(o.data.vertices))),1,'REPLACE')
    else:
        groups = [o.vertex_groups.new(name=name) for name in weights]
        w = np.array(list(weights.values())).T
        top = np.argsort(-w,axis=1)[:,:4]
        w = np.take_along_axis(w,top,axis=1)
        w /= w.sum(axis=1,keepdims=True)
        for i,(bones,values) in enumerate(zip(top.tolist(),w.tolist())):
            for b,value in zip(bones,values):
                if value>0:
                    groups[b].add([i],value,'REPLACE')
    o.parent = rig
    o.modifiers.new('Skin','ARMATURE').object = rig
    return o


def ramp(x,a,b):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def split(w,parent,child,mask):
    w[child] = w[parent]*mask
    w[parent] = w[parent]*(1-mask)


def shapes(o,changes):
    o.shape_key_add(name='Basis')
    base = np.empty(len(o.data.vertices)*3,'f')
    o.data.vertices.foreach_get('co',base)
    rest = points(o)
    for name,xyz in zip(('blink','soft'),changes):
        k = o.shape_key_add(name=name,from_mix=False)
        k.value=0
        k.data.foreach_set('co',base+((xyz-rest)*.001).astype('f').ravel())


def tint(a,b,t):
    t=np.asarray(t)[:,None]
    return (1-t)*np.asarray(a)+t*np.asarray(b)


def nose(center,width,mat):
    """Sculpt a leather with two recessed nares in a local coordinate frame."""
    clay=Clay((-34,-29,-32),(34,19,22),.85)
    d=clay.dab
    d((0,0,0),(24,18,14))
    d((0,-4,-7),(16,13,12),4)
    for s in (1,-1):
        d((s*15,-3,-1),(10,11,10),3)
        d((s*12,-14,-3),(5.6,8,4.9),2,15,True,s*25)
        d((s*17,-12,0),(7,5,2.2),1.5,8,True,s*15)
    o=clay.surface('Nose',mat,330,3)
    p=points(o)*(width/51)+np.array(center)
    o.data.vertices.foreach_set('co',(p*.001).astype('f').ravel())
    return skin(o,'head')


def tongue(center,radii,mat,color=(.60,.205,.187),droop=.15):
    o=oval('Tongue',center,radii,mat,14,7)
    p=points(o)
    x,y,z=((p-center)/radii).T
    groove=np.exp(-(x/.1)**2)*ramp(z,0,.66)
    p[:,2]-=radii[2]*.22*groove+radii[1]*droop*ramp(y,-.64,-1)
    o.data.vertices.foreach_set('co',(p*.001).ravel())
    colors(o,np.array(color)*(1-.19*groove[:,None]))
    return skin(o,'tongue')


def tooth(center,height,radii,mat,parent,lean=(0,1),color=(.82,.73,.57)):
    """Signed height points out of the gum, lean is the tip displacement."""
    x,y,z=center
    rings=[ellipse((x+t*lean[0],y+t*lean[1],z+t*height),
                   np.array(radii)*(1-.9*t),7) for t in (0,.45,.85,1)]
    o=loft('Tooth',rings,mat)
    colors(o,np.tile(color,(28,1)))
    return skin(o,parent)


