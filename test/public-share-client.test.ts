import { describe, expect, it, vi } from "vitest";
import { ManagerPublicShareClient } from "../electron/public-share-client";
import type { SharingRequestAuth } from "../shared/sharing-auth";
import { SHARING_REQUEST_AAD, openSharingPacket, sealSharingPacket, sharingResponseAad } from "../electron/sharing-crypto";

function signedAuth(): SharingRequestAuth {
  return {
    version: 1,
    publicKey: "test-public-key",
    timestamp: Date.now(),
    nonce: "test-nonce",
    proof: "proof",
    appVersion: "0.1.71"
  };
}

describe("ManagerPublicShareClient", () => {
  it("forwards Manager requests to localhost and unregisters the session on stop", async () => {
    let firstPoll = true;
    let sendRequest: ((value: Response) => void) | undefined;
    let relayedBody: Record<string, unknown> | undefined;
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      if (url.endsWith("/sharing/sessions") && init?.method === "POST") {
        return Response.json({
          sessionId: "session-1",
          secret: "session-secret",
          url: "https://share.example.com/share/public-token/",
          expiresAt: Date.now() + 60_000
        }, { status: 201 });
      }
      if (url.endsWith("/poll")) {
        if (firstPoll) {
          firstPoll = false;
          return new Promise<Response>((resolve) => { sendRequest = resolve; });
        }
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        });
      }
      if (url === "http://127.0.0.1:4567/local-token/stickers/01.gif") {
        return new Response("gif-bytes", { status: 200, headers: { "Content-Type": "image/gif" } });
      }
      if (url.endsWith("/responses")) {
        relayedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/public-shares/session-1") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`unexpected request: ${url}`);
    });
    const identity = { createSignedRequest: vi.fn().mockResolvedValue(signedAuth()) };
    const client = new ManagerPublicShareClient(identity, "https://manage.example.com/api/v1/", fetcher);

    const shared = await client.start("http://127.0.0.1:4567/local-token/");
    const key = Buffer.from(new URLSearchParams(new URL(shared.url).hash.slice(1)).get("k")!, "base64url");
    const packet = sealSharingPacket(key, { action: "get", path: "/stickers/01.gif" }, SHARING_REQUEST_AAD);
    sendRequest!(Response.json({ requestId: "request-1", method: "GET", path: `/encrypted/${packet}` }));
    await vi.waitFor(() => expect(relayedBody).toMatchObject({
      requestId: "request-1",
      status: 200,
      headers: { "content-type": "application/octet-stream" }
    }));
    const encrypted = Buffer.from(String(relayedBody?.bodyBase64), "base64").toString();
    expect(encrypted).not.toContain("gif-bytes");
    expect(openSharingPacket(key, encrypted, sharingResponseAad(packet))).toMatchObject({ contentType: "image/gif", bodyBase64: Buffer.from("gif-bytes").toString("base64") });
    const creation = fetcher.mock.calls.find(([input]) => String(input).endsWith("/sharing/sessions"));
    expect(creation?.[1]?.body).not.toContain(key.toString("base64url"));

    await client.stop();
    expect(fetcher).toHaveBeenCalledWith(
      "https://manage.example.com/api/v1/public-shares/session-1",
      expect.objectContaining({ method: "DELETE" })
    );
  });

  it("cancels a session that is still being created when the dialog closes", async () => {
    let creationSignal: AbortSignal | null = null;
    const getCreationSignal = (): AbortSignal | null => creationSignal;
    const fetcher = vi.fn((input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      if (!url.endsWith("/sharing/sessions")) throw new Error(`unexpected request: ${url}`);
      creationSignal = init?.signal ?? null;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      });
    });
    const identity = { createSignedRequest: vi.fn().mockResolvedValue(signedAuth()) };
    const client = new ManagerPublicShareClient(identity, "https://manage.example.com/api/v1", fetcher);

    const starting = client.start("http://127.0.0.1:4567/local-token");
    await vi.waitFor(() => expect(getCreationSignal()).not.toBeNull());
    await client.stop();

    expect(getCreationSignal()?.aborted).toBe(true);
    await expect(starting).rejects.toMatchObject({ name: "AbortError" });
  });

  it("turns a socket failure into a retryable product message", async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const identity = { createSignedRequest: vi.fn().mockResolvedValue(signedAuth()) };
    const client = new ManagerPublicShareClient(identity, "https://manage.example.com/api/v1", fetcher);

    await expect(client.start("http://127.0.0.1:4567/local-token"))
      .rejects.toThrow("暂时无法连接 Manager 公网分享服务，请检查网络后重试。");
  });

  it("lets only the newest overlapping start create a live session", async () => {
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      if (String(input).endsWith("/sharing/sessions")) return Response.json({ sessionId: "latest", secret: "secret", url: "https://share.test/share/latest/", expiresAt: Date.now() + 60_000 });
      if (String(input).endsWith("/poll")) return new Promise((_resolve, reject) => { init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }); });
      return new Response(null, { status: 204 });
    });
    const client = new ManagerPublicShareClient({ createSignedRequest: async () => signedAuth() }, "https://share.test/api/v1", fetcher);
    const first = client.start("http://127.0.0.1:9999/first");
    const second = client.start("http://127.0.0.1:9999/second");
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    await expect(second).resolves.toMatchObject({ url: expect.stringContaining("#k=") });
    expect(fetcher.mock.calls.filter(([input]) => String(input).endsWith("/sharing/sessions"))).toHaveLength(1);
    await client.stop();
  });

  it("keeps active shares on their original backend and applies changed settings to the next share", async () => {
    let configured = "https://old.test/api/v1";
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      if (String(input).endsWith("/sharing/sessions")) return Response.json({ sessionId: "session", secret: "secret", url: "https://share.test/share/session/", expiresAt: Date.now() + 60_000 }, { status: 201 });
      if (String(input).endsWith("/poll")) return new Promise((_resolve, reject) => { init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }); });
      return new Response(null, { status: 204 });
    });
    const client = new ManagerPublicShareClient({ createSignedRequest: async () => signedAuth() }, () => configured, fetcher);
    await client.start("http://127.0.0.1:9999/image");
    configured = "https://new.test/api/v1";
    await client.start("http://127.0.0.1:9999/next");
    expect(fetcher).toHaveBeenCalledWith("https://old.test/api/v1/public-shares/session", expect.objectContaining({ method: "DELETE" }));
    expect(fetcher).toHaveBeenCalledWith("https://new.test/api/v1/sharing/sessions", expect.objectContaining({ method: "POST" }));
    await client.stop();
    expect(fetcher).toHaveBeenCalledWith("https://new.test/api/v1/public-shares/session", expect.objectContaining({ method: "DELETE" }));
  });
});
