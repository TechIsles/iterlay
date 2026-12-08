import { useEffect, useState } from "react";
import {
  getImageWorkbenchApi,
  hasImageWorkbenchApi,
} from "@/lib/image-workbench-api";
import type { SiteIconResult } from "@shared/canvas-link";

const icons = new Map<
  string,
  { promise: Promise<SiteIconResult>; expiresAt: number }
>();

/** 按站点复用进行中的调用；持久缓存由后端维护，不写入画板。 */
export function useSiteIcon(source: string | undefined): string | null {
  const origin = source ? new URL(source).origin : "";
  const [icon, setIcon] = useState<{ origin: string; url: string | null }>();
  useEffect(() => {
    if (!origin || !hasImageWorkbenchApi()) return;
    let active = true;
    let cached = icons.get(origin);
    if (!cached || cached.expiresAt <= Date.now()) {
      const promise = Promise.resolve().then(() =>
        getImageWorkbenchApi().getSiteIcon(origin),
      );
      cached = { promise, expiresAt: Date.now() + 60 * 60 * 1000 };
      icons.set(origin, cached);
      // 控制单个renderer的缓存大小，后端磁盘缓存仍可复用。
      if (icons.size > 256) icons.delete(icons.keys().next().value!);
    }
    void cached.promise
      .then((result) => {
        if (active) setIcon({ origin, url: result.dataUrl });
      })
      .catch(() => {
        icons.delete(origin);
        if (active) setIcon({ origin, url: null });
      });
    return () => {
      active = false;
    };
  }, [origin]);
  return icon?.origin === origin ? icon.url : null;
}
