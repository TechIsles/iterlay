import { normalizeCanvasColor } from "@shared/canvas-appearance";

/** 为导出副本加底色，不改动受管原图或创作版本。 */
export async function addImageBackground(source: string, color: string, viewport?: { width?: number; height?: number }): Promise<{ dataUrl: string; extension: "svg" | "png" }> {
  const fill = normalizeCanvasColor(color);
  if (!fill) throw new Error("请先设置有效底色。");
  if (/^data:image\/svg\+xml[;,]/iu.test(source)) {
    const comma = source.indexOf(",");
    const body = source.slice(comma + 1);
    const xml = source.slice(0, comma).includes(";base64")
      ? new TextDecoder().decode(Uint8Array.from(atob(body), c => c.charCodeAt(0)))
      : decodeURIComponent(body);
    const doc = new DOMParser().parseFromString(xml, "image/svg+xml");
    const svg = doc.documentElement;
    if (svg.localName !== "svg" || doc.querySelector("parsererror")) throw new Error("SVG 文件无法解析。");
    const viewBox = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/u).map(Number);
    const validViewBox = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0;
    const width = validSize(viewport?.width) ?? svgLengthInPixels(svg.getAttribute("width")) ?? (validViewBox ? viewBox[2] : undefined);
    const height = validSize(viewport?.height) ?? svgLengthInPixels(svg.getAttribute("height")) ?? (validViewBox ? viewBox[3] : undefined);
    if (!width || !height) throw new Error("SVG 缺少有效画布尺寸。");
    // 外层不使用作品的viewBox：底色覆盖完整viewport，原图保留自身比例与坐标。
    const outer = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    outer.setAttribute("width", String(width)); outer.setAttribute("height", String(height));
    outer.setAttribute("style", `width:${width}px!important;height:${height}px!important;display:block!important;opacity:1!important;visibility:visible!important;filter:none!important;clip-path:none!important;mask:none!important;transform:none!important`);
    const rect = doc.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("x", "0"); rect.setAttribute("y", "0");
    rect.setAttribute("width", "100%"); rect.setAttribute("height", "100%"); rect.setAttribute("fill", fill);
    // 原文件的rect选择器也不能把新底色隐藏或重新着色。
    rect.setAttribute("style", `all:initial!important;x:0!important;y:0!important;width:100%!important;height:100%!important;fill:${fill}!important;stroke:none!important;display:inline!important`);
    const artwork = svg.cloneNode(true) as Element;
    artwork.setAttribute("x", "0"); artwork.setAttribute("y", "0");
    artwork.setAttribute("width", "100%"); artwork.setAttribute("height", "100%");
    outer.append(rect, artwork); doc.replaceChild(outer, svg);
    const bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(doc));
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return { dataUrl: `data:image/svg+xml;base64,${btoa(binary)}`, extension: "svg" };
  }
  const image = new Image();
  image.src = source;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 32_000_000) throw new Error("图片尺寸无效或超过3200万像素。");
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("无法合成图片底色。");
  context.fillStyle = fill; context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  return { dataUrl: canvas.toDataURL("image/png"), extension: "png" };
}

function validSize(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function svgLengthInPixels(value: string | null): number | undefined {
  const match = value?.trim().match(/^([0-9]+(?:\.[0-9]+)?)(px|cm|mm|in|pt|pc)?$/iu);
  if (!match) return undefined;
  const scale: Record<string, number> = { px: 1, cm: 96 / 2.54, mm: 96 / 25.4, in: 96, pt: 96 / 72, pc: 16 };
  return validSize(Number(match[1]) * scale[(match[2] ?? "px").toLowerCase()]);
}
