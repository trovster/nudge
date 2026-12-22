"""Pillow companion to textures.py. Atlas rows from top, four columns.
0..14 landscape prints, 15 fridge sketch, 16..31 enamel/leaf/paper swatches.
"""
from PIL import Image, ImageDraw, ImageFilter
import random, math
from pathlib import Path
work=Path('concepts/house')
swatches='b7412d e39929 235975 659ba3 325639 709244 98ac53 203e2d cf7344 fff1d1 663b29 271f23 516585 943b43 e9b189 729d88'.split()
def landscape(i,w,h,garden=False):
    rng=random.Random(40+i)
    r=rng.uniform
    colors=rng.choice(['f4c690 f9dfb1 8aa09b 446c70 22454b bd542e','e1ada1 ffdeaf 877687 674652 3b3545 ca713f','95bbc5 ffe5b9 839785 446259 193d40 e39842']).split()
    if garden: colors='99c8ed fff2cb b4b880 799247 375937 e6a133'.split()
    sky,haze,far,mid,dark,rust=['#'+a for a in colors]
    im=Image.new('RGB',(w,h),sky); g=ImageDraw.Draw(im)
    for y in range(h):
        t=min(1,y/h*1.85)
        g.line((0,y,w,y),tuple(int(int(sky[a:a+2],16)*(1-t)+int(haze[a:a+2],16)*t) for a in (1,3,5)))
    def dot(x,y,a,b,c): g.ellipse((x-a,y-b,x+a,y+b),c)
    if not garden: dot(r(.22,.78)*w,h*.32,h*.135,h*.135,'#fff5ce')
    for j,c in enumerate([far,mid,dark]):
        y0=h*(.47+j*.16)
        line=[(x,y0+h*(.084*math.sin(x/w*8+i*5+j*2)+.033*math.sin(x/w*23+j)+r(-.008,.008))) for x in range(0,w+3,3)]
        g.polygon(line+[(w,h),(0,h)],c)
        if garden:
            for x,y in rng.sample(line,50):
                top=y-h*r(.05,.25)
                g.line((x,y,x,top),dark,8)
                for _ in range(85):
                    a,b=r(-.055,.055),r(-.09,.09)
                    if a*a*2.5+b*b>.008:continue
                    dot(x+a*h,top+b*h,r(5,21),r(5,21),rng.choice([c,c,mid,far,rust if j==1 else mid,'#d4c953']))
    if not garden:
        for _ in range(8):
            x=r(0,w); y=r(.69,.93)*h; a=r(.06,.24)*h
            g.polygon([(x-a*.22,y),(x,y-a),(x+a*.22,y)],dark)
        for _ in range(48):
            x=r(0,w); y=r(.79,1)*h
            g.line((x,y,x+3,y-12),mid,1);dot(x+3,y-12,2,2,rng.choice([rust,haze]))
        for _ in range(6):
            x=r(.2,.8)*w;y=r(.1,.31)*h
            g.line([(x-6,y-2),(x,y+1),(x+5,y-3)],dark,1)
    return im

def botanical(i):
    # Gouache still life. Draw square, then squeeze into the atlas.
    rng=random.Random(i*135)
    im=Image.new('RGB',(512,512),'#e7cea2')
    g=ImageDraw.Draw(im)
    g.rectangle((0,362,512,512),'#af6950')
    g.ellipse((101,414,435,448),'#80402f')
    for j in range(8):
        x=75+j*50
        y=rng.randrange(56,235)
        g.line([(254,326),((x+252)/2,y*.6+132),(x,y)],'#345040',5)
        for side in (-1,1):
            l=x+(252-x)*.41
            t=y+(320-y)*.47
            g.polygon([(l,t),(l+side*28,t-38),(l+side*68,t-45),(l+side*51,t-12)],rng.choice(['#43675b','#5e7658','#314c3d']))
        c=rng.choice(['#a52b25','#f4a72d','#d54c2f','#fff0c6'])
        for a in range(6):
            u,v=x+math.cos(a*1.047)*20,y+math.sin(a*1.047)*20
            g.ellipse((u-17,v-17,u+17,v+17),c)
        g.ellipse((x-10,y-10,x+10,y+10),'#62392b')
    g.ellipse((150,282,363,440),'#2c5966')
    g.rectangle((206,264,306,324),'#2c5966')
    for y in (267,275,351,386):
        w=46 if y<300 else 99
        g.line((256-w,y,256+w,y),'#e3d5aa',5)
    for x in range(174,355,28):
        g.polygon([(x,355),(x+10,367),(x,380),(x-10,367)],'#e3d5aa')
    return im.resize((512,256))

def draw():
    im=Image.new('RGB',(2048,2048))
    for i in range(15): im.paste(botanical(i) if i in (1,4,7,9) else landscape(i,512,256),(i%4*512,i//4*256))
    page=Image.new('RGB',(512,256),'#fff8df'); g=ImageDraw.Draw(page)
    rng=random.Random(92)
    def crayon(points,c):
        for _ in range(4):g.line([(x+rng.randint(-4,4),y+rng.randint(-2,2)) for x,y in points],'#'+c,2)
    crayon([(10,222),(133,207),(480,216)],'709940')
    crayon([(79,209),(84,109),(263,111),(269,211),(201,211),(199,156),(152,157),(152,211)],'468eb3')
    crayon([(48,109),(168,39),(292,114),(48,109)],'bc4328')
    for x in (114,229):crayon([(x-14,134),(x+14,136),(x+14,156),(x-14,156),(x-14,134)],'efab22')
    g.ellipse((355,24,440,66),'#faca3c')
    for i in range(12):
        a=i*math.pi/6
        crayon([(400+k*math.cos(a),45+.47*k*math.sin(a)) for k in (55,77)],'f7aa29')
    crayon([(341,159),(339,114),(369,129),(417,130),(445,114),(440,158),(392,174),(341,159)],'674332')
    for x in (364,408):g.ellipse((x,140,x+9,146),'#223932')
    for x in (355,417):crayon([(x,166),(x,204),(x+17,205)],'674332')
    im.paste(page,(1536,768))
    for i,c in enumerate(swatches): im.paste('#'+c,(i%4*512,1024+i//4*256,i%4*512+512,1280+i//4*256))
    im.save(work/'atlas.webp',quality=90)
    landscape(5,1024,1024,True).filter(ImageFilter.GaussianBlur(6)).save(work/'outside.webp',quality=91)
if __name__=='__main__': draw()
