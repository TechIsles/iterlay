import { useEffect, useState } from "react";
import { Palette } from "lucide-react";
import { useUiText } from "@/i18n";
import { normalizeCanvasColor } from "@shared/canvas-appearance";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import "./canvas-appearance.css";

const COLORS = ["#ffffff", "#171717", "#eee8de", "#e3e7ee", "#e6eadf", "#e8dff0", "#f5d9c6", "#d6e9ed"];

export function CanvasColorPicker({ value, onChange, label = "底色", transparent = true, onOpenChange }: {
  value?: string;
  onChange: (color: string | undefined) => void;
  label?: string;
  transparent?: boolean;
  onOpenChange?: (open: boolean) => void;
}): React.ReactElement {
  const t = useUiText();
  const [draft, setDraft] = useState(value && value !== "transparent" ? value : "#ffffff");
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { setDraft(value && value !== "transparent" ? value : "#ffffff"); setInvalid(false); }, [value]);
  const commit = (): void => {
    const color = normalizeCanvasColor(draft);
    setInvalid(!color);
    if (color && color !== value) onChange(color);
  };
  return <Popover onOpenChange={onOpenChange}>
    <PopoverTrigger asChild><button type="button" className="canvas-appearance-button" aria-label={t(label)} title={t(label)}>
      {value && value !== "transparent" ? <span className="canvas-color-indicator" style={{ backgroundColor: value }} /> : <Palette size={15} aria-hidden />}
    </button></PopoverTrigger>
    <PopoverContent className="canvas-color-popover nodrag nopan nowheel" sideOffset={8} aria-label={t(label)} onPointerDown={e => e.stopPropagation()}>
      <div className="canvas-color-options">
        <button type="button" onClick={() => onChange(undefined)} aria-pressed={value === undefined}>{t("默认")}</button>
        {transparent ? <button type="button" onClick={() => onChange("transparent")} aria-pressed={value === "transparent"}>{t("透明")}</button> : null}
      </div>
      <div className="canvas-color-swatches">{COLORS.map(color => <button key={color} type="button" style={{ backgroundColor: color }} aria-label={`${t(label)} ${color}`} aria-pressed={value === color} onClick={() => onChange(color)} />)}</div>
      <div className="canvas-color-custom">
        <input type="color" aria-label={t("自定义颜色")} value={normalizeCanvasColor(draft) ?? "#ffffff"} onChange={e => setDraft(e.target.value)} onBlur={commit} />
        <input type="text" aria-label={t("HEX 颜色")} spellCheck={false} maxLength={7} value={draft} aria-invalid={invalid} onChange={e => { setDraft(e.target.value); setInvalid(false); }} onBlur={commit} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); commit(); } e.stopPropagation(); }} />
      </div>
      {invalid ? <p className="canvas-color-error" role="status">{t("请输入 #RRGGBB 格式的颜色")}</p> : null}
    </PopoverContent>
  </Popover>;
}
