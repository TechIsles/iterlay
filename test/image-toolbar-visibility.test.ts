import { describe, expect, it } from "vitest";
import {
  canExtractImageTemplate,
  canSetImageBackground,
  shouldShowImageToolbar
} from "@/components/canvas/image-toolbar-visibility";

const hiddenState = {
  hasMultipleSelection: false,
  selected: false,
  hoverEnabled: false,
  hovered: false,
  menuOpen: false,
  noticeOpen: false
};

describe("image toolbar visibility", () => {
  it("shows node actions for a selected node or an enabled hover", () => {
    expect(shouldShowImageToolbar({ ...hiddenState, selected: true })).toBe(true);
    expect(shouldShowImageToolbar({ ...hiddenState, hoverEnabled: true, hovered: true })).toBe(true);
  });

  it("keeps an open node menu or notice visible outside multi-selection", () => {
    expect(shouldShowImageToolbar({ ...hiddenState, menuOpen: true })).toBe(true);
    expect(shouldShowImageToolbar({ ...hiddenState, noticeOpen: true })).toBe(true);
  });

  it("gives multi-selection exclusive ownership of the toolbar area", () => {
    expect(shouldShowImageToolbar({
      ...hiddenState,
      hasMultipleSelection: true,
      selected: true,
      hoverEnabled: true,
      hovered: true,
      menuOpen: true,
      noticeOpen: true
    })).toBe(false);
  });
});

describe("图片底色设置范围", () => {
  it.each(["/tmp/art.svg", "/tmp/ART.SVG", "https://example.com/art.svg?version=2#preview"])("允许 SVG：%s", (path) => {
    expect(canSetImageBackground({ path, dataUrl: "" })).toBe(true);
  });

  it.each(["png", "jpg", "jpeg", "webp", "gif", "svg.png"])("不向 %s 图片开放底色", (extension) => {
    expect(canSetImageBackground({ path: `/tmp/art.${extension}`, dataUrl: "" })).toBe(false);
  });

  it("支持 SVG 数据地址，排除生成中节点和普通位图数据", () => {
    expect(canSetImageBackground({ path: "", dataUrl: "data:image/svg+xml;base64,AAAA" })).toBe(true);
    expect(canSetImageBackground({ path: "", dataUrl: "data:image/svg+xml,%3Csvg%3E" })).toBe(true);
    expect(canSetImageBackground({ path: "/tmp/art.svg", dataUrl: "", pending: true })).toBe(false);
    expect(canSetImageBackground({ path: "", dataUrl: "data:image/png;base64,AAAA" })).toBe(false);
    expect(canSetImageBackground({ path: "", dataUrl: "" })).toBe(false);
  });
});

describe("canvas image template extraction", () => {
  it.each(["generated", "upload", "slice"] as const)("allows completed %s images", (source) => {
    expect(canExtractImageTemplate({
      path: `/tmp/${source}.png`,
      dataUrl: "",
      source
    })).toBe(true);
  });

  it("allows an in-memory image when persistence failed", () => {
    expect(canExtractImageTemplate({ path: "", dataUrl: "data:image/png;base64,AAAA" })).toBe(true);
  });

  it("rejects pending and unreadable images", () => {
    expect(canExtractImageTemplate({ path: "/tmp/pending.png", dataUrl: "", pending: true })).toBe(false);
    expect(canExtractImageTemplate({ path: "", dataUrl: "" })).toBe(false);
  });
});
