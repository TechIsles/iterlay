// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SHARING_API_URL } from "../shared/sharing-auth";
import { SharingBackendSettings } from "../src/components/workbench/settings/SharingBackendSettings";

const { api } = vi.hoisted(() => ({ api: { getSharingBackend: vi.fn(), saveSharingBackend: vi.fn(), testSharingBackend: vi.fn() } }));
vi.mock("@/lib/image-workbench-api", () => ({ getImageWorkbenchApi: () => api, getWorkbenchErrorMessage: (error: Error) => error.message }));
vi.mock("@/i18n", () => ({ useUiText: () => (value: string) => value }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const dispose: Array<() => Promise<void>> = [];
afterEach(async () => { for (const callback of dispose.splice(0)) await callback(); });
beforeEach(() => {
  vi.resetAllMocks();
  api.getSharingBackend.mockResolvedValue({ configuredUrl: "", effectiveUrl: DEFAULT_SHARING_API_URL, defaultUrl: DEFAULT_SHARING_API_URL });
  api.saveSharingBackend.mockImplementation(async (url: string) => ({ configuredUrl: url, effectiveUrl: url || DEFAULT_SHARING_API_URL, defaultUrl: DEFAULT_SHARING_API_URL }));
  api.testSharingBackend.mockResolvedValue({ ok: true, url: "https://custom.test/api/v1", latencyMs: 42 });
});
async function mount() {
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(createElement(SharingBackendSettings)));
  dispose.push(async () => { await act(async () => root.unmount()); host.remove(); });
  return host;
}
function button(host: HTMLElement, label: string) { return [...host.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent === label)!; }
async function enter(host: HTMLElement, value: string) {
  const input = host.querySelector("input")!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
}

describe("sharing backend settings UI", () => {
  it("loads the current backend and saves a normalized URL", async () => {
    const host = await mount();
    expect(host.querySelector("input")!.value).toBe(DEFAULT_SHARING_API_URL);
    expect(button(host, "保存地址").disabled).toBe(true);
    await enter(host, "https://custom.test");
    await act(async () => button(host, "保存地址").click());
    expect(api.saveSharingBackend).toHaveBeenCalledWith("https://custom.test/api/v1");
    expect(host.querySelector('[role="status"]')!.textContent).toBe("后台地址已保存");
    expect(host.querySelector("input")!.value).toBe("https://custom.test/api/v1");
  });
  it("tests a draft without saving it and restores the default service", async () => {
    const host = await mount();
    await enter(host, "https://custom.test");
    await act(async () => button(host, "测试连接").click());
    expect(api.testSharingBackend).toHaveBeenCalledWith("https://custom.test/api/v1");
    expect(api.saveSharingBackend).not.toHaveBeenCalled();
    expect(host.querySelector('[role="status"]')!.textContent).toContain("42 ms");
    await act(async () => button(host, "恢复默认").click());
    expect(api.saveSharingBackend).toHaveBeenCalledWith(DEFAULT_SHARING_API_URL);
    expect(host.querySelector("input")!.value).toBe(DEFAULT_SHARING_API_URL);
  });
  it("keeps invalid input available for correction and displays a labeled error", async () => {
    const host = await mount();
    await enter(host, "http://external.test");
    await act(async () => button(host, "保存地址").click());
    expect(api.saveSharingBackend).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("HTTPS");
    expect(host.querySelector("input")!.getAttribute("aria-invalid")).toBe("true");
    expect(host.querySelector("input")!.value).toBe("http://external.test");
    expect(host.querySelector("label")!.htmlFor).toBe(host.querySelector("input")!.id);
  });
});
