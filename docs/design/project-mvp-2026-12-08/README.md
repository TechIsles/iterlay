# Iterlay · 项目多画板 MVP 视觉稿

本套交付 14 张独立桌面视觉稿，均为 PNG 2048×1152。用于评审项目结构、页面布局和操作状态，尚未实现到应用。

用户已明确的方向：**多个画板构成一个项目；项目是一级入口；先完成 MVP，再扩展功能。**

## 查看

- [逐页预览](index.html)：页面导航、总览、原始尺寸和单张下载；可用左右方向键切换。
- [整套概览](overview.png)：快速查看页面覆盖范围。
- [完整包](iterlay-project-mvp-visuals.zip)：14 张视觉稿、预览页、说明、制作脚本与素材来源。
- Iterlay 画板：**Iterlay · 项目多画板 MVP · 全页面视觉稿 · 2026-12-08**。

## 页面与状态

| 稿件 | 场景 | 主要设计意图 |
| --- | --- | --- |
| [01 项目列表](screens/01-projects.png) | 首页 | 项目作为主体；作品拼合封面与画板数量表达容器关系 |
| [02 首次使用空状态](screens/02-projects-empty.png) | 首页为空 | 用明确的新建入口开始，无额外配置步骤 |
| [03 新建项目](screens/03-create-project.png) | 对话框 | 只填写名称，自动添加一个空白画板 |
| [04 项目工作区](screens/04-workspace.png) | 核心工作页面 | 项目栏、画板标签与画布分层，不重复使用画板侧栏 |
| [05 项目内空白画板](screens/05-board-empty.png) | 新画板 | 导入、文字与直接生成三个起步入口 |
| [06 新建画板](screens/06-create-board.png) | 标签加号浮层 | 在当前位置命名并创建，保持项目上下文 |
| [07 画板重命名](screens/07-board-rename.png) | 原位编辑 | 回车保存，Esc 取消 |
| [08 项目重命名](screens/08-project-rename.png) | 卡片原位编辑 | 名称变化不影响项目身份与内容 |
| [09 删除画板](screens/09-delete-board.png) | 确认对话框 | 明确单个画板与可恢复性 |
| [10 删除项目](screens/10-delete-project.png) | 确认对话框 | 建议只解除项目归属，保留画板与素材 |
| [11 搜索无结果](screens/11-search-empty.png) | 搜索反馈 | 与首次使用为空区分，提供清除操作 |
| [12 多画板与保存异常](screens/12-workspace-resilience.png) | 边界状态 | 更多画板、后台生成、保存失败与草稿保留 |
| [13 未归组画板](screens/13-ungrouped-boards.png) | 旧数据兼容 | 承接旧画板及删除项目后保留的画板 |
| [14 移入项目](screens/14-move-to-project.png) | 旧画板整理 | 选择目标项目，保留已有内容与素材 |

其余现有设置、历史、生成参数、素材及助手页面不因本 MVP 改版；图中保留入口，不重复设计其既有页面。13、14 是兼容旧数据的补充稿，是否随首版一起交付由评审决定。

## 视觉与交互建议

- 延用现有蓝色 App 图标。主色 `#2456DD`，文字 `#182235`，次要文字 `#647185`，界面底色 `#F6F8FB`；危险操作使用 `#B9363D`。
- 桌面逻辑画幅为 1440×810，交付等比渲染为 2048×1152。控件紧凑，表单和标签保留独立的箭头、确认图标与文字空间。
- 首页项目卡片显示名称、画板数量和更新时间；打开项目后直接回到上次使用的画板，不增加中间总览页面。
- 项目内通过一行顶部标签切换画板。画板多时使用更多菜单，新增入口持续可见。
- 新建项目自动添加一个空白画板；项目及画板名称采用原位重命名；画板内容、草稿、视口及生成任务分别保持归属。
- 删除项目保留画板，是本轮的设计建议，未获用户单独确认；删除画板复用已有回收站。图中的项目、数量、时间与生成状态均是示例数据。
- 本套以浅色桌面界面为评审基准；静态图片没有验证实际交互、响应式、键盘行为或运行中的无障碍属性。

## 制作方式与 Iterlay 记录

本轮按用户要求通过 using-iterlay 连接本机 App。当前保存的 GPT Relay / `gpt-image-2.6-flare` 在两个正式生成请求中均返回“Provider 鉴权失败，请检查 API Key。”。没有成功的模型图片；未重复提交这些失败请求。

为完成视觉交付，改用项目已有品牌图标与作品素材，通过 Pillow 精确排版完整界面，再用 Iterlay CLI 将 14 张成稿导入同一画板。图片是本地设计成稿，不是本轮模型生成结果，也不是现有应用功能截图。

- 模式：App 连接；安装路径 `/Applications/Iterlay.app`。
- CLI：`/Users/dong/.local/bin/iterlay`。
- 工作区：`/Users/dong/Library/Application Support/Iterlay/workspace`。
- 画板 ID：`2cf87584-cfe1-4095-ac48-1ab9c883f9cb`。
- 两个失败任务 ID：`iterlay-project-mvp-20261208-01-projects`、`iterlay-project-mvp-20261208-04-workspace`。
- 每张稿的节点 ID、受管路径、哈希与检查结果见 [manifest.json](manifest.json)。

## 检查范围

- 已逐张打开全部 14 张成稿，检查文字、浮层、主要控件与边缘完整性。
- 统一尺寸通过 using-iterlay 的 `validate-image-batch.mjs` 检查。
- 所有记录的文字边界均位于横向 4%、纵向 3% 安全区内；图形图标边界未单独纳入该数值检查。
- 已核对本地 PNG 与受管文件哈希、节点物理尺寸，并读取画板布局检查重叠。
- 离线预览仅进行了源码语法与文件链接检查，未启动浏览器自动化。
- App 内的真实窗口显示效果未进行截图验收；不将 CLI 的打开回执当成视觉验收。

## 文件与重现

- `screens/`：14 张成稿；`overview.png`：整套概览。
- `source-assets/` 和 [source-provenance.json](source-provenance.json)：现有项目素材副本与来源。
- `render.py`：完整界面排版脚本。使用本机已有 Pillow、Hiragino Sans GB、STHeiti Medium 与 Avenir Next 字体。
- `build-preview.py`：生成离线预览及概览图。脚本用于设计交付，没有接入应用运行时。
- `prompts/`、`common.prompt.txt`、`records/`：原始生成计划和两个失败请求的追溯资料；这些提示词没有生成最终成稿。
- `board.json`、`board-layout.json`：交付画板与布局证据。

在具备上述字体的 macOS 上，可用 `python3 render.py` 重新排版，再用 `python3 build-preview.py` 更新预览。后续改稿须重新导入并核对画板中的文件版本，不能只修改本地图片。

下一步：优先评审 01 项目列表和 04 项目工作区，确认一级入口与标签栏的结构；之后再确定管理操作及旧数据兼容的首版边界。
