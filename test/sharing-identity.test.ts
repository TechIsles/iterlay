import { createHash, createPublicKey, verify, webcrypto } from "node:crypto";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SharingIdentity, sharingApiBaseUrl } from "../electron/sharing-identity";
import { SHARING_REQUEST_AAD, openSharingPacket, sealSharingPacket, sharingResponseAad } from "../electron/sharing-crypto";
import { EncryptedShareTransport } from "../electron/encrypted-share-transport";
import { readEncryptedShareImport } from "../electron/encrypted-share-import";

const directories: string[] = [];
afterEach(async () => { await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true }))); });

describe("independent sharing identity", () => {
  it("persists one installation key across concurrent starts and signs the exact request", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "iterlay-share-")); directories.push(directory);
    const [first, second] = await Promise.all([new SharingIdentity(directory, "0.1.71").createSignedRequest("public-share.create", "{}"), new SharingIdentity(directory, "0.1.71").createSignedRequest("public-share.create", "{}")]);
    expect(first.publicKey).toBe(second.publicKey);
    expect(first.nonce).not.toBe(second.nonce);
    const message = ["iterlay-sharing-v1", "public-share.create", first.publicKey, first.appVersion, String(first.timestamp), first.nonce, createHash("sha256").update("{}").digest("hex")].join("\n");
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: first.publicKey }, format: "jwk" });
    expect(verify(null, Buffer.from(message), key, Buffer.from(first.proof, "base64url"))).toBe(true);
    expect(verify(null, Buffer.from(message + "tampered"), key, Buffer.from(first.proof, "base64url"))).toBe(false);
    const file = path.join(directory, "sharing/identity.pem");
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await readFile(file, "utf8")).toContain("PRIVATE KEY");
    expect(JSON.stringify(first)).not.toMatch(/PRIVATE KEY|grant|credential/);
  });

  it("uses a dedicated HTTPS service and rejects credential-bearing or external HTTP addresses", () => {
    expect(sharingApiBaseUrl("")).toBe("https://iterlay.daived.com:31243/api/v1");
    expect(sharingApiBaseUrl("http://127.0.0.1:9000/api/v1/")).toBe("http://127.0.0.1:9000/api/v1");
    expect(() => sharingApiBaseUrl("http://external.test/api/v1")).toThrow("HTTPS");
    expect(() => sharingApiBaseUrl("https://user:secret@external.test/api/v1")).toThrow("HTTPS");
  });
});

describe("encrypted sharing transport", () => {
  it("accepts browser WebCrypto packets and returns decryptable bytes bound to the exact request", async () => {
    const transport = new EncryptedShareTransport("http://127.0.0.1:9999/token", async (input) => {
      expect(String(input)).toBe("http://127.0.0.1:9999/token/image");
      return new Response("private-image-bytes", { headers: { "Content-Type": "image/png" } });
    });
    const browserKey = await webcrypto.subtle.importKey("raw", transport.key, "AES-GCM", false, ["encrypt", "decrypt"]);
    const nonce = webcrypto.getRandomValues(new Uint8Array(12));
    const cipher = await webcrypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: Buffer.from(SHARING_REQUEST_AAD) }, browserKey, Buffer.from(JSON.stringify({ action: "get", path: "/image" })));
    const packet = Buffer.concat([nonce, Buffer.from(cipher)]).toString("base64url");
    const result = await transport.respond(packet);
    expect(result).not.toContain("private-image-bytes");
    const raw = Buffer.from(result, "base64url");
    const decoded = await webcrypto.subtle.decrypt({ name: "AES-GCM", iv: raw.subarray(0, 12), additionalData: Buffer.from(sharingResponseAad(packet)) }, browserKey, raw.subarray(12));
    expect(JSON.parse(Buffer.from(decoded).toString())).toMatchObject({ status: 200, bodyBase64: Buffer.from("private-image-bytes").toString("base64") });
    expect(() => openSharingPacket(transport.key, result, sharingResponseAad(packet + "x"))).toThrow();
    await transport.stop();
  });

  it("rejects wrong keys, traversal, and requests after close before reaching localhost", async () => {
    let calls = 0;
    const transport = new EncryptedShareTransport("http://127.0.0.1:9999/token", async () => { calls++; return new Response("image"); });
    const make = (value: unknown) => sealSharingPacket(transport.key, value, SHARING_REQUEST_AAD);
    await expect(transport.respond(sealSharingPacket(Buffer.alloc(32), { action: "get", path: "/image" }, SHARING_REQUEST_AAD))).rejects.toThrow();
    for (const target of ["//external.test", "/../private", "/%2e%2e/private", "/file\\private"]) {
      await expect(transport.respond(make({ action: "get", path: target }))).rejects.toThrow();
    }
    await transport.stop();
    await expect(transport.respond(make({ action: "get", path: "/image" }))).rejects.toThrow("分享已结束");
    expect(calls).toBe(0);
  });

  it("imports prompts and references through ciphertext without sending the fragment key", async () => {
    const transport = new EncryptedShareTransport("http://127.0.0.1:9999/local", async (input) => {
      if (String(input).endsWith("/manifest")) return Response.json({ items: [{ prompt: "private prompt", references: [{ path: "/reference" }] }] });
      return new Response("reference-bytes", { headers: { "Content-Type": "image/png" } });
    });
    const key = transport.key.toString("base64url");
    const result = await readEncryptedShareImport(`https://share.test/share/token/#k=${key}`, async (input) => {
      const url = new URL(String(input));
      expect(url.hash).toBe("");
      expect(url.href).not.toContain(key);
      const packet = url.pathname.split("/encrypted/")[1];
      return new Response(await transport.respond(packet));
    });
    expect(result).toEqual({ prompt: "private prompt", referenceUrls: ["data:image/png;base64," + Buffer.from("reference-bytes").toString("base64")] });
    await transport.stop();
  });
});
