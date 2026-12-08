// @vitest-environment jsdom
import { act, createElement, useState, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PromptFusionDock } from "../src/components/workbench/PromptFusionDock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => { vi.useFakeTimers(); localStorage.setItem("iterlay:language", "zh-CN"); });
afterEach(() => { vi.useRealTimers(); localStorage.removeItem("iterlay:language"); });

async function fixture(initial: Partial<ComponentProps<typeof PromptFusionDock>> = {}) {
  const container = document.createElement("div");
  const outside = document.createElement("button");
  document.body.append(container, outside);
  const root = createRoot(container);
  const onStop = vi.fn();
  const onOpenChange = vi.fn();
  const base = {
    autoCollapseToCapsule: true, busy: false, inputDisabled: false,
    assistant: createElement("p", null, "会话保留"), value: "AI 草稿", directValue: "普通草稿", contextImages: [],
    controls: null, directEditor: createElement("textarea", { defaultValue: "普通草稿", "aria-label": "普通提示词" }), directAction: null,
    onValueChange: vi.fn(), onDirectValueChange: vi.fn(), onPromptContextChange: vi.fn(), onSubmit: vi.fn(),
    onStop, onPasteImages: vi.fn(), onPasteCanvasReferences: vi.fn()
  };
  function Harness({ patch }: { patch: Partial<ComponentProps<typeof PromptFusionDock>> }) {
    const [open, setOpen] = useState(false);
    return createElement(PromptFusionDock, { ...base, ...patch, open,
      onOpenChange: (next: boolean) => { setOpen(next); onOpenChange(next); }
    });
  }
  const render = async (patch = initial) => { await act(async () => root.render(createElement(Harness, { patch }))); };
  const tick = async (ms: number) => { await act(async () => vi.advanceTimersByTime(ms)); };
  const pointerOutside = async () => { await act(async () => outside.dispatchEvent(new Event("pointerdown", { bubbles: true }))); };
  const compact = () => container.querySelector(".prompt-fusion")?.getAttribute("data-fusion-capsule") === "true";
  await render();
  return { container, outside, render, tick, pointerOutside, compact, onStop, onOpenChange,
    cleanup: async () => { await act(async () => root.unmount()); container.remove(); outside.remove(); }
  };
}

describe("floating composer status capsule", () => {
  it.each([
    ["透明祖先", (wrapper: HTMLElement) => { wrapper.style.opacity = "0"; wrapper.style.pointerEvents = "none"; }],
    ["隐藏祖先", (wrapper: HTMLElement) => { wrapper.style.display = "none"; }],
    ["辅助技术隐藏状态", (wrapper: HTMLElement) => { wrapper.setAttribute("aria-hidden", "true"); }],
  ] as const)("真正打开的菜单受保护，%s中的菜单不再阻止200ms收缩", async (_name, hide) => {
    const f = await fixture();
    const wrapper = document.createElement("div");
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "下载与导出选项");
    wrapper.append(menu); document.body.append(wrapper);
    try {
      await f.pointerOutside(); await f.tick(300);
      expect(f.compact()).toBe(false);
      hide(wrapper);
      await f.pointerOutside(); await f.tick(199);
      expect(f.compact()).toBe(false);
      await f.tick(1);
      expect(f.compact()).toBe(true);
      expect(f.container.querySelector<HTMLTextAreaElement>('[aria-label="对话规划输入"]')?.value).toBe("AI 草稿");
    } finally { wrapper.remove(); await f.cleanup(); }
  });

  it("内部点击导致焦点落到 body 时仍保持展开，明确点击外部才收起", async () => {
    const f = await fixture();
    const events: string[] = [];
    try {
      const input = f.container.querySelector("textarea")!;
      const panel = f.container.querySelector<HTMLElement>(".prompt-fusion")!;
      panel.addEventListener("focusout", event => events.push(`focusout:${event.relatedTarget === null ? "null" : "target"}`));
      await act(async () => input.focus());
      await act(async () => {
        panel.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
        input.blur();
      });
      expect(events).toEqual(["focusout:null"]);
      expect(document.activeElement).toBe(document.body);
      await f.tick(500);
      expect(f.compact()).toBe(false);
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
    } finally { await f.cleanup(); }
  });

  it("点击安全边缘或在等待期间移回安全区会取消收起", async () => {
    const f = await fixture();
    try {
      const panel = f.container.querySelector<HTMLElement>(".prompt-fusion")!;
      vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(new DOMRect(300, 500, 560, 200));
      await act(async () => f.outside.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 280, clientY: 550 })));
      await f.tick(300);
      expect(f.compact()).toBe(false);
      await f.pointerOutside(); await f.tick(100);
      await act(async () => document.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 870, clientY: 550 })));
      await f.tick(300);
      expect(f.compact()).toBe(false);
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
    } finally { await f.cleanup(); }
  });

  it("弹层打开但未聚焦时保持展开，关闭弹层的那次外部点击不连带收起", async () => {
    const f = await fixture();
    const menu = document.createElement("div");
    menu.setAttribute("role", "dialog");
    menu.dataset.state = "open";
    document.body.append(menu);
    try {
      expect(document.activeElement).toBe(document.body);
      await f.pointerOutside();
      menu.dataset.state = "closed";
      await f.tick(300);
      expect(f.compact()).toBe(false);
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
    } finally { menu.remove(); await f.cleanup(); }
  });

  it("安全区点击带来的焦点变化不会收起，键盘离开到外部控件仍会收起", async () => {
    const f = await fixture();
    try {
      const panel = f.container.querySelector<HTMLElement>(".prompt-fusion")!;
      vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(new DOMRect(300, 500, 560, 200));
      await act(async () => f.outside.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 280, clientY: 550 })));
      await act(async () => f.outside.focus());
      await act(async () => document.dispatchEvent(new Event("pointerup", { bubbles: true })));
      await f.tick(300);
      expect(f.compact()).toBe(false);
      await act(async () => f.container.querySelector("textarea")!.focus());
      await act(async () => f.outside.focus());
      await f.tick(200);
      expect(f.compact()).toBe(true);
    } finally { await f.cleanup(); }
  });

  it("自定义 Portal 内的点击和焦点仍属于创作输入区", async () => {
    const portal = document.createElement("div");
    document.body.append(portal);
    const f = await fixture({ controls: createPortal(createElement("button", null, "自定义弹层按钮"), portal) });
    try {
      await act(async () => {
        portal.querySelector("button")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        portal.querySelector("button")!.focus();
      });
      await f.tick(300);
      expect(f.compact()).toBe(false);
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
    } finally { await f.cleanup(); portal.remove(); }
  });

  it("waits exactly 200ms, keeps the draft mounted, and restores input focus when expanded", async () => {
    const f = await fixture();
    try {
      const input = f.container.querySelector<HTMLTextAreaElement>('[aria-label="对话规划输入"]')!;
      await act(async () => input.focus());
      await f.pointerOutside();
      await f.tick(199);
      expect(f.compact()).toBe(false);
      await f.tick(1);
      expect(f.compact()).toBe(true);
      expect(f.container.querySelector("textarea")).toBe(input);
      expect(input.value).toBe("AI 草稿");
      expect(f.container.querySelector(".prompt-fusion-capsule-status")?.textContent).toBe("草稿已保留");
      expect(f.container.querySelector(".prompt-fusion-composer")?.hasAttribute("inert")).toBe(true);
      await act(async () => f.container.querySelector<HTMLButtonElement>('[aria-label="展开创作输入区"]')!.click());
      await f.tick(20);
      expect(f.compact()).toBe(false);
      expect(document.activeElement).toBe(input);
      expect(f.container.querySelector(".prompt-fusion-composer")?.hasAttribute("inert")).toBe(false);
    } finally { await f.cleanup(); }
  });

  it("cancels pending collapse when focus returns and ignores portaled settings menus", async () => {
    const f = await fixture();
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    const menuItem = document.createElement("button");
    menu.append(menuItem); document.body.append(menu);
    try {
      const input = f.container.querySelector("textarea")!;
      await act(async () => f.outside.focus());
      await f.pointerOutside(); await f.tick(100);
      await act(async () => input.focus()); await f.tick(250);
      expect(f.compact()).toBe(false);
      await act(async () => menuItem.focus());
      await f.tick(300);
      expect(f.compact()).toBe(false);
      menu.remove();
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
    } finally { menu.remove(); await f.cleanup(); }
  });

  it("keeps the editor open during composition and while the window loses focus", async () => {
    const f = await fixture();
    try {
      const input = f.container.querySelector("textarea")!;
      await act(async () => input.dispatchEvent(new Event("compositionstart", { bubbles: true })));
      await f.pointerOutside(); await f.tick(300);
      expect(f.compact()).toBe(false);
      await act(async () => input.dispatchEvent(new Event("compositionend", { bubbles: true })));
      await act(async () => window.dispatchEvent(new Event("blur")));
      await f.tick(300);
      expect(f.compact()).toBe(false);
      await act(async () => window.dispatchEvent(new Event("focus")));
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
    } finally { await f.cleanup(); }
  });

  it("leaves sidebars open and expands a capsule when a confirmation requires attention", async () => {
    const f = await fixture({ dockSide: "right" });
    try {
      await f.pointerOutside(); await f.tick(300);
      expect(f.compact()).toBe(false);
      await f.render({ dockSide: null });
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
      await f.render({ confirmation: createElement("button", null, "确认修改"), inputDisabled: true });
      expect(f.compact()).toBe(false);
      expect(f.container.textContent).toContain("确认修改");
      await f.pointerOutside(); await f.tick(300);
      expect(f.compact()).toBe(false);
    } finally { await f.cleanup(); }
  });

  it("shows actual task counts and completion without claiming success, and keeps stop available", async () => {
    const f = await fixture({ activeTaskCount: 2 });
    try {
      await f.pointerOutside(); await f.tick(200);
      const label = () => f.container.querySelector(".prompt-fusion-capsule-status")?.textContent;
      expect(label()).toBe("2 项任务进行中");
      await f.render({ activeTaskCount: 0 });
      expect(label()).toBe("任务已结束");
      await f.render({ busy: true, activityLabel: "正在分析画面" });
      expect(label()).toBe("正在分析画面");
      await act(async () => f.container.querySelector<HTMLButtonElement>(".prompt-fusion-capsule-stop")!.click());
      expect(f.onStop).toHaveBeenCalledOnce();
      expect(f.compact()).toBe(true);
    } finally { await f.cleanup(); }
  });

  it("retains the direct generation editor and reports missing model configuration", async () => {
    const f = await fixture({ assistantEnabled: false, needsSetup: true });
    try {
      const input = f.container.querySelector('[aria-label="普通提示词"]');
      await f.pointerOutside(); await f.tick(200);
      expect(f.compact()).toBe(true);
      expect(f.container.querySelector(".prompt-fusion-capsule-status")?.textContent).toBe("需要配置模型");
      await act(async () => f.container.querySelector<HTMLButtonElement>(".prompt-fusion-capsule-open")!.click());
      expect(f.container.querySelector('[aria-label="普通提示词"]')).toBe(input);
    } finally { await f.cleanup(); }
  });
});
