# App、CLI 与 Agent 连续创作

本次实现把选图、交接、任务状态、结果定位和再次创作接到同一工作区。源码已实现；安装版 App 需要使用包含这些改动的新构建，不能把源码或 CLI 更新当作 App 后台已更新。

## 日常操作

1. 在设置 → Coding Agent → 默认 Coding Agent 中选择 Codex 或 Claude Code。
2. 点击顶部机器人按钮，直接在所选工具继续；带上当前画板及选中图片的固定版本，无选图时仍可继续当前画板。
3. Codex 打开预填草稿，由用户发送；Claude Code 在 macOS 终端打开。没有新要求时等待用户输入，不自动生成。

已移除“交接图片与继续创作”“标注修改请求”弹窗和高级编辑中的标注请求提交入口。历史创作和修改请求数据保留，CLI 兼容接口仍可读取。

## CLI 用法

以下命令保留实际工作区所需的 `--app-path`、`--standalone`、`--user-data-path` 等上下文参数。

```sh
iterlay status --json
iterlay agent context --json
iterlay agent sessions --board <画板ID> --json
iterlay agent show <创作记录ID> --json
iterlay agent start --board <画板ID> --node <图片ID> --name "产品图探索" --json
iterlay image generate --session <创作记录ID> --prompt "下一张内容" --request-id <新请求ID> --out ./next.png --json
```

`agentWorkflowVersion:1` 表示后台支持此工作流。`agent context` 返回当前选择及 `sourcePath`、`sourceVersionId`、节点 ID 和预览信息；无选择时不代选另一张图片。当前选择仅保留在本次 App 运行中，创作记录保存在工作区的 `agent-creative-sessions.json`。

图片和视频提交返回 `sessionId`。后续 `--session` 沿用原画板及同类最近任务的模型；显式指定另一个画板会在提交前拒绝。换模型仍可显式传 `--provider`、`--model`。编辑已有节点使用 `call edit_image` 并传 `sessionId`、`boardId`、`nodeId`、固定 `sourcePath`，保留原节点版本链。

App 结果返回 `links.board` 和 `links.nodes`，使用现有 `iterlay://boards/.../nodes/...` 协议。独立运行不会返回冒充本机 App 画板的链接；使用托管路径和显式文件导出。

## 独立导出与应用到画板

```sh
# 默认只处理和导出文件，不更新画板节点。
iterlay image deliver --job <data.job.id> --delivery-format jpeg --delivery-size 1200x2000 --fit contain --out ./poster.jpg --json

# 明确把交付结果应用到画板当前版本。
iterlay image deliver --job <data.job.id> --delivery-format webp --apply-to-board --json
```

两种操作都复用已保存原图，不调用模型。`exportOnlyDeliveryVersion:1` 才表示后台支持默认不改画板的行为；新 CLI 会拒绝在旧后台假装进行独立交付。`appliedToBoard` 返回是否实际更新了节点，找不到节点时返回警告，不假报成功应用。

创作记录累计保留同一任务的导出路径，更新旧任务的导出信息不会改变新任务的顺序。原图、生成结果和交付文件保持可区分；更换交付规格不会重复提交生成。

## 结果与恢复

命令成功时 `ok:true`、退出码 0。交付或导出失败时返回 `ok:false`、非零退出码，并保留 `data` 中已生成的作品、任务和创作记录。检查 `data.outcome`：

| 状态 | 含义 | 恢复 |
| --- | --- | --- |
| `succeeded` | 所执行的阶段已完成 | 使用托管/导出文件 |
| `needs-delivery` | 原图成功，格式或尺寸交付待处理 | 调整参数后 `image deliver --job ...` |
| `needs-export` | 作品成功，本地文件写入未完成 | 原任务 `tasks wait --out ...` |
| `unknown` | 结果与费用尚不确定 | 查询原任务和历史，不重新提交 |

`generation`、`delivery`、`export` 分别报告各阶段，`nextAction.callsModel:false` 标识本地恢复操作。创作记录同步失败不会把已完成的生成变成失败，原任务仍可查询，并会返回记录同步警告。

## 验证入口

- `test/agent-workflow.test.ts`：选择、固定旧版本、持久化、交付副作用、结果链接和记录同步失败。
- `test/topbar-library-tooltip.test.ts`：直接继续、工具名称及重复点击保护。
- `test/cli-runtime.test.ts`：真实 CLI 子进程、旧后台拒绝、模型和画板续接、阶段失败及导出记录。
- 旧工作流脚本 `scripts/agent-workflow-smoke.mjs` 已不适用于精简后的入口，不能用于当前验收。原脚本：仅针对显式指定的本地隔离工作区；浏览器自动化须先获得用户许可。本地固定图片服务替代模型，外部 Agent 启动用替身，不发送真实消息。

本轮浏览器产物保存在 `output/agent-workflow-20261208/` 的各次运行目录。最终报告中的 `realModelCalls:0` 和 `externalAgentLaunch:stubbed` 明确区分真实后台链路与外部启动边界；真实启动参数另由单元测试验证。

2026-12-08 验证结果：全量 2553 项测试通过、5 项跳过；全量 TypeScript、本轮 ESLint、CLI 与前端生产构建通过。浏览器 7 项验收通过，覆盖选图与固定版本、状态增量更新、结果定位、独立导出和明确应用，以及窄窗口和深色主题；另完成独立 Node 工作区跨进程、服务重启和源图恢复验证。本次未调用真实模型，外部 Agent 启动边界使用替身；未实际发送外部聊天或更新 `/Applications/Iterlay.app`。

本地验收报告：`output/agent-workflow-20261208/1796713121298/report.json`。重新运行脚本会创建新的时间戳目录，保留此前产物。
