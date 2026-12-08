import { describe, expect, it } from "vitest";
import type { GenerationJob } from "../shared/types";
import { deliveryBoardVersions } from "../shared/image-output-delivery";
import { normalizeCreativeVersions } from "../shared/image-creative-versions";
import { resolveImageVersion } from "../shared/image-delivery";
import type { BoardNodeSnapshot } from "../shared/types";

describe("创作版本与交付文件", () => {
  const job = {
    id: "job", originalImagePaths: ["raw.png"], outputImagePaths: ["delivery.png"],
    originalOutputMetadata: [{ width: 1672, height: 941 }], outputMetadata: [{ width: 2048, height: 1152 }]
  } as GenerationJob;
  it("尺寸转换只形成一个创作版本，并保留原图引用", () => {
    expect(deliveryBoardVersions(job, 0)).toEqual([
      { imagePath: "delivery.png", jobId: "job", width: 2048, height: 1152,
        original: { imagePath: "raw.png", width: 1672, height: 941 } }
    ]);
  });
  it("无需转换时不额外建立版本链", () => {
    expect(deliveryBoardVersions({ ...job, outputImagePaths: ["raw.png"] }, 0)).toBeUndefined();
  });
  it("兼容旧画板的双文件版本，同时保留固定原图身份", () => {
    const node: BoardNodeSnapshot = { id: "node", x: 0, y: 0, source: "generated", jobId: "job", imagePath: "delivery.png",
      versions: [{ imagePath: "raw.png", jobId: "job" }, { imagePath: "delivery.png", jobId: "job" }], activeVersion: 1,
      finalVersion: { imagePath: "raw.png", jobId: "job" } };
    const normalized = normalizeCreativeVersions(node, new Map([[job.id, job]]));
    expect(normalized.versions).toBeUndefined();
    expect(normalized.imagePath).toBe("delivery.png");
    expect(resolveImageVersion(normalized, node.finalVersion!)).toMatchObject({ imagePath: "raw.png", jobId: "job" });
  });
  it("保留用户当前正在预览的原图，不自动替换成放大图", () => {
    const node: BoardNodeSnapshot = { id: "node", x: 0, y: 0, source: "generated", jobId: "job", imagePath: "raw.png",
      versions: [{ imagePath: "raw.png", jobId: "job" }, { imagePath: "delivery.png", jobId: "job" }], activeVersion: 0 };
    expect(normalizeCreativeVersions(node, new Map([[job.id, job]]))).toMatchObject({ imagePath: "raw.png", versions: undefined });
  });
  it("同一次编辑的多张候选图仍是多个创作版本", () => {
    const batch = { ...job, originalImagePaths: ["raw.png", "raw-2.png"], outputImagePaths: ["delivery.png", "delivery-2.png"] };
    const node: BoardNodeSnapshot = { id: "node", x: 0, y: 0, source: "generated", jobId: "job", imagePath: "delivery-2.png",
      versions: ["raw.png", "delivery.png", "raw-2.png", "delivery-2.png"].map((imagePath) => ({ imagePath, jobId: "job" })), activeVersion: 3 };
    expect(normalizeCreativeVersions(node, new Map([[job.id, batch]])).versions?.map((v) => v.imagePath)).toEqual(["delivery.png", "delivery-2.png"]);
  });
  it("缺少可靠任务对应关系时，不按Job ID猜测合并", () => {
    const node: BoardNodeSnapshot = { id: "node", x: 0, y: 0, source: "generated", jobId: "job", imagePath: "b.png",
      versions: ["a.png", "b.png"].map((imagePath) => ({ imagePath, jobId: "job" })), activeVersion: 1 };
    expect(normalizeCreativeVersions(node, new Map()).versions).toHaveLength(2);
  });
});
