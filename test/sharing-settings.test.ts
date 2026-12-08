import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SHARING_API_URL, normalizeSharingApiBaseUrl } from "../shared/sharing-auth";
import { SettingsStore } from "../electron/storage/settings-store-core";

const { handlers } = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));
vi.mock("electron", () => ({ ipcMain: { handle: (channel: string, handler: (...args: unknown[]) => unknown) => handlers.set(channel, handler) } }));
import { registerSharingSettingsIpc, sharingBackendSettings, testSharingBackendConnection } from "../electron/sharing-settings-ipc";

afterEach(() => { handlers.clear(); vi.unstubAllEnvs(); });
const cipher = { isEncryptionAvailable: () => true, encryptString: (value: string) => Buffer.from(value), decryptString: (value: Buffer) => value.toString() };

describe("sharing backend configuration", () => {
  it.runIf(Boolean(process.env.ITERLAY_TEST_SHARING_BACKEND))("verifies the configured live backend with an isolated temporary session", async () => {
    const result = await testSharingBackendConnection(process.env.ITERLAY_TEST_SHARING_BACKEND, "0.1.71");
    expect(result.ok).toBe(true);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  }, 20_000);

  it("prefers saved settings, then environment, then the default service", () => {
    expect(sharingBackendSettings("https://saved.test", "https://environment.test").effectiveUrl).toBe("https://saved.test/api/v1");
    expect(sharingBackendSettings("", "https://environment.test").effectiveUrl).toBe("https://environment.test/api/v1");
    expect(sharingBackendSettings("", "").effectiveUrl).toBe(DEFAULT_SHARING_API_URL);
    expect(normalizeSharingApiBaseUrl(" https://saved.test/custom/api/ ")).toBe("https://saved.test/custom/api");
    for (const input of ["invalid", "http://external.test", "https://user:password@host.test", "https://host.test?token=secret"]) {
      expect(() => normalizeSharingApiBaseUrl(input)).toThrow();
    }
  });

  it("persists the backend across reloads and unrelated saves, and rejects invalid updates atomically", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "iterlay-share-settings-"));
    try {
      const store = new SettingsStore(directory, cipher);
      registerSharingSettingsIpc({ settings: store, appVersion: "0.1.71", fetcher: vi.fn() });
      await expect(handlers.get("sharing:backend:save")!({}, "https://custom.test"))
        .resolves.toMatchObject({ configuredUrl: "https://custom.test/api/v1", effectiveUrl: "https://custom.test/api/v1" });
      store.updateSettings({ theme: "dark" });
      store.saveSettings({ ...store.getSettings(), onlineSharingApiUrl: undefined, theme: "light" });
      expect(new SettingsStore(directory, cipher).getSettings().onlineSharingApiUrl).toBe("https://custom.test/api/v1");
      await expect(handlers.get("sharing:backend:save")!({}, "http://external.test")).rejects.toThrow("HTTPS");
      expect(store.getSettings().onlineSharingApiUrl).toBe("https://custom.test/api/v1");
      await handlers.get("sharing:backend:save")!({}, DEFAULT_SHARING_API_URL);
      expect(new SettingsStore(directory, cipher).getSettings().onlineSharingApiUrl).toBe(DEFAULT_SHARING_API_URL);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("tests authentication with a temporary identity and deletes the test session without saving settings", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({ url: String(input), init });
      if (init?.method === "POST") return Response.json({ sessionId: "test-session", secret: "test-secret" }, { status: 201 });
      return new Response(null, { status: 204 });
    });
    const result = await testSharingBackendConnection("https://custom.test", "0.1.71", fetcher);
    expect(result).toMatchObject({ ok: true, url: "https://custom.test/api/v1" });
    expect(requests.map((request) => request.url)).toEqual(["https://custom.test/api/v1/sharing/sessions", "https://custom.test/api/v1/public-shares/test-session"]);
    const body = JSON.parse(String(requests[0].init?.body));
    expect(body.auth).toMatchObject({ version: 1, appVersion: "0.1.71" });
    expect(body.auth.publicKey).toHaveLength(43);
    expect(body.auth).not.toHaveProperty("grant");
    expect(requests[1].init?.headers).toEqual({ Authorization: "Bearer test-secret" });
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("reports network, incompatible backend and cleanup failures without claiming success", async () => {
    await expect(testSharingBackendConnection("https://custom.test", "0.1.71", vi.fn().mockRejectedValue(new Error("network")))).rejects.toThrow("无法连接");
    await expect(testSharingBackendConnection("https://custom.test", "0.1.71", vi.fn().mockResolvedValue(new Response(null, { status: 404 })))).rejects.toThrow("HTTP 404");
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ sessionId: "test-session", secret: "test-secret" }, { status: 201 })).mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(testSharingBackendConnection("https://custom.test", "0.1.71", fetcher)).rejects.toThrow("测试会话未能关闭");
  });
});
