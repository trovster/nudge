"""Cycles studio sheets. All preview geometry is created after export."""
from clay import bpy, np, V, scene, pi, sin, cos, math, material, Matrix, points
import subprocess
from pathlib import Path

def studio(draft):
    scene.render.resolution_percentage=100
    scene.cycles.samples=3 if draft else 9
    scene.cycles.max_bounces=3
    scene.cycles.use_denoising=True
    scene.world.color=(.405,.441,.49)
    scene.world.use_nodes=False
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0001))
    floor=bpy.context.object
    floor.data.materials.append(material('Slate',(.115,.15,.175)))
    for loc,power,color,width in [((.58,-.91,1.15),22,(1,.88,.77),.69),
            ((-.51,-.91,.59),7,(.89,.94,1),.48),((-.6,.6,.83),22,(.91,.95,1),.62),
            ((.89,.44,.46),8,(1,.96,.89),.8),((.0,.2,-.7),4,(1,.98,.96),.8),
            ((-.21,-1,.51),2,(1,1,1),.105)]:
        bpy.ops.object.light_add(type='AREA',location=loc)
        l=bpy.context.object
        l.rotation_euler=(V((0,0,.2))-l.location).to_track_quat('-Z','Y').to_euler()
        l.data.energy=power
        l.data.color=color
        l.data.shape='DISK'
        l.data.size=width
    bpy.ops.object.camera_add()
    camera=scene.camera=bpy.context.object
    camera.data.type='ORTHO'
    return floor

def view(angle,elev,center,span,file,width,height):
    camera=scene.camera
    a,e=map(math.radians,(angle,elev))
    v=V((sin(a)*cos(e),-cos(a)*cos(e),sin(e)))
    camera.location=V(center)*.001+v*3
    camera.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=span*.001
    scene.render.resolution_x=width
    scene.render.resolution_y=height
    scene.render.filepath=str(file)
    bpy.ops.render.render(write_still=True)

def sheet(files,cols,out):
    subprocess.run(['magick','montage',*map(str,files),'-tile',str(cols)+'x','-background','#233139',
                    '-geometry','+1+1',str(out)],check=True)

def posed_groom(cat,tri,uv,length,comb,draft):
    """Root the close-up fibres on the posed skin, including blinking lids."""
    bpy.context.view_layer.update()
    posed=cat.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return groom_preview(posed,tri,uv,length,comb,draft,True)

def remove_groom(o):
    mesh=o.data
    mat=mesh.materials[0]
    bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.meshes.remove(mesh)
    bpy.data.materials.remove(mat)

def turntable(work,cat,rig,draft,tri,uv,length,comb):
    floor=studio(draft)
    size=400 if draft else 768
    torso=(0,49,163)
    views=[(0,4,(0,0,167),383),(33,8,(0,21,155),518),(180,4,(0,0,165),389),
           (90,3,torso,740),(-90,3,torso,740),(147,14,torso,580),
           (0,89,torso,705),(0,-88,torso,705),(-42,20,(0,18,152),600)]
    for name,group in [('contact',views),('face',[(0,1,(0,-218,269),148),(34,6,(0,-222,265),149),
               (86,3,(0,-214,265),156),(10,0,(18,-248,257),46),(30,12,(36,-138,23),77),
               (-17,1,(0,-234,250),121),(0,0,(0,-224,260),127),(0,1,(0,-224,259),127),
               (-23,-55,(36,-138,9),72)])]:
        files=[]
        for i,(a,e,center,span) in enumerate(group):
            floor.hide_render=e<0
            close=name=='face' and i in (5,6,7)
            bpy.data.objects['Groom'].hide_render=close
            cat.data.shape_keys.key_blocks['blink'].value=float(name=='face' and i==6)
            cat.data.shape_keys.key_blocks['soft'].value=float(name=='face' and i==7)
            b=rig.pose.bones['jaw']
            basis=b.bone.matrix_local.to_3x3()
            b.rotation_quaternion=(basis.inverted()@Matrix.Rotation(math.radians(25 if name=='face' and i==5 else 0),3,'X')@basis).to_quaternion()
            if close:
                fibres=posed_groom(cat,tri,uv,length,comb,draft)
            file=work/(name+str(i)+'.png')
            view(a,e,center,span,file,size,size)
            if close:
                remove_groom(fibres)
            files.append(file)
        sheet(files,3,work/(name+'.png'))
    floor.hide_render=False


def strips(work,cat,rig,bones,draft,tri,uv,length,comb):
    from motion import plan, clips, toe_scale
    # At filmstrip resolution an opaque inner shell follows the same skeleton
    # and morphs as the skin. Keep it clear of moving eyelids and lips.
    from fur import normals
    shell=cat.shape_key_add(name='Preview',from_mix=False)
    lay=np.linalg.norm(comb,axis=1)
    delta=(comb+(1-lay[:,None])*normals(cat))*length[:,None]*.43
    shell.data.foreach_set('co',((points(cat)+delta)*.001).astype('f').ravel())
    shell.value=1
    scene.cycles.samples=2 if draft else 4
    scene.cycles.max_bounces=2
    w,h=(216,153) if draft else (320,228)
    files=[]
    names=list(clips)+['curl','sleep','wake','paw_l','paw_r','sit']
    for row,name in enumerate(names):
        extra=row>=len(clips)
        for i in range(9):
            t=clips[name]*i/8
            pose=plan(bones,name,t)
            cat.data.shape_keys.key_blocks['blink'].value=float(name=='sleep' or name=='curl' and i==8 or name=='wake' and i==0)
            transforms={}
            for key,(parent,_,_) in bones.items():
                bone=rig.pose.bones[key]
                p,r=pose[key]
                m=(r@bone.bone.matrix_local.to_3x3()).to_4x4()
                m.translation=p*.001
                transforms[key]=m
                if parent:
                    bone.matrix_basis=bone.bone.matrix_local.inverted()@bone.parent.bone.matrix_local@transforms[parent].inverted()@m
            for foot in ('front_l_4','front_r_4'):
                rig.pose.bones[foot].scale.x=toe_scale(name,t)
            bpy.context.view_layer.update()
            if name=='meow' and i==4:
                # Check the pads against the actual animated tongue and jaw.
                shell.value=0
                fibres=posed_groom(cat,tri,uv,length,comb,draft)
                origin,rotation=pose['head']
                center=origin+rotation@(V((0,-224,254))-bones['head'][1])
                side=400 if draft else 720
                view(12,9,center,142,work/'meow.png',side,side)
                remove_groom(fibres)
                shell.value=1
            file=work/f'strip{row:02}_{i}.png'
            a,e=(35,26) if extra else (90,4)
            if extra and name in ('curl','sleep','wake'):
                a,e=139,55
            span=705 if name in ('sleep','sit') else 840
            z=97 if name=='sleep' else 171
            bpy.data.objects["Plane"].hide_render=name in ("drop","drop_ready")
            view(a,e,(0,0 if extra or span<710 else 47,z),span,file,w,h)
            files.append(file)
        print('Rendered',row,name,flush=True)
    out=work/'clips.png'
    sheet(files,9,out)
    fonts=['/System/Library/Fonts/Supplemental/Arial.ttf',
           '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','C:/Windows/Fonts/arial.ttf']
    font=next((path for path in fonts if Path(path).exists()),None)
    if font:
        labels=['magick',str(out),'-background','#1d282e','-splice','178x0','-font',font]
        for row,name in enumerate(names):
            y=round((row+.5)*(h+2))
            subtitle=f"{clips[name]:g} s     "+('side' if row<len(clips) else 'three-quarter')
            labels+=['-fill','#fff7e6','-pointsize','23','-draw',f"text 16,{y-2} '{name}'",
                     '-fill','#acd1d4','-pointsize','15','-draw',f"text 16,{y+25} '{subtitle}'"]
        subprocess.run([*labels,str(out)],check=True)

def groom_preview(cat,tri,uv,length,comb,draft,head=False):
    """Preview the shell envelope with tapered, surface-rooted fibre ribbons.
    The root texels, lengths and tangents are those of the actual game mesh."""
    from fur import normals,unit
    import clay as c
    p=points(cat)
    n=normals(cat)
    area=np.linalg.norm(np.cross(p[tri[:,1]]-p[tri[:,0]],p[tri[:,2]]-p[tri[:,0]]),axis=1)
    rng=np.random.default_rng(1188)
    count=115000 if draft else 260000
    if head:
        center=p[tri].mean(axis=1)
        area*=((center[:,1]<-125)&(center[:,2]>174))
        count=146000 if draft else 320000
    area=area.astype(float)
    i=rng.choice(len(tri),count,p=area/area.sum())
    w=rng.dirichlet([1,1,1],count)
    def sample(v):
        return np.einsum('ij,ijk->ik',w,v[tri[i]])
    root=sample(p)
    normal=unit(sample(n))
    d=sample(comb)
    # Slide along the deformed tangent plane as in the shell shader.
    d=unit(d-normal*(d*normal).sum(axis=1,keepdims=True))*np.linalg.norm(d,axis=1,keepdims=True)
    h=sample(length[:,None])
    # The game adds the normal component in quadrature with the comb.
    lay=np.minimum(.95,np.linalg.norm(d,axis=1,keepdims=True))
    v=unit(d+np.sqrt(1-lay*lay)*normal+.074*rng.normal(size=root.shape))
    tip=root+v*h*rng.uniform(.42,.93,(count,1))
    width=unit(np.cross(v,rng.normal(size=v.shape)))*rng.uniform(.047,.161 if draft else .106,(count,1))
    verts=np.stack([root-width,root+width,tip],1).reshape(-1,3)
    mat=cat.data.materials[0].copy()
    mat.name='Fibre'
    bs=mat.node_tree.nodes.get('Principled BSDF')
    for name in ['Normal','Roughness']:
        for link in list(bs.inputs[name].links):
            mat.node_tree.links.remove(link)
    bs.inputs['Roughness'].default_value=.78
    o=c.mesh('Groom',verts,np.arange(count*3).reshape(-1,3),mat)
    o.visible_shadow=False
    # Soft multiple scattering inside white guard hairs.
    mat.node_tree.links.new(bs.inputs['Base Color'].links[0].from_socket,bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value=.32
    layer=o.data.uv_layers.new(name='Atlas')
    coords=np.einsum('ij,ijk->ik',w,uv[i])
    layer.uv.foreach_set('vector',np.repeat(coords,3,axis=0).astype('f').ravel())
    o.data.normals_split_custom_set_from_vertices(np.repeat(normal,3,axis=0).tolist())
    return o

def head(work,cat,rig,tri,uv,length,comb,draft):
    studio(draft)
    groom=groom_preview(cat,tri,uv,length,comb,draft,True)
    size=512 if draft else 840
    files=[]
    for name,a,e,center,span in [
        ('front',0,1,(0,-219,266),138),('quarter',35,5,(0,-218,266),142),
        ('profile',90,1,(0,-211,265),145),('top',0,89,(0,-209,264),143),
        ('blink',0,0,(0,-236,255),111),('soft',0,0,(0,-236,255),111),
        ('jaw',-15,0,(0,-240,241),110),('muzzle',-8,-1,(0,-252,236),73)]:
        groom.hide_render=name in ('blink','soft','jaw')
        cat.data.shape_keys.key_blocks['blink'].value=float(name=='blink')
        cat.data.shape_keys.key_blocks['soft'].value=float(name=='soft')
        b=rig.pose.bones['jaw']
        basis=b.bone.matrix_local.to_3x3()
        b.rotation_quaternion=(basis.inverted()@Matrix.Rotation(math.radians(25 if name=='jaw' else 0),3,'X')@basis).to_quaternion()
        if groom.hide_render:
            fibres=posed_groom(cat,tri,uv,length,comb,draft)
        file=work/(name+'.png')
        view(a,e,center,span,file,size,size)
        if groom.hide_render:
            remove_groom(fibres)
        files.append(file)
    sheet(files[:4],2,work/'head.png')
    sheet(files[4:],2,work/'expressions.png')
