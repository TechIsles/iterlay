// @vitest-environment jsdom
import { act, createElement, useState, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Plus } from "lucide-react";
import { CommandPalette, type PaletteCommand } from "../src/components/workbench/CommandPalette";
import { WorkbenchCommandPalette } from "../src/components/workbench/WorkbenchCommandPalette";
import { loadUiTextCatalog } from "../src/i18n/ui-text";
import { I18nProvider } from "../src/i18n";
import type { BoardSummary } from "@shared/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  localStorage.clear();
  document.documentElement.lang = "zh-CN";
  vi.restoreAllMocks();
});

async function mount(element: React.ReactElement): Promise<void> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(element));
}

function input(): HTMLInputElement { return document.querySelector<HTMLInputElement>('[role="combobox"]')!; }
function options(): HTMLElement[] { return [...document.querySelectorAll<HTMLElement>('[role="option"]')]; }
async function search(value: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), value);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = input() ?? window): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  await act(async () => { target.dispatchEvent(event); });
  return event;
}
function command(id: string, overrides: Partial<PaletteCommand> = {}): PaletteCommand {
  return { id, label: id, group: "actions", icon: Plus, onSelect: vi.fn(), ...overrides };
}
async function palette(commands: PaletteCommand[]): Promise<void> {
  function Harness() {
    const [open, setOpen] = useState(true);
    return open ? createElement(CommandPalette, { commands, onOpenChange: setOpen }) : null;
  }
  await mount(createElement(Harness));
}
function workbenchProps(overrides: Partial<ComponentProps<typeof WorkbenchCommandPalette>> = {}): ComponentProps<typeof WorkbenchCommandPalette> {
  return {
    open: false, onOpenChange: vi.fn(), enabled: true, boards: [], canvasActive: false, historyOpen: false,
    onOpenBoard: vi.fn(), onPrefetchBoard: vi.fn(), onOpenLibrary: vi.fn(), onCreateBoard: vi.fn(),
    onImportBoard: vi.fn(), onExportBoard: vi.fn(), onOpenSettings: vi.fn(), onOpenModels: vi.fn(),
    onOpenCodingAgent: vi.fn(), onToggleHistory: vi.fn(), onOpenImageTrash: vi.fn(), onOpenShortcuts: vi.fn(), ...overrides
  };
}

describe("命令面板键盘交互", () => {
  it("自动聚焦，方向键跳过禁用项并循环选择，回车只执行一次", async () => {
    const first = command("新建画板");
    const last = command("设置");
    await palette([first, command("导出画板", { disabled: true }), last]);
    expect(document.activeElement).toBe(input());
    expect(input().getAttribute("aria-activedescendant")).toBe(options()[0].id);
    await press("ArrowDown");
    expect(options()[2].getAttribute("aria-selected")).toBe("true");
    await press("ArrowDown");
    expect(options()[0].getAttribute("aria-selected")).toBe("true");
    await press("ArrowUp");
    await press("Enter");
    expect(last.onSelect).toHaveBeenCalledOnce();
    expect(first.onSelect).not.toHaveBeenCalled();
    expect(input()).toBeNull();
  });

  it("查询变化后重选首项，无结果和全禁用时回车不执行", async () => {
    const first = command("新建画板");
    const second = command("设置");
    await palette([first, second, command("导出画板", { disabled: true })]);
    await press("ArrowDown");
    await search("新建");
    expect(options()).toHaveLength(1);
    expect(options()[0].getAttribute("aria-selected")).toBe("true");
    await search("不存在");
    expect(options()).toHaveLength(0);
    expect(document.body.textContent).toContain("没有找到匹配项");
    await press("ArrowDown");
    await press("Enter");
    await search("导出");
    await press("Enter");
    expect(first.onSelect).not.toHaveBeenCalled();
    expect(second.onSelect).not.toHaveBeenCalled();
    expect(input()).not.toBeNull();
  });

  it("中文选词回车不执行命令，面板内快捷键不会传到画板", async () => {
    const action = command("设置");
    await palette([action]);
    const canvasKeys = vi.fn();
    window.addEventListener("keydown", canvasKeys);
    try {
      await press("Enter", { isComposing: true });
      await press("z", { ctrlKey: true });
      await press("Delete");
      expect(action.onSelect).not.toHaveBeenCalled();
      expect(canvasKeys).not.toHaveBeenCalled();
    } finally { window.removeEventListener("keydown", canvasKeys); }
  });

  it("Esc 关闭后把焦点还给之前的输入框", async () => {
    const editor = document.createElement("input");
    document.body.append(editor);
    editor.focus();
    try {
      await palette([command("设置")]);
      await press("Escape");
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
      expect(input()).toBeNull();
      expect(document.activeElement).toBe(editor);
    } finally { editor.remove(); }
  });

  it("鼠标点击只执行对应命令，关闭时保留目标操作的焦点", async () => {
    const target = document.createElement("input");
    document.body.append(target);
    const action = command("设置", { onSelect: vi.fn(() => target.focus()) });
    try {
      await palette([action]);
      await act(async () => options()[0].click());
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
      expect(action.onSelect).toHaveBeenCalledOnce();
      expect(document.activeElement).toBe(target);
    } finally { target.remove(); }
  });
});

describe("全局命令入口", () => {
  it("在输入框中用 Ctrl K 打开，再次按下关闭，每次打开清空搜索", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return createElement(WorkbenchCommandPalette, workbenchProps({ open, onOpenChange: setOpen }));
    }
    const editor = document.createElement("textarea");
    document.body.append(editor);
    editor.focus();
    try {
      await mount(createElement(Harness));
      expect((await press("k", { code: "KeyK", ctrlKey: true }, editor)).defaultPrevented).toBe(true);
      await search("设置");
      await press("k", { code: "KeyK", ctrlKey: true });
      expect(input()).toBeNull();
      await press("k", { code: "KeyK", ctrlKey: true }, editor);
      expect(input().value).toBe("");
    } finally { editor.remove(); }
  });

  it("模态对话框或禁用状态下不会打开命令面板", async () => {
    const props = workbenchProps();
    await mount(createElement(WorkbenchCommandPalette, props));
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    document.body.append(dialog);
    try {
      await press("k", { ctrlKey: true }, window);
      expect(props.onOpenChange).not.toHaveBeenCalled();
    } finally { dialog.remove(); }
    await act(async () => root?.render(createElement(WorkbenchCommandPalette, { ...props, enabled: false })));
    await press("k", { ctrlKey: true }, window);
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });

  it("搜索可找到第六个之后的画板，并沿用画板打开回调", async () => {
    const boards: BoardSummary[] = Array.from({ length: 12 }, (_, i) => ({
      id: String(i), name: i === 0 ? "深海海报" : `项目 ${i}`, imageCount: i, createdAt: "2026-12-01T00:00:00Z", updatedAt: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`
    }));
    const props = workbenchProps({ open: true, boards });
    await mount(createElement(WorkbenchCommandPalette, props));
    expect(document.querySelectorAll('[role="group"][aria-label="最近画板"] [role="option"]')).toHaveLength(6);
    await search("深海");
    expect(options()).toHaveLength(1);
    await press("Enter");
    expect(props.onOpenBoard).toHaveBeenCalledWith("0");
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("页面跳转与新建操作使用现有入口，画板专属操作按上下文禁用", async () => {
    const props = workbenchProps({ open: true });
    await mount(createElement(WorkbenchCommandPalette, props));
    await search("素材");
    await press("Enter");
    expect(props.onOpenLibrary).toHaveBeenCalledWith("assets");
    // 模拟上层关闭后重新打开。
    await act(async () => root?.render(createElement(WorkbenchCommandPalette, { ...props, open: false })));
    await act(async () => root?.render(createElement(WorkbenchCommandPalette, props)));
    await search("导出");
    expect(options()[0].getAttribute("aria-disabled")).toBe("true");
    await press("Enter");
    expect(props.onExportBoard).not.toHaveBeenCalled();
    await search("新建");
    await press("Enter");
    expect(props.onCreateBoard).toHaveBeenCalledOnce();
  });

  it("英文界面完整翻译，并且保留中文搜索别名", async () => {
    await loadUiTextCatalog();
    localStorage.setItem("iterlay:language", "en-US");
    const props = workbenchProps({ open: true });
    await mount(createElement(I18nProvider, null, createElement(WorkbenchCommandPalette, props)));
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toMatch(/[\u4e00-\u9fff]/u);
    expect(input().placeholder).toBe("Search boards or type a command…");
    await search("新建");
    expect(options()).toHaveLength(1);
    await press("Enter");
    expect(props.onCreateBoard).toHaveBeenCalledOnce();
  });
});
