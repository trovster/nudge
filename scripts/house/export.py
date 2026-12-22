"""Write indexed Y-up primitives with exactly the two UVs and packed WebP maps."""
from kit import *
import struct

def write(rooms,names):
    doc=dict(asset={'version':'2.0'},scene=0,scenes=[{'nodes':[]}],nodes=[],meshes=[],
             materials=[],textures=[],images=[],bufferViews=[],accessors=[],
             extensionsUsed=['EXT_texture_webp','KHR_materials_unlit'],extensionsRequired=['EXT_texture_webp'])
    data=bytearray()
    def add(key,value):
        doc[key].append(value)
        return len(doc[key])-1
    def view(raw):
        idx=add('bufferViews',dict(buffer=0,byteOffset=len(data),byteLength=len(raw)))
        data.extend(raw);data.extend(bytes(-len(data)%4))
        return idx
    def tex(name):
        i=add('images',dict(name=name,bufferView=view((WORK/(name+'.webp')).read_bytes()),mimeType='image/webp'))
        return dict(index=add('textures',dict(extensions={'EXT_texture_webp':dict(source=i)})))
    for name in names:
        pbr=dict(baseColorTexture=tex(name))
        m=dict(name=name,pbrMetallicRoughness=pbr,doubleSided=name in ('atlas','linen','wicker','glass'))
        if name=='outside':m['extensions']={'KHR_materials_unlit':{}}
        else:
            m['normalTexture']=tex(name+'_n')
            pbr['metallicRoughnessTexture']=tex(name+'_mr')
        if name=='glass':
            pbr['baseColorFactor']=[1,1,1,.105]
            m['alphaMode']='BLEND'
        add('materials',m)
    def accessor(values,kind):
        arr=np.array(values,'<u4' if kind=='SCALAR' else '<f4')
        return add('accessors',dict(bufferView=view(arr.tobytes()),componentType=5125 if kind=='SCALAR' else 5126,
                   count=len(arr),type=kind,min=np.atleast_1d(arr.min(0)).tolist(),max=np.atleast_1d(arr.max(0)).tolist()))
    for room in rooms:
        children=[]
        doc['scenes'][0]['nodes'].append(add('nodes',dict(name='room_'+room.name,children=children)))
        uv=iter(room.uv)
        for name,charts in room.pieces.items():
            prims=[]
            groups={}
            for chart in charts:
                groups.setdefault(chart[0],[]).append((chart,next(uv)))
            for mat,items in groups.items():
                pos=[];norm=[];idx=[];a=[];b=[]
                for (_,p,n,faces,st,*_),light in items:
                    offset=len(pos)
                    pos.extend(p);norm.extend(n);a.extend(st);b.extend(light)
                    for f in faces:
                        for i in range(1,len(f)-1):idx.extend([offset+f[0],offset+f[i],offset+f[i+1]])
                a=np.array(a);b=np.array(b)
                a[:,1]=1-a[:,1];b[:,1]=1-b[:,1]
                attrs=dict(POSITION=accessor(pos,'VEC3'),NORMAL=accessor(norm,'VEC3'),TEXCOORD_0=accessor(a,'VEC2'),TEXCOORD_1=accessor(b,'VEC2'))
                prims.append(dict(attributes=attrs,indices=accessor(idx,'SCALAR'),material=names.index(mat)))
            children.append(add('nodes',dict(name=name,mesh=add('meshes',dict(name=name,primitives=prims)))))
    doc['buffers']=[dict(byteLength=len(data))]
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    (WORK/'house.raw.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(header)+len(data)+28,len(header),b'JSON')+header+struct.pack('<I4s',len(data),b'BIN\0')+data)
