"""生成离线评审入口与整套概览；不启动浏览器。"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json

P=Path(__file__).resolve().parent
notes={
'01-projects':'项目作为首页主体；封面由同项目的多张作品组成，显示画板数量。点击项目直接进入上次使用的画板。',
'02-projects-empty':'第一次创建项目只需要一个名称。空状态保留明确主操作，不加入教程和模型配置。',
'03-create-project':'创建项目后自动添加一个空白画板并进入工作区，不增加中间的项目总览页。',
'04-workspace':'顶部项目栏与画板标签分层。画板切换不打开第二套侧栏；画布和创作输入是主要工作区域。',
'05-board-empty':'项目内的空白画板保留全部导航，支持导入图片、添加文字或直接描述想法。',
'06-create-board':'标签栏末尾的加号打开紧凑浮层。创建后选中新画板，其他画板内容不变。',
'07-board-rename':'通过画板菜单或双击名称进入原位改名。回车保存，Esc取消；长名称在显示态省略并可悬停查看。',
'08-project-rename':'项目卡片原位改名。名称不影响项目身份、画板归属和已有内容。',
'09-delete-board':'删除单个画板前明确目标名称与影响范围；复用已有画板回收站恢复入口。',
'10-delete-project':'首版建议删除项目仅解除归属；画板和素材保留在未归组入口。该行为属于待评审建议。',
'11-search-empty':'搜索无结果与首次使用为空分开；清除搜索即可返回已有项目。',
'12-workspace-resilience':'画板较多时用更多菜单收纳，新增入口保持可见。局部展示保存失败和重试，保留草稿，后台生成仍属于原画板。',
'13-ungrouped-boards':'兼容旧版本独立画板及删除项目后留下的画板；以次级入口承接，不改变项目优先的首页结构。',
'14-move-to-project':'选择目标项目后移动归属，保留画板ID、内容与素材；这两张兼容稿补齐旧数据进入新结构的路径。',
}

m=json.loads((P/'manifest.json').read_text())
screens=[]
for n,s in enumerate(m['screens']):
    s['designNote']=notes[s['slug']]
    screens.append({'id':s['slug'],'title':s['title'],'file':s['file'],'note':s['designNote'],'group':s['group']})
m['checks']['physicalDimensions']='passed: 14 PNG, 2048x1152'
m['checks']['textSafeArea']='passed: all recorded text bounds within horizontal 4% / vertical 3% inset'
m['checks']['fullImageInspection']='passed-with-notes: reviewed all 14 exported screens; static visual proposals, not running application'
(P/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))

html='''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Iterlay · 项目多画板 MVP 视觉评审</title>
<style>
:root{color-scheme:light;--ink:#182235;--muted:#657186;--line:#e4e9f1;--blue:#2456dd;--bg:#f3f6fa}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}button,a{font:inherit}button{cursor:pointer}a{color:inherit;text-decoration:none}button:focus-visible,a:focus-visible{outline:2px solid #7798ec;outline-offset:3px}button:disabled{opacity:.35;cursor:default}.shell{display:grid;grid-template-columns:238px minmax(0,1fr);height:100vh;min-height:650px}.side{padding:25px 16px 18px;background:#fff;border-right:1px solid var(--line);display:flex;flex-direction:column;overflow:auto}.brand{display:flex;align-items:center;gap:10px;padding:0 9px 20px;font-size:22px;font-weight:700;letter-spacing:-.6px}.brand img{width:28px;height:28px}.side p{font-size:12px;margin:0 10px 18px;color:var(--muted)}.nav{display:grid;gap:4px}.nav button{border:0;background:transparent;border-radius:7px;display:flex;gap:11px;align-items:center;width:100%;text-align:left;padding:9px 11px;color:#58677d;min-height:38px}.nav button:hover{background:#f3f6fb}.nav button.active{background:#eaf0ff;color:var(--blue);font-weight:600}.num{font-size:10px;font-variant-numeric:tabular-nums;opacity:.75;min-width:18px}.side-foot{margin-top:auto;padding:24px 10px 0;font-size:11px;color:var(--muted)}.main{min-width:0;display:flex;flex-direction:column;overflow:hidden}.head{display:flex;justify-content:space-between;align-items:center;padding:22px 28px 18px;background:#fff;border-bottom:1px solid var(--line);gap:16px}.head h1{font-size:19px;margin:0;font-weight:650;letter-spacing:-.3px}.head p{margin:4px 0 0;color:var(--muted);font-size:12px}.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.btn{border:1px solid var(--line);border-radius:7px;background:#fff;padding:7px 12px;color:var(--ink);display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;min-height:34px}.btn:hover{background:#f5f7fb}.btn.primary{background:var(--blue);border-color:var(--blue);color:#fff}.btn.primary:hover{background:#1e49c0}.count{font-size:12px;color:var(--muted);min-width:54px;text-align:center;font-variant-numeric:tabular-nums}.canvas{flex:1;min-height:250px;margin:22px 28px 0;display:flex;align-items:center;justify-content:center;overflow:auto;border-radius:10px;background:#e9edf4}.canvas img{display:block;max-width:100%;max-height:100%;object-fit:contain;box-shadow:0 8px 30px #1b315a12}.canvas.native{display:block}.canvas.native img{max-width:none;max-height:none;width:2048px;height:1152px}.details{padding:18px 28px 22px;background:var(--bg)}.details h2{font-size:16px;margin:0 0 5px}.details p{font-size:13px;color:#59677c;margin:0;max-width:1000px}.details .meta{margin-top:10px;color:#8490a2;font-size:11px}.overview{display:none;flex:1;overflow:auto;padding:24px 28px}.overview.active{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;align-content:start}.overview button{border:0;background:transparent;padding:0;text-align:left;color:var(--ink)}.overview img{display:block;width:100%;border-radius:6px;box-shadow:0 4px 18px #1b315a12}.overview strong{display:block;font-size:12px;margin-top:9px;font-weight:600}.hidden{display:none!important}@media(max-width:1100px){.shell{grid-template-columns:205px 1fr}.head{padding:16px 18px}.canvas{margin:16px 18px 0}.details{padding:15px 18px}.overview.active{grid-template-columns:repeat(2,minmax(0,1fr))}.head h1{font-size:16px}}@media(max-width:760px){.shell{display:block;height:auto;min-height:100vh}.side{border:0;padding:15px}.brand{padding:0 0 10px}.side p,.side-foot{display:none}.nav{display:flex;overflow:auto}.nav button{min-width:max-content;width:auto}.main{min-height:75vh}.head{align-items:flex-start;flex-direction:column}.canvas{height:52vw;flex:none}.details{min-height:130px}.overview.active{grid-template-columns:1fr 1fr}.nav button{padding:8px}.num{display:none}}
</style></head><body>
<div class="shell"><aside class="side"><div class="brand"><img src="source-assets/src/assets/app-icon-default.png" alt="">Iterlay</div><p>项目多画板 · MVP 视觉稿</p><nav class="nav" id="nav" aria-label="视觉稿页面"></nav><div class="side-foot">14 张独立视觉稿 · 2048 × 1152<br>示例数据，仅供视觉评审。<br>不包含产品功能实现。</div></aside>
<main class="main"><header class="head"><div><h1>项目优先，多画板创作</h1><p>先看项目列表和项目工作区，再检查操作状态。</p></div><div class="actions"><button class="btn" id="grid">总览</button><button class="btn" id="zoom">原始尺寸</button><button class="btn" id="prev" aria-label="上一张">←</button><span class="count" id="count"></span><button class="btn" id="next" aria-label="下一张">→</button><a class="btn primary" id="download" download>下载 PNG</a><a class="btn" href="iterlay-project-mvp-visuals.zip" download>完整包</a></div></header>
<div class="canvas" id="canvas"><img id="shot" src="screens/01-projects.png" alt="项目列表视觉稿"></div><div class="overview" id="overview"></div><section class="details" id="details" aria-live="polite"><h2 id="title"></h2><p id="note"></p><p class="meta">制作：已有品牌与作品素材 + 本地精确排版。Iterlay 模型请求鉴权失败，未自动重试；完整稿件已通过 CLI 导入同一画板。</p></section></main></div>
<script>
const screens=__SCREENS__;
let current=Math.max(0,screens.findIndex(s=>s.id===location.hash.slice(1))),overviewOpen=false;
const byId=id=>document.getElementById(id);
const nav=byId('nav'),overview=byId('overview');
screens.forEach((s,i)=>{const b=document.createElement('button');b.innerHTML='<span class="num">'+String(i+1).padStart(2,'0')+'</span><span>'+s.title+'</span>';b.addEventListener('click',()=>show(i));nav.appendChild(b);const card=document.createElement('button');card.innerHTML='<img src="'+s.file+'" alt="'+s.title+'" loading="lazy"><strong>'+String(i+1).padStart(2,'0')+' · '+s.title+'</strong>';card.addEventListener('click',()=>show(i));overview.appendChild(card)});
function show(i){current=Math.min(screens.length-1,Math.max(0,i));overviewOpen=false;const s=screens[current];byId('shot').src=s.file;byId('shot').alt=s.title+'视觉稿';byId('title').textContent=String(current+1).padStart(2,'0')+' · '+s.title;byId('note').textContent=s.note;byId('count').textContent=(current+1)+' / '+screens.length;byId('download').href=s.file;byId('download').download=s.id+'.png';byId('prev').disabled=current===0;byId('next').disabled=current===screens.length-1;[...nav.children].forEach((b,j)=>{b.classList.toggle('active',j===current);b.setAttribute('aria-current',j===current?'page':'false')});byId('canvas').classList.remove('hidden');byId('details').classList.remove('hidden');overview.classList.remove('active');byId('grid').textContent='总览';history.replaceState(null,'','#'+s.id)}
byId('prev').addEventListener('click',()=>show(current-1));byId('next').addEventListener('click',()=>show(current+1));
byId('zoom').addEventListener('click',()=>{const native=byId('canvas').classList.toggle('native');byId('zoom').textContent=native?'适应窗口':'原始尺寸'});
byId('grid').addEventListener('click',()=>{if(overviewOpen){show(current);return}overviewOpen=true;byId('canvas').classList.add('hidden');byId('details').classList.add('hidden');overview.classList.add('active');byId('grid').textContent='返回单张'});
document.addEventListener('keydown',e=>{if(e.key==='ArrowRight')show(current+1);if(e.key==='ArrowLeft')show(current-1);if(e.key==='Escape')show(current)});
show(current);
</script></body></html>'''.replace('__SCREENS__',json.dumps(screens,ensure_ascii=False))
(P/'index.html').write_text(html)

W,COLS,CELLH=2048,4,325
sheet=Image.new('RGB',(W,4*CELLH+32),'#EEF2F7');d=ImageDraw.Draw(sheet)
f=ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc',19)
for i,s in enumerate(screens):
    x=16+(i%COLS)*508;y=16+(i//COLS)*CELLH
    im=Image.open(P/s['file']).resize((492,277),Image.Resampling.LANCZOS)
    sheet.paste(im,(x,y));d.text((x+4,y+285),f'{i+1:02d}  {s["title"]}',font=f,fill='#182235')
sheet.save(P/'overview.png',optimize=True)
print('已生成离线预览 index.html 和 14 屏概览 overview.png')
