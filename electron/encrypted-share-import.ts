import type { OnlineShareImportData } from "../shared/types.js";
import { SHARING_MAX_PACKET_BYTES, SHARING_REQUEST_AAD, openSharingPacket, sealSharingPacket, sharingResponseAad } from "./sharing-crypto.js";

export async function readEncryptedShareImport(source: string, fetcher: typeof fetch = fetch): Promise<OnlineShareImportData> {
  const url = new URL(source);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const keyText = fragment.get("k") ?? "";
  const index = Number(fragment.get("i") ?? "0");
  if (!/^[A-Za-z0-9_-]{43}$/.test(keyText) || !Number.isInteger(index) || index < 0 || index > 23 || url.username || url.password ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) ||
    !/^\/share\/[A-Za-z0-9_-]+\/$/.test(url.pathname)) throw new Error("加密分享链接无效，请复制完整链接。");
  const key = Buffer.from(keyText, "base64url");
  url.hash = ""; url.search = "";
  const read = async (resourcePath: string): Promise<{ contentType: string; bodyBase64: string }> => {
    const packet = sealSharingPacket(key, { action: "get", path: resourcePath }, SHARING_REQUEST_AAD);
    const response = await fetcher(new URL(`encrypted/${packet}`, url), { redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error("分享已结束或设备暂未响应。");
    const reader = response.body?.getReader();
    const chunks: Buffer[] = []; let size = 0;
    try {
      while (reader) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > SHARING_MAX_PACKET_BYTES * 4 / 3) throw new Error("分享内容过大。"); chunks.push(Buffer.from(value)); }
    } finally { await reader?.cancel().catch(() => undefined); }
    const result = openSharingPacket(key, Buffer.concat(chunks).toString(), sharingResponseAad(packet)) as { status?: unknown; contentType?: unknown; bodyBase64?: unknown };
    if (result?.status !== 200 || typeof result.contentType !== "string" || typeof result.bodyBase64 !== "string") throw new Error("分享内容格式无效。");
    return { contentType: result.contentType, bodyBase64: result.bodyBase64 };
  };
  const manifest = JSON.parse(Buffer.from((await read("/manifest")).bodyBase64, "base64").toString()) as { items?: Array<{ prompt?: string; references?: Array<{ path: string }> }> };
  const item = manifest.items?.[index];
  if (!item || typeof item.prompt !== "string" || item.prompt.length > 100_000 || (item.references?.length ?? 0) > 4) throw new Error("分享中没有可导入的创作设置。");
  const referenceUrls = [];
  for (const reference of item.references ?? []) {
    if (typeof reference.path !== "string" || !reference.path.startsWith("/")) throw new Error("分享参考图无效。");
    const image = await read(reference.path);
    if (!/^image\/(png|jpeg|gif|webp|avif)$/.test(image.contentType)) throw new Error("分享参考图格式无效。");
    referenceUrls.push(`data:${image.contentType};base64,${image.bodyBase64}`);
  }
  return { prompt: item.prompt, referenceUrls };
}
