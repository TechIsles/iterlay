"""项目多画板 MVP 视觉稿。只生成评审图片，不修改应用实现。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import json, math, hashlib

HERE = Path(__file__).resolve().parent
APP = HERE/'source-assets' if (HERE/'source-assets').exists() else HERE.parents[2]
S = 2
SIZE = (1440, 810)
OUT = (2048, 1152)
BLUE = '#2456DD'
INK = '#182235'
MUTED = '#647185'
LINE = '#E5E9EF'
BG = '#F6F8FB'
WHITE = '#FFFFFF'
RED = '#B9363D'
FONT = '/System/Library/Fonts/Hiragino Sans GB.ttc'
BOLD = '/System/Library/Fonts/STHeiti Medium.ttc'
LATIN = '/System/Library/Fonts/Avenir Next.ttc'
FONTS = {}
TEXT_BOXES = []

def font(size=14, bold=False, latin=False):
    key = (size, bold, latin)
    if key not in FONTS:
        FONTS[key] = ImageFont.truetype(LATIN if latin else BOLD if bold else FONT, round(size*S))
    return FONTS[key]

def boxrect(b):
    return tuple(round(v*S) for v in b)

class Screen:
    def __init__(self, bg=BG):
        self.im = Image.new('RGB', (SIZE[0]*S, SIZE[1]*S), bg)
        self.d = ImageDraw.Draw(self.im)
        self.texts = []

    def rect(self, b, fill=WHITE, radius=0, outline=None, width=1):
        self.d.rounded_rectangle(boxrect(b), radius=round(radius*S), fill=fill, outline=outline, width=round(width*S))

    def line(self, pts, fill=LINE, width=1):
        self.d.line([(round(x*S),round(y*S)) for x,y in pts], fill=fill, width=max(1,round(width*S)), joint='curve')

    def text(self, x, y, value, size=14, color=INK, bold=False, latin=False, align='left', maxw=None):
        f=font(size,bold,latin)
        value=str(value)
        if maxw:
            while f.getlength(value)/S > maxw and len(value)>1:
                value=value[:-2]+'…'
        w=f.getlength(value)/S
        if align=='center': x-=w/2
        if align=='right': x-=w
        # lt 锚点避免不同字体的基线差异影响垂直布局。
        self.d.text((round(x*S),round(y*S)),value,font=f,fill=color,anchor='lt')
        actual=self.d.textbbox((round(x*S),round(y*S)),value,font=f,anchor='lt')
        self.texts.append({'text':value,'bounds':[round(v/S,2) for v in actual]})
        return w

    def icon(self, kind, x, y, size=18, color=MUTED, width=1.5):
        u=size/24
        def ln(points): self.line([(x+a*u,y+b*u) for a,b in points],color,width)
        def rr(b,r=0): self.rect((x+b[0]*u,y+b[1]*u,x+b[2]*u,y+b[3]*u),None,r*u,color,width)
        if kind=='plus': ln([(12,5),(12,19)]);ln([(5,12),(19,12)])
        elif kind=='close':ln([(7,7),(17,17)]);ln([(17,7),(7,17)])
        elif kind=='chevron':ln([(8,10),(12,14),(16,10)])
        elif kind=='right':ln([(9,6),(15,12),(9,18)])
        elif kind=='back':ln([(14,6),(8,12),(14,18)]);ln([(8,12),(20,12)])
        elif kind=='search':
            self.d.ellipse(boxrect((x+4*u,y+4*u,x+15*u,y+15*u)),outline=color,width=round(width*S))
            ln([(14,14),(20,20)])
        elif kind=='check':ln([(5,12),(10,17),(19,7)])
        elif kind=='grid':
            for a,b in [(4,4),(14,4),(4,14),(14,14)]:rr((a,b,a+6,b+6),1)
        elif kind=='folder':ln([(3,7),(3,19),(21,19),(21,6),(11,6),(9,3),(3,3),(3,7)])
        elif kind=='chat':rr((3,4,21,18),4);ln([(6,18),(6,22),(11,18)]);ln([(7,9),(17,9)]);ln([(7,13),(14,13)])
        elif kind=='more':
            for a in [5,12,19]:self.d.ellipse(boxrect((x+(a-1)*u,y+11*u,x+(a+1)*u,y+13*u)),fill=color)
        elif kind=='settings':
            self.d.ellipse(boxrect((x+4*u,y+4*u,x+20*u,y+20*u)),outline=color,width=round(width*S))
            self.d.ellipse(boxrect((x+9*u,y+9*u,x+15*u,y+15*u)),outline=color,width=round(width*S))
            for a in range(0,360,45):
                th=math.radians(a);ln([(12+8*math.cos(th),12+8*math.sin(th)),(12+11*math.cos(th),12+11*math.sin(th))])
        elif kind=='trash':ln([(5,7),(19,7)]);ln([(8,7),(8,4),(16,4),(16,7)]);ln([(7,7),(8,21),(16,21),(17,7)]);ln([(10,11),(10,17)]);ln([(14,11),(14,17)])
        elif kind=='image':rr((3,3,21,21),3);ln([(4,17),(10,11),(14,15),(18,11),(21,14)]);self.d.ellipse(boxrect((x+7*u,y+7*u,x+10*u,y+10*u)),fill=color)
        elif kind=='text':ln([(4,5),(20,5)]);ln([(12,5),(12,20)]);ln([(8,20),(16,20)])
        elif kind=='cursor':ln([(5,3),(19,12),(12,14),(9,21),(5,3)])
        elif kind=='hand':ln([(8,12),(8,5),(11,5),(11,12),(11,3),(14,3),(14,12),(14,5),(17,5),(17,14),(19,11),(22,13),(18,21),(10,21),(3,14),(5,11),(8,14)])
        elif kind=='connect':ln([(6,18),(18,6)]);rr((2,14,10,22),4);rr((14,2,22,10),4)
        elif kind=='undo':ln([(9,6),(4,11),(9,15)]);ln([(4,11),(15,11),(20,15),(19,19),(15,21)])
        elif kind=='redo':ln([(15,6),(20,11),(15,15)]);ln([(20,11),(9,11),(4,15),(5,19),(9,21)])
        elif kind=='history':
            self.d.ellipse(boxrect((x+3*u,y+3*u,x+21*u,y+21*u)),outline=color,width=round(width*S));ln([(12,7),(12,12),(16,14)])
        elif kind=='download':ln([(12,3),(12,16)]);ln([(7,11),(12,16),(17,11)]);ln([(4,17),(4,21),(20,21),(20,17)])
        elif kind=='expand':
            for pts in [[(9,3),(3,3),(3,9)],[(15,3),(21,3),(21,9)],[(3,15),(3,21),(9,21)],[(21,15),(21,21),(15,21)]]:ln(pts)
        elif kind=='sliders':
            for xx,yy in [(5,8),(12,16),(19,10)]:ln([(xx,3),(xx,21)]);self.rect((x+(xx-2)*u,y+(yy-2)*u,x+(xx+2)*u,y+(yy+2)*u),WHITE,1,color,width)
        elif kind=='arrow':ln([(4,12),(20,12)]);ln([(14,6),(20,12),(14,18)])
        elif kind=='layers':ln([(3,8),(12,3),(21,8),(12,13),(3,8)]);ln([(3,13),(12,18),(21,13)]);ln([(3,18),(12,23),(21,18)])
        elif kind=='warning':ln([(12,3),(22,21),(2,21),(12,3)]);ln([(12,9),(12,14)]);self.d.ellipse(boxrect((x+11*u,y+17*u,x+13*u,y+19*u)),fill=color)
        elif kind=='pencil':ln([(4,17),(4,21),(8,21),(20,9),(16,5),(4,17)]);ln([(14,7),(18,11)])
        elif kind=='spinner':
            self.d.arc(boxrect((x+3*u,y+3*u,x+21*u,y+21*u)),30,290,fill=color,width=round(2*S))
        elif kind=='play':ln([(8,5),(20,12),(8,19),(8,5)])
        else:rr((4,4,20,20),3)

    def button(self,x,y,w,label,kind='normal',ic=None,h=34):
        fill=BLUE if kind=='primary' else RED if kind=='danger' else '#F0F3F7' if kind=='soft' else WHITE
        color=WHITE if kind in ['primary','danger'] else INK
        self.rect((x,y,x+w,y+h),fill,7,None if kind in ['primary','danger','soft'] else LINE)
        tw=font(13).getlength(label)/S
        left=x+(w-tw-(22 if ic else 0))/2
        if ic:self.icon(ic,left,y+(h-16)/2,16,color);left+=22
        self.text(left,y+(h-13)/2-1,label,13,color)

    def photo(self,path,b,radius=8,contain=False):
        im=Image.open(path).convert('RGB')
        ww,hh=round((b[2]-b[0])*S),round((b[3]-b[1])*S)
        if contain:
            color=im.getpixel((5,5))
            factor=min(ww/im.width,hh/im.height)
            im=im.resize((round(im.width*factor),round(im.height*factor)),Image.Resampling.LANCZOS)
            full=Image.new('RGB',(ww,hh),color)
            full.paste(im,((ww-im.width)//2,(hh-im.height)//2));im=full
        else:
            factor=max(ww/im.width,hh/im.height)
            im=im.resize((math.ceil(im.width*factor),math.ceil(im.height*factor)),Image.Resampling.LANCZOS)
            a=(im.width-ww)//2;bb=(im.height-hh)//2
            im=im.crop((a,bb,a+ww,bb+hh))
        mask=Image.new('L',(ww,hh));ImageDraw.Draw(mask).rounded_rectangle((0,0,ww,hh),radius=round(radius*S),fill=255)
        self.im.paste(im,(round(b[0]*S),round(b[1]*S)),mask)

    def shadow(self,b,radius=10,opacity=26):
        layer=Image.new('RGBA',self.im.size,(0,0,0,0));d=ImageDraw.Draw(layer)
        d.rounded_rectangle(boxrect((b[0],b[1]+8,b[2],b[3]+8)),radius=round(radius*S),fill=(18,32,61,opacity))
        layer=layer.filter(ImageFilter.GaussianBlur(15*S));self.im.paste(layer,(0,0),layer)

    def dim(self):
        overlay=Image.new('RGBA',self.im.size,(23,33,52,68));self.im=Image.alpha_composite(self.im.convert('RGBA'),overlay).convert('RGB');self.d=ImageDraw.Draw(self.im)

    def save(self,slug):
        out=self.im.resize(OUT,Image.Resampling.LANCZOS)
        out.save(HERE/'screens'/f'{slug}.png',optimize=True)
        TEXT_BOXES.append({'screen':slug,'texts':self.texts})

LAMP=APP/'demo-assets/lamp-studio.jpg'
SAGE=APP/'demo-assets/lamp-sage.jpg'
DUSK=APP/'demo-assets/lamp-dusk.jpg'
MOOD=APP/'demo-assets/lamp-moodboard.jpg'
FIELD=APP/'docs/assets/readme/examples/field-studio.webp'
FIELD_SAGE=APP/'docs/assets/readme/examples/field-sage.webp'
OUTDOOR=APP/'docs/assets/readme/examples/field-outdoor.webp'
POSTER=APP/'docs/assets/readme/examples/field-poster.webp'
ICON=APP/'src/assets/app-icon-default.png'

def brand(c,rail=False):
    ic=Image.open(ICON).convert('RGBA').resize((round(28*S),round(28*S)),Image.Resampling.LANCZOS)
    c.im.paste(ic,(round(64*S),round(29*S)),ic)
    if not rail:c.text(103,30,'Iterlay',23,INK,latin=True)

def library(empty=False,search=False,rename=False,legacy=False):
    c=Screen()
    c.rect((0,0,232,810),WHITE)
    c.line([(232,24),(232,780)])
    brand(c)
    c.text(272,36,'工作台',12,MUTED)
    c.icon('history',1330,33,17)
    c.icon('settings',1360,33,17)
    nav=[('项目','grid',not legacy),('未归组画板','layers',legacy),('创作助手','chat',False)]
    for i,(label,ic,active) in enumerate(nav):
        y=108+i*45
        if active:c.rect((44,y,208,y+38),'#EAF0FF',7)
        c.icon(ic,64,y+10,18,BLUE if active else MUTED)
        c.text(96,y+11,label,13,BLUE if active else MUTED,bold=active)
        if label=='未归组画板' and not empty:c.text(191,y+12,'3',11,MUTED,align='right')
    c.line([(60,701),(204,701)])
    c.icon('trash',64,722,17);c.text(96,724,'回收站',13,MUTED)
    c.icon('settings',64,759,17);c.text(96,761,'设置',13,MUTED)
    title='未归组画板' if legacy else '项目'
    c.text(272,104,title,25,INK,True)
    c.rect((1005,100,1220,136),WHITE,7,LINE)
    c.icon('search',1017,109,17)
    c.text(1044,111,'海岛' if search else '搜索画板' if legacy else '搜索项目',12,INK if search else MUTED)
    if search:c.icon('close',1191,110,14)
    c.button(1236,100,140,'整理到项目' if legacy else '新建项目','primary','folder' if legacy else 'plus',36)
    c.text(272,153,'这些画板尚未归入项目' if legacy else '最近更新',12,MUTED)
    if not legacy:c.icon('chevron',334,153,15)
    c.icon('grid',1357,151,17,BLUE)
    if empty or search:
        cx=824
        c.rect((cx-35,295,cx+35,365),'#ECF1FA',17)
        c.icon('search' if search else 'layers',cx-17,312,34,BLUE,1.7)
        c.text(cx,389,'没有找到相关项目' if search else '创建第一个项目',23,INK,True,align='center')
        c.text(cx,430,'试试其他名称，或清除搜索。' if search else '把相关画板放在一起，接着创作。',14,MUTED,align='center')
        c.button(cx-65,475,130,'清除搜索' if search else '新建项目','normal' if search else 'primary',None if search else 'plus',36)
        return c
    names=['AURA 灯具视觉','FIELD 音箱推广','NOVA 品牌更新','春日咖啡','香氛视觉','未命名项目']
    counts=[4,3,5,2,3,1]
    palettes=[['#F1EEE7','#D7DCCD'],['#EFAF7D','#CBDBC6'],['#E9EDF4','#263247'],['#B98763','#E6D9C5'],['#B7CBB6','#D5DEE8'],['#EEF2F7','#E3E8F0']]
    for i,name in enumerate(names[:3] if legacy else names):
        x=272+(i%3)*376;y=190+(i//3)*269;w=352
        c.rect((x,y,x+w,y+242),WHITE,10)
        if legacy:
            c.photo([MOOD,FIELD,POSTER][i],(x,y,x+w,y+184),9)
        elif i==0:
            c.photo(LAMP,(x,y,x+231,y+184),9);c.photo(SAGE,(x+235,y,x+w,y+90),7);c.photo(DUSK,(x+235,y+94,x+w,y+184),7)
        elif i==1:
            c.photo(FIELD,(x,y,x+231,y+184),9);c.photo(FIELD_SAGE,(x+235,y,x+w,y+90),7);c.photo(OUTDOOR,(x+235,y+94,x+w,y+184),7)
        elif i==2:
            c.rect((x,y,x+w,y+184),'#E8EBF2',9)
            c.rect((x+20,y+20,x+177,y+164),'#1B2434',5)
            c.text(x+98,y+65,'N',58,WHITE,True,True,align='center')
            c.text(x+202,y+56,'NOVA',22,INK,True,True)
            c.text(x+202,y+91,'品牌视觉探索',11,MUTED)
            for j,col in enumerate(['#1B2434','#FFFFFF','#A6B6C7','#2456DD']):c.rect((x+202+j*29,y+126,x+224+j*29,y+148),col,4)
        elif i==3:
            c.rect((x,y,x+w,y+184),'#C9AE91',9)
            c.text(x+26,y+26,'SPRING',14,'#4E3928',False,True)
            c.text(x+26,y+49,'慢一点，喝杯咖啡。',15,'#4E3928',True)
            c.d.ellipse(boxrect((x+222,y+49,x+308,y+135)),fill='#F7F1E8')
            c.d.ellipse(boxrect((x+230,y+57,x+300,y+127)),fill='#85563C')
            c.d.arc(boxrect((x+300,y+71,x+333,y+108)),270,90,fill='#F7F1E8',width=round(9*S))
            c.line([(x+241,y+94),(x+257,y+78),(x+272,y+93),(x+288,y+78)],'#EADCC7',3)
        elif i==4:
            c.photo(APP/'src/assets/creative-direction-architecture.png',(x,y,x+w,y+184),9)
        else:
            c.rect((x,y,x+w,y+184),'#EFF3F8',9)
            for xx in range(round(x+18),round(x+w-12),16):
                for yy in range(round(y+16),round(y+174),16):c.d.ellipse(boxrect((xx,yy,xx+1,yy+1)),fill='#D7DEE9')
            c.rect((x+124,y+52,x+229,y+132),WHITE,5,LINE)
            c.icon('image',x+164,y+79,24,'#B4C0D2')
        cardname=['灵感收集','音箱配色探索','音箱海报初稿'][i] if legacy else name
        if rename and i==0:
            c.rect((x+12,y+194,x+226,y+222),'#F0F3F8',5)
            c.text(x+20,y+199,'AURA 夏日灯具',14)
            c.line([(x+153,y+198),(x+153,y+217)],BLUE,1)
            c.icon('check',x+196,y+199,18,BLUE)
        else:c.text(x+15,y+199,cardname,14,INK,True)
        c.icon('more',x+w-33,y+199,18,MUTED)
        c.text(x+15,y+224,'独立画板 · 今天编辑' if legacy else f'{counts[i]} 个画板 · '+['刚刚编辑','今天编辑','昨天编辑','2天前编辑','3天前编辑','4天前创建'][i],11,MUTED)
    c.text(272,760,'画板保留原有内容，可随时整理到项目。' if legacy else '所有项目与画板保存在本机',11,MUTED)
    return c

def workspace(empty=False,rename=False,many=False):
    c=Screen('#F4F6FA')
    c.rect((0,0,112,810),WHITE)
    c.line([(112,0),(112,810)])
    brand(c,True)
    c.rect((60,111,96,147),'#EDF2FF',8);c.icon('grid',69,120,18,BLUE)
    c.icon('chat',69,173,19)
    c.icon('settings',69,750,19)
    c.rect((112,0,1440,72),WHITE)
    c.icon('back',139,31,20)
    c.text(173,34,'项目',13,MUTED)
    c.line([(220,29),(220,52)],LINE)
    c.text(239,31,'AURA 灯具视觉',17,INK,True)
    c.icon('more',395,32,19)
    if many:
        c.icon('warning',1112,34,15,'#A36A17');c.text(1134,35,'保存失败',11,'#97621A');c.text(1193,35,'重试',11,BLUE)
    else:c.icon('check',1132,34,15,'#718474');c.text(1153,35,'已保存',11,MUTED)
    c.icon('history',1243,32,18);c.text(1268,35,'历史',12,MUTED)
    c.button(1318,26,58,'导出','normal',None,29)
    c.rect((112,72,1440,119),WHITE)
    c.line([(112,118),(1440,118)])
    tabs=['参考方向','产品主图','宣传海报','视频探索']
    if empty:tabs+=['新画板']
    if many:tabs+=['细节探索','色彩方案']
    x=136
    for i,label in enumerate(tabs):
        active=i==(4 if empty else 1)
        w=128 if i<4 else 120
        if active:c.rect((x,78,x+w,114),'#EDF2FF',6)
        if rename and i==1:
            c.rect((x+3,80,x+147,111),'#EEF2F7',5)
            c.line([(x+8,111),(x+141,111)],BLUE,1)
            c.text(x+12,89,'主视觉探索',12,INK)
            c.line([(x+81,88),(x+81,104)],BLUE,1)
            c.icon('check',x+120,88,16,BLUE)
            w=154
        else:
            c.text(x+17,89,label,12,BLUE if active else MUTED,bold=active)
            if many and i==3:c.icon('spinner',x+97,88,15,BLUE)
            elif active:c.icon('more',x+w-24,88,15,BLUE)
        if active:c.rect((x+17,116,x+w-17,119),BLUE,1)
        x+=w+6
    if many:
        c.button(x+8,81,103,'更多画板','normal',None,29);c.icon('chevron',x+87,89,13)
        plus_x=x+121
    else:plus_x=x+9
    c.icon('plus',plus_x,87,20,MUTED)
    c.icon('undo',1312,87,18);c.icon('redo',1350,87,18,'#ADB6C4')
    for xx in range(128,1424,18):
        for yy in range(136,794,18):c.d.ellipse(boxrect((xx,yy,xx+0.9,yy+0.9)),fill='#D9E0EA')
    c.shadow((136,151,180,391),9,18);c.rect((136,151,180,391),WHITE,9)
    for i,k in enumerate(['cursor','hand','image','text','connect','more']):
        y=161+i*37
        if i==0:c.rect((141,y-1,175,y+31),'#EAF0FF',6)
        c.icon(k,149,y+6,18,BLUE if i==0 else MUTED)
    if empty:
        cx=786
        c.rect((cx-31,288,cx+31,350),'#E8EEF9',15)
        c.icon('image',cx-15,304,30,BLUE)
        c.text(cx,377,'从这里开始创作',24,INK,True,align='center')
        c.button(cx-139,426,132,'导入图片','normal','image',36)
        c.button(cx+7,426,132,'添加文字','normal','text',36)
        c.text(cx,484,'也可以直接在下方描述想法',13,MUTED,align='center')
    else:
        c.text(290,150,'主视觉',12,MUTED)
        c.photo(LAMP,(290,180,740,589),9,contain=True)
        c.photo(SAGE,(770,180,1090,373),9,contain=True)
        c.photo(DUSK,(770,406,1090,599),9,contain=True)
        c.text(296,603,'暖灰 · 产品主图',12,MUTED)
        c.text(775,382,'柔和日光',11,MUTED)
        c.text(775,610,'暮色氛围',11,MUTED)
        c.text(1135,190,'AURA',25,INK,True,True)
        c.text(1135,230,'柔和的光，',14,MUTED)
        c.text(1135,255,'自然的材质。',14,MUTED)
        c.line([(1136,296),(1260,296)],'#CFD7E2')
        c.text(1135,317,'方向 / 02',11,MUTED)
        c.text(1135,342,'暖光 · 银色底座',11,MUTED)
    # 保持创作输入与画板切换在两个独立区域。
    c.shadow((425,672,1155,770),10,19);c.rect((425,672,1155,770),WHITE,10)
    c.text(446,691,'把灯光调暖一些，保留银色底座' if many else '描述想生成的画面…',14,INK if many else MUTED)
    c.line([(445,722),(1135,722)],'#EDF0F5')
    c.icon('plus',446,738,18)
    c.rect((479,731,646,760),'#F0F3F7',7)
    c.icon('image',490,738,16,INK);c.text(514,740,'GPT Image 2.6',11,INK);c.icon('chevron',625,739,13)
    c.rect((656,731,730,760),'#F0F3F7',7);c.text(670,740,'1 : 1',11);c.icon('chevron',710,739,13)
    c.rect((740,731,806,760),'#F0F3F7',7);c.text(754,740,'1 张',11);c.icon('chevron',786,739,13)
    c.icon('sliders',825,738,17);c.text(850,740,'参数',11,MUTED)
    c.button(1045,731,91,'生成','primary',None,29);c.icon('arrow',1110,739,14,WHITE)
    c.rect((136,737,259,770),WHITE,7,LINE)
    c.line([(151,754),(161,754)],MUTED,1.4);c.text(183,748,'75%',11,INK);c.icon('plus',230,745,15)
    c.rect((271,737,306,770),WHITE,7,LINE);c.icon('expand',279,745,17)
    if rename:
        c.shadow((275,126,466,157),6,15);c.rect((275,126,466,157),INK,6)
        c.text(288,136,'回车保存 · Esc 取消',11,WHITE)
    if many:
        bx=x+8
        c.shadow((bx,119,bx+206,257),9,22);c.rect((bx,119,bx+206,257),WHITE,9,LINE)
        c.text(bx+15,135,'其他画板',11,MUTED)
        for j,label in enumerate(['官网首屏','社交媒体封面','包装细节']):
            yy=164+j*28;c.icon('layers',bx+15,yy,15);c.text(bx+41,yy+1,label,12)
        c.shadow((1084,65,1318,98),6,16);c.rect((1084,65,1318,98),'#FFFAEE',6,'#F3DFB2')
        c.text(1097,76,'内容仍保留在当前画板',11,'#805B26')
    return c

def modal(c,title,kind='new-project'):
    c.dim()
    if kind=='new-project':
        b=(501,267,939,527)
        c.shadow(b,12,36);c.rect(b,WHITE,12)
        c.text(529,293,title,20,INK,True);c.icon('close',892,294,18)
        c.text(529,339,'项目名称',12,MUTED)
        c.rect((529,365,911,408),'#F4F6FA',7)
        c.line([(531,407),(909,407)],'#8EA9F2')
        c.text(543,379,'夏日新品推广',14)
        c.line([(639,378),(639,398)],BLUE)
        c.text(529,427,'创建后将自动添加一个空白画板。',12,MUTED)
        c.button(719,472,78,'取消','normal',None,34)
        c.button(809,472,102,'创建项目','primary',None,34)
    else:
        b=(499,291,941,515)
        c.shadow(b,12,36);c.rect(b,WHITE,12)
        c.rect((527,320,561,354),'#FFF0F1',8);c.icon('trash',535,328,18,RED)
        c.text(576,325,title,20,INK,True)
        c.icon('close',895,321,18)
        if kind=='delete-board':
            c.text(527,379,'将删除「宣传海报」，其他画板不受影响。',13)
            c.text(527,407,'画板可在回收站中恢复。',12,MUTED)
            action='删除画板'
        else:
            c.text(527,375,'删除「AURA 灯具视觉」后，',13)
            c.text(527,402,'4 个画板将保留在「未归组画板」。',13)
            action='删除项目'
        c.button(721,460,78,'取消','normal',None,34)
        c.button(811,460,102,action,'danger',None,34)
    return c

def create_board():
    c=workspace()
    b=(675,121,989,296)
    c.shadow(b,10,24);c.rect(b,WHITE,10,LINE)
    c.text(695,139,'新建画板',16,INK,True)
    c.rect((695,177,969,217),'#F3F5F9',6)
    c.text(707,189,'细节探索',13)
    c.line([(764,188),(764,206)],BLUE)
    c.button(805,241,69,'取消','normal',None,31)
    c.button(884,241,85,'创建','primary',None,31)
    return c

def move_legacy():
    c=library(legacy=True)
    c.dim();b=(489,223,951,591)
    c.shadow(b,12,36);c.rect(b,WHITE,12)
    c.text(517,250,'移入项目',20,INK,True);c.icon('close',904,251,18)
    c.text(517,289,'选择「灵感收集」要移入的项目',12,MUTED)
    c.rect((517,324,923,359),'#F4F6FA',7);c.icon('search',529,334,16);c.text(555,335,'搜索项目',12,MUTED)
    for j,label in enumerate(['AURA 灯具视觉','FIELD 音箱推广','NOVA 品牌更新']):
        y=374+j*43
        if j==0:c.rect((517,y,923,y+38),'#EDF2FF',6)
        c.icon('folder',530,y+11,17,BLUE if j==0 else MUTED);c.text(560,y+12,label,13,BLUE if j==0 else INK)
        if j==0:c.icon('check',892,y+11,17,BLUE)
    c.button(729,535,78,'取消','normal',None,34);c.button(819,535,104,'移入项目','primary',None,34)
    return c

def main():
    (HERE/'screens').mkdir(exist_ok=True)
    renders=[
        ('01-projects',lambda:library()),
        ('02-projects-empty',lambda:library(empty=True)),
        ('03-create-project',lambda:modal(library(),'新建项目','new-project')),
        ('04-workspace',lambda:workspace()),
        ('05-board-empty',lambda:workspace(empty=True)),
        ('06-create-board',create_board),
        ('07-board-rename',lambda:workspace(rename=True)),
        ('08-project-rename',lambda:library(rename=True)),
        ('09-delete-board',lambda:modal(workspace(),'删除画板？','delete-board')),
        ('10-delete-project',lambda:modal(library(),'删除项目？','delete-project')),
        ('11-search-empty',lambda:library(search=True)),
        ('12-workspace-resilience',lambda:workspace(many=True)),
        ('13-ungrouped-boards',lambda:library(legacy=True)),
        ('14-move-to-project',move_legacy),
    ]
    for slug,fn in renders:
        fn().save(slug)
        print('rendered',slug,flush=True)
    (HERE/'text-bounds.json').write_text(json.dumps(TEXT_BOXES,ensure_ascii=False,indent=2))
    m=json.loads((HERE/'manifest.json').read_text())
    for slug,title in [('13-ungrouped-boards','未归组画板'),('14-move-to-project','移入项目')]:
        if not any(s['slug']==slug for s in m['screens']):m['screens'].append({'slug':slug,'title':title,'group':'legacy','status':'not-submitted'})
    m['expectedCount']=14
    m['productionMethod']='本地 Pillow 精确排版，复用项目既有品牌图标和作品素材；通过 Iterlay 导入交付。两个模型请求鉴权失败，无成功模型输出，无重试。'
    m['checks']={'physicalDimensions':'pending','fullImageInspection':'pending','boardMetadata':'pending','boardOverlap':'pending','appDesktopPreview':'unverified','htmlBrowserInteraction':'unverified'}
    for s in m['screens']:
        p=HERE/'screens'/f"{s['slug']}.png"
        s['file']=str(p.relative_to(HERE));s['physicalSize']=list(Image.open(p).size)
        s['sha256']=hashlib.sha256(p.read_bytes()).hexdigest()
        s['productionStatus']='rendered-local'
    (HERE/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
