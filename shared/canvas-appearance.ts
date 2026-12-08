/** 画板展示样式与素材原文件分开保存；不参与模型生成。 */
export interface CanvasTextStyle {
  fontSize?: number;
  fontWeight?: 400 | 700;
  color?: string;
  textAlign?: "left" | "center" | "right";
}

export function normalizeCanvasColor(value: unknown, allowTransparent = false): string | undefined {
  if (allowTransparent && value === "transparent") return value;
  return typeof value === "string" && /^#[0-9a-f]{6}$/iu.test(value) ? value.toLowerCase() : undefined;
}

export function normalizeCanvasTextStyle(value: unknown): CanvasTextStyle | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const style: CanvasTextStyle = {};
  if (typeof raw.fontSize === "number" && Number.isFinite(raw.fontSize)) style.fontSize = Math.round(Math.min(192, Math.max(8, raw.fontSize)));
  if (raw.fontWeight === 400 || raw.fontWeight === 700) style.fontWeight = raw.fontWeight;
  const color = normalizeCanvasColor(raw.color);
  if (color) style.color = color;
  if (raw.textAlign === "left" || raw.textAlign === "center" || raw.textAlign === "right") style.textAlign = raw.textAlign;
  return Object.keys(style).length ? style : undefined;
}

/** 优先采用便签的暖色文字，必要时回退为黑白，保证自动文字至少4.5:1。 */
export function canvasNoteTextColor(background: string): string {
  const normalized = normalizeCanvasColor(background) ?? "#f3e8be";
  const luminance = colorLuminance(normalized);
  for (const color of ["#554a2d", "#f7f4e9", "#000000", "#ffffff"]) {
    const foreground = colorLuminance(color);
    const contrast = (Math.max(luminance, foreground) + 0.05) / (Math.min(luminance, foreground) + 0.05);
    if (contrast >= 4.5) return color;
  }
  return "#000000";
}

function colorLuminance(color: string): number {
  const channels = [1, 3, 5].map(start => {
    const value = parseInt(color.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
