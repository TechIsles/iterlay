import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  NodeResizeControl,
  NodeToolbar,
  Position,
  type NodeProps,
} from "@xyflow/react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Pencil,
  PanelTop,
  Pause,
  Play,
  RectangleHorizontal,
  RotateCw,
} from "lucide-react";
import { useUiText } from "@/i18n";
import { normalizeCanvasLinkUrl } from "@shared/canvas-link";
import type { BoardLinkNode } from "@shared/types";
import { useDebouncedNodeCommit } from "./use-debounced-node-commit";
import { useSiteIcon } from "./use-site-icon";
import "./canvas-appearance.css";

export interface LinkNodeData extends Record<string, unknown> {
  title?: string;
  url: string;
  description?: string;
  viewMode?: "card" | "preview";
  cardWidth?: number;
  previewWidth?: number;
  previewHeight?: number;
  displayWidth?: number;
  displayHeight?: number;
  onBeforeChange?: () => void;
  onChange?: (id: string, patch: Partial<BoardLinkNode>) => void;
}
interface LinkDraft {
  url: string;
  title: string;
  description: string;
}

function LinkNodeComponent({
  id,
  data,
  selected,
}: NodeProps): React.ReactElement {
  const t = useUiText();
  const d = data as LinkNodeData;
  const [draft, setDraft] = useState<LinkDraft>({
    url: d.url,
    title: d.title ?? "",
    description: d.description ?? "",
  });
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [editing, setEditing] = useState(!normalizeCanvasLinkUrl(d.url));
  const [resizeWidth, setResizeWidth] = useState<number | null>(null);
  const [resizeHeight, setResizeHeight] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const startButton = useRef<HTMLButtonElement>(null);
  const [frameState, setFrameState] = useState<"loading" | "ready" | "slow">(
    "loading",
  );
  const [failedIcon, setFailedIcon] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const section = useRef<HTMLElement>(null);
  const urlInput = useRef<HTMLInputElement>(null);
  const source = normalizeCanvasLinkUrl(draft.url);
  const preview = !editing && d.viewMode === "preview" && Boolean(source);
  const icon = useSiteIcon(normalizeCanvasLinkUrl(d.url));
  useEffect(() => {
    setInteracting(false);
    if (!preview) return;
    setFrameState("loading");
    const timer = window.setTimeout(
      () =>
        setFrameState((current) => (current === "loading" ? "slow" : current)),
      12000,
    );
    return () => window.clearTimeout(timer);
  }, [preview, source, reload]);
  useEffect(() => {
    if (!selected) setInteracting(false);
  }, [selected]);
  const { schedule, finish, cancel } = useDebouncedNodeCommit(
    (value: LinkDraft) => d.onChange?.(id, value),
    undefined,
    d.onBeforeChange,
  );
  useEffect(() => {
    cancel();
    setDraft({
      url: d.url,
      title: d.title ?? "",
      description: d.description ?? "",
    });
  }, [cancel, d.url, d.title, d.description]);
  useEffect(() => {
    if (selected && editing) urlInput.current?.focus();
  }, [selected, editing]);
  useLayoutEffect(() => {
    const height = section.current?.offsetHeight;
    if (
      !preview &&
      resizeWidth === null &&
      height &&
      Math.abs(height - (d.displayHeight ?? 216)) > 1
    )
      d.onChange?.(id, { displayHeight: height });
  }, [d, editing, draft.description, resizeWidth, id, preview]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const update = (patch: Partial<LinkDraft>): void => {
    const value = { ...draftRef.current, ...patch };
    draftRef.current = value;
    setDraft(value);
    schedule(value);
  };
  const done = (): void => {
    finish();
    if (source) setEditing(false);
  };
  const togglePreview = (): void => {
    if (!source) return;
    finish();
    d.onBeforeChange?.();
    setEditing(false);
    d.onChange?.(
      id,
      preview
        ? {
            viewMode: "card",
            previewWidth: d.displayWidth ?? 800,
            previewHeight: d.displayHeight ?? 560,
            displayWidth: d.cardWidth ?? 360,
            displayHeight: 216,
          }
        : {
            viewMode: "preview",
            cardWidth: d.displayWidth ?? 360,
            displayWidth: d.previewWidth ?? 800,
            displayHeight: d.previewHeight ?? 560,
          },
    );
  };
  const beginEditing = (): void => {
    if (preview) togglePreview();
    setEditing(true);
  };
  const host = source ? new URL(source).hostname : t("尚未填写链接");
  return (
    <section
      ref={section}
      data-link-node=""
      data-selected={selected ? "true" : undefined}
      className="canvas-link-node"
      data-preview={preview ? "true" : undefined}
      tabIndex={0}
      aria-label={t("链接卡片")}
      style={{
        width: resizeWidth ?? d.displayWidth ?? (preview ? 800 : 360),
        minHeight: editing ? 292 : preview ? 320 : 180,
        height: preview ? (resizeHeight ?? d.displayHeight ?? 560) : undefined,
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!preview) beginEditing();
      }}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === "Enter" || e.key === "F2")
        ) {
          e.preventDefault();
          e.stopPropagation();
          beginEditing();
          requestAnimationFrame(() => urlInput.current?.focus());
        }
      }}
    >
      <NodeToolbar
        isVisible={selected}
        position={Position.Top}
        offset={10}
        className="nodrag nopan nowheel"
      >
        <div
          role="toolbar"
          aria-label={t("链接操作")}
          className="canvas-text-toolbar"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="canvas-appearance-button"
            disabled={!source || !d.onChange}
            aria-label={preview ? t("切回卡片") : t("预览网页")}
            title={preview ? t("切回卡片") : t("预览网页")}
            onClick={togglePreview}
          >
            {preview ? (
              <RectangleHorizontal size={15} />
            ) : (
              <PanelTop size={15} />
            )}
          </button>
          {source ? (
            <a
              className="canvas-appearance-button"
              aria-label={t("打开链接")}
              title={t("打开链接")}
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              onClick={finish}
            >
              <ExternalLink size={15} />
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="canvas-appearance-button"
              aria-label={t("打开链接")}
            >
              <ExternalLink size={15} />
            </button>
          )}
          <button
            type="button"
            className="canvas-appearance-button"
            aria-label={t("编辑链接")}
            onClick={beginEditing}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            disabled={!source}
            className="canvas-appearance-button"
            aria-label={t("复制链接")}
            onClick={async () => {
              if (!source) return;
              try {
                await navigator.clipboard.writeText(source);
                setNotice(t("链接已复制"));
              } catch {
                setNotice(t("无法复制，请手动复制地址"));
              }
            }}
          >
            <Copy size={15} />
          </button>
        </div>
      </NodeToolbar>
      {editing ? (
        <div
          className="canvas-link-editor nodrag nopan nowheel"
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (
              e.key === "Enter" &&
              !e.nativeEvent.isComposing &&
              e.target instanceof HTMLInputElement
            ) {
              e.preventDefault();
              done();
            }
            if (e.key === "Escape" && !e.nativeEvent.isComposing) {
              finish();
              setEditing(false);
            }
          }}
        >
          <label>
            {t("网址")}
            <input
              ref={urlInput}
              type="url"
              aria-label={t("链接网址")}
              maxLength={2048}
              placeholder="https://"
              value={draft.url}
              onChange={(e) => update({ url: e.target.value })}
              onBlur={finish}
              aria-invalid={Boolean(draft.url.trim() && !source)}
            />
          </label>
          {draft.url.trim() && !source ? (
            <p className="canvas-color-error" role="status">
              {t("请输入完整的 HTTP 或 HTTPS 地址")}
            </p>
          ) : null}
          <label>
            {t("标题")}
            <input
              aria-label={t("链接标题")}
              maxLength={200}
              placeholder={t("给参考资料起个名字")}
              value={draft.title}
              onChange={(e) => update({ title: e.target.value })}
              onBlur={finish}
            />
          </label>
          <label>
            {t("说明")}
            <textarea
              aria-label={t("链接说明")}
              rows={3}
              maxLength={1000}
              placeholder={t("写下简短说明…")}
              value={draft.description}
              onChange={(e) => update({ description: e.target.value })}
              onBlur={finish}
            />
          </label>
          <button
            type="button"
            className="canvas-link-done"
            disabled={!source}
            onClick={done}
          >
            <Check size={14} />
            {t("完成")}
          </button>
        </div>
      ) : preview && source ? (
        <>
          <div className="canvas-link-web-heading">
            <span className="canvas-link-web-title">
              {draft.title.trim() || host}
            </span>
            <div
              className="canvas-link-web-actions nodrag nopan"
              onDoubleClick={(e) => e.stopPropagation()}
            >
              {interacting ? (
                <button
                  type="button"
                  title={t("退出网页操作")}
                  aria-label={t("退出网页操作")}
                  onClick={() => {
                    setInteracting(false);
                    requestAnimationFrame(() => startButton.current?.focus({ preventScroll: true }));
                  }}
                >
                  <Pause size={14} />
                </button>
              ) : null}
              <button
                type="button"
                title={t("刷新网页")}
                aria-label={t("刷新网页")}
                onClick={() => setReload((value) => value + 1)}
              >
                <RotateCw size={14} />
              </button>
              <button
                type="button"
                title={t("切回卡片")}
                aria-label={t("切回卡片")}
                onClick={togglePreview}
              >
                <RectangleHorizontal size={14} />
              </button>
            </div>
          </div>
          <div
            className={`canvas-link-web-body${interacting ? " nodrag nopan nowheel" : ""}`}
            data-interacting={interacting || undefined}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {frameState === "loading" ? (
              <div className="canvas-link-web-status" role="status">
                {t("正在载入网页…")}
              </div>
            ) : null}
            <div className="canvas-link-web-frame" inert={!interacting} aria-hidden={!interacting || undefined}>
              <iframe
                key={`${source}:${reload}`}
                title={t("网页预览：{{ui:0}}", [draft.title.trim() || host])}
                src={source}
                sandbox="allow-scripts allow-forms"
                allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'"
                referrerPolicy="no-referrer"
                tabIndex={interacting ? 0 : -1}
                onLoad={() => setFrameState("ready")}
                style={{
                  pointerEvents: !interacting || resizeWidth !== null ? "none" : undefined,
                }}
              />
            </div>
            {!interacting ? (
              <div className="canvas-link-web-mask">
                <button
                  ref={startButton}
                  type="button"
                  className="canvas-link-web-start nodrag nopan nowheel"
                  title={t("开始操作网页")}
                  aria-label={t("开始操作网页")}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); setInteracting(true); }}
                >
                  <Play aria-hidden size={24} fill="currentColor" />
                </button>
              </div>
            ) : null}
          </div>
          <div
            className="canvas-link-web-footer nodrag nopan nowheel"
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <span role={frameState === "slow" ? "status" : undefined}>
              {frameState === "slow"
                ? t("网页暂未响应")
                : t("页面空白或无法操作？")}
            </span>
            <a
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              {t("在浏览器打开")}
            </a>
          </div>
        </>
      ) : (
        <div className="canvas-link-preview">
          <div className="canvas-link-heading">
            <span className="canvas-link-symbol">
              {icon && failedIcon !== icon ? (
                <img
                  src={icon}
                  alt=""
                  draggable={false}
                  onError={() => setFailedIcon(icon)}
                />
              ) : (
                <Link2 size={20} aria-hidden />
              )}
            </span>
            <div>
              <h3>{draft.title.trim() || host}</h3>
              <span>{t("参考链接")}</span>
            </div>
          </div>
          <p className="canvas-link-description">
            {draft.description || t("双击补充链接说明")}
          </p>
          {source ? (
            <a
              className="canvas-link-address nodrag nopan"
              title={draft.url}
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                finish();
              }}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              {draft.url}
            </a>
          ) : (
            <div className="canvas-link-address" title={draft.url}>
              {draft.url || t("双击填写链接")}
            </div>
          )}
        </div>
      )}
      {notice ? (
        <span className="canvas-link-notice" role="status">
          {notice}
        </span>
      ) : null}
      {selected && d.onChange ? (
        <NodeResizeControl
          position="bottom-right"
          resizeDirection={preview ? undefined : "horizontal"}
          minWidth={preview ? 360 : 240}
          minHeight={preview ? 320 : 180}
          maxWidth={preview ? 1600 : 1200}
          maxHeight={preview ? 1200 : undefined}
          onResizeStart={() => {
            finish();
            d.onBeforeChange?.();
          }}
          onResize={(_e, size) => {
            setResizeWidth(size.width);
            if (preview) setResizeHeight(size.height);
          }}
          onResizeEnd={(_e, size) => {
            setResizeWidth(null);
            setResizeHeight(null);
            d.onChange?.(id, {
              ...(preview
                ? {
                    previewWidth: Math.round(size.width),
                    previewHeight: Math.round(size.height),
                  }
                : {}),
              displayWidth: Math.round(size.width),
              displayHeight: preview
                ? Math.round(size.height)
                : (section.current?.offsetHeight ?? 216),
            });
          }}
        />
      ) : null}
    </section>
  );
}
export const LinkNode = memo(LinkNodeComponent);
