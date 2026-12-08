import { describe, expect, it, vi } from "vitest";
import { ExternalBoardSync, type ExternalBoardSyncDependencies } from "../src/features/boards/external-board-sync";
import type { BoardDetail } from "../shared/types";

const image = (id: string) => ({ id, path: `${id}.png`, dataUrl: `asset://${id}`, jobId: id, source: "generated" as const });
const node = (id: string, x = 0) => ({ id, type: "image" as const, imagePath: `${id}.png`, jobId: id, source: "generated" as const, x, y: 0 });
const board = (ids: string[], revision = 1): BoardDetail => ({ id: "board", name: "画板", createdAt: "", updatedAt: "", revision,
  nodes: ids.map((id) => node(id)), images: Object.fromEntries(ids.map((id) => [`${id}.png`, `asset://${id}`])), connections: [] });

function fixture() {
  let active = "board";
  let base = board(["one"]);
  let current: ReturnType<ExternalBoardSyncDependencies["current"]> = {
    images: [image("one")], workflowNodes: [], positions: { one: { x: 100, y: 20 } }, connections: []
  };
  const read = vi.fn(async () => board(["one", "new"], 2));
  const apply = vi.fn((remote: BoardDetail, merged: Parameters<ExternalBoardSyncDependencies["apply"]>[1]) => { base = remote; current = merged; });
  const sync = new ExternalBoardSync({ activeBoardId: () => active, readBoard: read, observedBoard: () => base,
    pendingSave: () => null, current: () => current, apply });
  return { sync, read, apply, get current() { return current; }, set current(value) { current = value; }, switchBoard: () => { active = "other"; } };
}

describe("Agent外部变更增量同步", () => {
  it("合并新图时保留本地拖动、原有对象和不抢焦点标记", async () => {
    const f = fixture();
    const original = f.current.images[0];
    await f.sync.update("board");
    expect(f.current.positions.one).toMatchObject({ x: 100, y: 20 });
    expect(f.current.images[0]).toBe(original);
    expect(f.current.images[1]).toMatchObject({ id: "new", preserveViewportOnCreate: true, selectOnCreate: false });
  });
  it("只移除对应任务的占位，保留其他同时进行的任务", async () => {
    const f = fixture();
    f.current.images.push({ ...image("pending-a"), path: "", pending: true }, { ...image("pending-b"), path: "", pending: true });
    await f.sync.update("board", ["pending-a"]);
    expect(f.current.images.map((i) => i.id)).toEqual(["one", "new", "pending-b"]);
  });
  it("读取期间的新操作以最新内存为准", async () => {
    const f = fixture();
    let finish!: (value: BoardDetail) => void;
    f.read.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const task = f.sync.update("board");
    await vi.waitFor(() => expect(f.read).toHaveBeenCalledOnce());
    f.current.positions.one = { x: 700, y: 300 };
    finish(board(["one", "new"], 2));
    await task;
    expect(f.current.positions.one).toMatchObject({ x: 700, y: 300 });
  });
  it("切换画板后忽略迟到响应", async () => {
    const f = fixture();
    f.read.mockImplementationOnce(async () => { f.switchBoard(); return board(["one", "new"], 2); });
    await f.sync.update("board");
    expect(f.apply).not.toHaveBeenCalled();
  });
  it("读取失败不清空当前作品，后续同步仍可继续", async () => {
    const f = fixture();
    f.read.mockRejectedValueOnce(new Error("disk busy"));
    await expect(f.sync.update("board")).rejects.toThrow("disk busy");
    expect(f.current.images).toHaveLength(1);
    await f.sync.update("board");
    expect(f.current.images).toHaveLength(2);
  });
  it("外部删除与本地未保存的独立新增都得到保留", async () => {
    const f = fixture();
    f.current.images.push(image("local"));
    f.read.mockResolvedValueOnce(board(["new"], 2));
    await f.sync.update("board");
    expect(f.current.images.map((i) => i.id)).toEqual(["new", "local"]);
  });
});
