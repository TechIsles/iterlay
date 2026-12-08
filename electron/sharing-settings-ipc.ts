import { generateKeyPairSync } from "node:crypto";
import { ipcMain } from "electron";
import { DEFAULT_SHARING_API_URL, SHARING_CREATE_PURPOSE, normalizeSharingApiBaseUrl, type SharingBackendSettings, type SharingBackendTestResult } from "../shared/sharing-auth.js";
import { sharingApiBaseUrl, signSharingRequest } from "./sharing-identity.js";
import type { SettingsStore } from "./storage/settings-store-core.js";

export function sharingBackendSettings(configuredUrl = "", environmentUrl = process.env.ITERLAY_SHARING_API_URL): SharingBackendSettings {
  return { configuredUrl, effectiveUrl: sharingApiBaseUrl(configuredUrl || environmentUrl), defaultUrl: DEFAULT_SHARING_API_URL };
}

/** 使用一次性身份验证认证接口；不替换或关闭用户正在进行的分享。 */
export async function testSharingBackendConnection(input: unknown, appVersion: string, fetcher: typeof fetch = fetch): Promise<SharingBackendTestResult> {
  const url = sharingApiBaseUrl(normalizeSharingApiBaseUrl(input) || process.env.ITERLAY_SHARING_API_URL);
  const startedAt = Date.now();
  const { privateKey } = generateKeyPairSync("ed25519");
  const auth = signSharingRequest(privateKey, appVersion, SHARING_CREATE_PURPOSE, "{}");
  let response: Response;
  try {
    response = await fetcher(`${url}/sharing/sessions`, {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ auth, payload: {} }), signal: AbortSignal.timeout(10_000)
    });
  } catch { throw new Error("无法连接分享后台，请检查地址和网络。"); }
  if (response.status !== 201) throw new Error(`后台认证失败（HTTP ${response.status}），请确认地址与服务版本。`);
  const value = await response.json().catch(() => { throw new Error("后台返回的认证结果无效，请确认分享服务地址。"); }) as { sessionId?: unknown; secret?: unknown };
  if (!value || typeof value !== "object" || typeof value.sessionId !== "string" || !value.sessionId || value.sessionId.length > 200 || typeof value.secret !== "string" || !value.secret || value.secret.length > 512) {
    throw new Error("后台返回的认证结果无效，请确认分享服务地址。");
  }
  try {
    const closed = await fetcher(`${url}/public-shares/${encodeURIComponent(value.sessionId)}`, {
      method: "DELETE", redirect: "error", headers: { Authorization: `Bearer ${value.secret}` }, signal: AbortSignal.timeout(5_000)
    });
    if (!closed.ok) throw new Error("close failed");
  } catch { throw new Error("认证已通过，但测试会话未能关闭，请稍后重试。"); }
  return { ok: true, url, latencyMs: Date.now() - startedAt };
}

export function registerSharingSettingsIpc({ settings, appVersion, fetcher }: {
  settings: Pick<SettingsStore, "getSettings" | "updateSettings" | "transaction">;
  appVersion: string;
  fetcher: typeof fetch;
}): void {
  const read = () => sharingBackendSettings(settings.getSettings().onlineSharingApiUrl);
  ipcMain.handle("sharing:backend:get", read);
  ipcMain.handle("sharing:backend:save", async (_event, input: unknown) => {
    const onlineSharingApiUrl = normalizeSharingApiBaseUrl(input);
    await settings.transaction(() => settings.updateSettings({ onlineSharingApiUrl }));
    return read();
  });
  ipcMain.handle("sharing:backend:test", (_event, input: unknown) => testSharingBackendConnection(input, appVersion, fetcher));
}
