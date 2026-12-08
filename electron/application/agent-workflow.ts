import { readFile } from "node:fs/promises";
import path from "node:path";
import { MutationQueue, writeJsonAtomic } from "../storage/atomic-json.js";
import type { BoardStore } from "../storage/board-store.js";
import type { AssetStore } from "../storage/asset-store.js";
import { isBoardImageNode } from "../../shared/types.js";
import { resolveImageVersion } from "../../shared/image-delivery.js";
import { agentBoardLink, type AgentContext, type AgentCreativeSession, type AgentImageSource, type AgentSelectionInput, type AgentSessionTaskInput, type CreateAgentSessionInput } from "../../shared/agent-workflow.js";

/** 工作区拥有持久创作记录；当前选择只属于本次 App 运行，重启后不冒充实时选择。 */
export class AgentWorkflow {
  private readonly file: string;
  private readonly queue = new MutationQueue();
  private selection: AgentSelectionInput = { boardId: null, nodeIds: [] };
  private readonly observedTasks = new Set<string>();
  constructor(directory: string, private readonly boards: BoardStore, private readonly assets: AssetStore, private readonly desktop = true) {
    this.file = path.join(directory, "agent-creative-sessions.json");
  }
  async select(input: AgentSelectionInput): Promise<void> {
    if (!input || input.boardId !== null && typeof input.boardId !== "string" || !Array.isArray(input.nodeIds)
      || input.nodeIds.length > 100 || input.nodeIds.some(id => typeof id !== "string" || !id || id.length > 256)) throw new Error("画板选择无效。");
    this.selection = { boardId: input.boardId, nodeIds: [...new Set(input.nodeIds)] };
  }
  async context(input?: { boardId?: string; nodeIds?: string[] }): Promise<AgentContext> {
    const boardId = input?.boardId ?? this.selection.boardId;
    const nodeIds = input?.nodeIds ?? (boardId === this.selection.boardId ? this.selection.nodeIds : []);
    if (!boardId) return { boardId: null, selectedNodeIds: [], images: [], capturedAt: new Date().toISOString() };
    if (!Array.isArray(nodeIds) || nodeIds.length > 100 || nodeIds.some(id => typeof id !== "string")) throw new Error("图片选择无效。");
    const board = await this.boards.getBoard(boardId);
    if (!board) throw new Error("所选画板不存在，请重新选择。");
    const images = board.nodes.filter(isBoardImageNode).filter(node => nodeIds.includes(node.id)).map(node => {
      const version = node.versions?.[node.activeVersion ?? node.versions.length - 1];
      return { nodeId: node.id, sourcePath: version?.imagePath ?? node.imagePath,
        sourceVersionId: version?.jobId ?? node.jobId, title: node.title,
        width: version?.width ?? node.width, height: version?.height ?? node.height,
        previewUrl: this.assets.toAssetUrl(version?.imagePath ?? node.imagePath), link: this.desktop ? agentBoardLink(board.id, node.id) : undefined };
    });
    return { boardId, boardName: board.name, selectedNodeIds: [...nodeIds], images, capturedAt: new Date().toISOString() };
  }
  async create(input: CreateAgentSessionInput): Promise<AgentCreativeSession> {
    if (!input || typeof input.boardId !== "string" || !input.boardId || input.boardId.length > 256
      || input.instruction !== undefined && (typeof input.instruction !== "string" || input.instruction.length > 100_000)
      || input.title !== undefined && (typeof input.title !== "string" || input.title.length > 200)) throw new Error("创作记录参数无效。");
    const context = await this.context({ boardId: input.boardId, nodeIds: input.nodeIds ?? [] });
    const sources = input.sources ?? context.images;
    if (!Array.isArray(sources) || sources.length > 100) throw new Error("固定源图片无效。");
    const board = await this.boards.getBoard(input.boardId);
    const pinned: AgentImageSource[] = [];
    for (const source of sources) {
      const node = board?.nodes.find(node => node.id === source.nodeId);
      if (!node || !isBoardImageNode(node)) throw new Error("选中的源图片已移除，请重新选择。");
      const version = resolveImageVersion(node, { imagePath: source.sourcePath, jobId: source.sourceVersionId });
      if (!await this.assets.isReadable(version.imagePath)) throw new Error("固定源图片不可读取。");
      pinned.push({ nodeId: node.id, sourcePath: version.imagePath, sourceVersionId: version.jobId, title: node.title,
        width: version.width ?? node.width, height: version.height ?? node.height,
        previewUrl: this.assets.toAssetUrl(version.imagePath), link: this.desktop ? agentBoardLink(input.boardId, node.id) : undefined });
    }
    const now = new Date().toISOString();
    const session: AgentCreativeSession = { id: crypto.randomUUID(), boardId: input.boardId, boardName: context.boardName ?? "",
      title: input.title?.trim() || input.instruction?.trim().slice(0, 60) || context.boardName || "创作记录",
      instruction: input.instruction?.trim() ?? "", sources: pinned, createdAt: now, updatedAt: now, tasks: [] };
    return this.queue.run(async () => { const sessions = await this.read(); sessions.push(session); await writeJsonAtomic(this.file, sessions); return session; });
  }
  private async read(): Promise<AgentCreativeSession[]> {
    try { const value: unknown = JSON.parse(await readFile(this.file, "utf8")); if (!Array.isArray(value)) throw new Error("创作记录格式无效。"); return value; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
  }
  async list(boardId?: string): Promise<AgentCreativeSession[]> {
    await this.queue.idle();
    return (await this.read()).filter(session => !boardId || session.boardId === boardId)
      .map(session => ({ ...session, tasks: session.tasks.map(task => ({ ...task,
        needsStatusCheck: !["succeeded", "completed", "failed", "cancelled"].includes(task.status) && !this.observedTasks.has(task.id)
      })) })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async get(id: string): Promise<AgentCreativeSession> {
    const session = (await this.list()).find(session => session.id === id);
    if (!session) throw new Error("创作记录不存在，请核对工作区和编号。");
    return session;
  }
  async record(input: AgentSessionTaskInput): Promise<void> {
    const task = input?.task;
    if (!task || typeof input.sessionId !== "string" || typeof task.id !== "string" || !task.id || task.id.length > 256
      || !["image", "video"].includes(task.kind) || typeof task.boardId !== "string"
      || !["running", "queued", "submitting", "submitted", "processing", "generating", "post_processing", "recovering", "succeeded", "completed", "failed", "cancelled", "unknown", "interrupted"].includes(task.status)
      || typeof task.createdAt !== "string") throw new Error("创作任务记录无效。");
    for (const paths of [task.nodeIds, task.paths, task.originalPaths ?? [], task.exportedPaths ?? []]) {
      if (!Array.isArray(paths) || paths.length > 100 || paths.some(value => typeof value !== "string" || value.length > 4096)) throw new Error("创作任务路径无效。");
    }
    await this.queue.run(async () => {
      const sessions = await this.read(); const session = sessions.find(item => item.id === input.sessionId);
      if (!session || session.boardId !== task.boardId) throw new Error("任务不属于这次创作的画板。");
      const previous = session.tasks.find(item => item.id === task.id);
      const saved = { id: task.id, kind: task.kind, boardId: task.boardId, status: task.status, createdAt: task.createdAt,
        jobId: task.jobId, providerId: task.providerId, model: task.model, nodeIds: [...task.nodeIds], paths: [...task.paths],
        originalPaths: task.originalPaths, exportedPaths: [...new Set([...(previous?.exportedPaths ?? []), ...(task.exportedPaths ?? [])])],
        deliveryStatus: task.deliveryStatus, error: task.error?.slice(0, 10_000) };
      session.tasks = previous ? session.tasks.map(item => item.id === task.id ? saved : item) : [...session.tasks, saved];
      session.updatedAt = new Date().toISOString();
      await writeJsonAtomic(this.file, sessions);
      this.observedTasks.add(task.id);
    });
  }
}
