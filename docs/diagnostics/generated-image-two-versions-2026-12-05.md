# 新生成图片显示 v2/2 的排查

2026-12-05，仅排查，未修改应用代码或画板数据，未提交，未重新生成图片。

## 结论

原图和本地交付图被放入同一 `versions` 数组，前端直接按数组长度显示 v2/2。这是现有实现主动记录两份文件的结果；数据保留符合旧规则，但将尺寸/格式交付差异与创作迭代统一计数，会误导用户。

本轮三张视觉稿并非各生成两次。我在生成时指定了本地2048×1152交付，因此每张都触发这条路径。没有发生转换时，不会由该逻辑额外创建第二个版本。

## 当前运行数据

App工作区，画板 `3abc2ac8-b67c-4086-993f-5a1328bab420`。三张节点均有2个版本，每对版本的jobId相同，activeVersion为1。

截图对应B稿：任务 `b26f013f-3a16-4d1a-b378-6ff76b2aa773`，Job `e2134687-c1d1-4e9d-a326-e2554c105c1b`。

- 请求workflowMode=generate，n=1。
- delivery={format:png,size:2048x1152,fit:contain}。
- v1：模型原图，1672×941；v2：本地交付PNG，2048×1152。
- 一个生成Job，一份模型原图，一份本地编码结果。

## 源码链路

- `electron/application/image-output-delivery.ts:57`：格式、尺寸或质量需要变化时启动本地转换；不需要转换则直接使用原图；本地函数不调用生成Provider。
- `shared/image-output-delivery.ts:8`：deliveryBoardVersions在原图路径与交付路径不同的情况下，返回两项普通BoardNodeVersion；未标明原图/交付图类型。
- `electron/application/workspace-commands.ts:528`：CLI编辑与生成都使用上述版本列表；新节点激活最后一个版本。
- `electron/application/image-generation.ts:269`：生成结果持久化同样接入该列表。
- `src/features/generation/create-generation-controller.ts:402`、`:484`：网页/桌面生成与编辑也会将原图、交付图展开为版本，影响不局限于CLI。
- `src/components/canvas/image-node/ImageNodeVersions.tsx:86`、`:125`：直接使用versions.length和activeVersion输出版本计数，因此显示v2/2。

## 验证

读取了本机App真实画板和B稿真实任务；现有generation-delivery-versions及image-delivery-recovery两组测试13项通过。既有测试明确要求保留原图和交付图，同时断言只调用一次生成。

未启动浏览器或改动数据；用户截图作为可见现象证据。没有新增测试、没有声称修复。

## 建议

创作版本按生成/编辑迭代归组；原图和交付图保留为该版本的不同交付文件，在下载/交付设置中切换。调整应覆盖后端写入、前端生成/编辑、既有数据兼容、版本计数及其测试；不能仅隐藏全部版本条，也不应删除原图。

## 后续修复

2026-12-05 已完成源码修复与双端联调，安装版尚未替换；详见 [修复检查结果](codex-agent-sync-fix-2026-12-05.md)。上文保留排查当时状态。
