import { describe, expect, it } from "vitest";
import type { BoardDetail, BoardSavePayload } from "../shared/types";
import { reconcileBoardSave } from "../src/features/boards/reconcile-board-save";

describe("合并保存期间的两端编辑", () => {
  it("保留保存期间新建的连线以及节点的尺寸修改", () => {
    const nodes = [
      { id: "text", type: "text" as const, text: "原文", x: 0, y: 0, displayWidth: 240, displayHeight: 80 },
      { id: "other", type: "text" as const, text: "另一个", x: 300, y: 0 }
    ];
    const saved = { id: "board", name: "画板", createdAt: "", updatedAt: "", nodes, connections: [], images: {} } as BoardDetail;
    const submitted: BoardSavePayload = { id: "board", nodes, connections: [] };
    const connection = { id: "local-edge", source: "text", target: "other" };
    const merged = reconcileBoardSave(saved, submitted, {
      images: [], workflowNodes: nodes,
      positions: { text: { x: 100, y: 0, width: 420, height: 180 } },
      connections: [connection]
    } as Parameters<typeof reconcileBoardSave>[2]);
    expect(merged.workflowNodes[0]).toMatchObject({ x: 100, displayWidth: 420, displayHeight: 180 });
    expect(merged.connections).toEqual([connection]);
  });
});
