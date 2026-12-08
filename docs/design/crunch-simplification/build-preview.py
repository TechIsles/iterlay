"""生成独立的布局概念稿；不读取 App 数据，不修改生产组件。"""

from pathlib import Path
from html import escape
from PIL import Image, ImageDraw, ImageFont, ImageOps
import base64
import json

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
S = 2
W, H = 1320, 820
FONT = "/System/Library/Fonts/STHeiti Light.ttc"
BOLD = "/System/Library/Fonts/STHeiti Medium.ttc"


class Screen:
    def __init__(self, dark=False):
        self.c = ({"bg": "#222427", "paper": "#292b2e", "side": "#25272a", "line": "#3c3f43", "ink": "#f0f0ee", "muted": "#b0b1b3", "soft": "#34363a", "active": "#eeeeeb", "on": "#222427", "canvas": "#25272a"} if dark else {"bg": "#fafaf9", "paper": "#ffffff", "side": "#f3f3f1", "line": "#e0e1de", "ink": "#242622", "muted": "#6c6f68", "soft": "#e9eae6", "active": "#282b26", "on": "#ffffff", "canvas": "#efefec"})
        self.im = Image.new("RGB", (W*S, H*S), self.c["bg"])
        self.d = ImageDraw.Draw(self.im)

    def rect(self, x, y, w, h, fill, r=0, stroke=None):
        self.d.rounded_rectangle((x*S, y*S, (x+w)*S, (y+h)*S), radius=r*S, fill=self.c.get(fill, fill), outline=self.c.get(stroke, stroke), width=S)

    def line(self, points, color="line", width=1):
        self.d.line([(x*S, y*S) for x, y in points], fill=self.c.get(color, color), width=max(1, round(width*S)), joint="curve")

    def text(self, x, y, value, size=14, color="ink", bold=False):
        font = ImageFont.truetype(BOLD if bold else FONT, size*S)
        self.d.text((x*S, y*S), value, fill=self.c.get(color, color), font=font)

    def icon(self, kind, x, y, size=18, color="muted"):
        # 一组共享的几何线性图标，尺寸和笔画一致。
        def l(pts): self.line([(x+a*size/24, y+b*size/24) for a,b in pts], color, 1.5)
        def r(a,b,w,h,rad=1): self.rect(x+a*size/24,y+b*size/24,w*size/24,h*size/24,self.c["paper"],rad, color)
        if kind == "grid":
            for a,b in [(3,3),(14,3),(3,14),(14,14)]: r(a,b,7,7)
        elif kind == "plus": l([(12,4),(12,20)]); l([(4,12),(20,12)])
        elif kind == "search":
            self.d.ellipse(((x+3*size/24)*S,(y+3*size/24)*S,(x+17*size/24)*S,(y+17*size/24)*S),outline=self.c[color],width=3)
            l([(16,16),(22,22)])
        elif kind == "chevron": l([(7,9),(12,14),(17,9)])
        elif kind == "back": l([(15,5),(8,12),(15,19)])
        elif kind == "more":
            for a in [5,12,19]: self.rect(x+a*size/24,y+11*size/24,2*size/24,2*size/24,color,1)
        elif kind == "image":
            r(3,3,18,18,2); l([(3,17),(9,11),(13,15),(17,11),(21,15)]); self.rect(x+14*size/24,y+7*size/24,2*size/24,2*size/24,color,1)
        elif kind == "layers":
            l([(3,8),(12,3),(21,8),(12,13),(3,8)]); l([(3,12),(12,17),(21,12)]); l([(3,16),(12,21),(21,16)])
        elif kind == "panel": r(3,4,18,16,2); l([(10,4),(10,20)])
        elif kind == "clock":
            self.d.ellipse(((x+3*size/24)*S,(y+3*size/24)*S,(x+21*size/24)*S,(y+21*size/24)*S),outline=self.c[color],width=3)
            l([(12,7),(12,12),(16,14)])
        elif kind == "sliders":
            for a,b in [(6,8),(12,16),(18,10)]: l([(a,3),(a,21)]); self.rect(x+(a-2)*size/24,y+(b-2)*size/24,4*size/24,4*size/24,"paper",1,color)
        elif kind == "pointer": l([(5,3),(7,20),(12,14),(19,13),(5,3)])
        elif kind == "text": l([(4,5),(20,5)]); l([(12,5),(12,21)]); l([(8,21),(16,21)])
        elif kind == "arrow": l([(5,12),(19,12)]); l([(14,7),(19,12),(14,17)])
        elif kind == "undo": l([(8,5),(3,10),(8,15)]); l([(3,10),(14,10),(20,14),(20,20)])
        elif kind == "download": l([(12,3),(12,15)]); l([(7,10),(12,15),(17,10)]); l([(4,17),(4,21),(20,21),(20,17)])
        elif kind == "trash": l([(4,6),(20,6)]); l([(9,3),(15,3)]); l([(6,6),(7,21),(17,21),(18,6)])
        elif kind == "chat": r(3,4,18,14,2); l([(7,18),(7,22),(12,18)])
        elif kind == "hand": l([(6,13),(6,8),(9,8),(9,4),(12,4),(12,3),(15,3),(15,5),(18,5),(18,13),(20,12),(22,14),(17,21),(10,21),(3,14),(4,12),(6,13)])

    def button(self, x,y,w,label,kind=None,primary=False,fill=False):
        if primary or fill: self.rect(x,y,w,34,"active" if primary else "soft",7)
        if kind: self.icon(kind,x+11,y+8,17,"on" if primary else "muted")
        self.text(x+(35 if kind else 12),y+9,label,13,"on" if primary else "ink",primary)

    def photo(self, p,x,y,w,h,r=7):
        p = ROOT / p
        im = ImageOps.fit(Image.open(p).convert("RGB"),(int(w*S),int(h*S)),method=Image.Resampling.LANCZOS)
        mask=Image.new("L",im.size,0)
        ImageDraw.Draw(mask).rounded_rectangle((0,0,im.width,im.height),radius=r*S,fill=255)
        self.im.paste(im,(int(x*S),int(y*S)),mask)

    def window(self,title):
        self.rect(0,0,W,48,"paper")
        self.line([(0,48),(W,48)])
        for i,c in enumerate(["#f06a62","#e9bd4a","#67bd65"]): self.rect(20+i*22,18,11,11,c,6)
        self.text(99,17,title,13,"muted")
        self.text(1158,18,"布局概念稿",12,"muted")

    def save(self,name):
        path=HERE/f"{name}.png"
        self.im.resize((W,H),Image.Resampling.LANCZOS).save(path,optimize=True)
        return path


def nav(s,x,y,w,label,icon,selected=False):
    if selected: s.rect(x,y,w,38,"soft",7)
    s.icon(icon,x+12,y+10,18,"ink" if selected else "muted")
    s.text(x+42,y+11,label,14,"ink" if selected else "muted",selected)


def sidebar(s,board=False):
    s.rect(0,48,206,H-48,"side")
    s.line([(206,48),(206,H)])
    s.text(23,73,"Iterlay",20,bold=True)
    s.icon("panel",166,74)
    if board:
        s.button(12,117,182,"全部画板","back")
        s.text(25,172,"最近画板",12,"muted")
        for i,(n,p) in enumerate([("AURA · 灯具视觉","lamp-studio"),("居所 · 空间氛围","lamp-dusk"),("产品材质研究","lamp-sage")]):
            y=200+i*50
            if i==0: s.rect(12,y-4,182,44,"soft",7)
            s.photo(f"demo-assets/{p}.jpg",23,y+3,28,28,4)
            s.text(60,y+10,n,12,"ink" if i==0 else "muted",i==0)
        s.button(13,360,179,"新建画板","plus")
    else:
        for i,(n,k) in enumerate([("画板","grid"),("素材","image"),("模版","layers"),("灵感","search")]): nav(s,12,120+i*43,182,n,k,i==0)
        s.line([(24,323),(182,323)])
        s.button(13,341,180,"创作助手","chat")
    s.button(12,715,182,"回收站","trash")
    s.button(12,762,182,"设置","sliders")


BOARDS=[("AURA · 灯具视觉","demo-assets/lamp-studio.jpg","12 张 · 刚刚更新"),("居所 · 空间氛围","demo-assets/lamp-dusk.jpg","8 张 · 今天"),("产品材质研究","demo-assets/lamp-sage.jpg","16 张 · 昨天"),("香水 · 城市光影","src/assets/creative-direction-architecture.png","9 张 · 昨天"),("香水 · 展陈参考","src/assets/creative-direction-gallery.png","6 张 · 12 月 2 日"),("未命名画板",None,"空画板 · 12 月 1 日")]


def library(s,variant):
    s.window("Iterlay")
    if variant=="a":
        sidebar(s)
        left,right=242,1282
        s.text(left,81,"画板",24,bold=True)
        s.button(right-110,76,110,"新建画板","plus",True)
        s.rect(left,135,255,34,"paper",7,"line"); s.icon("search",left+11,143,17); s.text(left+37,144,"搜索画板",13,"muted")
        s.button(right-211,135,116,"最近更新","chevron")
        s.icon("grid",right-59,144,18,"ink"); s.icon("more",right-24,144,18)
        x0,y0,cw,ch,gap=left,200,330,228,24
    else:
        # 与画板共用项目抽屉；内容页自身不再有第二套侧栏导航。
        s.button(22,65,112,"返回画板","back")
        s.text(202,85,"全部画板",24,bold=True)
        s.text(202,126,"画板",13,bold=True); s.text(264,126,"素材",13,"muted"); s.text(326,126,"模版",13,"muted"); s.text(388,126,"灵感",13,"muted")
        s.line([(202,153),(246,153)],"ink",2)
        s.button(1048,79,110,"新建画板","plus",True)
        s.rect(202,175,255,34,"paper",7,"line"); s.icon("search",213,183,17); s.text(239,184,"搜索画板",13,"muted")
        s.button(1032,175,126,"最近更新","chevron")
        x0,y0,cw,ch,gap=202,234,302,207,25
    for i,(name,photo,meta) in enumerate(BOARDS):
        x=x0+(i%3)*(cw+gap); y=y0+(i//3)*(ch+72)
        if photo: s.photo(photo,x,y,cw,ch,8)
        else:
            s.rect(x,y,cw,ch,"soft",8); s.icon("plus",x+cw/2-13,y+ch/2-13,26)
        s.text(x,y+ch+14,name,14,bold=True); s.text(x,y+ch+38,meta,12,"muted"); s.icon("more",x+cw-23,y+ch+14,18)
    if variant=="b": s.text(202,778,"项目管理只在需要时打开，返回后继续当前画板。",12,"muted")


def canvas(s,variant):
    s.rect(0,0,W,H,"canvas")
    if variant=="b": sidebar(s,True)
    # 窗口操作与画板路径保持轻量，不另造浮动标题卡片。
    s.rect(0,0,W,48,"paper"); s.line([(0,48),(W,48)])
    for i,c in enumerate(["#f06a62","#e9bd4a","#67bd65"]): s.rect(20+i*22,18,11,11,c,6)
    if variant=="a":
        s.icon("grid",101,16,17); s.text(127,18,"画板",13,"muted"); s.icon("back",168,18,13)
        s.text(197,17,"AURA · 灯具视觉",14,bold=True); s.icon("chevron",335,17,16)
        s.icon("undo",377,17,17)
        s.button(1089,7,88,"助手","chat"); s.icon("clock",1188,16,18); s.icon("download",1230,16,18); s.icon("more",1272,16,18)
        center=660; x0=281
    else:
        s.text(234,17,"AURA · 灯具视觉",14,bold=True); s.icon("chevron",375,17,16)
        s.icon("undo",413,17,17)
        s.button(1090,7,88,"助手","chat"); s.icon("clock",1188,16,18); s.icon("more",1272,16,18)
        center=763; x0=352
    s.text(x0,99,"产品摄影",13,"muted")
    s.photo("demo-assets/lamp-studio.jpg",x0,130,330,334,3)
    s.photo("demo-assets/lamp-sage.jpg",x0+354,130,254,254,3)
    s.photo("demo-assets/lamp-dusk.jpg",x0+354,408,254,214,3)
    s.text(x0,487,"AURA",24,bold=True)
    s.text(x0,526,"柔和的光，自然的材质。",14,"muted")
    s.text(x0,550,"奶白 / 鼠尾草绿 / 磨砂铝",12,"muted")
    tx=18 if variant=="a" else 220
    s.rect(tx,285,42,202,"paper",9)
    for i,k in enumerate(["pointer","hand","image","text","more"]):
        if i==0: s.rect(tx+5,290,32,32,"soft",5)
        s.icon(k,tx+12,298+i*38,18,"ink" if i==0 else "muted")
    # 输入不占一整面板；模型、比例和数量共用紧凑参数行。
    dx=center-295
    s.rect(dx,685,590,100,"paper",12)
    s.text(dx+18,703,"描述想生成的画面…",15,"muted")
    s.icon("plus",dx+16,750,17)
    s.text(dx+47,753,"图片模型",12,"muted"); s.icon("chevron",dx+106,751,14)
    s.text(dx+141,753,"1:1",12,"muted"); s.text(dx+184,753,"1 张",12,"muted")
    s.button(dx+219,742,96,"参数","sliders")
    s.button(dx+485,739,89,"生成","arrow",True)
    s.text(tx+4,790,"100%",12,"muted"); s.icon("chevron",tx+45,788,14)
    s.text(1127,790,"布局概念稿",12,"muted")


paths={}
for v in ["a","b"]:
    for dark in [False,True]:
        for view in ["dashboard","canvas"]:
            s=Screen(dark)
            (library if view=="dashboard" else canvas)(s,v)
            name=f"{v}-{view}-{'dark' if dark else 'light'}"
            paths[name]=s.save(name)

images={k:"data:image/png;base64,"+base64.b64encode(p.read_bytes()).decode() for k,p in paths.items()}
html='''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Iterlay · 界面简化方向</title><link rel="icon" href="data:,"><style>
:root{color-scheme:light;--bg:#f6f6f3;--paper:#fff;--ink:#252722;--muted:#62665e;--line:#d9ddd4;--soft:#e8ebe3;--focus:#526747}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}body.dark{color-scheme:dark;--bg:#202225;--paper:#292b2e;--ink:#f0f0ed;--muted:#b5b9b0;--line:#4a4d48;--soft:#383c35;--focus:#b6d2a5}button{font:inherit;cursor:pointer;color:inherit;background:transparent;border:0;padding:7px 14px;border-radius:7px;transition:background-color .15s}button:hover{background:var(--soft)}button[aria-pressed=true]{background:var(--ink);color:var(--paper)}button:focus-visible,a:focus-visible{outline:2px solid var(--focus);outline-offset:3px}::selection{background:#c8d9b7;color:#20251c}a{color:inherit;text-underline-offset:4px}body{scrollbar-width:thin;scrollbar-color:var(--line) var(--bg)}.wrap{width:min(1440px,100% - 64px);margin:auto}header{padding:28px 0 19px;border-bottom:1px solid var(--line)}h1{font-size:24px;margin:0 0 8px;font-weight:600;letter-spacing:-.02em}p{margin:0;color:var(--muted)}.controls{display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin:20px 0 16px}.group{display:flex;align-items:center;gap:3px}.theme{margin-left:auto}.screen{display:block;width:100%;height:auto;border-radius:10px;background:var(--paper)}figure{margin:0}figcaption{margin:12px 0;color:var(--muted);font-size:13px}.details{display:grid;grid-template-columns:1fr 1fr;gap:50px;padding:22px 0 38px}h2{font-size:17px;margin:0 0 9px}ul{margin:0;padding-left:20px;color:var(--muted)}li+li{margin-top:6px}.note{padding-top:16px;border-top:1px solid var(--line);font-size:12px;margin-bottom:28px}.link{font-size:12px;margin-left:12px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:left;padding:10px 0;border-bottom:1px solid var(--line)}td{color:var(--muted)}.sources{margin-bottom:24px;font-size:12px}.sources summary{cursor:pointer;color:var(--muted)}.sources p{margin-top:8px}code{overflow-wrap:anywhere}noscript p{padding:20px}@media(max-width:760px){.wrap{width:calc(100% - 28px)}header{padding-top:20px}h1{font-size:21px}.details{grid-template-columns:1fr;gap:25px}.controls{gap:8px}.theme{margin-left:0}button{padding:7px 10px}}@media(prefers-reduced-motion:reduce){button{transition:none}}
</style></head><body><main class="wrap"><header><h1>让图片回到界面中心</h1><p>保留生成与编辑能力，把项目管理、参数和助手放到合适的层级。</p></header><div class="controls"><div class="group" role="group" aria-label="设计方向"><button data-v="a" aria-pressed="true">A · 保留 dashboard（推荐）</button><button data-v="b" aria-pressed="false">B · 画板优先</button></div><div class="group" role="group" aria-label="查看页面"><button data-view="dashboard" aria-pressed="true">Dashboard</button><button data-view="canvas" aria-pressed="false">画板</button></div><button class="theme" id="theme" aria-pressed="false">深色预览</button></div><figure><img class="screen" id="screen" width="1320" height="820" alt="方案 A 的 dashboard 布局概念稿"><figcaption id="caption"></figcaption></figure><section class="details"><div><h2 id="direction-title"></h2><ul id="changes"></ul></div><div><h2>从 Crunch 借鉴什么</h2><ul><li>内容优先：图片占主区域，工具不争夺注意力。</li><li>低层级容器：相邻区域用留白和细线分隔，减少卡片套卡片。</li><li>按需展开：属性、历史和助手需要时才出现。</li><li>沿用 Iterlay 底部生成区；画板切换放在顶部或侧栏，避免两个 Dock 挤在一起。</li></ul></div></section><section><h2>落地顺序</h2><table><thead><tr><th>顺序</th><th>范围</th><th>具体变化</th></tr></thead><tbody><tr><td>先做</td><td>Dashboard</td><td>统一侧栏底色，去掉深色底部区块和最近画板的独立容器；压平工具栏。</td></tr><tr><td>再做</td><td>画板</td><td>保留轻量顶栏，降低网点存在感，统一工具条表面、圆角和图标。</td></tr><tr><td>最后</td><td>生成与助手</td><td>默认紧凑生成条，参数按需展开；助手显式打开，保留草稿和任务状态。</td></tr></tbody></table></section><p class="note">静态布局概念稿，使用仓库演示图片与虚构画板记录；不是当前 App 截图，也未接入生产。上方按钮仅切换方案、页面和主题，图内控件不交互。图片由本地绘图程序生成，未启动自动化浏览器，未做真实窗口验收。</p><details class="sources"><summary>核对依据与边界</summary><p>Crunch：用户提供的 README；2026-12-04 核对官网演示结构与原生源码（提交 <code>130416cba054196cda8658c3c2b069bb298517df</code>）的 RootView、DockView、SidebarView。没有安装或运行 Crunch。</p><p>Iterlay：当前工作区 LibraryShell、BoardLibrary、TopBar、PromptDock、CanvasOverlays 及相关样式。仓库宣传截图仅作辅助，未当成当前版本的实时截图。原有未提交改动保留。</p><p><a href="https://github.com/sleepinstead/Crunch">Crunch 仓库</a> · <a href="https://crunchmac.pages.dev/">Crunch 官网</a></p></details><noscript><p>启用 JavaScript 可切换布局；也可直接查看同目录中的 PNG 文件。</p></noscript></main><script>
const images=__IMAGES__;
const description={a:{title:'A · 保留熟悉的入口，先把界面压平',changes:['Dashboard 只呈现导航、搜索、画板；新建保持一个主入口。','侧栏统一浅灰或深灰，不再出现多组独立底板与深色页脚。','画板通过顶部名称切换，默认不常驻项目侧栏。','底部生成条保留描述和必要参数，历史与助手按需打开。'],caption:'推荐方向：适合先解决“样式太复杂”，导航变化较小。'},b:{title:'B · 以画板为主，管理按需出现',changes:['启动后恢复最近画板；全部画板作为需要时打开的管理页。','画板侧栏放最近项目，可主动收起，不依赖悬停发现入口。','管理页采用顶部分类，不再复刻另一套侧栏。','对切换和启动习惯影响更大，适合确定要调整整体工作方式时再做。'],caption:'备选方向：更接近画板工具的使用方式，整体导航变化较大。'}};
let variant='a', view='dashboard', dark=false;
function render(){const screen=document.getElementById('screen');screen.src=images[`${variant}-${view}-${dark?'dark':'light'}`];screen.alt=`方案 ${variant.toUpperCase()} 的${view==='dashboard'?' dashboard':'画板'}${dark?'深色':'浅色'}布局概念稿`;document.body.classList.toggle('dark',dark);document.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===variant)));document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));document.getElementById('theme').setAttribute('aria-pressed',String(dark));document.getElementById('theme').textContent=dark?'浅色预览':'深色预览';document.getElementById('direction-title').textContent=description[variant].title;document.getElementById('caption').textContent=description[variant].caption;document.getElementById('changes').replaceChildren(...description[variant].changes.map(text=>{let li=document.createElement('li');li.textContent=text;return li;}));}
document.querySelectorAll('[data-v]').forEach(b=>b.addEventListener('click',()=>{variant=b.dataset.v;render()}));document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.view;render()}));document.getElementById('theme').addEventListener('click',()=>{dark=!dark;render()});render();
</script></body></html>'''.replace('__IMAGES__',json.dumps(images,ensure_ascii=False)).replace('id="screen" width=', 'id="screen" src="'+images['a-dashboard-light']+'" width=')
(HERE/'preview.html').write_text(html,encoding='utf-8')
print(f"已生成 {len(paths)} 张布局概念稿和独立预览 preview.html")
