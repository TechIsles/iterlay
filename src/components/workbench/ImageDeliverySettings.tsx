import { useEffect, useId, useState } from "react";
import type { ImageDeliveryOptions } from "@shared/types";
import { deliveryDimensions } from "@shared/image-output-delivery";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useUiText } from "@/i18n";

export function ImageDeliverySettings({ value, onChange, showToggle = true, onDropdownOpenChange }: {
  value?: ImageDeliveryOptions;
  onChange: (value: ImageDeliveryOptions | undefined) => void;
  showToggle?: boolean;
  onDropdownOpenChange?: (open: boolean) => void;
}): React.ReactElement {
  const uiText = useUiText();
  const id = useId();
  const [draft, setDraft] = useState(value?.size ?? "");
  useEffect(() => { setDraft(value?.size ?? ""); }, [value?.size]);
  const changed = draft !== (value?.size ?? "");
  const sizeFeedback = `${id}-size-feedback`;
  let valid = true;
  try { deliveryDimensions(draft || undefined); } catch { valid = false; }
  return <fieldset aria-labelledby={`${id}-heading`} className="mt-3 min-w-0 space-y-2.5 border-t border-border pt-3">
    <div className="flex items-center justify-between gap-3">
      <span id={`${id}-heading`} className="text-xs font-medium">{uiText("本地交付")}</span>
      {showToggle ? <Switch aria-labelledby={`${id}-heading`} checked={Boolean(value)} onCheckedChange={(enabled) => onChange(enabled ? {} : undefined)} /> : null}
    </div>
    <p className="text-xs leading-5 text-muted-foreground">{uiText("保留模型原图，在本地转换格式和尺寸，不会再次调用模型。")}</p>
    {value ? <>
      <div className="space-y-1">
        <label htmlFor={`${id}-format`} className="block text-xs text-muted-foreground">{uiText("交付格式")}</label>
        <Select onOpenChange={onDropdownOpenChange} value={value.format ?? "original"} onValueChange={(format) => onChange({ ...value, format: format === "original" ? undefined : format as ImageDeliveryOptions["format"] })}>
          <SelectTrigger id={`${id}-format`} className="text-xs"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>
            <SelectItem value="original">{uiText("沿用输出格式")}</SelectItem>
            <SelectItem value="png">PNG</SelectItem>
            <SelectItem value="jpeg">JPEG</SelectItem>
            <SelectItem value="webp">WebP</SelectItem>
          </SelectGroup></SelectContent>
        </Select>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); if (valid && changed) onChange({ ...value, size: draft || undefined }); }} className="space-y-1.5">
        <label className="block text-xs text-muted-foreground" htmlFor={`${id}-size`}>{uiText("交付像素（留空保留原尺寸）")}</label>
        <div className="flex min-w-0 gap-1.5">
          <Input id={`${id}-size`} aria-describedby={changed || !valid ? sizeFeedback : undefined} aria-invalid={!valid} value={draft} placeholder="1200x2000" onChange={(event) => setDraft(event.target.value.trim().toLowerCase().replace(/×/gu, "x"))} className="h-8 min-w-0 text-xs" />
          <Button type="submit" variant="outline" size="sm" className="h-8 shrink-0" disabled={!valid || !changed}>{uiText("应用")}</Button>
        </div>
        {!valid ? <p id={sizeFeedback} className="text-xs leading-5 text-destructive">{uiText("请输入宽x高，单边最多16384且不超过3200万像素。")}</p> : changed ? <p id={sizeFeedback} className="text-xs text-muted-foreground">{uiText("新尺寸尚未应用。")}</p> : null}
      </form>
      {value.size ? <div className="space-y-1">
        <label htmlFor={`${id}-fit`} className="block text-xs text-muted-foreground">{uiText("尺寸适配方式")}</label>
        <Select onOpenChange={onDropdownOpenChange} value={value.fit ?? "scale"} onValueChange={(fit) => onChange({ ...value, fit: fit as ImageDeliveryOptions["fit"] })}>
          <SelectTrigger id={`${id}-fit`} className="text-xs"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>
            <SelectItem value="scale">{uiText("比例接近时缩放")}</SelectItem>
            <SelectItem value="cover">{uiText("裁切填满")}</SelectItem>
            <SelectItem value="contain">{uiText("完整留白")}</SelectItem>
          </SelectGroup></SelectContent>
        </Select>
      </div> : null}
      <p className="text-xs leading-5 text-muted-foreground">{uiText("放大不会增加原生细节；JPEG 的透明区域会铺白底。")}</p>
    </> : null}
  </fieldset>;
}
