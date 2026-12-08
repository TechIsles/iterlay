# 开源版与后台的连接边界

## 默认离线运行

应用不再内置商业后台地址。`ITERLAY_LICENSE_API_URL` 未设置或为空时，不发送产品统计请求。模型服务、更新检查等独立连接仍按各自配置运行。

灵感来源维护在 `shared/inspiration-sources.json`，包含名称、站点链接、分类、描述、启用状态、排序和内嵌图标。初始 18 个站点与 13 个图标复制自 NAS 上部署的 Iterlay Manage 服务（2026-10-19），不依赖旧后台的列表或图标接口。新增或修改后重新构建应用即可；打开站点仍会访问对应外部网站。

## 模板投稿与反馈

统一使用 [GitHub Issues](https://github.com/Davied-H/iterlay/issues)。应用只打开预填草稿，由用户登录 GitHub 并确认提交，不自动创建 Issue。

- 模板详情的“投稿”入口提供本地导出与 Issue 草稿。用户检查导出文件中的提示词和示例图，将 `.itt` 压缩为 ZIP 后作为附件上传；讨论与处理进度在 Issue 中跟踪。
- 浮动反馈组件继续使用 GitHub Issues，不调用原反馈接口、不自动截图上传。
- 旧模板投稿、审核查询与反馈 IPC 保留兼容入口，但不再连接商业托管服务。

## 可选统计 API

需要统计时，在启动应用前显式配置 API 根地址，例如：

```bash
ITERLAY_LICENSE_API_URL=https://your-backend.example/api/v1 pnpm dev
```

配置后，开源版向 `POST <API根地址>/analytics/anonymous-events` 发送事件。匿名 ID 是本次应用进程生成的随机值的 SHA-256，进程内保持一致、重启后更换，不采集设备指纹、不依赖商业授权签名。它用于会话级统计，不能据此计算跨会话的独立用户数。网络失败不影响工作台操作。

## 在线分享：直连优先，加密中继兜底

在线分享独立于商业许可与统计 API。默认连接 NAS 上的私有 Iterlay Manage，后台暂不开源；App 不携带后台密钥，不要求用户激活商业授权。`shared/sharing-availability.ts` 是入口发布开关，当前两端联调已通过并开启。

发送端与接收端优先使用 WebRTC 数据通道。无法直连时，自动改走现有 HTTPS 中继，不需要为 NAS 新增 UDP/TURN 端口。两条路径都使用同一套 AES-256-GCM 数据封装；WebRTC 另外提供 DTLS 传输保护。默认使用 Cloudflare 公共 STUN（`stun:stun.cloudflare.com:3478`）发现可用地址；STUN 或网络不可用时仍可使用加密中继。

每次分享生成独立内容密钥，保存在链接的 `#k=...` 中；HTTP 请求不包含 URL fragment，内容密钥不提交 Manager。清单、图片、提示词、参考图和连接协商数据在发送端加密，由接收端解密，NAS 只转发密文。接收页面显示“设备直连”或“加密中继”。完整链接本身是访问凭据，转发完整链接意味着授予访问；安全假设包括 NAS 下发的接收页面代码可信，不防托管方恶意修改接收页面。

首次主动分享时，App 在隔离工作区的 `sharing/identity.pem` 创建独立 Ed25519 密钥（文件权限 0600）；不采集设备指纹、不复用模型密钥。`POST /api/v1/sharing/sessions` 使用版本、安装公钥、App 版本、毫秒时间戳、24 字节 nonce 及签名，签名绑定用途和完整请求体 SHA-256。服务端检查两分钟时钟窗口、防重放和创建频率。该身份仅证明持有安装密钥，不代表已登录用户，也不能访问商业服务或管理员接口。

创建成功后，随机会话凭据只用于当前分享的轮询、回传和关闭。单个安装最多一个在线分享、最多三个直连接收端；原始单文件上限 32MiB。手动关闭、退出 App、会话到期或管理员关闭会撤销新访问；已下载内容无法追回。最长六小时，断线后无活跃轮询超过 90 秒会被后台清理。后台重启会结束内存中的分享会话，防重放缓存同样为进程内短期状态。

在“设置 → 存储 → 在线分享”中配置分享后台地址，可保存、恢复默认和测试连接。填写域名时自动补全 `/api/v1`，保存后新建分享立即使用新地址，现有分享继续绑定原后台。连接测试用一次性身份创建并关闭测试会话，不中断用户当前分享，也不保存未提交的地址。

配置优先级为：设置中保存的 `onlineSharingApiUrl`、环境变量 `ITERLAY_SHARING_API_URL`、内置 NAS 默认服务。非本机地址必须使用 HTTPS；该配置不启用统计或商业授权。图片、文件和微信表情继续支持本地导出，链接导入会在 App 内解密提示词与参考图。

协议与运行验证：先编译 Electron TypeScript，再执行 `ITERLAY_SHARING_BUILD_DIR=output/sharing-smoke-build node scripts/sharing-smoke.mjs`（先用 `pnpm exec tsc -p electron/tsconfig.json --outDir output/sharing-smoke-build` 生成对应目录）。该检查在 Node 中运行真实接收页面脚本、WebCrypto 和 WebRTC UDP 通道，验证直连、禁用直连后的加密中继、文件 SHA-256 和关闭后的 410；不启动自动化浏览器，也不替代真实浏览器的视觉及兼容性验收。
