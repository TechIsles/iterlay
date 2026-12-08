import { build } from "esbuild";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import loadConfig from "tailwindcss/loadConfig.js";
import autoprefixer from "autoprefixer";
import { readFile, writeFile, access, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(directory, "../../..");
const baseline = path.join(directory, "baseline-preview.html");
try { await access(baseline); } catch { await copyFile(path.join(directory, "preview.html"), baseline); }
const result = await build({
  absWorkingDir: root,
  entryPoints: [path.join(directory, "detail-preview.tsx")],
  bundle: true, write: false, outdir: "output/crunch-detail-preview", format: "iife", platform: "browser", target: "es2022", minify: true,
  loader: { ".jpg": "dataurl", ".png": "dataurl", ".webp": "dataurl", ".woff2": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false", "import.meta.env.BASE_URL": '"/"' },
  metafile: true
});
const script = result.outputFiles.find(file => file.path.endsWith(".js"));
const styles = result.outputFiles.find(file => file.path.endsWith(".css"));
if (!script || !styles) throw new Error("预览构建输出缺少脚本或样式");
const config = loadConfig(path.join(root, "tailwind.config.ts"));
const compiled = await postcss([tailwindcss({ ...config, content: [path.join(root, "src/**/*.{ts,tsx}"), path.join(directory, "detail-preview.tsx")] }), autoprefixer]).process(styles.text, { from: undefined });
const css = compiled.css.replace(/<\/style/gi, "<\\/style");
const js = script.text.replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Iterlay · A 细节补齐版</title><link rel="icon" href="data:,"><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>\n`;
await writeFile(path.join(directory, "preview.html"), html);
await writeFile(path.join(directory, "detail-preview-inputs.json"), JSON.stringify(Object.keys(result.metafile.inputs).filter(name => name.startsWith("src/") || name.startsWith("docs/design/crunch-simplification")), null, 2));
console.log(`已构建 A 细节补齐版 ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MiB；首版保留为 baseline-preview.html。`);
