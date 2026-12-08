import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ReactFlowProvider } from "@xyflow/react";
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, Bot, Check, ChevronDown, Code2, Copy, Expand, FileText, GalleryHorizontalEnd, Grid2X2, Hand, History, ImagePlus, Images, Info, Keyboard, Library, Loader2, Maximize, MessageSquare, Minus, Moon, MoreHorizontal, MousePointer2, PanelLeftClose, PanelLeftOpen, Pencil, Plus, RefreshCw, Scissors, Settings, SlidersHorizontal, Sun, Terminal, Trash2, Type, Video, X } from "lucide-react";
import { Toaster, toast } from "sonner";
import type { BoardSummary, GenerateImageInput, ProviderConfig } from "@shared/types";
import type { ActiveBoardGeneration } from "@/lib/active-board-generation";
import type { GeneratedImage } from "@/components/canvas/image-node-model";
import { I18nProvider } from "@/i18n";
import { BoardLibrary } from "@/components/workbench/BoardLibrary";
import { BoardGenerationStatus } from "@/components/workbench/BoardGenerationStatus";
import { TopBar } from "@/components/workbench/TopBar";
import { PromptModeSwitch } from "@/components/workbench/PromptModeSwitch";
import { GenerationSettingsPicker } from "@/components/workbench/GenerationSettingsPicker";
import { ReferencePicker } from "@/components/workbench/ReferencePicker";
import { ProviderPicker } from "@/components/workbench/ProviderPicker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import lamp from "../../../demo-assets/lamp-studio.jpg";
import sage from "../../../demo-assets/lamp-sage.jpg";
import dusk from "../../../demo-assets/lamp-dusk.jpg";
import architecture from "../../../src/assets/creative-direction-architecture.png";
import gallery from "../../../src/assets/creative-direction-gallery.png";
import logo from "../../../src/assets/app-icon-default.png";
import "@/styles/00-foundation.css";
import "./detail-preview.css";

const initialBoards: BoardSummary[] = [
  ["AURA · 灯具视觉", lamp, 12], ["居所 · 空间氛围", dusk, 8], ["产品材质研究", sage, 16],
  ["香水 · 城市光影", architecture, 9], ["香水 · 展陈参考", gallery, 6], ["未命名画板", undefined, 0]
].map(([name, thumbnailDataUrl, count], index) => ({ id: `demo-${index}`, name: String(name), imageCount: Number(count), storageBytes: Number(count) * 1_400_000, thumbnailDataUrl: thumbnailDataUrl as string | undefined, createdAt: `2026-11-${25 + index}T08:00:00+08:00`, updatedAt: `2026-12-0${4 - Math.floor(index / 2)}T${String(13 - index).padStart(2, "0")}:00:00+08:00` }));
const providers: ProviderConfig[] = [{ id: "demo", name: "演示图像服务", type: "openai-compatible", apiMode: "images", baseUrl: "https://example.invalid", generationEndpoint: "/v1/images/generations", model: "demo-image", models: ["demo-image", "demo-image-edit"], supportsReferenceImages: true, imageCapabilities: { "demo-image": { outputFormats: ["png", "jpeg", "webp"] } } }];
const canvasImages: GeneratedImage[] = [lamp, sage, dusk].map((dataUrl, index) => ({ id: `image-${index}`, path: `demo/lamp-${index}.jpg`, dataUrl, jobId: `job-${index}`, source: index === 0 ? "upload" : "generated", width: 1024, height: 1024 }));
const tasks: ActiveBoardGeneration[] = [{ id: "demo-task", boardId: "demo-1", mode: "generate", prompt: "为台灯制作黄昏室内场景", requestedCount: 2, startedAt: Date.now() - 22000, status: "running" }];
type Rail = "history" | "comment" | "assistant" | "details" | null;
type Scenario = "dashboard" | "canvas" | "selected" | "settings" | "history" | "assistant";

function IconButton({ label, children, onClick, active = false, disabled = false }: { label: string; children: ReactNode; onClick?: () => void; active?: boolean; disabled?: boolean }) {
  return <Button variant={active ? "secondary" : "ghost"} size="icon" aria-label={label} title={label} onClick={onClick} disabled={disabled}>{children}</Button>;
}

function Preview() {
  const [boards, setBoards] = useState(initialBoards);
  const [boardId, setBoardId] = useState("demo-0");
  const [page, setPage] = useState<"dashboard" | "canvas">("dashboard");
  const [scenario, setScenario] = useState<Scenario>("dashboard");
  const [dark, setDark] = useState(false);
  const [compact, setCompact] = useState(false);
  const [rail, setRail] = useState<Rail>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [referenceIds, setReferenceIds] = useState<string[]>([]);
  const [prompt, setPrompt] = useState("");
  const [ai, setAi] = useState(false);
  const [edit, setEdit] = useState(false);
  const [tool, setTool] = useState("select");
  const [zoom, setZoom] = useState(80);
  const [settings, setSettings] = useState<Partial<GenerateImageInput>>({ size: "1024x1024", n: 1, model: "demo-image", outputFormat: "png", quality: "auto" });
  const [template, setTemplate] = useState(false);
  const [dialog, setDialog] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasRedo, setHasRedo] = useState(false);
  const [assistantMessage, setAssistantMessage] = useState("");
  const [minimap, setMinimap] = useState(false);
  const [paramsOpen, setParamsOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeBoard = boards.find(board => board.id === boardId) ?? boards[0];
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const demo = (name: string) => toast(`${name}：此处仅演示入口，不操作真实数据。`);
  function openBoard(id: string) { setBoardId(id); setPage("canvas"); setScenario("canvas"); setSelected(null); setRail(null); }
  function rename(id: string, name: string) { setBoards(current => current.map(board => board.id === id ? { ...board, name } : board)); }
  function createBoard() { const id = `demo-${crypto.randomUUID()}`; setBoards(current => [{ id, name: "未命名画板", imageCount: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, ...current]); toast("已在预览中创建空画板"); }
  function duplicate(id: string) { const board = boards.find(item => item.id === id); if (board) setBoards(current => [{ ...board, id: `demo-${crypto.randomUUID()}`, name: `${board.name} 副本` }, ...current]); }
  function chooseScenario(value: string) {
    if (!value) return;
    const next = value as Scenario; setScenario(next); setPage(next === "dashboard" ? "dashboard" : "canvas");
    setRail(next === "history" ? "history" : next === "assistant" ? "assistant" : null);
    setSelected(next === "selected" ? 0 : null); setEdit(false); setParamsOpen(next === "settings"); setAi(next === "assistant");
  }
  function addReference(image: GeneratedImage) { setReferenceIds(current => current.includes(image.id) ? current : [...current, image.id].slice(0, 4)); }
  function simulateGeneration() {
    if (!prompt.trim() || loading) return;
    if (ai) { setAssistantMessage(prompt); setPrompt(""); return; }
    setLoading(true); timer.current = setTimeout(() => { setLoading(false); toast("演示结束：未调用模型，输入内容已保留。"); }, 1100);
  }
  const controls = <>
    <ReferencePicker boardImages={canvasImages} referenceCount={referenceIds.length} referencedNodeIds={new Set(referenceIds)} atLimit={referenceIds.length >= 4} onAddCanvasReference={addReference} onReferenceFiles={() => demo("上传参考图")} showLabel />
    <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><Library data-icon="inline-start" />模版</Button></DropdownMenuTrigger><DropdownMenuContent side="top" align="start"><DropdownMenuGroup><DropdownMenuItem onSelect={() => setTemplate(true)}>产品摄影 · 演示模版</DropdownMenuItem><DropdownMenuItem onSelect={() => setTemplate(false)}>不使用模版</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => setDialog("模版库")}>打开模版库</DropdownMenuItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu>
    <ProviderPicker providers={providers} activeProviderId="demo" creditStatus={null} creditLoading={false} requiredCredits={0} showLabel onSelect={(_, model) => setSettings(current => ({ ...current, model: model ?? "demo-image" }))} onManage={() => setDialog("模型管理")} />
    <GenerationSettingsPicker provider={providers[0]} size={settings.size ?? "1024x1024"} count={settings.n ?? 1} quality={settings.quality} model={settings.model ?? "demo-image"} workflowMode="generate" outputFormat={settings.outputFormat} delivery={settings.delivery} onOutputChange={patch => setSettings(current => ({ ...current, ...patch }))} transparentBackground={settings.background === "transparent"} maxCount={4} onSizeChange={size => setSettings(current => ({ ...current, size }))} onCountChange={n => setSettings(current => ({ ...current, n }))} onQualityChange={quality => setSettings(current => ({ ...current, quality }))} onTransparentBackgroundChange={enabled => setSettings(current => ({ ...current, background: enabled ? "transparent" : "auto" }))} />
  </>;
  return <div className="detail-preview">
    <div className="detail-frame">
      {page === "dashboard" ? <>
        <aside className={cn("detail-sidebar", compact && "is-compact")} aria-label="工作台导航">
          <div className="detail-brand"><img src={logo} alt="" /><strong>Iterlay</strong><IconButton label={compact ? "展开侧边栏" : "收起侧边栏"} onClick={() => setCompact(!compact)}>{compact ? <PanelLeftOpen /> : <PanelLeftClose />}</IconButton></div>
          <Button className="detail-create" onClick={() => setDialog("创作助手")}><Bot data-icon="inline-start" /><span>创作助手</span></Button>
          <nav aria-label="库导航">{[["画板库", Grid2X2], ["素材库", Images], ["模版库", Library], ["灵感", ImagePlus]].map(([label, Icon]) => { const NavIcon = Icon as typeof Images; return <button type="button" className={cn("detail-nav", label === "画板库" && "is-active")} key={String(label)} title={String(label)} onClick={() => label === "画板库" ? setPage("dashboard") : setDialog(String(label))}><NavIcon /><span>{String(label)}</span>{label === "画板库" && <small>{boards.length}</small>}</button>; })}</nav>
          <section className="detail-recents" aria-label="最近画板"><div className="detail-section-label"><span>最近画板</span><span>{Math.min(boards.length, 4)}</span></div>{boards.slice(0, 4).map((board, index) => <div className={cn("detail-recent", board.id === boardId && "is-current")} key={board.id}><button type="button" onClick={() => openBoard(board.id)} title={board.name}>{board.thumbnailDataUrl ? <img src={board.thumbnailDataUrl} alt="" /> : <Images />}<span><strong>{board.name}</strong><small>{index === 0 ? "刚刚更新" : "今天"}</small></span></button>{board.id === "demo-1" ? <BoardGenerationStatus tasks={tasks} /> : <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`管理画板 ${board.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuGroup><DropdownMenuItem onSelect={() => { rename(board.id, `${board.name} · 已重命名`); }}>重命名（演示）</DropdownMenuItem><DropdownMenuItem onSelect={() => duplicate(board.id)}>创建副本</DropdownMenuItem><DropdownMenuItem onSelect={() => demo("导出 .itb")}>导出 .itb</DropdownMenuItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu>}</div>)}</section>
          <div className="detail-sidebar-bottom">{[["CLI 与 Agent", Terminal], ["回收站", Trash2], ["检查更新", RefreshCw], ["设置", Settings]].map(([label, Icon]) => { const EntryIcon = Icon as typeof Settings; return <button type="button" className="detail-nav" key={String(label)} title={String(label)} onClick={() => setDialog(String(label))}><EntryIcon /><span>{String(label)}</span>{label === "回收站" && <small>2</small>}</button>; })}</div>
        </aside>
        <main className="detail-library"><BoardLibrary boards={boards} activeBoardId={boardId} activeBoardGenerations={tasks} onOpenBoard={openBoard} onPrefetchBoard={() => undefined} onCreateBoard={createBoard} onRenameBoard={rename} onDuplicateBoard={duplicate} onDeleteBoard={async id => { setBoards(current => current.filter(board => board.id !== id)); }} onExportBoard={() => demo("导出 .itb")} onImportBoard={async () => { demo("导入 .itb"); }} onImportBoardFiles={async () => { demo("拖入 .itb"); }} onClose={() => openBoard(boardId)} /></main>
      </> : <div className="detail-canvas">
        <TopBar historyOpen={rail === "history"} commentOpen={rail === "comment"} commentsEnabled boardName={activeBoard?.name ?? "未命名画板"} activeBoardId={boardId} boards={boards} onOpenLibrary={() => chooseScenario("dashboard")} onOpenBoard={openBoard} onPrefetchBoard={() => undefined} onCreateBoard={createBoard} onRenameBoard={name => rename(boardId, name)} canBatchDownload onBatchDownload={() => demo("批量下载图片")} onExportBoard={() => demo("导出 .itb")} canUndo={!hasRedo} canRedo={hasRedo} onUndo={() => { setHasRedo(true); toast("撤销状态演示"); }} onRedo={() => { setHasRedo(false); toast("重做状态演示"); }} onToggleHistory={() => setRail(rail === "history" ? null : "history")} galleryAvailable galleryShortcutEnabled={dialog === null} onOpenGallery={() => setDialog("画廊")} onToggleComment={() => setRail(rail === "comment" ? null : "comment")} onOpenImageTrash={() => setDialog("图片回收站")} onOpenShortcutHelp={() => setDialog("画板快捷键")} onReplayTour={() => demo("重播新手引导")} />
        <div className="detail-canvas-body">
          <div className="detail-stage" onClick={() => setSelected(null)}>
            <div className="detail-canvas-tools" role="toolbar" aria-label="画布工具">{[["select", "选择 (V)", MousePointer2], ["pan", "平移 (H)", Hand], ["image", "生成图片", ImagePlus], ["video", "生成视频", Video], ["text", "添加文本", Type], ["code", "添加 Canvas", Code2], ["fit", "适应画布", Maximize]].map(([key, label, Icon]) => { const ToolIcon = Icon as typeof Images; return <IconButton key={String(key)} label={String(label)} active={tool === key} onClick={() => { setTool(String(key)); if (key !== "select" && key !== "pan") demo(String(label)); }}><ToolIcon /></IconButton>; })}<DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="更多画布工具"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent side="right"><DropdownMenuGroup><DropdownMenuItem onSelect={() => demo("新建漫剧项目")}>新建漫剧项目</DropdownMenuItem><DropdownMenuItem onSelect={() => setDialog("插件工具")}>插件工具</DropdownMenuItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu></div>
            <div className="detail-artwork">
              <div className="detail-board-label">产品摄影</div>
              <div className={cn("detail-image main-image", selected === 0 && "is-selected")}>
                {selected === 0 && <div className="detail-image-actions" onClick={event => event.stopPropagation()} role="toolbar" aria-label="图片操作"><Button variant="ghost" size="sm" onClick={() => { setEdit(true); setPrompt("保留灯体造型，将背景换为温暖的室内光线"); }}>编辑</Button><Button variant="ghost" size="sm" onClick={() => addReference(canvasImages[0])}>加入参考</Button><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="更多图片操作"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuGroup>{[["创建副本", Copy], ["下载原图", ArrowDownToLine], ["切图", Scissors], ["保存为模版", Library], ["查看详情", Info], ["删除图片", Trash2]].map(([label, Icon]) => { const ActionIcon = Icon as typeof Images; return <DropdownMenuItem key={String(label)} onSelect={() => label === "查看详情" ? setRail("details") : demo(String(label))}><ActionIcon />{String(label)}</DropdownMenuItem>; })}</DropdownMenuGroup></DropdownMenuContent></DropdownMenu></div>}
                <button type="button" onClick={event => { event.stopPropagation(); setSelected(0); }} aria-label="选中主图"><img src={[lamp, sage, dusk][version]} alt="AURA 灯具产品摄影" /><Badge className="detail-source" variant="secondary">上传</Badge>{selected === 0 && <><i className="handle top-left" /><i className="handle top-right" /><i className="handle bottom-left" /><i className="handle bottom-right" /></>}</button>
                {selected === 0 && <div className="detail-versions" onClick={event => event.stopPropagation()}>{[lamp, sage, dusk].map((src, i) => <button type="button" key={src} onClick={() => setVersion(i)} aria-label={`切换版本 ${i + 1}`} aria-pressed={version === i}><img src={src} alt={`版本 ${i + 1}`} /><span>v{i + 1}</span></button>)}<IconButton label="分离全部版本" onClick={() => demo("分离全部版本")}><Expand /></IconButton></div>}
              </div>
              <button type="button" className={cn("detail-image side-image", selected === 1 && "is-selected")} aria-label="选中鼠尾草绿背景图片" onClick={event => { event.stopPropagation(); setSelected(1); }}><img src={sage} alt="鼠尾草绿背景的台灯" /></button>
              <button type="button" className={cn("detail-image lower-image", selected === 2 && "is-selected")} aria-label="选中黄昏背景图片" onClick={event => { event.stopPropagation(); setSelected(2); }}><img src={dusk} alt="黄昏背景的台灯" /></button>
              <div className="detail-canvas-note"><strong>AURA</strong><p>柔和的光，自然的材质。</p><p>奶白 / 鼠尾草绿 / 磨砂铝</p></div>
            </div>
            <div className="detail-viewport" onClick={event => event.stopPropagation()}><IconButton label="缩小画布" onClick={() => setZoom(Math.max(25, zoom - 10))}><Minus /></IconButton><Popover><PopoverTrigger asChild><Button variant="ghost" size="sm">{zoom}%<ChevronDown data-icon="inline-end" /></Button></PopoverTrigger><PopoverContent side="top" className="detail-small-popover"><Button variant="ghost" onClick={() => setZoom(100)}>100%</Button><Button variant="ghost" onClick={() => setZoom(80)}>适应画布</Button><Button variant="ghost" onClick={() => setMinimap(!minimap)}>{minimap ? "隐藏" : "显示"}缩略图</Button></PopoverContent></Popover><IconButton label="放大画布" onClick={() => setZoom(Math.min(200, zoom + 10))}><Plus /></IconButton><IconButton label="适应画布" onClick={() => setZoom(80)}><Maximize /></IconButton></div>
            {minimap && <div className="detail-minimap">{[lamp, sage, dusk].map(src => <img src={src} alt="画布缩略图" key={src} />)}</div>}
            <div className="detail-shortcut-hint">空格拖动平移 · ⌘ + 滚轮缩放</div>
            {rail !== "history" && <section className="detail-prompt" aria-label="生成输入" onClick={event => event.stopPropagation()}>
              <div className="detail-prompt-heading"><PromptModeSwitch enabled={ai} onChange={value => { setAi(value); if (value) setRail("assistant"); else if (rail === "assistant") setRail(null); }} /><div className="detail-task-state"><Loader2 /><span>1 项生成中 · 演示</span></div><IconButton label={rail === "assistant" ? "收起助手" : "打开助手"} active={rail === "assistant"} onClick={() => { setAi(true); setRail(rail === "assistant" ? null : "assistant"); }}><MessageSquare /></IconButton></div>
              {edit && <div className="detail-edit-banner"><img src={lamp} alt="正在编辑的图片" /><span>编辑当前图片</span><Button variant="ghost" size="sm" onClick={() => demo("高级编辑")}>高级编辑</Button><IconButton label="退出编辑" onClick={() => setEdit(false)}><X /></IconButton></div>}
              {referenceIds.length > 0 && <div className="detail-reference-strip">{referenceIds.map(id => <div key={id}><img src={canvasImages.find(image => image.id === id)?.dataUrl ?? lamp} alt="参考图" /><button type="button" aria-label="移除参考图" onClick={() => setReferenceIds(current => current.filter(value => value !== id))}><X /></button></div>)}<span>{referenceIds.length}/4 张参考图</span></div>}
              {template && <div className="detail-template-line"><Library /><span>产品摄影 · 演示模版</span><IconButton label="移除模版" onClick={() => setTemplate(false)}><X /></IconButton></div>}
              <textarea aria-label={ai ? "发送给创作助手" : "图片描述"} placeholder={ai ? "聊聊你想创作的画面…" : "描述想生成的画面…"} value={prompt} onChange={event => setPrompt(event.target.value)} onKeyDown={event => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); simulateGeneration(); } }} />
              <div className="detail-prompt-bottom"><div className="detail-prompt-controls">{controls}<DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="创作模式"><Grid2X2 /></Button></DropdownMenuTrigger><DropdownMenuContent side="top"><DropdownMenuGroup><DropdownMenuItem onSelect={() => demo("通用创作")}>通用创作</DropdownMenuItem><DropdownMenuItem onSelect={() => demo("UI 设计")}>UI 设计</DropdownMenuItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu></div><span className="detail-generation-summary">{settings.size?.replace("x", "×")} · {settings.n} 张</span><Button size="sm" disabled={!prompt.trim() || loading} onClick={simulateGeneration}>{loading ? <Loader2 className="animate-spin" /> : <ArrowUp data-icon="inline-start" />}{loading ? "演示中" : ai ? "发送" : edit ? "应用修改" : `生成 ${settings.n} 张`}</Button></div>
            </section>}
          </div>
          {rail && <aside className="detail-rail" aria-label={rail === "assistant" ? "创作助手" : rail === "history" ? "历史记录" : rail === "details" ? "图片详情" : "评论"}><div className="detail-rail-header"><strong>{rail === "assistant" ? "创作助手" : rail === "history" ? "历史记录" : rail === "details" ? "图片详情" : "评论"}</strong>{rail === "history" && <Badge variant="secondary">3</Badge>}<span /><IconButton label="关闭面板" onClick={() => setRail(null)}><X /></IconButton></div>
            {rail === "history" ? <div className="detail-rail-scroll"><div className="detail-rail-subhead"><span>当前画板</span><Button variant="ghost" size="sm" onClick={() => demo("清空历史")}>清空</Button></div>{[{ title: "为台灯制作鼠尾草绿背景的产品摄影", status: "已生成", image: sage }, { title: "保留灯体，增加黄昏室内光线", status: "已生成 · 交付待处理", image: dusk }, { title: "生成新的产品拍摄角度", status: "失败", image: lamp }].map((job, i) => <article className="detail-history" key={job.title}><div><Badge variant="secondary">{job.status}</Badge><time>今天 13:{42 - i * 12}</time></div><img src={job.image} alt="生成历史缩略图" /><p>{job.title}</p><small>演示图像服务 · {i === 0 ? "1024×1024" : "原图已保留"}</small><div className="detail-history-actions"><Button variant="ghost" size="sm" onClick={() => { setPrompt(job.title); setRail(null); }}>复用提示词</Button>{i === 1 && <Button variant="ghost" size="sm" onClick={() => demo("本地重试交付")}>重试交付</Button>}{i === 2 && <Button variant="ghost" size="sm" onClick={() => demo("重试任务")}>重试</Button>}</div></article>)}</div> : rail === "assistant" ? <><div className="detail-rail-subhead"><Button variant="ghost" size="sm" onClick={() => setAssistantMessage("")}><Plus data-icon="inline-start" />新对话</Button><IconButton label="助手会话历史" onClick={() => demo("助手会话历史")}><History /></IconButton><IconButton label="助手停靠位置" onClick={() => demo("助手可拖动、停靠两侧和收起")}><PanelLeftOpen /></IconButton></div><div className="detail-assistant-content"><p className="detail-assistant-user">想让这组台灯图保持统一的材质和光线。</p><p>可以沿用主图的磨砂金属与柔和暖光，再分别探索背景。</p><p>建议保留灯体结构，只调整场景、背景色和光照方向。</p><div className="detail-assistant-suggestions"><button type="button" onClick={() => setPrompt("帮我调整背景与光线")}>调整背景与光线<ArrowRight /></button><button type="button" onClick={() => setPrompt("帮我整理完整提示词")}>整理完整提示词<ArrowRight /></button></div>{assistantMessage && <><p className="detail-assistant-user">{assistantMessage}</p><p>这是预设回复演示，没有调用模型。可以将建议内容放回生成输入。</p></>}<Button variant="outline" size="sm" onClick={() => { setPrompt("台灯产品摄影，保留磨砂铝灯体与乳白灯罩，鼠尾草绿背景，柔和暖光，克制的自然阴影。"); setAi(false); setRail(null); }}>应用到生成输入</Button></div></> : rail === "details" ? <div className="detail-rail-scroll"><img className="detail-info-image" src={lamp} alt="当前图片" /><h3>原图</h3><dl><dt>尺寸</dt><dd>1024 × 1024</dd><dt>格式</dt><dd>JPEG</dd><dt>版本</dt><dd>3 个版本</dd><dt>来源</dt><dd>上传</dd></dl><Button variant="outline" onClick={() => demo("导出原图")}>导出原图</Button></div> : <div className="detail-rail-scroll"><p>评论功能启用时显示此入口。</p><p className="detail-comment">主图的光线可以再柔和一点。<small>演示评论 · 刚刚</small></p><Button variant="outline" size="sm" onClick={() => demo("将评论交给 Agent")}>交给 Agent 修改</Button></div>}
          </aside>}
        </div>
      </div>}
    </div>
    <footer className="detail-review"><div className="detail-review-title"><strong>A · 细节补齐版</strong><span>演示数据</span></div><ToggleGroup type="single" value={scenario} onValueChange={chooseScenario} aria-label="预览场景">{[["dashboard", "Dashboard"], ["canvas", "画板"], ["selected", "选中图片"], ["settings", "生成设置"], ["history", "历史"], ["assistant", "AI 助手"]].map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}</ToggleGroup><div className="detail-review-end"><IconButton label={dark ? "切换浅色" : "切换深色"} onClick={() => setDark(!dark)}>{dark ? <Sun /> : <Moon />}</IconButton><Button variant="ghost" size="sm" onClick={() => setShowNotes(true)}>补回了什么</Button><a href="baseline-preview.html">第一版 A/B</a></div></footer>
    <Dialog open={showNotes} onOpenChange={setShowNotes}><DialogContent className="detail-notes"><DialogHeader><DialogTitle>A · 细节补齐清单</DialogTitle><DialogDescription>保留简洁外观，把原有入口、状态和展开层级补回。独立预览，不读写 App。</DialogDescription></DialogHeader><table><tbody>{[["Dashboard", "创作助手、画板/素材/模版/灵感、最近画板与生成状态、CLI 与 Agent、回收站数量、更新与设置。"], ["画板管理", "复用当前 BoardLibrary：导入、新建、数量、全部/空画板、搜索快捷键、排序、卡片/列表、重命名、副本、导出、删除确认。"], ["画板顶栏", "复用当前 TopBar：切换与重命名、撤销/重做、历史、画廊、评论（启用时）、图片回收站、快捷键、下载/导出。"], ["画布工具", "选择、平移、图片、视频、文本、Canvas、适应画布、漫剧/插件入口；图片选中操作与版本切换、缩略图。"], ["生成输入", "AI/普通切换、参考图、模版、模型、尺寸/张数/格式、本地交付、高级编辑、任务状态；空输入与生成中状态。"], ["展开面板", "历史的成功/交付待处理/失败状态；助手建议、会话入口与应用提示词。"], ["边界", "画板库与顶栏菜单沿用真实组件；其他场景为可点击的布局演示。示例模型与任务不是用户配置；在线分享在当前源码中关闭，不添加虚构入口。"]].map(([title, content]) => <tr key={title}><th>{title}</th><td>{content}</td></tr>)}</tbody></table></DialogContent></Dialog>
    <Dialog open={dialog !== null} onOpenChange={open => !open && setDialog(null)}><DialogContent><DialogHeader><DialogTitle>{dialog}</DialogTitle><DialogDescription>此入口已保留；本次只预览 dashboard 和画板布局，不操作真实数据。</DialogDescription></DialogHeader>{dialog === "画廊" ? <div className="detail-gallery">{[lamp, sage, dusk].map(src => <img src={src} key={src} alt="画廊演示图片" />)}</div> : dialog === "画板快捷键" ? <dl className="detail-keyboard"><dt>平移</dt><dd>空格 + 拖动</dd><dt>缩放</dt><dd>⌘ + 滚轮</dd><dt>撤销 / 重做</dt><dd>⌘Z / ⇧⌘Z</dd><dt>适应画布</dt><dd>⇧1</dd><dt>画廊</dt><dd>G</dd></dl> : <p className="detail-dialog-note">正式界面沿用现有功能。这次只调整入口样式和信息层级。</p>}</DialogContent></Dialog>
    <Dialog open={paramsOpen} onOpenChange={setParamsOpen}><DialogContent className="detail-settings-summary"><DialogHeader><DialogTitle>生成设置 · 细节预览</DialogTitle><DialogDescription>实际参数弹层可从底部滑杆图标打开；这里说明恢复的配置内容。</DialogDescription></DialogHeader><div className="detail-settings-map"><p><strong>原生输出</strong><span>PNG / JPEG / WebP、尺寸、质量、透明背景、数量</span></p><p><strong>本地交付</strong><span>保留原图，独立设置目标格式、尺寸与缩放方式</span></p><p><strong>按能力显示</strong><span>SVG / GIF 等选项按真实模型能力与验证状态出现</span></p></div><Button onClick={() => { setParamsOpen(false); requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.detail-prompt-controls button[aria-label="生成设置"]')?.click()); }}>打开真实参数弹层</Button></DialogContent></Dialog>
    <Toaster position="top-center" theme={dark ? "dark" : "light"} />
  </div>;
}

createRoot(document.getElementById("root")!).render(<I18nProvider><ReactFlowProvider><Preview /></ReactFlowProvider></I18nProvider>);
