// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAssistantPanelLayout } from "../src/features/assistant/use-assistant-panel-layout";
import { ASSISTANT_PANEL_SIZE_STORAGE_KEY } from "../src/lib/assistant-panel-size";
import { ASSISTANT_DOCK_LAYOUT_STORAGE_KEY } from "../src/lib/assistant-panel-docking";
import type { AssistantSurface } from "../shared/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function setup(assistantAvailable = true) {
  let layout!: ReturnType<typeof useAssistantPanelLayout>;
  let openAssistant!: () => void;
  const onChange = vi.fn(async () => null);
  const root = createRoot(document.createElement("div"));
  function Harness({ boardId, surface }: { boardId: string; surface: AssistantSurface }) {
    const [open, setOpen] = useState(false);
    openAssistant = () => setOpen(true);
    layout = useAssistantPanelLayout({ boardId, assistantSurface: surface, assistantAvailable, assistantOpen: open, rightRailOpen: false, onAssistantDockLayoutChange: onChange });
    return createElement("div", { ref: layout.assistantPanelRef });
  }
  const render = async (boardId: string, surface: AssistantSurface = "canvas-prompt") => { await act(async () => root.render(createElement(Harness, { boardId, surface }))); };
  await render("one");
  vi.spyOn(layout.assistantPanelRef.current!, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 100, 400, 400));
  const target = document.createElement("button");
  target.setPointerCapture = vi.fn(); target.hasPointerCapture = () => true; target.releasePointerCapture = vi.fn();
  const event = (x: number, y: number, id = 1) => ({ button: 0, isPrimary: true, pointerId: id, clientX: x, clientY: y, currentTarget: target, target, preventDefault: vi.fn(), stopPropagation: vi.fn() }) as unknown as React.PointerEvent<HTMLButtonElement>;
  return { layout: () => layout, render, onChange, event, target, open: async () => { await act(async () => openAssistant()); }, unmount: async () => { await act(async () => root.unmount()); } };
}
describe("assistant panel layout controller", () => {
  it("keeps an explicitly minimized editor floating across conversation and viewport changes, and restores its sidebar", async () => {
    const preference = JSON.stringify({ side: "left", width: 360 });
    localStorage.setItem(ASSISTANT_DOCK_LAYOUT_STORAGE_KEY, preference);
    const harness = await setup();
    try {
      await harness.render("one", "canvas-edit");
      await act(async () => harness.layout().setEditingAssistantPresentation(true));
      expect(harness.layout().assistantDockSide).toBeNull();
      expect(harness.layout().assistantDockCollapsed).toBe(false);
      expect(harness.onChange).toHaveBeenLastCalledWith(null);
      await harness.open();
      await act(async () => window.dispatchEvent(new Event("resize")));
      expect(harness.layout().assistantDockSide).toBeNull();
      await act(async () => harness.layout().setEditingAssistantPresentation(false));
      expect(harness.layout().assistantDockSide).toBe("right");
      expect(localStorage.getItem(ASSISTANT_DOCK_LAYOUT_STORAGE_KEY)).toBe(preference);
      await act(async () => harness.layout().setEditingAssistantPresentation(true));
      await harness.render("one");
      expect(harness.layout().assistantDockSide).toBe("left");
      await harness.render("one", "canvas-edit");
      expect(harness.layout().assistantDockSide).toBe("right");
    } finally { await harness.unmount(); }
  });
  it("docks image editing on the right with AI disabled and restores the ordinary board layout on exit", async () => {
    const preference = JSON.stringify({ side: "left", width: 360 });
    localStorage.setItem(ASSISTANT_DOCK_LAYOUT_STORAGE_KEY, preference);
    const harness = await setup(false);
    try {
      await harness.render("one", "canvas-edit");
      expect(harness.layout().assistantDockSide).toBe("right");
      expect(harness.layout().assistantDockCollapsed).toBe(false);
      expect(harness.onChange).toHaveBeenLastCalledWith({ side: "right", width: 360 });
      expect(localStorage.getItem(ASSISTANT_DOCK_LAYOUT_STORAGE_KEY)).toBe(preference);
      await harness.render("one");
      expect(harness.layout().assistantDockSide).toBeNull();
      expect(harness.onChange).toHaveBeenLastCalledWith(null);
    } finally { await harness.unmount(); }
  });
  it("restores the saved left sidebar after leaving image editing with a conversation open", async () => {
    localStorage.setItem(ASSISTANT_DOCK_LAYOUT_STORAGE_KEY, JSON.stringify({ side: "left", width: 360 }));
    const harness = await setup();
    try {
      await harness.open();
      await harness.render("one", "canvas-edit");
      expect(harness.layout().assistantDockSide).toBe("right");
      await harness.render("one");
      expect(harness.layout().assistantDockSide).toBe("left");
    } finally { await harness.unmount(); }
  });
  it("falls back to floating on narrow windows and redocks when the editing viewport widens", async () => {
    const harness = await setup();
    try {
      await harness.render("one", "canvas-edit");
      vi.stubGlobal("innerWidth", 640);
      await act(async () => window.dispatchEvent(new Event("resize")));
      expect(harness.layout().assistantDockSide).toBeNull();
      vi.stubGlobal("innerWidth", 1158);
      await act(async () => window.dispatchEvent(new Event("resize")));
      expect(harness.layout().assistantDockSide).toBe("right");
    } finally { await harness.unmount(); }
  });
  it("resizes the floating panel, persists its dimensions, and releases pointer capture", async () => {
    const harness = await setup();
    try {
      await act(async () => harness.layout().startAssistantResize("se", harness.event(500, 500)));
      await act(async () => harness.layout().resizeAssistant(harness.event(550, 530)));
      expect(harness.layout().assistantSize).toEqual({ width: 450, height: 430 });
      await act(async () => harness.layout().endAssistantResize(harness.event(550, 530)));
      expect(JSON.parse(localStorage.getItem(ASSISTANT_PANEL_SIZE_STORAGE_KEY)!)).toEqual({ width: 450, height: 430 });
      expect(harness.target.releasePointerCapture).toHaveBeenCalledWith(1);
    } finally { await harness.unmount(); }
  });
  it("invalidates an unfinished resize when switching boards", async () => {
    const harness = await setup();
    try {
      await act(async () => harness.layout().startAssistantResize("se", harness.event(500, 500)));
      await harness.render("two");
      await act(async () => harness.layout().resizeAssistant(harness.event(600, 600)));
      expect(harness.layout().assistantSize).toBeNull();
      expect(harness.layout().fusionAnchor).toBeNull();
    } finally { await harness.unmount(); }
  });
  it("restores dock preferences and preserves keyboard resizing, collapse and expand callbacks", async () => {
    localStorage.setItem(ASSISTANT_DOCK_LAYOUT_STORAGE_KEY, JSON.stringify({ side: "left", width: 360 }));
    const harness = await setup();
    try {
      expect(harness.layout().assistantDockSide).toBeNull();
      expect(harness.onChange).toHaveBeenLastCalledWith(null);
      await harness.open();
      expect(harness.layout().assistantDockSide).toBe("left");
      await act(async () => harness.layout().handleAssistantDockResizeKeyDown({ key: "ArrowRight", shiftKey: false, preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLButtonElement>));
      expect(harness.layout().assistantDockWidth).toBe(376);
      expect(harness.onChange).toHaveBeenLastCalledWith({ side: "left", width: 376 });
      await act(async () => harness.layout().collapseDockedAssistant({ detail: 1, currentTarget: harness.target } as unknown as React.MouseEvent<HTMLButtonElement>));
      expect(harness.layout().assistantDockCollapsed).toBe(true);
      expect(harness.onChange).toHaveBeenLastCalledWith(null);
      await act(async () => harness.layout().expandDockedAssistant());
      expect(harness.layout().assistantDockCollapsed).toBe(false);
      expect(harness.onChange).toHaveBeenLastCalledWith({ side: "left", width: 376 });
    } finally { await harness.unmount(); }
    expect(harness.onChange).toHaveBeenLastCalledWith(null);
  });
});
