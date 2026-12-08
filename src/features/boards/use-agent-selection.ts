import { useEffect } from "react";
import { getImageWorkbenchApi } from "@/lib/image-workbench-api";

/** 只发布选择身份；实际交接时由主进程读取并固定已保存的源版本。 */
export function useAgentSelection(boardId: string | null, nodeIds: string[], versionKey: string): void {
  const key = JSON.stringify(nodeIds);
  useEffect(() => {
    const api = getImageWorkbenchApi();
    void api.updateAgentSelection({ boardId, nodeIds: JSON.parse(key) as string[] }).catch(() => undefined);
  }, [boardId, key, versionKey]);
  useEffect(() => () => {
    void getImageWorkbenchApi().updateAgentSelection({ boardId: null, nodeIds: [] }).catch(() => undefined);
  }, []);
}
