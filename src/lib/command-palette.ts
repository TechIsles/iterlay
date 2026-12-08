import { isMacLikePlatform } from "@/lib/assistant-shortcut";

interface PaletteShortcutInput {
  key: string;
  code?: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat?: boolean;
  isComposing?: boolean;
}

export function getCommandPaletteShortcut(platform = typeof navigator === "undefined" ? "" : navigator.platform) {
  return isMacLikePlatform(platform)
    ? { label: "⌘ K", ariaKeyShortcuts: "Meta+K" }
    : { label: "Ctrl K", ariaKeyShortcuts: "Control+K" };
}

export function matchesCommandPaletteShortcut(
  event: PaletteShortcutInput,
  platform = typeof navigator === "undefined" ? "" : navigator.platform
): boolean {
  return (isMacLikePlatform(platform) ? event.metaKey : event.ctrlKey)
    && (event.code === "KeyK" || event.key.toLowerCase() === "k")
    && !event.altKey && !event.shiftKey && !event.repeat && !event.isComposing;
}

function normalize(text: string): string {
  return text.normalize("NFKC").toLocaleLowerCase().trim();
}

/** 空查询保留最近使用顺序；有查询时优先完整名称和名称前缀。 */
export function filterPaletteCommands<T extends { label: string; keywords?: string }>(commands: readonly T[], query: string): T[] {
  const normalized = normalize(query);
  if (!normalized) return [...commands];
  const tokens = normalized.split(/\s+/u);
  return commands.map((command) => {
    const label = normalize(command.label);
    const haystack = `${label} ${normalize(command.keywords ?? "")}`;
    const score = !tokens.every((token) => haystack.includes(token)) ? -1
      : label === normalized ? 3 : label.startsWith(normalized) ? 2 : label.includes(normalized) ? 1 : 0;
    return { command, score };
  }).filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score)
    .map(({ command }) => command);
}
