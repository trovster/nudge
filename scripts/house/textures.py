"""Bake periodic material channels to WebP using Blender numpy and ImageMagick."""
from kit import *
import subprocess

def save(name,a):
    a=np.uint8(np.clip(a,0,255))
    h,w=a.shape[:2]
    subprocess.run(['magick','ppm:-','-quality','78',str(WORK/(name+'.webp'))],
        input=f'P6\n{w} {h}\n255\n'.encode()+a.tobytes(),check=True)

def generate(names,refresh=False):
    if not all((WORK/(n+'.webp')).exists() for n in ('atlas','outside')):subprocess.run(['python3','scripts/house/paint.py'],check=True)
    for name in names:
        if not refresh and all((WORK/(name+suffix+'.webp')).exists() for suffix in ('','_n','_mr')):continue
        print('Weaving',name,flush=True)
        scale=2048 if name=='atlas' else 1024
        rng=np.random.default_rng(256+sum(map(ord,name)))
        y,x=np.mgrid[0:scale,0:scale].astype('f')/scale
        def noise(w,h=None):
            h=h or w
            a=rng.standard_normal((h,w),dtype=np.float32)
            u,v=x*w,y*h; i,j=u.astype('i'),v.astype('i')
            u-=i; v-=j
            u=u*u*(3-2*u);v=v*v*(3-2*v)
            return (1-v)*((1-u)*a[j,i]+u*a[j,(i+1)%w])+v*((1-u)*a[(j+1)%h,i]+u*a[(j+1)%h,(i+1)%w])
        c,repeat,rough,metal=MATERIALS[name]
        def rgb(code):return np.array(list(bytes.fromhex(code)),dtype='f')
        base=rgb(c)
        fine=rng.standard_normal(x.shape,dtype=np.float32)
        stain=noise(4)+.5*noise(19)+.25*noise(70)
        val=1.6*stain+fine*1.8
        bump=val*.009
        if name in ('oak','walnut','oak_floor') or name.startswith('painted'):
            warp=y+.009*noise(4,11)+.002*noise(9,32)
            rings=np.sin(2*pi*warp*42+noise(5,45)*.9)
            grain=5*noise(8,310)+4*noise(32,512)+5*rings-12*np.maximum(rings,0)**8+4*noise(5,27)
            val+=grain*(.24 if name.startswith('painted') else 1)
            bump+=grain*.003
            if name=='oak_floor':
                row=y*12; u=(x+(row//1)*.375)%1
                edge=np.minimum(np.abs(u-.5),np.abs((row+.5)%1-.5)/12)
                gap=np.maximum(1-edge*560,0)
                val+=noise(1,12)*7-63*gap
                bump-=gap*.46
        elif name in ('tile_floor','tile_metro','brick'):
            nx,ny={'tile_floor':(4,4),'tile_metro':(4,8),'brick':(8,24)}[name]
            v=y*ny; u=x*nx+((v//1)*.5 if nx!=ny else 0)
            edge=np.minimum(abs((u+.5)%1-.5)/nx,abs((v+.5)%1-.5)/ny)
            grout=np.clip(2.4-1050*edge,0,1); bevel=np.clip(1-edge*155,0,1)
            val+=stain*3+np.sin((u//1)*34+(v//1)*17)*7
            if name=='brick':val+=fine*6+stain*9
            base=base+(rgb('928577' if name=='tile_floor' else 'c6b9a7')-base)*grout[:,:,None]
            bump-=bevel*.78
        elif name in ('marble','slate'):
            val+=stain*4-33*np.exp(-abs(noise(6)+.12*noise(26)+.04*noise(92))*23)
            bump=val*.003
        elif name=='leather':
            pores=abs(noise(145)+.4*noise(255))
            val+=5*stain-21*np.exp(-pores*6)
            bump+=val*.008
        elif name=='sheepskin':
            curls=np.cos(7*noise(28)+noise(112)+.5*noise(192))
            val+=11*curls+6*fine+9*noise(31)-9
            bump+=val*.011
        elif name=='velvet':
            nap=noise(90,290)*5+fine*5+10*noise(10)
            val+=nap
            bump+=nap*.006
        elif rough>.8 and not name.startswith('wall'):
            a,b=2*pi*x,2*pi*y
            weave=np.cos(138*a)*np.sin(138*b)+.5*np.sin(276*a)+.45*np.cos(276*b)
            if name in ('wicker','sisal'):
                weave=np.sin(26*a)*np.cos(30*b)+.5*np.sin(104*a)+.4*np.cos(120*b)
                val+=weave*25
            if name=='sisal':
                weave=np.sin(48*b+.26*np.sin(122*a))+np.sin(96*b)*.3
                val+=weave*12
            if name.startswith('rug'):
                u=abs((x*1+noise(82)*.006)%1-.5);v=abs((y*1+noise(82)*.006)%1-.5)
                d=u+v
                motif=(abs(d-.48)<.023)|((d<.33)&(abs(u-v)<.039))|(abs(d-.25)+abs(u-v)*.4<.037)
                if name=='rug_blue':
                    # Four open petals and small lozenges like the blue wool reference.
                    u=abs((2*x+noise(80)*.008)%1-.5)
                    v=abs((2*y+noise(80)*.008)%1-.5)
                    d=u+v
                    petal=np.sqrt((u-.119)**2+(v-.119)**2)
                    motif=(abs(d-.47)<.022)|(abs(petal-.103)<.021)|(abs(u-v)<.022)*(d<.38)
                    motif|=(abs(abs(d-.66)-.07)<.02)&(abs(u-v)<.09)
                base=np.where(motif[:,:,None],rgb('f8e5bd'),base)
                base=np.where((d<.093)[:,:,None],rgb('e9af52'),base)
                bump+=motif*.09
            val+=weave*7+noise(80)*5+fine*6+noise(4,255)*3
            bump+=val*.008
        if name not in ('atlas','outside'):save(name,base+val[:,:,None])
        a,b=np.gradient(bump)
        save(name+'_n',np.stack([128-b*125,128+a*125,255-63*(a*a+b*b)],2))
        save(name+'_mr',np.stack([0*x,rough*255+val*.7,metal*255+0*x],2))



if __name__=='__main__':generate(MATERIALS)
