import type { BoardNodeSnapshot, BoardNodeVersion } from "./contracts/board.js";
import type { GenerationJob } from "./contracts/generation.js";

/** 仅凭任务中明确的原图/交付对应关系归组，不能把同 Job 的多张候选图合并。 */
export function normalizeCreativeVersions(node: BoardNodeSnapshot, jobs: ReadonlyMap<string, GenerationJob>): BoardNodeSnapshot {
  const versions = node.versions?.length ? node.versions : [{ imagePath: node.imagePath, jobId: node.jobId, width: node.width, height: node.height, original: node.original }];
  const groups = new Map<string, BoardNodeVersion>();
  for (const version of versions) {
    const job = jobs.get(version.jobId);
    const rawIndex = job?.originalImagePaths?.indexOf(version.imagePath) ?? -1;
    const outputIndex = job?.outputImagePaths.indexOf(version.imagePath) ?? -1;
    const index = rawIndex >= 0 ? rawIndex : outputIndex;
    const original = version.original ?? (job && index >= 0 && job.originalImagePaths?.[index]
      && job.originalImagePaths[index] !== job.outputImagePaths[index]
      ? { imagePath: job.originalImagePaths[index], width: job.originalOutputMetadata?.[index]?.width, height: job.originalOutputMetadata?.[index]?.height }
      : undefined);
    const key = `${version.jobId}\0${original?.imagePath ?? version.imagePath}`;
    const previous = groups.get(key);
    // 用户正在预览的文件、固定交付源的身份都保留；只折叠创作计数。
    if (previous?.imagePath === node.imagePath) continue;
    groups.set(key, original ? { ...version, original } : version);
  }
  const creative = [...groups.values()];
  if (creative.length === versions.length && creative.every((version, index) => version === versions[index])) return node;
  const active = creative.findIndex((version) => version.imagePath === node.imagePath);
  if (active < 0) return node;
  const next = { ...node, original: creative[active].original,
    versions: creative.length > 1 ? creative : undefined,
    activeVersion: creative.length > 1 ? active : undefined };
  return JSON.stringify(next) === JSON.stringify(node) ? node : next;
}
