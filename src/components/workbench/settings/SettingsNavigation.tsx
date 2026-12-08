import { Bot, Cpu, Image, Layers, LayoutDashboard, Plug, Monitor, FolderOpen, BellRing, SlidersHorizontal, Sparkles, Workflow } from "lucide-react";
import { Button } from "@heroui/button";
import { cn } from "@/lib/utils";
import { useI18n, useUiText } from "@/i18n";
import type { Section } from "./provider-settings-components";
import "./settings-navigation.css";

const boardPages = [
  { name: "生成与输入", icon: Sparkles },
  { name: "画板工具", icon: LayoutDashboard },
  { name: "图片操作", icon: Image },
  { name: "画布显示与性能", icon: Layers },
  { name: "版本管理", icon: Workflow }
] as const;

export type BoardSettingsPage = (typeof boardPages)[number]["name"];
export type SystemSettingsPage = "appearance" | "storage" | "notifications";

export function useSystemSettingsPages() {
  const { t } = useI18n();
  const uiText = useUiText();
  return {
    appearance: { label: t("settings.appearance"), icon: Monitor },
    storage: { label: t("settings.storage"), icon: FolderOpen },
    notifications: { label: uiText("通知与更新"), icon: BellRing }
  };
}

export function SettingsNavigation({ section, boardPage, systemPage, panelId, onSection, onBoardPage, onSystemPage }: {
  section: Section;
  boardPage: BoardSettingsPage;
  systemPage: SystemSettingsPage;
  panelId: string;
  onSection: (section: Section) => void;
  onBoardPage: (page: BoardSettingsPage) => void;
  onSystemPage: (page: SystemSettingsPage) => void;
}): React.ReactElement {
  const { t } = useI18n();
  const uiText = useUiText();
  const systemPages = useSystemSettingsPages();
  const groups = [
    {
      id: "board",
      title: t("settings.board.title"),
      items: boardPages.map(({ name, icon }) => ({
        id: name, label: uiText(name), icon, active: section === "board" && boardPage === name,
        onPress: () => onBoardPage(name)
      }))
    },
    {
      id: "ai",
      title: uiText("AI 设置"),
      items: [
        { id: "provider", label: uiText("模型与服务"), icon: Cpu, active: section === "provider", onPress: () => onSection("provider") },
        { id: "assistant", label: uiText("创作助手"), icon: Bot, active: section === "ai", onPress: () => onSection("ai") },
        { id: "permissions", label: uiText("助手能力"), icon: SlidersHorizontal, active: section === "pi-agent", onPress: () => onSection("pi-agent") },
        { id: "coding-agent", label: uiText("Coding Agent"), icon: Plug, active: section === "agent", onPress: () => onSection("agent") }
      ]
    },
    {
      id: "system",
      title: t("settings.system.title"),
      items: (Object.keys(systemPages) as SystemSettingsPage[]).map((page) => ({
        id: page, ...systemPages[page], active: section === "system" && systemPage === page,
        onPress: () => onSystemPage(page)
      }))
    }
  ];

  function renderItem({ id, icon: Icon, label, active, onPress }: (typeof groups)[number]["items"][number]): React.ReactElement {
    return <Button
      key={id}
      type="button"
      disableRipple
      disableAnimation
      aria-controls={panelId}
      aria-current={active ? "page" : undefined}
      className={cn("settings-nav-item", active && "settings-nav-item--active")}
      onPress={onPress}
    >
      <Icon aria-hidden="true" />
      <span>{label}</span>
    </Button>;
  }

  return <nav className="settings-navigation" aria-label={t("settings.categories")}>
    {groups.map(({ id, title, items }) => <div className="settings-navigation-group" role="group" aria-label={title} key={id}>
      <div className="settings-navigation-group-title" aria-hidden="true">{title}</div>
      {items.map(renderItem)}
    </div>)}
  </nav>;
}
