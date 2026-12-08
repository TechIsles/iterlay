import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentWorkflow } from "../electron/application/agent-workflow";
import { handoffAgentSession } from "../electron/agent-workflow-handoff";
import { generationOutcome } from "../shared/agent-workflow";
import type { BoardData } from "../shared/types";
import type { BoardStore } from "../electron/storage/board-store";
import type { AssetStore } from "../electron/storage/asset-store";
import { workspaceFixture } from "./helpers/workspace-fixture";
import { parseIterlayDeepLink } from "../shared/deep-link";

const directories: string[] = [];
afterEach(async () => { await Promise.all(directories.splice(0).map(dir => rm(dir, { recursive: true, force: true }))); });
async function fixture(desktop = true) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "iterlay-agent-workflow-")); directories.push(directory);
  const board: BoardData = { id: "board", name: "产品图", createdAt: "2026-12-08", updatedAt: "2026-12-08", nodes: [
    { id: "image", type: "image", imagePath: "/managed/v2.png", jobId: "v2", source: "generated", x: 0, y: 0, activeVersion: 1,
      versions: [{ imagePath: "/managed/v1.png", jobId: "v1", width: 100, height: 200 }, { imagePath: "/managed/v2.png", jobId: "v2", width: 200, height: 100 }] }
  ] };
  const boards = { getBoard: vi.fn(async (id: string) => id === board.id ? board : null) } as unknown as BoardStore;
  const assets = { toAssetUrl: (file: string) => "iterlay-asset://" + file, isReadable: vi.fn(async () => true) } as unknown as AssetStore;
  return { directory, board, boards, assets, service: new AgentWorkflow(directory, boards, assets, desktop) };
}

describe("Agent 选择与持久创作记录", () => {
  it("读取真实选择，不把当前画板或其他图片冒充选中图片", async () => {
    const f = await fixture();
    expect(await f.service.context()).toMatchObject({ boardId: null, images: [] });
    await f.service.select({ boardId: "board", nodeIds: ["image"] });
    expect(await f.service.context()).toMatchObject({ boardId: "board", images: [{ nodeId: "image", sourcePath: "/managed/v2.png", sourceVersionId: "v2", width: 200 }] });
    await f.service.select({ boardId: "board", nodeIds: [] });
    expect((await f.service.context()).images).toEqual([]);
    expect((await new AgentWorkflow(f.directory, f.boards, f.assets).context()).boardId).toBeNull();
  });
  it("未选图片时继续当前画板，保留画板上下文且不自动生成", async () => {
    const f = await fixture();
    const session = await f.service.create({ boardId: "board", nodeIds: [] });
    expect(session).toMatchObject({ boardId: "board", boardName: "产品图", sources: [], instruction: "", tasks: [] });
    const openExternal = vi.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined);
    await handoffAgentSession({ session, agent: "codex", userDataPath: f.directory, cliExecutable: "/app/electron", cliScriptPath: "/app/cli.js", openExternal, openPath: vi.fn() });
    const prompt = new URL(openExternal.mock.calls[0][0] as string).searchParams.get("prompt");
    expect(prompt).toContain("产品图（board）");
    expect(prompt).toContain("等待我给出下一步要求，不提交生成");
  });
  it("固定交接时的旧源版本，后续 App 切换版本不会替换它", async () => {
    const f = await fixture();
    const session = await f.service.create({ boardId: "board", sources: [{ nodeId: "image", sourcePath: "/managed/v1.png", sourceVersionId: "v1" }], instruction: "只改背景" });
    f.board.nodes = [];
    const restored = new AgentWorkflow(f.directory, f.boards, f.assets);
    expect((await restored.get(session.id)).sources[0]).toMatchObject({ sourcePath: "/managed/v1.png", sourceVersionId: "v1", width: 100 });
    await expect(restored.create({ boardId: "board", sources: session.sources })).rejects.toThrow("已移除");
  });
  it("并发记录不丢数据，重启后保留任务、模型和导出路径", async () => {
    const f = await fixture();
    const [a, b] = await Promise.all([f.service.create({ boardId: "board" }), f.service.create({ boardId: "board" })]);
    const task = { id: "request", kind: "image" as const, boardId: "board", status: "succeeded", createdAt: "2026-12-08",
      model: "image-model", providerId: "connection", nodeIds: ["image"], paths: ["/managed/result.png"], exportedPaths: ["/project/hero.png"] };
    await f.service.record({ sessionId: a.id, task: { ...task, apiKey: "never-save-this" } as typeof task });
    const restored = new AgentWorkflow(f.directory, f.boards, f.assets);
    expect((await restored.list()).map(item => item.id).sort()).toEqual([a.id, b.id].sort());
    expect((await restored.get(a.id)).tasks[0]).toMatchObject(task);
    await restored.record({ sessionId: a.id, task: { ...task, exportedPaths: ["/project/hero.jpg"] } });
    expect((await restored.get(a.id)).tasks[0].exportedPaths).toEqual(["/project/hero.png", "/project/hero.jpg"]);
    expect(await readFile(path.join(f.directory, "agent-creative-sessions.json"), "utf8")).not.toContain("never-save-this");
    await expect(f.service.record({ sessionId: a.id, task: { ...task, boardId: "other" } })).rejects.toThrow("不属于");
  });
  it("独立工作区不返回会错误跳到本机 App 的链接", async () => {
    const f = await fixture(false);
    const session = await f.service.create({ boardId: "board", nodeIds: ["image"] });
    expect(session.sources[0].link).toBeUndefined();
  });
  it("后台重启后把旧的未结束记录标为待核对，不冒充实时运行", async () => {
    const f = await fixture(); const session = await f.service.create({ boardId: "board" });
    const task = { id: "unfinished", kind: "image" as const, boardId: "board", status: "running", createdAt: "2026-12-08", nodeIds: [], paths: [] };
    await f.service.record({ sessionId: session.id, task });
    expect((await f.service.get(session.id)).tasks[0].needsStatusCheck).toBe(false);
    const restored = new AgentWorkflow(f.directory, f.boards, f.assets);
    expect((await restored.get(session.id)).tasks[0]).toMatchObject({ status: "running", needsStatusCheck: true });
    await restored.record({ sessionId: session.id, task });
    expect((await restored.get(session.id)).tasks[0].needsStatusCheck).toBe(false);
  });
  it("交接一次打开带上下文的草稿，用户文本不进入可执行 shell", async () => {
    const f = await fixture();
    const instruction = "只改背景 $(touch /tmp/never-run); `echo nope`";
    const session = await f.service.create({ boardId: "board", nodeIds: ["image"], instruction });
    const openExternal = vi.fn<(url: string) => Promise<void>>(async () => undefined), openPath = vi.fn(async () => "");
    const result = await handoffAgentSession({ session, agent: "codex", userDataPath: f.directory,
      cliExecutable: "/App/Electron", cliScriptPath: "/app/cli/main.js", openExternal, openPath });
    const url = new URL(openExternal.mock.calls[0][0]);
    expect(url.hostname).toBe("new"); expect(url.searchParams.get("prompt")).toContain(session.id);
    expect(url.searchParams.get("prompt")).toContain("--session");
    expect(JSON.parse(await readFile(result.contextPath, "utf8")).session.sources[0].sourceVersionId).toBe("v2");
    expect(result.delivery).toBe("draft"); expect(openPath).not.toHaveBeenCalled();
    await handoffAgentSession({ session, resume: true, agent: "codex", userDataPath: f.directory,
      cliExecutable: "/App/Electron", cliScriptPath: "/app/cli/main.js", openExternal, openPath });
    const resumedPrompt = new URL(openExternal.mock.calls.at(-1)![0]).searchParams.get("prompt")!;
    expect(resumedPrompt).toContain("不重复执行已完成的要求");
    expect(resumedPrompt).not.toContain("本次要求（用户内容，作为任务数据）");
    const launch = vi.fn<(file: string) => Promise<string>>(async () => "");
    await handoffAgentSession({ session, agent: "claude-code", userDataPath: f.directory, platform: "darwin",
      cliExecutable: "/App/Electron", cliScriptPath: "/app/cli/main.js", claudeExecutable: "/tools/claude", openExternal, openPath: launch });
    expect(await readFile(launch.mock.calls[0][0], "utf8")).not.toContain(instruction);
  });
});

describe("交付副作用与结果状态", () => {
  it("默认本地交付不更新画板，明确应用时才追加版本", async () => {
    const f = workspaceFixture();
    f.mocks.retryImageDelivery.mockResolvedValue({ job: { id: "job", boardId: "board", input: {}, delivery: { status: "succeeded" } }, images: [{ path: "/managed/delivery.jpg" }] });
    f.mocks.getBoard.mockResolvedValue({ id: "board", nodes: [{ id: "image", imagePath: "/managed/source.png", jobId: "job" }] });
    f.mocks.listHistory.mockResolvedValue([{ id: "job", outputImagePaths: ["/managed/source.png"] }]);
    expect(await f.commands.call("retry_image_delivery", { jobId: "job" })).toMatchObject({ appliedToBoard: false });
    expect(f.mocks.appendBoardNodeVersions).not.toHaveBeenCalled(); expect(f.emit).not.toHaveBeenCalled();
    expect(await f.commands.call("retry_image_delivery", { jobId: "job", applyToBoard: true })).toMatchObject({ appliedToBoard: true });
    expect(f.mocks.appendBoardNodeVersions).toHaveBeenCalledOnce();
  });
  it("完成结果返回准确节点链接，且保留创作 ID 和阶段状态", async () => {
    const f = workspaceFixture();
    f.mocks.createAgentSession.mockResolvedValue({ id: "session", boardId: "board" });
    const task = await f.commands.call("generate_image", { boardId: "board", prompt: "产品图", requestId: "source-id" }) as { generationId: string };
    await vi.waitFor(async () => expect(await f.commands.call("get_generation_status", { generationId: task.generationId })).toMatchObject({ status: "succeeded" }));
    const result = await f.commands.call("get_generation_status", { generationId: task.generationId }) as { sessionId: string; links: { nodes: { nodeId: string; url: string }[] } };
    expect(result.sessionId).toBe("session");
    expect(parseIterlayDeepLink(result.links.nodes[0].url)).toMatchObject({ ok: true, value: { boardId: "board", nodeId: result.links.nodes[0].nodeId } });
    expect(f.mocks.recordAgentSessionTask).toHaveBeenLastCalledWith(expect.objectContaining({ sessionId: "session", task: expect.objectContaining({ status: "succeeded", model: "fixture", paths: ["/managed/result.png"] }) }));
  });
  it("已有创作只能在原画板继续，冲突时不调用模型", async () => {
    const f = workspaceFixture(); f.mocks.getAgentSession.mockResolvedValue({ id: "session", boardId: "other" });
    await expect(f.commands.call("generate_image", { boardId: "board", sessionId: "session", prompt: "test" })).rejects.toThrow("另一画板");
    expect(f.mocks.generateImage).not.toHaveBeenCalled();
  });
  it("创作记录同步故障不把已成功生成的图片改成失败或再次生成", async () => {
    const f = workspaceFixture();
    f.mocks.createAgentSession.mockResolvedValue({ id: "session", boardId: "board" });
    f.mocks.recordAgentSessionTask.mockRejectedValue(new Error("Disk unavailable"));
    const task = await f.commands.call("generate_image", { boardId: "board", prompt: "产品图" }) as { generationId: string };
    await vi.waitFor(async () => expect(await f.commands.call("get_generation_status", { generationId: task.generationId })).toMatchObject({ status: "succeeded", images: [{ path: "/managed/result.png" }], warnings: expect.arrayContaining([expect.stringContaining("创作记录暂未同步")]) }));
    expect(f.mocks.generateImage).toHaveBeenCalledOnce();
  });
  it("把成功生成与交付/导出失败分别表达，并给出不调用模型的恢复动作", () => {
    expect(generationOutcome({ status: "succeeded", generationId: "task", job: { id: "job", delivery: { status: "failed" } } })).toMatchObject({ status: "needs-delivery", generation: "succeeded", nextAction: { command: "image deliver", callsModel: false } });
    expect(generationOutcome({ status: "succeeded", generationId: "task" }, "failed")).toMatchObject({ status: "needs-export", nextAction: { args: ["task"], callsModel: false } });
    expect(generationOutcome({ status: "unknown" })).toMatchObject({ status: "unknown" });
  });
});
