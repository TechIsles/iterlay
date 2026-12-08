// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ReactFlow } from "@xyflow/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextNode } from "@/components/canvas/TextNode";
import { CANVAS_EDITOR_FLUSH_EVENT } from "../shared/types";
import { addImageBackground } from "@/lib/image-background";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver = class { observe(): void {} unobserve(): void {} disconnect(): void {} };
let root: Root | undefined; let container: HTMLElement | undefined;
afterEach(async () => { if (root) await act(async () => root?.unmount()); container?.remove(); root=undefined; container=undefined; vi.restoreAllMocks(); });
function render(data: Record<string, unknown>): void {
  container=document.createElement("div");document.body.append(container);root=createRoot(container);
  act(() => root!.render(createElement(ReactFlow, { nodes:[{ id:"title",type:"textNode",position:{x:0,y:0},selected:true,data }], edges:[], nodeTypes:{textNode:TextNode} })));
}

describe("纯文字节点", () => {
  it("显示排版文字并提交中文草稿，保存前无需失焦", () => {
    const onChange=vi.fn(); render({ text:"原标题",presentation:"plain",textStyle:{fontSize:40,fontWeight:700,color:"#243a32",textAlign:"center"},onChange });
    const view=document.querySelector<HTMLElement>("[data-plain-text-node]")!;
    expect(view.style.fontSize).toBe("40px");expect(view.style.textAlign).toBe("center");
    expect(document.querySelector(".canvas-workflow-node__header")).toBeNull();
    act(() => view.dispatchEvent(new MouseEvent("dblclick",{bubbles:true})));
    const input=document.querySelector<HTMLTextAreaElement>('[aria-label="文字内容"]')!;
    act(() => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value")!.set!.call(input,"新标题\n动作说明");input.dispatchEvent(new Event("input",{bubbles:true})); });
    act(() => window.dispatchEvent(new Event(CANVAS_EDITOR_FLUSH_EVENT)));
    expect(onChange).toHaveBeenLastCalledWith("title","新标题\n动作说明");
  });

  it("修改样式并可切回原有文本卡片", () => {
    const change=vi.fn();render({text:"说明",presentation:"plain",textStyle:{color:"#123456"},onStyleChange:change});
    act(() => document.querySelector<HTMLButtonElement>('[aria-label="加粗"]')!.click());
    expect(change).toHaveBeenLastCalledWith("title",{textStyle:{color:"#123456",fontWeight:700}});
    act(() => document.querySelector<HTMLButtonElement>('[aria-label="显示为文本卡片"]')!.click());
    expect(change).toHaveBeenLastCalledWith("title",expect.objectContaining({presentation:"card",heightMode:"auto"}));
  });
});

describe("带底色导出副本", () => {
  it("给SVG真实viewBox添加最底层矩形，保持中文、路径和原文不变", async () => {
    const source='<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 96 128"><title>我的角色</title><path d="M10 20h5v5z"/></svg>';
    const original='data:image/svg+xml,'+encodeURIComponent(source);
    const result=await addImageBackground(original,"#E3E7EE");
    expect(result.extension).toBe("svg");
    const xml=new TextDecoder().decode(Uint8Array.from(atob(result.dataUrl.split(",")[1]),c=>c.charCodeAt(0)));
    const doc=new DOMParser().parseFromString(xml,"image/svg+xml");
    expect(doc.documentElement.firstElementChild?.localName).toBe("rect");
    expect(doc.querySelector("rect")?.getAttribute("x")).toBe("0");
    expect(doc.documentElement.getAttribute("width")).toBe("96");
    expect(doc.querySelector("svg svg")?.getAttribute("viewBox")).toBe("10 20 96 128");
    expect(doc.querySelector("rect")?.getAttribute("height")).toBe("100%");
    expect(doc.querySelector("rect")?.getAttribute("fill")).toBe("#e3e7ee");
    expect(doc.querySelector("title")?.textContent).toBe("我的角色");
    expect(doc.querySelectorAll("path")).toHaveLength(1);expect(doc.querySelectorAll("image")).toHaveLength(0);
    expect(decodeURIComponent(original.split(",")[1])).toBe(source);
  });
  it("底色覆盖完整viewport，并隔离原图rect样式", async () => {
    const source='<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 100 100"><style>rect{fill:none!important}</style><rect width="100" height="100"/></svg>';
    const result=await addImageBackground('data:image/svg+xml,'+encodeURIComponent(source),"#123456");
    const xml=new TextDecoder().decode(Uint8Array.from(atob(result.dataUrl.split(",")[1]),c=>c.charCodeAt(0)));
    const doc=new DOMParser().parseFromString(xml,"image/svg+xml");
    expect(doc.documentElement.getAttribute("width")).toBe("200");
    expect(doc.documentElement.getAttribute("height")).toBe("100");
    expect(doc.documentElement.hasAttribute("viewBox")).toBe(false);
    const background=doc.documentElement.firstElementChild!;
    expect(background.getAttribute("width")).toBe("100%");
    expect(background.getAttribute("style")).toContain("fill:#123456!important");
    expect(doc.querySelector("svg svg")?.getAttribute("viewBox")).toBe("0 0 100 100");
  });
  it("正确处理SVG物理尺寸，并可使用已有图片尺寸", async () => {
    const source='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10cm" height="10cm"/>');
    const read=async (viewport?: {width:number;height:number}) => {
      const result=await addImageBackground(source,"#ffffff",viewport);
      const xml=new TextDecoder().decode(Uint8Array.from(atob(result.dataUrl.split(",")[1]),c=>c.charCodeAt(0)));
      return new DOMParser().parseFromString(xml,"image/svg+xml").documentElement;
    };
    expect(Number((await read()).getAttribute("width"))).toBeCloseTo(96*10/2.54);
    expect((await read({width:378,height:378})).getAttribute("width")).toBe("378");
  });
  it("拒绝无效颜色、损坏SVG和无尺寸画布", async () => {
    await expect(addImageBackground("data:image/svg+xml,"+encodeURIComponent('<svg/>'),"url(x)")).rejects.toThrow("底色");
    await expect(addImageBackground("data:image/svg+xml,"+encodeURIComponent('<svg>'),"#ffffff")).rejects.toThrow("解析");
    await expect(addImageBackground("data:image/svg+xml,"+encodeURIComponent('<svg/>'),"#ffffff")).rejects.toThrow("尺寸");
  });
});
