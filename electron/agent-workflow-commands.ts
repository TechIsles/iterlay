import { AgentWorkflow } from "./application/agent-workflow.js";
import type { BoardStore } from "./storage/board-store.js";
import type { AssetStore } from "./storage/asset-store.js";
import type { CommandRegistrar } from "./application/command-registrar.js";
import type { AgentSelectionInput, AgentSessionTaskInput, CreateAgentSessionInput } from "../shared/agent-workflow.js";
import { WORKBENCH_COMMANDS } from "../shared/contracts/workbench-commands.js";

export function registerAgentWorkflowCommands(directory: string, boards: BoardStore, assets: AssetStore, register: CommandRegistrar,
  emit: (event: { type: string; boardId: string; sessionId: string }) => void = () => undefined, desktop = true): AgentWorkflow {
  const service = new AgentWorkflow(directory, boards, assets, desktop);
  register(WORKBENCH_COMMANDS.updateAgentSelection, (_event, input: AgentSelectionInput) => service.select(input));
  register(WORKBENCH_COMMANDS.getAgentContext, (_event, input?: { boardId?: string; nodeIds?: string[] }) => service.context(input));
  register(WORKBENCH_COMMANDS.createAgentSession, async (_event, input: CreateAgentSessionInput) => {
    const session = await service.create(input); emit({ type: "agent-session-updated", boardId: session.boardId, sessionId: session.id }); return session;
  });
  register(WORKBENCH_COMMANDS.listAgentSessions, (_event, boardId?: string) => service.list(boardId));
  register(WORKBENCH_COMMANDS.getAgentSession, (_event, id: string) => service.get(id));
  register(WORKBENCH_COMMANDS.recordAgentSessionTask, async (_event, input: AgentSessionTaskInput) => {
    await service.record(input); emit({ type: "agent-session-updated", boardId: input.task.boardId, sessionId: input.sessionId });
  });
  return service;
}
