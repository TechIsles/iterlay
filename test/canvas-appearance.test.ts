import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { normalizeCanvasColor, normalizeCanvasTextStyle } from "../shared/canvas-appearance";
import { normalizeBoardNode, type BoardNodeSnapshot, type BoardTextNode } from "../shared/types";
import { BoardStore } from "../electron/storage/board-store";
import { hydrateGeneratedImage, serializeGeneratedImage } from "@/lib/board-node-image";
import { duplicateClipboardImages } from "@/components/canvas/canvas-clipboard";

const temporary: string[] = [];
afterEach(async () => { for (const dir of temporary.splice(0)) await rm(dir, { recursive: true, force: true }); });

describe("通用文字与图片外观", () => {
  it("限制颜色和字号，保留旧节点的默认展示", () => {
    expect(normalizeCanvasColor("#AABBCC")).toBe("#aabbcc");
    expect(normalizeCanvasColor("transparent", true)).toBe("transparent");
    expect(normalizeCanvasColor("url(https://example.com/x)", true)).toBeUndefined();
    expect(normalizeCanvasColor("transparent")).toBeUndefined();
    expect(normalizeCanvasTextStyle({ fontSize: 99999, fontWeight: 700, color: "#AABBCC", textAlign: "center", padding: 99 })).toEqual({ fontSize: 192, fontWeight: 700, color: "#aabbcc", textAlign: "center" });
    expect(normalizeBoardNode({ id: "old", type: "text", text: "提示词", x: 0, y: 0 })).toMatchObject({ text: "提示词", presentation: undefined });
  });

  it("样式经保存、重新加载、整板复制后保留，源版本不变", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "iterlay-appearance-")); temporary.push(dir);
    const store = new BoardStore(dir); const board = await store.createBoard("排版");
    await store.saveBoard({ id: board.id, nodes: [
      { id: "title", type: "text", text: "我的像素数字人\n第二行", presentation: "plain", textStyle: { fontSize: 42, fontWeight: 700, color: "#243a32", textAlign: "center" }, displayWidth: 720, displayHeight: 132, x: 20, y: 10 },
      { id: "avatar", type: "image", imagePath: "/fixture/avatar.svg", jobId: "original", source: "upload", backgroundColor: "#eee8de", x: 20, y: 200, width: 1024, height: 1024 },
      { id: "same-source", type: "image", imagePath: "/fixture/avatar.svg", jobId: "original", source: "upload", backgroundColor: "#d6e9ed", x: 400, y: 200, width: 1024, height: 1024 }
    ] });
    const reopened = await new BoardStore(dir).getBoard(board.id);
    expect(reopened?.nodes[0]).toMatchObject({ presentation: "plain", textStyle: { fontSize: 42, textAlign: "center" }, displayWidth: 720 });
    expect((reopened?.nodes[1] as BoardNodeSnapshot).backgroundColor).toBe("#eee8de");
    expect((reopened?.nodes[2] as BoardNodeSnapshot).backgroundColor).toBe("#d6e9ed");
    const copy = await store.duplicateBoard(board.id);
    expect((copy?.nodes[0] as BoardTextNode).textStyle).toEqual((reopened?.nodes[0] as BoardTextNode).textStyle);
    expect(copy?.nodes[1]).toMatchObject({ imagePath: "/fixture/avatar.svg", jobId: "original", backgroundColor: "#eee8de" });
  });

  it("图片在界面映射、复制粘贴和再次保存时保持独立底色", () => {
    const original: BoardNodeSnapshot = { id: "avatar", type: "image", imagePath: "/a.svg", jobId: "v1", source: "upload", x: 0, y: 0, backgroundColor: "#eee8de" };
    const image = hydrateGeneratedImage(original, { "/a.svg": "asset-url" })!;
    const [copy] = duplicateClipboardImages([{ image, position: { x: 24, y: 24 }, width: 280 }], () => "copy");
    copy.backgroundColor = "#d6e9ed";
    expect(image.backgroundColor).toBe("#eee8de");
    expect(serializeGeneratedImage(copy, { x: 24, y: 24 })).toMatchObject({ id: "copy", imagePath: "/a.svg", jobId: "v1", backgroundColor: "#d6e9ed" });
    expect(original.imagePath).toBe("/a.svg");
  });
});
