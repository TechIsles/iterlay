# Iterlay macOS 安装体积归因

测量时间：2026-12-06 11:19（Asia/Shanghai）。对象：`/Applications/Iterlay.app`，版本 0.1.71，arm64，本地 ad-hoc 签名版本。本次只读排查安装包，未精简依赖或重新安装。

## 口径

单位为 MiB（1 MiB = 1,048,576 字节）。安装目录普通文件逻辑大小约 392.23 MiB；之前构建审计含符号链接自身大小，报告约 392.90 MiB。磁盘分配大小、Finder 展示及压缩下载包可能不同，不能直接混用。

## 安装目录分布

| 部分 | MiB | 说明 |
| --- | ---: | --- |
| Frameworks | 226.03 | Electron Framework 本身 224.41，其余是 Helper 与基础框架 |
| Resources/app.asar | 139.23 | 应用代码、前端资源及生产依赖 |
| Resources/cli | 21.35 | 随包 CLI 与 Sharp/libvips 图片处理依赖 |
| 其他 | 约 5.62 | 图标、解包原生模块、演示素材、插件和签名等 |

插件 0.19 MiB，演示素材 0.95 MiB，Skill 0.05 MiB，均不是主要来源。画板用户数据由 `electron/main.ts` 放在 Electron userData 下的 workspace，并非安装目录中的本次测量内容。

## ASAR 内部

`@electron/asar` 通过 electron-builder → app-builder-lib 的实际依赖解析，递归 getRawHeader().header，仅累加非 unpacked 文件。

| 内容 | 有效文件 MiB |
| --- | ---: |
| node_modules | 112.81 |
| dist | 18.46 |
| dist-electron | 2.07 |

有效文件之和与 ASAR 总大小的差额约 5.89 MiB，为归档头和文件元数据等开销。

依赖按顶层包目录聚合，包含其嵌套依赖，不能当成每个包自身代码大小：

| 包目录 | MiB |
| --- | ---: |
| @mistralai/mistralai | 10.75 |
| mediabunny | 10.73 |
| @earendil-works/pi-coding-agent | 10.56 |
| werift | 10.19 |
| @mariozechner/pi-ai | 6.99 |
| openai | 6.43 |
| @google/genai | 4.71 |
| @earendil-works/pi-ai | 3.62 |

观察到的精简候选：依赖目录中类型声明 7.50 MiB、非声明 TypeScript 文件 14.76 MiB、docs/examples/test 等目录 5.95 MiB。分类存在交集，不可直接相加为可节省量；Agent 扩展和动态加载可能使用源文件或文档，删除前必须检查运行时访问。

包内同时存在 @mariozechner/pi-ai 0.73.1 和 @earendil-works/pi-ai 0.84.2；当前源码分别由 electron/agents/tool-runtime.ts 和 coding-runtime.ts 使用，两者依赖的 OpenAI/Google 等 SDK 版本也不同。因此合并需要兼容性迁移，不能直接删掉其中一个目录。

mediabunny 带 CJS、ESM、node、min 等多种产物；werift 带多个 bundle/polyfill；@google/genai 带 node/web 和 CJS/ESM 产物。可基于实际入口检查裁剪。前端另有 3.21 MiB 的 board-library-reference PNG，以及 3.35 MiB 的 code-sandbox HTML，后者是运行功能，不能按示例删除。

## 优化顺序与限制

1. 按依赖逐项验证并排除不使用的文档、示例、类型、源码和重复构建产物，保留许可证以及运行时读取的资源。
2. 评估统一两套 Agent SDK 和其依赖版本，覆盖两种 Agent 运行流程。
3. 压缩较大界面 PNG，检查 CLI 图片处理运行时的可裁剪文件。
4. 重新打包，运行现有 package:verify 与功能回归，再给出实测节省值。

当前最大头是 Electron 运行环境，依赖打包也有可改善空间。尚未执行裁剪，不能承诺具体优化后的体积。当前构建审计的 App 380 MiB / ASAR 120 MiB 预算均未通过。
