import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { ArrowDown, ArrowUp, CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUiText } from "@/i18n";
import { filterPaletteCommands } from "@/lib/command-palette";
import { cn } from "@/lib/utils";

export interface PaletteCommand {
  id: string;
  label: string;
  group: "boards" | "navigation" | "actions";
  icon: LucideIcon;
  keywords?: string;
  detail?: string;
  thumbnail?: string;
  shortcut?: string;
  disabled?: boolean;
  onSelect: () => void;
  onPrefetch?: () => void;
}

const GROUP_LABELS = { boards: "最近画板", navigation: "前往", actions: "常用操作" } as const;

/** 每次打开独立挂载，查询和选择不会泄漏到下次打开。 */
export function CommandPalette({ commands, onOpenChange }: {
  commands: PaletteCommand[];
  onOpenChange: (open: boolean) => void;
}): React.ReactElement {
  const uiText = useUiText();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef(document.activeElement);
  const executed = useRef(false);
  const composing = useRef(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const matches = filterPaletteCommands(commands, query);
  const groupOrder = [...new Set(matches.map((command) => command.group))];
  const visible = groupOrder.flatMap((group) => {
    const items = matches.filter((command) => command.group === group);
    return group === "boards" && !query.trim() ? items.slice(0, 6) : items;
  });
  const selectable = visible.filter((command) => !command.disabled);
  const selected = selectable.find((command) => command.id === selectedId) ?? selectable[0];
  const activeId = selected?.id;
  const optionId = (command: PaletteCommand): string => `${listId}-${command.id}`;

  useEffect(() => {
    if (!activeId) return;
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [activeId]);

  function execute(command: PaletteCommand): void {
    if (command.disabled || executed.current) return;
    executed.current = true;
    // 同步移除焦点陷阱，保留原点击的用户激活状态供文件选择器使用。
    flushSync(() => onOpenChange(false));
    command.onSelect();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    // 面板内的按键不能继续触发底层画板的撤销、切换和删除。
    event.stopPropagation();
    if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const offset = event.key === "ArrowDown" ? 1 : -1;
      const current = selectable.findIndex((command) => command.id === selected?.id);
      const next = selectable[(current + offset + selectable.length) % selectable.length];
      if (next) setSelectedId(next.id);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (selected) execute(selected);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="flex max-h-[min(560px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[560px] flex-col gap-0 overflow-hidden border-0 p-0 shadow-2xl"
        overlayClassName="bg-background/65"
        onOpenAutoFocus={(event) => { event.preventDefault(); inputRef.current?.focus(); }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!executed.current && previousFocus.current instanceof HTMLElement && previousFocus.current.isConnected) {
            previousFocus.current.focus({ preventScroll: true });
          }
        }}
        onEscapeKeyDown={(event) => {
          if (composing.current || event.isComposing || event.keyCode === 229) event.preventDefault();
        }}
        onKeyDown={handleKeyDown}
      >
        <DialogTitle className="sr-only">{uiText("命令面板")}</DialogTitle>
        <DialogDescription className="sr-only">{uiText("搜索画板、跳转页面或执行常用操作。")}</DialogDescription>
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
          <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <Input
            ref={inputRef}
            role="combobox"
            aria-label={uiText("搜索画板与命令")}
            aria-expanded
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={selected ? optionId(selected) : undefined}
            autoComplete="off"
            spellCheck={false}
            value={query}
            placeholder={uiText("搜索画板或输入命令…")}
            className="h-9 min-w-0 border-0 bg-transparent px-1 shadow-none caret-foreground selection:bg-accent focus-visible:bg-muted/40 focus-visible:ring-0"
            onChange={(event) => { setQuery(event.target.value); setSelectedId(null); }}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
          />
          <button type="button" onClick={() => onOpenChange(false)} aria-label={uiText("关闭命令面板")} className="h-8 min-w-10 shrink-0 rounded px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring motion-reduce:transition-none">Esc</button>
        </div>
        <div ref={listRef} id={listId} role="listbox" aria-label={uiText("搜索结果")} className="min-h-0 overflow-y-auto overscroll-contain p-1.5 [scrollbar-color:hsl(var(--border))_transparent] [scrollbar-width:thin]">
          {visible.length === 0 ? <div role="status" className="px-4 py-10 text-center text-sm text-muted-foreground">{uiText("没有找到匹配项，试试其他关键词。")}</div> : null}
          {groupOrder.map((group) => {
            const items = visible.filter((command) => command.group === group);
            if (items.length === 0) return null;
            return <div key={group} role="group" aria-label={uiText(group === "boards" && query.trim() ? "画板" : GROUP_LABELS[group])}>
              <div aria-hidden className="px-2.5 pb-1 pt-2.5 text-[11px] font-medium text-muted-foreground">{uiText(group === "boards" && query.trim() ? "画板" : GROUP_LABELS[group])}</div>
              {items.map((command) => {
                const Icon = command.icon;
                return <div
                  key={command.id}
                  id={optionId(command)}
                  role="option"
                  aria-selected={selected?.id === command.id}
                  aria-disabled={command.disabled || undefined}
                  onPointerMove={() => { if (!command.disabled) setSelectedId(command.id); }}
                  onPointerEnter={command.onPrefetch}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => execute(command)}
                  className={cn("flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-[13px] transition-colors motion-reduce:transition-none", selected?.id === command.id ? "bg-accent text-accent-foreground" : "text-foreground", command.disabled && "cursor-default text-muted-foreground opacity-50")}
                >
                  {command.thumbnail ? <img src={command.thumbnail} alt="" className="size-7 shrink-0 rounded object-cover" /> : <span className="flex size-7 shrink-0 items-center justify-center rounded bg-muted/60"><Icon aria-hidden className="size-3.5" /></span>}
                  <span className="min-w-0 flex-1 truncate">{command.label}</span>
                  {command.detail ? <span className="max-w-[35%] shrink-0 truncate text-[11px] text-muted-foreground">{command.detail}</span> : null}
                  {command.shortcut ? <kbd className="shrink-0 font-sans text-[10px] text-muted-foreground">{command.shortcut}</kbd> : null}
                </div>;
              })}
            </div>;
          })}
        </div>
        <div className="flex shrink-0 items-center gap-4 border-t border-border px-4 py-2 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1"><ArrowUp aria-hidden className="size-3" /><ArrowDown aria-hidden className="size-3" />{uiText("选择")}</span>
          <span className="flex items-center gap-1"><CornerDownLeft aria-hidden className="size-3" />{uiText("执行")}</span>
          <span role="status" aria-live="polite" className="ml-auto tabular-nums">{uiText("{{ui:0}} 个结果", [visible.length])}</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
