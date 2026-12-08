import { describe, expect, it } from "vitest";
import { filterPaletteCommands, getCommandPaletteShortcut, matchesCommandPaletteShortcut } from "../src/lib/command-palette";

describe("命令面板搜索与快捷键", () => {
  it("按平台使用 Command K 或 Ctrl K，并提供无障碍快捷键描述", () => {
    const event = { key: "k", code: "KeyK", metaKey: true, ctrlKey: false, altKey: false, shiftKey: false };
    expect(getCommandPaletteShortcut("MacIntel")).toEqual({ label: "⌘ K", ariaKeyShortcuts: "Meta+K" });
    expect(getCommandPaletteShortcut("Win32")).toEqual({ label: "Ctrl K", ariaKeyShortcuts: "Control+K" });
    expect(matchesCommandPaletteShortcut(event, "MacIntel")).toBe(true);
    expect(matchesCommandPaletteShortcut(event, "Win32")).toBe(false);
    expect(matchesCommandPaletteShortcut({ ...event, metaKey: false, ctrlKey: true }, "Win32")).toBe(true);
  });

  it("忽略中文输入、长按及带其他修饰键的组合", () => {
    const event = { key: "K", metaKey: true, ctrlKey: false, altKey: false, shiftKey: false };
    expect(matchesCommandPaletteShortcut(event, "MacIntel")).toBe(true);
    for (const patch of [{ isComposing: true }, { repeat: true }, { altKey: true }, { shiftKey: true }, { key: "j" }]) {
      expect(matchesCommandPaletteShortcut({ ...event, ...patch }, "MacIntel")).toBe(false);
    }
  });

  it("空查询保留最近使用顺序；精确名称优先于别名与前缀", () => {
    const commands = [
      { label: "配置模型", keywords: "设置 settings" },
      { label: "设置更多" },
      { label: "设置" }
    ];
    expect(filterPaletteCommands(commands, "  ")).toEqual(commands);
    expect(filterPaletteCommands(commands, "设置").map((item) => item.label)).toEqual(["设置", "设置更多", "配置模型"]);
  });

  it("支持中英文别名、多关键词、全角字母和大小写", () => {
    const commands = [{ label: "新建画板", keywords: "new create board" }, { label: "导出画板", keywords: "export board" }];
    expect(filterPaletteCommands(commands, "  ＮＥＷ board ")).toEqual([commands[0]]);
    expect(filterPaletteCommands(commands, "画板 导出")).toEqual([commands[1]]);
    expect(filterPaletteCommands(commands, "missing")).toEqual([]);
  });
});
