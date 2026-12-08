/** 仅证明当前安装持有分享密钥，不授予商业服务或管理员权限。 */
export interface SharingRequestAuth {
  version: 1;
  publicKey: string;
  appVersion: string;
  timestamp: number;
  nonce: string;
  proof: string;
}

export const SHARING_CREATE_PURPOSE = "public-share.create";
export const DEFAULT_SHARING_API_URL = "https://iterlay.daived.com:31243/api/v1";

export interface SharingBackendSettings {
  configuredUrl: string;
  effectiveUrl: string;
  defaultUrl: string;
}

export interface SharingBackendTestResult {
  ok: true;
  url: string;
  latencyMs: number;
}

export function normalizeSharingApiBaseUrl(input: unknown): string {
  if (typeof input !== "string" || input.length > 2048) throw new Error("分享后台地址无效。");
  const value = input.trim();
  if (!value) return "";
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("请输入完整的分享后台地址，例如 https://example.com。"); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && local)) || url.username || url.password || url.search || url.hash) {
    throw new Error("在线分享服务必须使用 HTTPS 地址，本地调试可使用 localhost HTTP。");
  }
  if (url.pathname === "/") url.pathname = "/api/v1";
  return url.href.replace(/\/+$/, "");
}
