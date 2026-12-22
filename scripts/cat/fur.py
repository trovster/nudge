"""Groom and paint in rest space, rasterise onto a single non-mirrored atlas."""
from clay import np, bpy, ramp as R, points, select, tint, chain_position, math

def unit(v):
    return v/np.maximum(1e-8,np.linalg.norm(v,axis=-1,keepdims=True))

def normals(o):
    n=np.empty_like(points(o))
    o.data.vertices.foreach_get('normal',n.ravel())
    return n

def groom(o,part,detail,tail,lip):
    p=points(o)
    x,y,z=p.T
    a=abs(x)
    face=R(y,-166,-216)
    # Follow the convex temples into the cheek. Keep length gradients
    # broad even where the cheek crosses from the face onto the neck.
    ruff=R(a,16,44)*R(z,289,245)*R(y,-166,-217)
    crown=R(y,-146,-221)*R(z,218,270)
    chest=R(y,-125,-167)*R(z,235,190)
    down=R(z,155,90)*R(abs(y),45,84)
    leg=R(z,153,92)*R(abs(y),47,80)
    fluffy=np.maximum.reduce([R(z,167,115)*(1-leg),chest,
                              R(y,135,176)*R(z,194,134)*R(z,80,121)])
    length=12-8*face
    length=mix(length,5.1,crown)
    length=mix(length,14,ruff)
    length=mix(length,7,leg)
    length=mix(length,22,fluffy)
    length=mix(length,2.55,np.maximum(R(z,45,21),R(y,-231,-259)))
    length*=1-R(y,-231,-248)*R(abs(z-lip(x,y)),4,1.1)*R(a,14,5)
    # The mouth interior is exposed by rotating the jaw. End the coat
    # at both banks and the corners, just behind the whisker pads.
    length*=1-R(y,-226,-232)*R(y,-262,-257)*R(a,20,14)*R(abs(z-lip(x,y)),5.5,2.6)
    length*=1-R(y,-259,-265)*R(a,10,6)*R(abs(z-240),8,3)
    length[part==1]=22
    length[part==3]=R(detail[part==3,0],.036,.29)*3.55
    # A vector field projected onto each tangent plane. Its magnitude encodes lay.
    d=np.column_stack((np.sign(x)*(.14+face*.6),1-.83*down,
                       -.27-.94*down-.7*chest-.34*ruff+face*(R(z,238,267)*1.44-.5)))
    # Aim up over the brow, back over the dome and down behind the jaw.
    # A smooth midline avoids a sudden change in direction at the parting.
    flow=np.column_stack((.82*np.tanh(x/16),1+.38*R(z,257,292),
                          1.42*R(z,234,275)*R(y,-172,-238)-.42-.4*ruff))
    d=mix(d,flow,(R(y,-148,-204)*R(z,182,232))[:,None])
    lids=part==3
    d[lids,0]=np.sign(x[lids])*1.35
    d[lids,2]=.19+.43*np.tanh((z[lids]-257)/5)
    t=part==1
    along=chain_position(p[t],tail)
    d[t]=np.column_stack([np.interp(along,np.arange(9),v) for v in np.gradient(tail,axis=0).T])
    ears=part==2
    h,u,v=detail[ears].T
    across=R(-v,.12,.74)*R(h,1,.76)
    sweep=.83*across-.48*u+.12
    d[ears]=np.column_stack((np.sign(x[ears])*sweep,.64*sweep+.21,1-.72*across))
    length[ears]=4-.42*np.maximum(R(h,.64,.96),across)
    n=normals(o)
    strength=.76-.26*fluffy
    strength=mix(strength,.64,ruff)
    strength[ears]=.94
    strength[lids]=.87
    strength[t]=.5
    comb=unit(d-n*(d*n).sum(axis=1)[:,None])*strength[:,None]
    for name,kind,key,v in [('_LENGTH','FLOAT','value',length/30),
                            ('_COMB','FLOAT_VECTOR','vector',comb[:,[0,2,1]]*[1,1,-1])]:
        attr=o.data.attributes.new(name,kind,'POINT')
        attr.data.foreach_set(key,np.ascontiguousarray(v,dtype='f').ravel())
    return length,comb

def mix(a,b,f):
    return a+(b-a)*f

def paint(p,part,detail,along,lip):
    # Palette in sRGB byte units. Warped, broken tapers avoid uniform zebra bands.
    x,y,z=p.T
    a=abs(x)
    S,C=np.sin,np.cos
    def line(v,w,blur=2):
        return R(abs(v),w+blur,w-blur)
    def ring(v):
        return abs((v+.5)%1-.5)
    grey=(118,105,93)
    black=(34,30,30)
    white=(242,237,229)
    buff=(222,199,166)
    warm=.46+.23*S(.045*y+.08*x+.017*z)+.22*C(.067*z-.049*x)
    base=tint((101,98,97),(143,125,108),warm)
    belly=R(z,162,116)*R(a,58,28)*R(y,-140,-75)*R(y,164,111)
    base=tint(base,buff,belly)
    # A dorsal pencil line, paired saddle marks, then undulating ribs and spots.
    h=(242-z)/99
    
    yy=y+4*S(.056*z+.037*x)+1.3*S(.19*z+.11*y)+4*S(x*.056)
    v=yy/22+(.55*S(y*.038)+.28)*h+.18*S(y*.104+x*.05)+.123*S(.073*y+.051*z)
    width=.17+.085*S(.086*y+.15*x+.04*z)-.135*R(h,.31,.96)
    bar=R(ring(v),width+.17,width-.085)*R(z,121+12*C(y*.23),176)
    spine=R(z,180,224)*np.maximum(line(a,8+2*S(y*.09)),.75*line(a-20-3*S(y*.074),3.4))
    ink=np.maximum(bar*(.79+.18*C(.076*y+.023*z)),spine)
    # Shoulder necklaces, bracelets, and broader dark tiger bars on the thighs.
    leg=R(abs(y),44,82)*R(z,195,128)
    zz=z+4*S(x*.133+y*.048)+4*S(y*.09+z*.06)
    zz+=np.where(y>0,-.48*(y-119),.22*(y+109))
    rings=R(ring(zz/23+.07*S(y*.21)),.32,.065)
    ink=mix(ink,rings*(.74+.2*S(.041*y+.08*z)),leg)
    neck=R(y,-111,-156)*R(y,-202,-175)
    collar=R(ring((y-.72*z+4*S(x*.17))/23),.35,.112)
    ink=mix(ink,collar*.74,neck)
    base=tint(base,black,ink*.94)
    bib=R(y,-140,-161)*R(a,44,27)*R(z,232,201)
    bib=np.maximum(bib,R(y,-82,-143)*R(a,36,19)*R(z,197,149))
    sock=R(z,np.where(y<0,67,39)+.12*x+3*S(y*.22),np.where(y<0,60,32)+.12*x+3*S(y*.22))
    base=tint(base,white,np.maximum(sock,bib))
    # M, temple sweeps, warm nose bridge, pale spectacles and tear lines.
    face=R(y,-174,-205)
    f=tint(grey,(154,133,111),.48+.24*S(.14*a+.081*z))
    f=tint(f,(207,187,153),R(a,27,48)*R(z,267,245))
    f=tint(f,(122,98,78),R(a,13,5)*R(y,-226,-251))
    arch=z-257-.14*(a-20)
    radius=np.hypot((a-21)/12,arch/10)
    f=tint(f,(219,202,180),R(radius,1.94,1.16)*(.45+.55*R(radius,.72,1.18))*R(y,-215,-237)*R(a,3,14))
    m=a-6-.23*(z-270)-1.5*S(z*.35)
    brow=np.maximum(line(m,2.25,1.6),line(a-21-.37*(z-279),2.8))
    brow=np.maximum(brow,line(z-274-1.05*a,2.6)*R(a,11,4))
    brow*=R(z,264,276)
    sweep=z-257-.26*(a-30)-.25*(y+231)
    cheek=np.maximum(line(sweep,2.3,1.6),line(sweep+13+3*S(a*.17),3.1,2.9))
    cheek*=R(a,24,36)*R(z,224,242)*.75
    tear=line(a-10+.27*(257-z),1.7,1.25)*R(z,261,254)*R(z,241,249)*R(y,-232,-250)
    f=tint(f,black,np.maximum.reduce([brow,cheek,tear]))
    f=tint(f,(184,151,118),R(z,249,239)*R(y,-226,-249))
    blaze=R(z,237+2*S(a*.21)+.12*a,228+.07*a)
    blaze=np.maximum(blaze,R(z,243,235)*R(a,32,16)*R(y,-245,-259))
    f=tint(f,white,blaze)
    for i in range(3):
        dots=line(z-231-i*3.1-.14*a,.63,.56)*R(ring((a+i*1.7)/4),.34,.04)*R(a,4,8)*R(a,23,19)
        f=tint(f,(80,59,45),dots*R(y,-248,-257)*.87)
    seam=line(z-lip(x,y),.58,.58)*R(-231-y-.054*x*x,0,6)*R(a,13,7)
    inner=R(y,-259,-254)*R(y,-226,-232)*R(a,18,14)*R(-231-y-.054*x*x,-1,3)*R(abs(z-lip(x,y)),4,1.65)
    philtrum=line(x,.51,.48)*R(y,-257,-263)*R(z,224,229)*R(z,240,235)
    f=tint(f,(74,52,46),np.maximum.reduce([seam,inner,philtrum])*R(z,222,225))
    base=tint(base,f,face)
    # Tail, inner pinnae, lash line. Detail coordinates follow the lid during morphs.
    idx=part==1
    r=along[idx]
    stripe=R(ring(r*1.16+.08*S(x[idx]*.21)),.335,.10)
    base[idx]=tint((112,103,97),(32,28,29),np.maximum(stripe,R(r,7.19,7.4)))
    idx=part==2
    t,u,v=detail[idx].T
    bowl=R(-v,.42,.81)*R(t,.28,.5)*R(t,1,.85)
    ear=tint((113,98,86),(51,45,42),R(t,.26,.81))
    lining=tint((79,43,56),(202,145,160),R(t,.44,.78))
    ear=tint(ear,lining,bowl)
    ear=tint(ear,white,bowl*(.075+.57*R(-u,.17,.77)))
    base[idx]=ear
    idx=part==3
    depth=detail[idx,0]
    # The lid skin rolls over the globe. Continue the markings from the
    # socket to the fold, leaving just a narrow pigmented wet edge.
    lid=tint((123,97,75),base[idx],R(depth,.055,.45))
    base[idx]=tint((27,19,17),lid,R(depth,.025,.126))
    return base


def atlas(o):
    select(o)
    o.data.uv_layers.new(name='Atlas')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(40),island_margin=.0016,
                            margin_method='FRACTION',scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin_method='FRACTION',margin=.0024,shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    d=o.data
    d.calc_loop_triangles()
    tri=np.empty((len(d.loop_triangles),3),np.int32)
    d.loop_triangles.foreach_get('loops',tri.ravel())
    ids=np.empty(len(d.loops),np.int32)
    d.loops.foreach_get('vertex_index',ids)
    uv=np.empty((len(ids),2),'f')
    d.uv_layers.active.uv.foreach_get('vector',uv.ravel())
    return ids[tri],uv[tri]

def fragments(tex,size):
    # Vectorised triangle rasteriser, bucketed by bounding rectangle area.
    low=np.maximum(0,np.ceil(tex.min(1)).astype(int))
    high=np.minimum(size-1,np.floor(tex.max(1)).astype(int))
    wh=high-low+1
    order=np.argsort(wh.prod(1))
    for start in range(0,len(tex),512):
        i=order[start:start+512]
        width=np.maximum(wh[i,0,None],1)
        a=np.arange(wh[i].prod(1).max(initial=0))[None,:]
        x,y=low[i,0,None]+a%width,low[i,1,None]+a//width
        p,q,r=tex[i].transpose(1,2,0)
        u,v=q-p
        s,t=r-p
        det=(u*t-v*s)[:,None]
        dx,dy=x-p[0,:,None],y-p[1,:,None]
        with np.errstate(invalid='ignore',divide='ignore'):
            f=(dx*t[:,None]-dy*s[:,None])/det
            g=(dy*u[:,None]-dx*v[:,None])/det
        valid=(f>=0)&(g>=0)&(f+g<=1)&(y<=high[i,1,None])&(x<=high[i,0,None])
        ids=i[np.nonzero(valid)[0]]
        yield (y[valid],x[valid]),ids,np.column_stack([1-f[valid]-g[valid],f[valid],g[valid]]).astype('f')

def bake(o,part,detail,tail,lip,length,comb,work,size):
    tri,uv=atlas(o)
    p=points(o)
    along=np.zeros(len(p))
    along[part==1]=chain_position(p[part==1],tail)
    values=np.column_stack((p,detail,along,length,comb)).astype('f')
    dp=p[tri[:,1:]]-p[tri[:,:1]]
    tex=uv*size-.5
    du=tex[:,1:]-tex[:,:1]
    area=np.linalg.norm(np.cross(dp[:,0],dp[:,1]),axis=1)
    density=np.sqrt(np.abs(np.linalg.det(du))/np.maximum(area,1e-7))
    print('Atlas px/mm',np.percentile(density,[1,10,50,90,99]),flush=True)
    # Map world tangents into the local UV frame, preserving handedness at seams.
    tangent=unit(dp[:,0]*du[:,1,1:]-dp[:,1]*du[:,0,1:])
    handed=np.sign(np.linalg.det(du))[:,None]
    normal=unit(np.cross(dp[:,0],dp[:,1]))
    bitangent=np.cross(normal,tangent)
    tangent*=handed
    rng=np.random.default_rng(110)
    noise=rng.standard_normal((size,size),dtype='f')
    img=np.zeros((size,size,7),'f')
    mask=np.zeros((size,size),bool)
    for xy,i,b in fragments(tex,size):
        v=np.einsum('ij,ijk->ik',b,values[tri[i]])
        d=v[:,8:]
        flow=unit(np.stack(((d*tangent[i]).sum(1),(d*bitangent[i]).sum(1)),1))
        y,x=xy
        # Filter white noise along the comb to resolve individual shafts and
        # stagger lighter and darker guard hairs against the stripe edges.
        dx,dy=flow.T
        arc=np.clip(v[:,7]*size/3560,1.35,8)
        def taps(offset):
            total=0
            for j in range(7):
                k=(j-3)*arc/4
                xx=np.rint(x+dx*k-dy*offset).astype(int)%size
                yy=np.rint(y+dy*k+dx*offset).astype(int)%size
                total+=noise[yy,xx]
            return total*.377
        grain=taps(0)
        slope=(taps(1)-taps(-1))*.034
        raw=v[:,:3]+d*(grain*arc*.42)[:,None]
        rgb=paint(raw,part[tri[i,0]],v[:,3:6],v[:,6],lip)
        contrast=R(v[:,7],0,3)*(.44+.56*R(rgb[:,0],236,158))
        rgb*=1+(grain*.106*contrast+.014*noise[xy])[:,None]
        rgb+=np.maximum(0,grain-1.25)[:,None]*25
        img[xy]=np.column_stack([np.clip(rgb/255,0,1),.5+dy*slope,.5-dx*slope,
                                  1-slope*slope,.765-.04*grain])
        mask[xy]=True
    print('Atlas occupancy',mask.mean(),flush=True)
    if mask.mean()<.4:
        raise ValueError('Blender packs the coat badly with many threads, and can lay pieces over each other: use -t 2')
    # Extrude texels across the gutters for bilinear and mip filtering.
    for _ in range(6):
        prev=mask.copy()
        for axis in (0,1):
            for direction in (-1,1):
                y,x=np.nonzero(np.roll(prev,direction,axis)&~mask)
                img[y,x]=img[(y-(axis==0)*direction)%size,(x-(axis==1)*direction)%size]
                mask[y,x]=True
    img[~mask]=[.49,.41,.33,.5,.5,1,.75]
    nt=o.data.materials[0].node_tree
    bs=nt.nodes.get('Principled BSDF')
    for channel,arr in [('Base Color',img[:,:,:3]),('Normal',img[:,:,3:6]),('Roughness',np.repeat(img[:,:,6:],3,2))]:
        im=bpy.data.images.new(channel,size,size)
        if channel!='Base Color':
            im.colorspace_settings.name='Non-Color'
        rgba=np.ones((size,size,4),'f')
        rgba[:,:,:3]=arr
        im.pixels.foreach_set(rgba.ravel())
        im.filepath_raw=str(work/(channel+'.png'))
        im.file_format='PNG'
        im.save()
        node=nt.nodes.new('ShaderNodeTexImage')
        node.image=im
        output=node.outputs[0]
        if channel=='Normal':
            normal=nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(output,normal.inputs['Color'])
            output=normal.outputs[0]
        nt.links.new(output,bs.inputs[channel])
    return tri,uv
