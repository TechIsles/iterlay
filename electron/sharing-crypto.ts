import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const SHARING_MAX_FILE_BYTES = 32 * 1024 * 1024;
export const SHARING_MAX_PACKET_BYTES = 48 * 1024 * 1024;
export const SHARING_REQUEST_AAD = "iterlay-share-request-v1";

export function sharingResponseAad(packet: string): string {
  return `iterlay-share-response-v1:${createHash("sha256").update(packet).digest("hex")}`;
}

/** nonce(12) + AES-GCM 密文 + tag(16)，与浏览器 WebCrypto 格式一致。 */
export function sealSharingPacket(key: Buffer, value: unknown, aad: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(aad));
  const bytes = Buffer.concat([nonce, cipher.update(JSON.stringify(value), "utf8"), cipher.final(), cipher.getAuthTag()]);
  return bytes.toString("base64url");
}

export function openSharingPacket(key: Buffer, packet: string, aad: string, maxBytes = SHARING_MAX_PACKET_BYTES): unknown {
  if (!/^[A-Za-z0-9_-]+$/.test(packet) || packet.length > Math.ceil(maxBytes * 4 / 3)) throw new Error("分享数据无效。");
  const bytes = Buffer.from(packet, "base64url");
  if (bytes.length < 29 || bytes.length > maxBytes) throw new Error("分享数据无效。");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(bytes.subarray(-16));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString("utf8"));
}
