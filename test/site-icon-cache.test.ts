import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isPublicSiteAddress,
  SiteIconCache,
} from "../electron/site-icon-cache";

const directories: string[] = [];
async function directory(): Promise<string> {
  const value = await mkdtemp(path.join(os.tmpdir(), "iterlay-site-icons-"));
  directories.push(value);
  return value;
}
afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((value) => rm(value, { recursive: true, force: true })),
  );
});
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
  "base64",
);
const html = (body: string) => ({
  status: 200,
  contentType: "text/html",
  bytes: Buffer.from(body),
});
const image = () => ({ status: 200, contentType: "image/png", bytes: png });
const missing = () => ({
  status: 404,
  contentType: "text/html",
  bytes: Buffer.alloc(0),
});

describe("网站图标缓存", () => {
  it("发现相对图标，合并同源请求，重启后复用磁盘缓存", async () => {
    const dir = await directory();
    const fetcher = vi.fn(async (url: URL) =>
      url.pathname === "/"
        ? html(
            '<base href="/brand/"><link rel="shortcut icon" href="mark.png">',
          )
        : image(),
    );
    const cache = new SiteIconCache(dir, { fetcher });
    const [one, two] = await Promise.all([
      cache.get("https://example.com/private?a=secret"),
      cache.get("https://example.com/another"),
    ]);
    expect(one).toEqual(two);
    expect(one.dataUrl).toBe(`data:image/png;base64,${png.toString("base64")}`);
    expect(fetcher.mock.calls.map(([url]) => url.href)).toEqual([
      "https://example.com/",
      "https://example.com/brand/mark.png",
    ]);
    await expect(
      new SiteIconCache(dir, { fetcher }).get("https://example.com/docs"),
    ).resolves.toEqual(one);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("缺少声明时回退favicon.ico，并清理SVG中的脚本和远程引用", async () => {
    const fetcher = vi.fn(async (url: URL) =>
      url.pathname === "/"
        ? missing()
        : {
            status: 200,
            contentType: "image/svg+xml",
            bytes: Buffer.from(
              '<svg viewBox="0 0 24 24"><script>alert(1)</script><path d="M0 0H24V24Z"/><use href="https://evil.test/x.svg"/></svg>',
            ),
          },
    );
    const result = await new SiteIconCache(await directory(), { fetcher }).get(
      "https://fallback.example/",
    );
    expect(fetcher.mock.calls[1][0].pathname).toBe("/favicon.ico");
    expect(result.dataUrl).toMatch(/^data:image\/svg\+xml;base64,/u);
    const svg = Buffer.from(result.dataUrl!.split(",")[1], "base64").toString();
    expect(svg).not.toContain("script");
    expect(svg).not.toContain("evil.test");
  });

  it("失败短期缓存，过期后可恢复", async () => {
    let now = 1000;
    let available = false;
    const fetcher = vi.fn(async (url: URL) =>
      available && url.pathname === "/favicon.ico" ? image() : missing(),
    );
    const dir = await directory();
    const cache = new SiteIconCache(dir, { fetcher, now: () => now });
    expect((await cache.get("https://retry.example/")).dataUrl).toBeNull();
    const count = fetcher.mock.calls.length;
    expect(
      (
        await new SiteIconCache(dir, { fetcher, now: () => now }).get(
          "https://retry.example/",
        )
      ).dataUrl,
    ).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(count);
    available = true;
    now += 60 * 60 * 1000 + 1;
    expect((await cache.get("https://retry.example/")).dataUrl).toMatch(
      /^data:image\/png;/u,
    );
  });

  it("更新失败保留过期图标，缓存目录不可写也返回本次结果", async () => {
    let now = 1000;
    let available = true;
    const fetcher = vi.fn(async (url: URL) =>
      available && url.pathname === "/favicon.ico" ? image() : missing(),
    );
    const dir = await directory();
    const cache = new SiteIconCache(dir, { fetcher, now: () => now });
    const original = await cache.get("https://stale.example/");
    available = false;
    now += 8 * 24 * 60 * 60 * 1000;
    await expect(cache.get("https://stale.example/")).resolves.toEqual(
      original,
    );
    const file = path.join(dir, "not-a-directory");
    await writeFile(file, "x");
    available = true;
    expect(
      (
        await new SiteIconCache(file, { fetcher }).get(
          "https://uncached.example/",
        )
      ).dataUrl,
    ).toBeTruthy();
  });

  it("拒绝不支持的地址，不跟随跳转读取本地网络", async () => {
    const fetcher = vi.fn(async () => ({
      status: 302,
      location: "http://127.0.0.1/admin",
      contentType: "",
      bytes: Buffer.alloc(0),
    }));
    const cache = new SiteIconCache(await directory(), { fetcher });
    await expect(cache.get("javascript:alert(1)")).rejects.toThrow();
    await expect(
      cache.get("https://user:password@example.com/"),
    ).rejects.toThrow();
    expect((await cache.get("http://127.0.0.1/")).dataUrl).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect((await cache.get("https://redirect.example/")).dataUrl).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("忽略超大资源和伪装成图片的HTML", async () => {
    const fetcher = vi.fn(async (url: URL) =>
      url.pathname === "/"
        ? html('<link rel="icon" href="/big"><link rel="icon" href="/fake">')
        : url.pathname === "/big"
          ? { ...image(), bytes: Buffer.alloc(513 * 1024) }
          : url.pathname === "/fake"
            ? { ...html("<html>login</html>"), contentType: "image/png" }
            : image(),
    );
    const result = await new SiteIconCache(await directory(), { fetcher }).get(
      "https://bounded.example/",
    );
    expect(result.dataUrl).toMatch(/^data:image\/png;/u);
    expect(fetcher.mock.calls.map(([url]) => url.pathname)).toEqual([
      "/",
      "/big",
      "/fake",
      "/favicon.ico",
    ]);
  });

  it("限制同时获取的站点数量", async () => {
    let active = 0,
      maximum = 0;
    const fetcher = vi.fn(async (url: URL) => {
      active++;
      maximum = Math.max(maximum, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      return url.pathname === "/" ? missing() : image();
    });
    const cache = new SiteIconCache(await directory(), { fetcher });
    await Promise.all(
      Array.from({ length: 9 }, (_, i) =>
        cache.get(`https://site${i}.example/`),
      ),
    );
    expect(maximum).toBeLessThanOrEqual(4);
    expect(maximum).toBeGreaterThan(1);
  });
});

describe("自动图标地址边界", () => {
  it.each([
    "127.0.0.1",
    "10.0.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "224.0.0.1",
    "0.0.0.0",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "2001:db8::1",
    "2002:7f00:1::",
  ])("不访问%s", (address) => expect(isPublicSiteAddress(address)).toBe(false));
  it.each(["1.1.1.1", "8.8.8.8", "2606:4700:4700::1111"])(
    "允许公网%s",
    (address) => expect(isPublicSiteAddress(address)).toBe(true),
  );
});
