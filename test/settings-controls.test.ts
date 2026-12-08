// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsRow } from "../src/components/workbench/settings/SettingsPrimitives";
import { ChoiceGrid } from "../src/components/workbench/settings/provider-settings-components";
import { I18nProvider } from "../src/i18n";
import { SettingsNavigation } from "../src/components/workbench/settings/SettingsNavigation";
import { Switch } from "../src/components/ui/switch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const disposers: Array<() => Promise<void>> = [];
afterEach(async () => { for (const dispose of disposers.splice(0)) await dispose(); });
async function mount(element: React.ReactElement) {
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(element));
  disposers.push(async () => { await act(async () => root.unmount()); host.remove(); });
  return host;
}

describe("shared settings controls", () => {
  it("keeps the whole labeled setting row usable as a switch target", async () => {
    const change = vi.fn();
    const host = await mount(createElement(SettingsRow, {
      title: "显示创作助手", description: "显示入口与快捷键", interactive: true,
      control: createElement(Switch, { checked: false, onCheckedChange: change })
    }));
    await act(async () => host.querySelector<HTMLSpanElement>(".settings-row-description")!.click());
    expect(change).toHaveBeenCalledOnce();
    expect(change).toHaveBeenCalledWith(true);
  });

  it("moves selection and focus together when using arrow keys in a radio group", async () => {
    function Fixture() {
      const [value, setValue] = useState("balanced");
      return createElement(ChoiceGrid, { value, onChange: setValue, ariaLabel: "使用程度", columns: 3,
        options: [{ value: "cautious", title: "谨慎" }, { value: "balanced", title: "平衡" }, { value: "active", title: "积极" }] });
    }
    const host = await mount(createElement(Fixture));
    const radios = host.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    await act(async () => radios[1].focus());
    async function arrowRight(button: HTMLButtonElement) {
      await act(async () => {
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 0));
        document.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight" }));
      });
    }
    await arrowRight(radios[1]);
    expect(radios[2].getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(radios[2]);
    expect(radios[1].tabIndex).toBe(-1);
    await arrowRight(radios[2]);
    expect(radios[0].getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(radios[0]);
  });

  it("shows every settings destination and reports only the active page", async () => {
    const onBoardPage = vi.fn();
    const onSection = vi.fn();
    const onSystemPage = vi.fn();
    const host = await mount(createElement(I18nProvider, null, createElement(SettingsNavigation, {
      section: "provider", boardPage: "画板工具", systemPage: "appearance", panelId: "settings-panel", onBoardPage, onSection, onSystemPage
    })));
    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons).toHaveLength(12);
    expect(buttons.filter((button) => button.getAttribute("aria-current") === "page")).toEqual([buttons[5]]);
    expect(buttons.every((button) => button.getAttribute("aria-controls") === "settings-panel")).toBe(true);
    for (const button of buttons) await act(async () => button.click());
    expect(onBoardPage.mock.calls.flat()).toEqual(["生成与输入", "画板工具", "图片操作", "画布显示与性能", "版本管理"]);
    expect(onSection.mock.calls.flat()).toEqual(["provider", "ai", "pi-agent", "agent"]);
    expect(onSystemPage.mock.calls.flat()).toEqual(["appearance", "storage", "notifications"]);
  });

  it("keeps disabled options inactive when their parent setting is unavailable", async () => {
    const change = vi.fn();
    const host = await mount(createElement(ChoiceGrid, { value: "png", onChange: change, ariaLabel: "复制格式", disabled: true,
      options: [{ value: "png", title: "PNG" }, { value: "gif", title: "GIF" }] }));
    await act(async () => host.querySelectorAll<HTMLButtonElement>('[role="radio"]')[1].click());
    expect(change).not.toHaveBeenCalled();
    expect(host.querySelector('[role="radiogroup"]')?.getAttribute("aria-disabled")).toBe("true");
  });
});
