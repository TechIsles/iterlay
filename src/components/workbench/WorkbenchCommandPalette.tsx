import { useEffect } from "react";
import { FileDown, FolderOpen, History, Images, Keyboard, LayoutGrid, Lightbulb, Plus, Settings, SlidersHorizontal, Sparkles, Terminal, Trash2, Upload } from "lucide-react";
import { useUiText } from "@/i18n";
import { matchesCommandPaletteShortcut } from "@/lib/command-palette";
import { sortBoardsByRecentUse } from "@shared/board-order";
import type { BoardSummary } from "@shared/types";
import type { LibraryTab } from "./LibraryShell";
import { CommandPalette, type PaletteCommand } from "./CommandPalette";

interface WorkbenchCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enabled: boolean;
  boards: BoardSummary[];
  activeBoardId?: string;
  canvasActive: boolean;
  historyOpen: boolean;
  onOpenBoard: (id: string) => void;
  onPrefetchBoard: (id: string) => void;
  onOpenLibrary: (tab: LibraryTab) => void;
  onCreateBoard: () => void;
  onImportBoard: () => void;
  onExportBoard: () => void;
  onOpenSettings: () => void;
  onOpenModels: () => void;
  onOpenCodingAgent: () => void;
  onToggleHistory: () => void;
  onOpenImageTrash: () => void;
  onOpenShortcuts: () => void;
}

export function WorkbenchCommandPalette(props: WorkbenchCommandPaletteProps): React.ReactElement | null {
  const uiText = useUiText();
  const { open, onOpenChange, enabled } = props;
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent): void {
      if (event.defaultPrevented || !matchesCommandPaletteShortcut(event)) return;
      // 确认框、设置和其他模态窗口保留自己的键盘作用域。
      if (!open && (!enabled || document.querySelector('[role="dialog"]:not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"])'))) return;
      event.preventDefault();
      event.stopPropagation();
      onOpenChange(!open);
    }
    window.addEventListener("keydown", handleShortcut, true);
    return () => window.removeEventListener("keydown", handleShortcut, true);
  }, [open, onOpenChange, enabled]);

  if (!open) return null;
  const commands: PaletteCommand[] = sortBoardsByRecentUse(props.boards).map((board) => ({
    id: `board:${board.id}`,
    label: board.name,
    group: "boards",
    icon: FolderOpen,
    keywords: `画板 board ${board.id}`,
    thumbnail: board.thumbnailDataUrl,
    detail: board.id === props.activeBoardId ? uiText("当前画板") : uiText("{{ui:0}} 张图片", [board.imageCount]),
    onSelect: () => props.onOpenBoard(board.id),
    onPrefetch: () => props.onPrefetchBoard(board.id)
  }));
  const navigation = [
    ["boards", "画板库", "boards library 画板", LayoutGrid],
    ["assets", "素材库", "assets images 素材 图片", Images],
    ["scenes", "模版库", "templates scenes 模板 模版", SlidersHorizontal],
    ["inspiration", "灵感", "inspiration 灵感", Lightbulb],
    ["create", "创作助手", "create assistant chat 创作 助手 对话", Sparkles],
    ["trash", "画板回收站", "trash deleted 回收站 删除的画板", Trash2]
  ] as const;
  for (const [tab, label, keywords, icon] of navigation) {
    commands.push({ id: `navigate:${tab}`, label: uiText(label), keywords, icon, group: "navigation", onSelect: () => props.onOpenLibrary(tab) });
  }
  const actions: PaletteCommand[] = [
    { id: "create-board", label: uiText("新建画板"), keywords: "new create board 新建 创建 画板", icon: Plus, group: "actions", onSelect: props.onCreateBoard },
    { id: "import-board", label: uiText("导入画板"), keywords: "import upload board 导入 画板", icon: Upload, group: "actions", onSelect: props.onImportBoard },
    { id: "settings", label: uiText("设置"), keywords: "settings preferences 设置 偏好", icon: Settings, group: "actions", shortcut: /Mac|iPhone|iPad|iPod/u.test(navigator.platform) ? "⌘ ," : "Ctrl ,", onSelect: props.onOpenSettings },
    { id: "models", label: uiText("配置模型"), keywords: "model provider api 模型 服务 配置", icon: SlidersHorizontal, group: "actions", onSelect: props.onOpenModels },
    { id: "coding-agent", label: uiText("CLI 与 Agent"), keywords: "cli agent coding terminal 终端 编程助手", icon: Terminal, group: "actions", onSelect: props.onOpenCodingAgent },
    { id: "export-board", label: uiText("导出画板"), keywords: "export download board 导出 下载 画板", icon: FileDown, group: "actions", disabled: !props.activeBoardId, onSelect: props.onExportBoard },
    { id: "history", label: uiText(props.historyOpen ? "关闭历史记录" : "打开历史记录"), keywords: "history 历史 记录", icon: History, group: "actions", disabled: !props.canvasActive, onSelect: props.onToggleHistory },
    { id: "image-trash", label: uiText("图片回收站"), keywords: "image trash deleted 图片 回收站", icon: Trash2, group: "actions", disabled: !props.canvasActive, onSelect: props.onOpenImageTrash },
    { id: "shortcuts", label: uiText("画板快捷键"), keywords: "keyboard shortcuts help 快捷键 帮助", icon: Keyboard, group: "actions", onSelect: props.onOpenShortcuts }
  ];
  return <CommandPalette commands={[...commands, ...actions]} onOpenChange={onOpenChange} />;
}
