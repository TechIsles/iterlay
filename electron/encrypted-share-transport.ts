import { randomBytes } from "node:crypto";
import { SHARING_MAX_FILE_BYTES, SHARING_REQUEST_AAD, openSharingPacket, sealSharingPacket, sharingResponseAad } from "./sharing-crypto.js";
import type { SharingPeers } from "./sharing-peer.js";

export class EncryptedShareTransport {
  readonly key = randomBytes(32);
  private peers: Promise<SharingPeers> | undefined;
  private readonly controller = new AbortController();

  constructor(private readonly localBaseUrl: string, private readonly fetcher: typeof fetch = fetch) {}

  async respond(packet: string): Promise<string> {
    if (this.controller.signal.aborted) throw new Error("分享已结束。");
    const input = openSharingPacket(this.key, packet, SHARING_REQUEST_AAD, 64 * 1024) as { action?: unknown; path?: unknown; sdp?: unknown };
    if (!input || typeof input !== "object") throw new Error("分享请求无效。");
    let result: unknown;
    if (input.action === "connect" && typeof input.sdp === "string") {
      this.peers ??= import("./sharing-peer.js").then(({ SharingPeers }) => new SharingPeers((value) => this.respond(value)));
      result = await (await this.peers).answer(input.sdp);
    } else {
      if (input.action !== "get" || typeof input.path !== "string" || !safePath(input.path)) throw new Error("分享路径无效。");
      const response = await this.fetcher(`${this.localBaseUrl.replace(/\/+$/, "")}${input.path}`, {
        method: "GET", redirect: "error", signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(20_000)])
      });
      const reader = response.body?.getReader();
      const chunks: Buffer[] = [];
      let size = 0;
      try {
        while (reader) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > SHARING_MAX_FILE_BYTES) throw new Error("分享文件超过 32MB。");
          chunks.push(Buffer.from(value));
        }
      } finally {
        await reader?.cancel().catch(() => undefined);
      }
      result = { status: response.status, contentType: response.headers.get("content-type") ?? "application/octet-stream", bodyBase64: Buffer.concat(chunks).toString("base64") };
    }
    if (this.controller.signal.aborted) throw new Error("分享已结束。");
    return sealSharingPacket(this.key, result, sharingResponseAad(packet));
  }

  async stop(): Promise<void> {
    this.controller.abort();
    const peers = await this.peers?.catch(() => undefined);
    await peers?.stop();
  }
}

function safePath(value: string): boolean {
  if (value.length > 2048 || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || [...value].some((character) => character.charCodeAt(0) < 32)) return false;
  try { return !decodeURIComponent(value).split(/[/?#]/).some((part) => part === "." || part === ".."); } catch { return false; }
}
