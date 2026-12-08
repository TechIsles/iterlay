import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const { handlers, availability } = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>(), availability: { enabled: false } }));
vi.mock("../shared/sharing-availability", () => ({ get ONLINE_SHARING_AVAILABLE() { return availability.enabled; } }));
vi.mock("electron", () => ({ ipcMain: { handle: vi.fn((channel, handler) => handlers.set(channel, handler)) } }));
import { registerSharingIpc } from "../electron/sharing-ipc";

afterEach(() => { availability.enabled = false; handlers.clear(); vi.clearAllMocks(); });

describe("closed online sharing", () => {
  it("blocks every sharing entry before loading files or contacting the backend, even with old enabled settings", async () => {
    const getSettings = vi.fn(() => ({ onlineImageSharingEnabled: true }));
    const start = vi.fn();
    const ensureDownloadDirectory = vi.fn();
    registerSharingIpc({ settings: { getSettings }, publicShareClient: { start }, ensureDownloadDirectory } as unknown as Parameters<typeof registerSharingIpc>[0]);
    for (const channel of ["downloads:sharePath", "sharing:startImage", "downloads:shareWechatPackage"]) {
      expect(handlers.has(channel)).toBe(true);
      await expect(handlers.get(channel)!({}, null)).rejects.toThrow("在线分享暂未开放");
    }
    expect(getSettings).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
    expect(ensureDownloadDirectory).not.toHaveBeenCalled();
    expect(handlers.get("sharing:getActive")!()).toBeNull();
  });
});

it("serves a local file manifest and closes its server when sharing is stopped", async () => {
  availability.enabled = true;
  const directory = await mkdtemp(path.join(os.tmpdir(), "iterlay-share-ipc-"));
  const file = path.join(directory, "picture.png");
  await writeFile(file, "test-image");
  let base = "";
  const stop = vi.fn();
  const publicShareClient = { isActive: true, stop, start: vi.fn(async (url: string) => { base = url; return { url: "https://share.example/share/test/#k=test-key", expiresAt: Date.now() + 60_000 }; }) };
  const resource = registerSharingIpc({ settings: { getSettings: () => ({ downloadDirectory: directory }) }, publicShareClient, ensureDownloadDirectory: async () => directory, trackShareCreated: vi.fn() } as unknown as Parameters<typeof registerSharingIpc>[0]);
  try {
    await handlers.get("downloads:sharePath")!({}, file);
    expect(await (await fetch(`${base}/manifest`)).json()).toMatchObject({ kind: "file", items: [{ path: "/", name: "picture.png" }] });
    expect(await (await fetch(base)).text()).toBe("test-image");
    expect(handlers.get("sharing:getActive")!()).toMatchObject({ title: "picture.png" });
    await handlers.get("sharing:stop")!();
    expect(handlers.get("sharing:getActive")!()).toBeNull();
    await expect(fetch(base)).rejects.toThrow();
    expect(stop).toHaveBeenCalled();
  } finally { resource.dispose(); await rm(directory, { recursive: true, force: true }); }
});
