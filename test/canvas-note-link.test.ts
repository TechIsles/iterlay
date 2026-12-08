import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { canvasNoteTextColor } from "../shared/canvas-appearance";
import { normalizeCanvasLinkUrl } from "../shared/canvas-link";
import {
  normalizeBoardNode,
  type BoardTextNode,
  type BoardLinkNode,
} from "../shared/types";
import { BoardStore } from "../electron/storage/board-store";
import {
  buildBoardArchive,
  parseBoardArchive,
} from "../electron/board-archive";
import { projectCanvasNodes } from "@/components/canvas/canvas-node-projection";
import { getCanvasNodeDefinition } from "@/components/canvas/NodeRegistry";
import { resolveGenerationNodeInput } from "@/components/canvas/canvas-workflow";

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0))
    await rm(dir, { recursive: true, force: true });
});
const nodes: Array<BoardTextNode | BoardLinkNode> = [
  {
    id: "note",
    type: "text",
    presentation: "note",
    title: "设计备注",
    text: "保留侧分短发",
    backgroundColor: "#e3e7ee",
    textStyle: { fontSize: 20 },
    displayWidth: 380,
    displayHeight: 320,
    heightMode: "manual",
    x: 10,
    y: 20,
  },
  {
    id: "link",
    type: "link",
    title: "资料",
    url: "https://example.com/reference",
    description: "参考说明",
    viewMode: "card",
    cardWidth: 420,
    previewWidth: 980,
    previewHeight: 720,
    displayWidth: 420,
    displayHeight: 216,
    x: 450,
    y: 20,
  },
];
describe("便签与链接数据", () => {
  it.each([
    ["#ff0000", "#000000"],
    ["#808080", "#000000"],
    ["#171717", "#f7f4e9"],
    ["#f3e8be", "#554a2d"],
  ])("底色%s使用可读的自动文字色", (background, expected) => {
    expect(canvasNoteTextColor(background)).toBe(expected);
  });

  it("校验主动打开的HTTP(S)地址，拒绝脚本、文件及凭据地址", () => {
    expect(normalizeCanvasLinkUrl(" https://example.com/docs ")).toBe(
      "https://example.com/docs",
    );
    expect(normalizeCanvasLinkUrl("http://localhost:5180/")).toBe(
      "http://localhost:5180/",
    );
    for (const v of [
      "javascript:alert(1)",
      "file:///tmp/x",
      "data:text/html,hi",
      "ftp://example.com",
      "example.com",
      "https://user:pass@example.com",
      "",
    ])
      expect(normalizeCanvasLinkUrl(v)).toBeUndefined();
  });
  it("链接允许保留未完成草稿，但拒绝无效契约字段", () => {
    expect(
      normalizeBoardNode({
        id: "x",
        type: "link",
        url: "尚未写完",
        x: 0,
        y: 0,
      }),
    ).toMatchObject({ type: "link", url: "尚未写完" });
    expect(
      normalizeBoardNode({ id: "x", type: "link", url: 42, x: 0, y: 0 }),
    ).toBeNull();
    expect(
      normalizeBoardNode({
        id: "x",
        type: "link",
        url: "",
        description: 42,
        x: 0,
        y: 0,
      }),
    ).toBeNull();
    expect(
      normalizeBoardNode({
        id: "x",
        type: "link",
        url: "x".repeat(2049),
        x: 0,
        y: 0,
      }),
    ).toBeNull();
  });
  it("便签与链接保存、重载、复制和归档往返保持内容", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "iterlay-notes-links-"));
    dirs.push(dir);
    const store = new BoardStore(dir);
    const b = await store.createBoard("参考");
    await store.saveBoard({ id: b.id, nodes });
    const restored = await new BoardStore(dir).getBoard(b.id);
    expect(restored?.nodes).toMatchObject(nodes);
    const copy = await store.duplicateBoard(b.id);
    expect(copy?.nodes[0]).toMatchObject({
      presentation: "note",
      title: "设计备注",
      backgroundColor: "#e3e7ee",
      heightMode: "manual",
    });
    expect(copy?.nodes[1]).toMatchObject({
      type: "link",
      url: "https://example.com/reference",
      description: "参考说明",
      viewMode: "card", previewWidth: 980, previewHeight: 720,
    });
    const archive = await buildBoardArchive(restored!, [], "test");
    const unpacked = await parseBoardArchive(archive);
    expect(unpacked.board.nodes).toMatchObject(nodes);
  });
  it("预览模式和尺寸字段有明确契约边界", () => {
    const base = { id: "x", type: "link", url: "https://example.com/", x: 0, y: 0 };
    expect(normalizeBoardNode({ ...base, viewMode: "preview", cardWidth: 360, previewWidth: 800, previewHeight: 560 })).toMatchObject({ viewMode: "preview" });
    for (const patch of [{ viewMode: "unknown" }, { previewWidth: 10 }, { previewHeight: 100000 }, { cardWidth: "wide" }]) expect(normalizeBoardNode({ ...base, ...patch })).toBeNull();
  });

  it("渲染为独立创建类型，链接不自动贡献生成上下文", () => {
    const result = projectCanvasNodes({
      previousNodes: [],
      images: [],
      workflowNodes: nodes,
      edges: [],
      bindings: {
        imageData: () => ({
          onCopy: () => {},
          onSave: () => {},
          onUseReference: () => {},
        }),
        textData: (n) => ({ ...n }),
        generationData: () => ({
          prompt: "",
          model: "",
          size: "auto",
          count: 1,
        }),
      },
    });
    expect(result.nodes.map((n) => n.type)).toEqual(["noteNode", "linkNode"]);
    expect(result.nodes[0]).toMatchObject({ width: 380, height: 320 });
    expect(result.nodes[1]).toMatchObject({ width: 420, height: 216 });
    expect(
      getCanvasNodeDefinition("linkNode").resource(result.nodes[1]),
    ).toBeNull();
    const generation = {
      id: "g",
      type: "generationNode",
      position: { x: 900, y: 20 },
      data: { prompt: "本次描述" },
    };
    const input = resolveGenerationNodeInput(
      "g",
      [...result.nodes, generation],
      [
        { id: "n", source: "note", target: "g", data: { kind: "reference" } },
        { id: "l", source: "link", target: "g", data: { kind: "reference" } },
      ],
    );
    expect(input.prompt).toContain("保留侧分短发");
    expect(input.prompt).not.toContain("https://");
  });
});
