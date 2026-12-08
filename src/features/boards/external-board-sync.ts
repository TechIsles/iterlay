import type { BoardData, BoardDetail } from "@shared/types";
import { reconcileBoardSave } from "./reconcile-board-save";

type Current = Parameters<typeof reconcileBoardSave>[2];
export interface ExternalBoardSyncDependencies {
  activeBoardId: () => string | undefined;
  readBoard: (id: string) => Promise<BoardDetail | null>;
  observedBoard: (id: string) => BoardData | undefined;
  pendingSave: () => Promise<void> | null;
  current: () => Current;
  flushInputs?: () => void;
  apply: (detail: BoardDetail, merged: ReturnType<typeof reconcileBoardSave>) => void;
}

/** 串行合并外部快照；读取期间发生的本地编辑在 apply 前重新取值。 */
export class ExternalBoardSync {
  private tail: Promise<void> = Promise.resolve();
  constructor(private readonly dependencies: ExternalBoardSyncDependencies) {}

  update(boardId: string, completedPendingIds: readonly string[] = []): Promise<void> {
    const run = async (): Promise<void> => {
      const d = this.dependencies;
      if (d.activeBoardId() !== boardId) return;
      d.flushInputs?.();
      // 不丢弃 debounce 中的本地编辑；已有保存会通过 revision 合并外部修改。
      await d.pendingSave()?.catch(() => undefined);
      const remote = await d.readBoard(boardId);
      if (!remote || d.activeBoardId() !== boardId) return;
      d.flushInputs?.();
      const base = d.observedBoard(boardId) ?? remote;
      if ((remote.revision ?? 0) < (base.revision ?? 0)) return;
      const current = d.current();
      const removed = new Set(completedPendingIds);
      const previous = new Map(current.images.map((image) => [image.id, image]));
      const merged = reconcileBoardSave(remote, {
        id: boardId, nodes: base.nodes, connections: base.connections
      }, { ...current, images: current.images.filter((image) => !removed.has(image.id)) });
      merged.images = merged.images.map((image) => {
        const before = previous.get(image.id);
        if (before) return JSON.stringify(before) === JSON.stringify(image) ? before : image;
        return { ...image, placementPosition: merged.positions[image.id], preserveViewportOnCreate: true, selectOnCreate: false };
      });
      for (const image of merged.images) {
        if (image.pending && current.positions[image.id]) merged.positions[image.id] = { ...current.positions[image.id], width: current.positions[image.id].width, height: current.positions[image.id].height };
      }
      d.apply(remote, merged);
    };
    const task = this.tail.then(run, run);
    this.tail = task.catch(() => undefined);
    return task;
  }
}
