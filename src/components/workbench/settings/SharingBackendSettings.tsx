import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { DEFAULT_SHARING_API_URL, normalizeSharingApiBaseUrl, type SharingBackendSettings as BackendSettings } from "@shared/sharing-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUiText } from "@/i18n";
import { getImageWorkbenchApi, getWorkbenchErrorMessage } from "@/lib/image-workbench-api";
import { SettingsRow } from "./SettingsPrimitives";

export function SharingBackendSettings(): React.ReactElement {
  const uiText = useUiText();
  const id = useId();
  const [settings, setSettings] = useState<BackendSettings | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    void Promise.resolve().then(() => getImageWorkbenchApi().getSharingBackend()).then((result) => {
      if (!active) return;
      setSettings(result);
      setDraft(result.effectiveUrl);
    }).catch((reason) => { if (active) setError(getWorkbenchErrorMessage(reason)); });
    return () => { active = false; };
  }, [reload]);

  async function save(value: string): Promise<void> {
    setBusy("save"); setError(""); setMessage("");
    try {
      const result = await getImageWorkbenchApi().saveSharingBackend(normalizeSharingApiBaseUrl(value));
      setSettings(result); setDraft(result.effectiveUrl); setMessage(uiText("后台地址已保存"));
    } catch (reason) { setError(getWorkbenchErrorMessage(reason)); }
    finally { setBusy(null); }
  }

  async function test(): Promise<void> {
    setBusy("test"); setError(""); setMessage("");
    try {
      const result = await getImageWorkbenchApi().testSharingBackend(normalizeSharingApiBaseUrl(draft));
      setMessage(`${uiText("连接与认证通过")} · ${result.latencyMs} ms`);
    } catch (reason) { setError(getWorkbenchErrorMessage(reason)); }
    finally { setBusy(null); }
  }

  return <SettingsRow title={<label htmlFor={id}>{uiText("分享后台地址")}</label>} description={uiText("保存后用于新分享，当前分享不受影响。")}>
    <form noValidate onSubmit={(event) => { event.preventDefault(); void save(draft); }} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={id}
          type="url"
          autoComplete="url"
          spellCheck={false}
          value={draft}
          placeholder={DEFAULT_SHARING_API_URL}
          disabled={!settings || busy !== null}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
          className="min-w-0 basis-64 flex-1"
          onChange={(event) => { setDraft(event.target.value); setError(""); setMessage(""); }}
        />
        <Button type="submit" size="sm" disabled={!settings || busy !== null || draft === settings.effectiveUrl}>
          {busy === "save" ? <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden="true" /> : null}
          {uiText("保存地址")}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => void test()} disabled={!settings || busy !== null}>
          {busy === "test" ? <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden="true" /> : null}
          {uiText(busy === "test" ? "测试中…" : "测试连接")}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={!settings || busy !== null || draft === settings.defaultUrl} onClick={() => void save(settings?.defaultUrl ?? DEFAULT_SHARING_API_URL)}>
          {uiText("恢复默认")}
        </Button>
      </div>
      <p id={`${id}-help`} className="text-xs leading-relaxed text-muted-foreground">{uiText("填写 HTTPS 域名或完整 API 地址，无需填写密钥。")}</p>
      {error ? <p id={`${id}-error`} role="alert" className="text-xs leading-relaxed text-destructive">{uiText(error)}</p> : null}
      {message ? <p role="status" className="text-xs leading-relaxed text-muted-foreground">{message}</p> : null}
      {!settings && error ? <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setReload((value) => value + 1)}>{uiText("重新加载")}</Button> : null}
    </form>
  </SettingsRow>;
}
