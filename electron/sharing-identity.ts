import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { link, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_SHARING_API_URL, normalizeSharingApiBaseUrl, type SharingRequestAuth } from "../shared/sharing-auth.js";

export function sharingApiBaseUrl(configured = process.env.ITERLAY_SHARING_API_URL): string {
  return normalizeSharingApiBaseUrl(configured?.trim() || DEFAULT_SHARING_API_URL);
}

export function signSharingRequest(key: KeyObject, appVersion: string, purpose: string, payload: string): SharingRequestAuth {
  const publicKey = createPublicKey(key).export({ format: "jwk" }).x!;
  const timestamp = Date.now();
  const nonce = randomBytes(24).toString("base64url");
  const bodyHash = createHash("sha256").update(payload).digest("hex");
  const message = ["iterlay-sharing-v1", purpose, publicKey, appVersion, String(timestamp), nonce, bodyHash].join("\n");
  return { version: 1, publicKey, appVersion, timestamp, nonce, proof: sign(null, Buffer.from(message), key).toString("base64url") };
}

/** 首次主动分享时才创建身份，不收集设备指纹、不复用模型密钥。 */
export class SharingIdentity {
  private key: Promise<KeyObject> | undefined;

  constructor(private readonly dataDir: string, private readonly appVersion: string) {}

  async createSignedRequest(purpose: string, payload: string): Promise<SharingRequestAuth> {
    this.key ??= this.loadKey().catch((error: unknown) => {
      this.key = undefined;
      throw error;
    });
    return signSharingRequest(await this.key, this.appVersion, purpose, payload);
  }

  private async loadKey(): Promise<KeyObject> {
    const directory = path.join(this.dataDir, "sharing");
    const file = path.join(directory, "identity.pem");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    try {
      return this.parseKey(await readFile(file, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const { privateKey } = generateKeyPairSync("ed25519");
    const temporary = `${file}.${randomBytes(12).toString("hex")}.tmp`;
    try {
      await writeFile(temporary, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600, flag: "wx" });
      try {
        // 原子发布完整文件；并发启动时沿用先写入者的身份。
        await link(temporary, file);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    } finally {
      await unlink(temporary).catch(() => undefined);
    }
    return this.parseKey(await readFile(file, "utf8"));
  }

  private parseKey(pem: string): KeyObject {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== "ed25519") throw new Error("分享身份文件无效，请恢复备份后重试。");
    return key;
  }
}
