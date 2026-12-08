# Iterlay 画板视觉稿 · 品牌蓝

用户选择：保留简洁结构，增加有辨识度的色彩和细节。

本套为图片视觉稿，使用 Iterlay 生成底稿并做本地品牌精修，未修改应用功能代码。

## 查看

打开 [离线预览](index.html)，切换四个状态，可按原始像素放大或下载单张 PNG。

| 状态 | 成稿 | 设计重点 |
| --- | --- | --- |
| 工作区总览 | [浅色画板](branded/01-workspace-light.png) | 窄导航、悬浮工具、底部创作输入 |
| 图片编辑 | [编辑状态](branded/02-image-edit-light.png) | 大图、版本与右侧输入栏 |
| 深色工作区 | [深色与胶囊](branded/03-workspace-dark.png) | 石墨灰、蓝色焦点、草稿恢复入口 |
| 空白起步 | [空白画板](branded/04-empty-canvas-light.png) | 导入、最近素材、文字创作三个入口 |

## 视觉规则

- 延用现有蓝色 App 标志；品牌蓝 `#2456DD` 用于主操作、当前画板识别细节和选中态。
- 深色强调为 `#759EFF`，表面使用偏蓝石墨色；浅色表面为冷白，正文保持深色。
- 作品摄影保留自然色彩，UI 用色集中在可操作区域。
- 普通画板使用底部输入；编辑时使用右侧输入；收起后保留可恢复的草稿胶囊。
- 字体、图标和控件最终需在实现阶段统一，生成图不能直接作为组件实现规范。

## 运行与追溯

- 模式：本机 App 连接，`/Applications/Iterlay.app`。
- 工作区：`/Users/dong/Library/Application Support/Iterlay/workspace`。
- 成稿画板：`b8f37ca9-850c-4fe1-babf-c82502d11644`，名称「Iterlay · 画板视觉稿 · 品牌蓝」。
- 底稿画板：`029c77e0-e9b9-462c-95cf-6d635b788bf0`，名称「Iterlay · 画板工作区视觉稿 · 2026-12-05」。
- Provider：GPT Relay / `gpt-image-2.6-flare`，共提交 4 次生成；品牌精修未追加模型调用。

| 状态 | 生成任务 ID |
| --- | --- |
| 01-workspace-light | `iterlay-canvas-visual-20261205-01-light` |
| 02-image-edit-light | `1395225d-6a5f-4525-80f9-4d86179ebf56` |
| 03-workspace-dark | `5a4b960b-aec6-44bc-93ba-7f5424a91801` |
| 04-empty-canvas-light | `4ee8621f-439a-426a-9de2-2e55e7a7735a` |

完整的任务、Job、画板节点、受管路径、SHA-256 与检查结果见 [交付清单](manifest.json)。

## 尺寸与检查

- 四张上游原图均为 1672×941；`originals/` 完整保留原图。
- 四张成稿均为 PNG 2048×1152，使用本地 `contain` 等比留白处理，非模型原生 2K。
- 已逐张查看全图；主要内容、边缘与操作按钮可见；小图标、抗锯齿及版本轮廓需实现时统一。
- 尺寸脚本通过；物理尺寸与画板节点一致；受管图片与本地成稿哈希一致。
- 画板包含 4 个节点，`overlappingNodePairs` 为空；已通过 CLI 请求打开并适应画板。
- 未核验 App 窗口内实际显示效果；未运行浏览器交互测试；不将安全区或实际控件对比度标记为已通过。

## 文件

- `branded/`：最终品牌版；`screens/`：统一尺寸后的生成底稿；`originals/`：原始返回。
- `*.prompt.txt`：实际提交的生成提示词。
- `brand-finish.py`：可复现的本地品牌处理脚本，依赖 Pillow 与项目现有 App 图标。
- `board.json` / `board-layout.json`：当前成稿画板快照与布局证据。

下一步：以浅色总览和编辑状态确认布局与品牌色，再决定是否实现到产品。
