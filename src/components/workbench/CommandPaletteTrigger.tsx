import { Search } from "lucide-react";
import { useUiText } from "@/i18n";
import { getCommandPaletteShortcut } from "@/lib/command-palette";
import { cn } from "@/lib/utils";

export function CommandPaletteTrigger({ onClick, compact = false, className }: {
  onClick: () => void;
  compact?: boolean;
  className?: string;
}): React.ReactElement {
  const uiText = useUiText();
  const shortcut = getCommandPaletteShortcut();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={uiText("搜索画板与命令")}
      aria-keyshortcuts={shortcut.ariaKeyShortcuts}
      aria-haspopup="dialog"
      title={`${uiText("命令面板")} (${shortcut.label})`}
      className={cn("flex h-8 shrink-0 items-center gap-2 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none [-webkit-app-region:no-drag]", className)}
    >
      <Search aria-hidden className="size-3.5 shrink-0" />
      {!compact ? <><span className="min-w-0 flex-1 truncate text-left">{uiText("搜索画板与命令")}</span><kbd className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-sans text-[10px]">{shortcut.label}</kbd></> : null}
    </button>
  );
}
