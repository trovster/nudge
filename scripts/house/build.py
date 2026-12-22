"""From repo root: blender -b -t 5 --factory-startup --python-exit-code 1
-P scripts/house/build.py -- [--room kitchen] [--draft] [--no-bake] [--render]
Delete concepts/house/*webp to regenerate the procedural material library.
"""
import sys, argparse, importlib, inspect, hashlib, subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
from kit import *
import shell, textures

parser=argparse.ArgumentParser()
parser.add_argument('--room',choices=[r['id'] for r in HOUSE['rooms']])
for flag in ('draft','no-bake','render','cached'):
    parser.add_argument('--'+flag,action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
scene=bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.max_bounces=3
scene.cycles.diffuse_bounces=3
scene.cycles.glossy_bounces=0
scene.cycles.sample_clamp_indirect=5
scene.render.bake.margin_type='EXTEND'
scene.render.bake.margin=6
scene.world.use_nodes=True
sky=scene.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.63,.81,1,1)
sky.inputs[1].default_value=2.05
rooms={r['id']:r for r in HOUSE['rooms']}
modules={}
for name in rooms:
    if (Path(__file__).parent/(name+'.py')).exists():
        modules[name]=importlib.import_module(name).PIECES
models={k:v for m in modules.values() for k,v in m.items()}

def light(kind,at,color,energy,radius):
    data=bpy.data.lights.new(kind,kind)
    data.color=color; data.energy=energy
    if kind=='SUN':data.angle=radius
    else:data.shadow_soft_size=radius
    obj=bpy.data.objects.new(kind,data)
    scene.collection.objects.link(obj)
    obj.location=(at[0],-at[2],at[1])
    return obj

sun=light('SUN',(0,0,8),(1,.72,.42),5.8,.038)
x,y,z=HOUSE['sun']
sun.rotation_euler=V((x,-z,y)).to_track_quat('-Z','Y').to_euler()
lamps=[]
for f in HOUSE['furniture']:
    if f['model'] in ('pendant','ceiling_lamp'):
        x,y,z=f['at']; y+=HOUSE['floors'][rooms[f['room']]['floor']]
        lamps.append(light('POINT',(x,y-.09,z),(1,.825,.63),25 if f['model']=='pendant' else 37,.21))

def pack(charts,res):
    # Each chart is a rectangle, including the two ends of a lathe.
    # Rotate tall strips and lay shelves in descending short-side order.
    spans=np.array([p[-1] for p in charts])
    rotate=spans[:,0]<spans[:,1]
    sizes=np.sort(spans,axis=1)[:,::-1]
    order=np.lexsort((-sizes[:,0],-sizes[:,1]))
    def arrange(scale):
        dims=np.ceil(sizes*scale).astype(int)+9
        pos=np.empty_like(dims)
        lines=[]
        for i in order:
            w,h=dims[i]
            for row in lines:
                if row[0]+w<=res:break
            else:
                y=lines[-1][2] if lines else 0
                if y+h>res or w>res:return
                row=[0,y,y+h]; lines.append(row)
            pos[i]=row[:2];row[0]+=w
        return (pos+4.5)/res,(dims-9)/res
    lo=0;hi=400
    for _ in range(12):
        m=(lo+hi)/2
        if arrange(m) is None:hi=m
        else:lo=m
    print('texels/m',round(lo,1),len(charts),'charts',flush=True)
    offsets,extents=arrange(lo)
    return [o+e*(p[-2][:,::-1] if r else p[-2]) for o,e,p,r in zip(offsets,extents,charts,rotate)]

class Room:
    def __init__(self,name,r):
        self.name=name
        self.res=1024 if name in ('hall','bathroom','landing') else 2048
        self.path=OUT/f'light_{name}.webp'
        self.pieces={}
        floor=HOUSE['floors'][r['floor']]
        with pose((0,floor,0)):
            shell.build(r)
            self.pieces['shell_'+name]=list(parts);parts.clear()
            for f in HOUSE['furniture']:
                if f['room']!=name:continue
                fun=modules.get(name,{}).get(f['model'],models.get(f['model']))
                if fun is None:
                    print('WARNING: missing',f['model']);continue
                with pose(f['at'],f['turn']):
                    fun(f['id']) if inspect.signature(fun).parameters else fun()
                self.pieces[f['id']]=list(parts);parts.clear()
        charts=sum(self.pieces.values(),[])
        self.mats=sorted(set(p[0] for p in charts))
        print(name,len(self.mats),'materials',sum(len(f)-2 for p in charts for f in p[3]),'tris',flush=True)
        self.uv=pack(charts,self.res)
        self.charts=charts
        geometry=np.array([v for p in charts for v in p[1]],'f').tobytes()
        key=geometry+np.vstack(self.uv).astype('f').tobytes()
        self.digest=hashlib.sha256(key+str(args.draft).encode()).hexdigest()
        self.full_digest=hashlib.sha256(key+b'False').hexdigest()

    def mesh(self):
        points=[];faces=[];indices=[];normals=[]
        for mat,p,n,fs,*_ in self.charts:
            indices.extend([self.mats.index(mat)]*len(fs))
            faces.extend(tuple(i+len(points) for i in face) for face in fs)
            points.extend((x,-z,y) for x,y,z in p)
            normals.extend((x,-z,y) for x,y,z in n)
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(points,[],faces)
        for m in self.mats:mesh.materials.append(materials[m])
        mesh.polygons.foreach_set('material_index',np.array(indices,'i'))
        mesh.polygons.foreach_set('use_smooth',np.ones(len(indices),bool))
        mesh.normals_split_custom_set_from_vertices(normals)
        for name,values in [('UVMap',[c[4] for c in self.charts]),('Light',self.uv)]:
            layer=mesh.uv_layers.new(name=name)
            layer.data.foreach_set('uv',np.vstack(values)[np.array([i for f in faces for i in f])].astype('f').ravel())
        mesh.uv_layers.active_index=1
        mesh.uv_layers[0].active_render=True
        self.object=bpy.data.objects.new(self.name,mesh)
        scene.collection.objects.link(self.object)

    def bake(self):
        stamp=WORK/(self.name+'.sha')
        if self.path.exists() and (args.cached or (args.room and args.room!=self.name)):
            if stamp.exists() and stamp.read_text() in (self.digest,self.full_digest):
                print('Reusing',self.name,flush=True)
                if self.path.read_bytes()==(WORK/self.path.name).read_bytes():
                    self.finish_map()
                return
        print('Baking',self.name,flush=True)
        res=self.res
        img=bpy.data.images.new(self.name,res,res,float_buffer=True,alpha=False)
        for m in self.mats:
            nodes=materials[m].node_tree.nodes
            nodes.active=nodes['Target'];nodes.active.image=img
        bpy.ops.object.select_all(action='DESELECT')
        self.object.select_set(True)
        bpy.context.view_layer.objects.active=self.object
        total=np.zeros((res,res,4),'f')
        # Omit COLOR in both passes. Only the second pass sees the sun,
        # so its indirect bounce survives while its direct shadows stay live.
        for mode in ('DIRECT','INDIRECT'):
            sun.data.energy=0 if mode=='DIRECT' else 5.8
            scene.cycles.samples=2 if args.draft else (7 if mode=='DIRECT' else 13)
            bpy.ops.object.bake(type='DIFFUSE',pass_filter={mode},uv_layer='Light')
            buf=np.empty_like(total);img.pixels.foreach_get(buf.ravel())
            total+=buf
        data=denoise(total[::-1,:,:3]*.5)
        print('light',np.percentile(data,[25,50,95,99]),flush=True)
        textures.save('light_'+self.name,255*np.where(data<.0031308,12.92*data,1.055*np.maximum(data,0)**(1/2.4)-.055))
        self.finish_map()
        stamp.write_text(self.digest)
        bpy.data.images.remove(img)

    def finish_map(self):
        from filtering import trim_filter
        raw=subprocess.check_output(['magick',str(WORK/self.path.name),'-depth','8','rgb:-'])
        image=np.frombuffer(raw,'u1').reshape(self.res,self.res,3).copy()
        image=trim_filter(image,self.uv)
        subprocess.run(['magick','-size',f'{self.res}x{self.res}','-depth','8','rgb:-',
                        '-quality','89',str(self.path)],input=image.tobytes(),check=True)

def denoise(rgb):
    from filtering import oidn
    try:
        return oidn(rgb)
    except (OSError,RuntimeError,AttributeError,StopIteration) as ex:
        print('OIDN unavailable',ex)
    # Multiscale edge-stopping à trous diffuse filter on extended islands.
    for step in (1,1,2,2):
        accum=rgb.copy(); weights=np.ones_like(rgb[:,:,:1])
        for axis in (0,1):
            for d in (-step,step):
                other=np.roll(rgb,d,axis)
                w=1/(1+((other.mean(2)-rgb.mean(2))/(.09+.42*rgb.mean(2)))**2)
                accum+=other*w[:,:,None]; weights+=w[:,:,None]
        rgb=accum/weights
    return rgb

def material(name,preview=None):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    nodes=m.node_tree.nodes;link=m.node_tree.links.new
    shader=nodes.get('Principled BSDF'); output=nodes.get('Material Output')
    def tex(path,uv):
        t=nodes.new('ShaderNodeTexImage')
        t.image=bpy.data.images.load(str(path),check_existing=True)
        u=nodes.new('ShaderNodeUVMap');u.uv_map=uv
        link(u.outputs[0],t.inputs[0])
        return t.outputs[0]
    color=tex(WORK/(name+'.webp'),'UVMap')
    link(color,shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value=MATERIALS[name][2]
    shader.inputs['Specular IOR Level'].default_value=0
    target=nodes.new('ShaderNodeTexImage');target.name='Target'
    if name in ('outside','glass'):
        transparent=nodes.new('ShaderNodeBsdfTransparent')
        link(transparent.outputs[0],output.inputs[0])
    if preview:
        if name=='outside':
            e=nodes.new('ShaderNodeEmission')
            link(color,e.inputs[0]);e.inputs[1].default_value=2.4
            mix=nodes.new('ShaderNodeMixShader')
            link(nodes.new('ShaderNodeLightPath').outputs[0],mix.inputs[0])
            link(transparent.outputs[0],mix.inputs[1]);link(e.outputs[0],mix.inputs[2]);link(mix.outputs[0],output.inputs[0])
        elif name!='glass':
            mult=nodes.new('ShaderNodeMixRGB');mult.blend_type='MULTIPLY';mult.inputs[0].default_value=1
            link(color,mult.inputs[1]);link(tex(preview,'Light'),mult.inputs[2])
            link(mult.outputs[0],shader.inputs['Emission Color'])
            shader.inputs['Emission Strength'].default_value=2
            shader.inputs['Specular IOR Level'].default_value=.34
            shader.inputs['Metallic'].default_value=MATERIALS[name][3]*.6
            normal=nodes.new('ShaderNodeNormalMap'); normal.uv_map='UVMap'
            channel=tex(WORK/(name+'_n.webp'),'UVMap')
            channel.node.image.colorspace_settings.name='Non-Color'
            link(channel,normal.inputs['Color']);link(normal.outputs[0],shader.inputs['Normal'])
    return m

OUT.mkdir(parents=True,exist_ok=True)
built=[Room(k,v) for k,v in rooms.items()]
names=sorted(set(m for room in built for m in room.mats))
textures.generate(MATERIALS)
materials={name:material(name) for name in names}
for room in built:room.mesh()
if not args.no_bake:
    for room in sorted(built,key=lambda r:r.name!=args.room):room.bake()
from export import write
write(built,names)
subprocess.run(['node','scripts/compress.mjs','house'],check=True)
if args.render:
    from preview import render
    render(built,material,sun,sky,lamps,args.draft)
