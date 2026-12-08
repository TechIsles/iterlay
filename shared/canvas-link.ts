export interface SiteIconResult {
  origin: string;
  dataUrl: string | null;
}

/** 链接卡片与网页预览共用的HTTP(S)地址规则。 */
export function normalizeCanvasLinkUrl(value: string): string | undefined {
  if (!value.trim() || value.length > 2048) return undefined;
  try {
    const url = new URL(value.trim());
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    )
      return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
