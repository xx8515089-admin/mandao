# MANDO 漫画阅读站

Nuxt 4 + Vue 3 + TypeScript。已按 `openapi-frontend.json`、`前端接口文档.md`（2026-10-06）及后续的 `app-api-implementation.md` 重新核对 Java 后端接入，默认使用真实数据。

## 启动与配置

Node.js 22.12+。

```sh
npm install
npm run dev
```

本地访问 `http://127.0.0.1:3000`。当前 `.env` 已配置用户提供的内网地址和产品包名：

```dotenv
NUXT_BACKEND_BASE=http://10.0.0.199:8080/comics-project
NUXT_PACKAGE_NAME=com.comicnest
NUXT_CHANNEL_ID=
NUXT_PUBLIC_API_BASE=/api/backend
NUXT_PUBLIC_USE_MOCK=false
```

`.env` 不提交 Git。其他部署环境复制 `.env.example`，由部署方注入真实配置。渠道留空时使用后端默认渠道。浏览器只访问同源 `/api/backend`，Nuxt 服务端转发到 Java；部署机器必须能访问后端内网地址。

### 开发启动与首次访问

`pnpm dev`（或 `npm run dev`）使用按需编译：终端输出服务地址后，第一次访问还会编译页面和依赖；后续访问复用缓存。开发时保持服务运行，不要在每次启动前删除 `.nuxt` 或 `node_modules/.cache`，浏览器开发工具也不要勾选 Disable cache。图标组件直接引入使用到的 Lucide 图标，并作为 Vite 依赖扫描入口，避免页面打开后再补一轮图标预构建。

全局 Sheet 在首次打开时才加载，充值、反馈、评论、章节目录等内容各自按需加载；首次打开后保留 Sheet 容器，以支持关闭动画和重复打开。服务端 Google SDK 只在验证 Google 登录时加载，普通页面和登录 nonce 请求不会初始化它。这些优化保留服务端渲染和热更新，不改变业务接口的等待逻辑。

首页在服务端并行获取用户资料、初始化和排行榜；预加载结果仅属于当前请求，页面复用同一请求的结果。服务端渲染仍会等待首页接口返回，`lazy: true` 只避免客户端导航被数据请求阻塞。真实接口耗时应与开发编译耗时分别观察。

测试接近上线的启动和访问速度时，先执行一次 `npm run build`，然后运行 `npm run preview`。重新启动已构建的服务无需重新构建；修改代码后才需要再次构建。预览命令会加载项目 `.env`。

```sh
npm run check
npm run build
npm run test:integration
node --env-file=.env .output/server/index.mjs
```

`test:integration` 使用生产构建和本机模拟后端验证代理协议，不会访问实际业务服务，不会产生实际账户、邮件、反馈或交易。

## PWA 安装与离线提示

生产构建已启用 PWA；使用 `pnpm build` 后运行 `pnpm preview` 验证。线上须使用 HTTPS，本机可用 `http://localhost` 或回环地址。手机访问电脑的普通 HTTP 局域网地址不满足 Service Worker 的安全上下文要求。`pnpm dev` 不注册 Service Worker，也不提供 `/sw.js`，避免缓存干扰热更新。

- Android / Chromium 浏览器满足安装条件后，「我的」页出现 **Install MANDO** 入口；也可使用浏览器自带的安装菜单。Safari 在 iPhone / iPad 上显示添加到主屏幕的操作提示。安装后以独立窗口打开，使用现有 MANDO 图标，支持 maskable 和 Apple 图标。
- 仅缓存 `/offline.html`、`/offline.js`、`/favicon.svg`。页面始终走网络，网络失败时回退到六语言离线提示页，重连后恢复原地址。本地阅读进度保留；目前没有章节下载功能，不承诺离线阅读漫画图片。
- 不缓存 SSR 页面、Nuxt payload、业务 API、登录资料、支付结果或外部漫画图片。导航预加载避免 Service Worker 启动造成额外等待或重复请求。
- `/sw.js` 由 Nitro 返回，包含 Nuxt 的构建 ID，禁止 HTTP 缓存。新版本在「我的」页显示更新按钮；仅主动点击才刷新当前窗口，阅读和填写表单期间不会强制刷新。旧版本关闭后也可正常启用新版本。
- 部署时保留根路径的 `/sw.js`、`/manifest.webmanifest`、`/offline.html`、`/offline.js` 和 `/icons/*`，不要把它们重写到首页，也不要在 CDN 上长期缓存 `/sw.js`。

## 页面接入

| 页面 / 面板 | 接口能力 |
| --- | --- |
| 首页、精选 | 首页动态模块、真实排行榜、周推荐；初始化失败时显示真实书库及局部不可用提示 |
| 分类、搜索 | 后端分类 ID、关键词、完结状态及分页，使用服务端 totality；在线列表按服务端默认热度排序 |
| 漫画详情 | 简介、封面、真实章节目录、可读状态、相似推荐、收藏、评分 |
| 阅读器 | 按目录中的真实 chapter_id 请求章节，解析 pages 图片数组；登录提示、列表金币价格、Sheet 确认解锁、余额刷新 |
| 书架 | 登录用户的分页收藏列表；本机阅读记录按已读漫画 ID 读取详情，不依赖书库第一页 |
| 登录 / 注册 / 找回密码 | 邮箱登录自动注册、验证码和密码重置；登录 token 使用 HttpOnly 会话 Cookie |
| 账户管理 | 用户资料、余额、邮箱绑定、普通退出、签到 |
| 充值 / 会员面板 | 后端商品、价格、支付方式；Web 跳转支付；预约换套餐单独提示 |
| 支付结果 | 仅查询当前用户在本机创建的 order_id；最多 10 次轮询，仅 status=1 确认到账 |
| 金币流水 / 订单 / 订阅 | 真实分页记录、有效及过期订阅、用户确认后取消续费 |
| 反馈 | 产品反馈实际提交，失败保留输入，只有 code=0 显示提交成功 |
| AI 角色 | 按漫画 ID 获取角色；文档无聊天发送接口，因此不提供虚假聊天功能 |

请求统一发送实际产品包名、`device=web`、`R-18=0`、配置的渠道、`comics_language`（葡语转换为 pt）。原始 Authorization 不增加 Bearer。业务错误码与 HTTP 错误分开处理；写操作不自动重试。

普通退出仅清除本站会话，不调用具有账号注销副作用的 `/api/user/logout`。代理使用明确的接口和方法白名单，不暴露后台、内部服务或支付通知接口。密码不写入 URL 或本地存储，原始 token 不交给页面脚本。

## 已知后端边界

待后端处理的问题及复现命令集中记录在 [接口错误记录](docs/接口错误记录.md)。

详见 [接口接入与联调记录](docs/api-integration.md)。2026-10-10 已验证真实书库、分类、排行榜、详情、免费章节、金币商品及支付方式。2026-10-12 重新核对：周榜一次请求整周数据，映射英文星期键，切换星期只筛选本地结果，不再按日请求；全周查询仍超时，首页初始化及会员商品仍返回原数据库字段错误。新文档记载源码已修复，但当前联调服务尚未观察到修复生效。

当前没有提供测试账号，登录后的写操作、真实扣款及商户回调未做线上验收。客户端的登录、绑定、评分、反馈、购买、取消续费均只在用户明确操作时提交；自动解锁仅在用户开启该偏好后使用金币。Google / Apple / Facebook 登录需要额外的第三方认证配置；PayPal 内嵌和原生商店支付不在当前 Web 跳转支付范围内。

阅读进度保留在本机 `mando-library-v1`，不宣称跨设备同步。当前文档没有个人资料编辑及法律文档内容接口；本地昵称编辑不作为线上账户资料更新。六语言界面、主题、阅读宽度、底部面板与无障碍交互保留。封面缺失时展示占位提示，不用模拟插画冒充真实封面。

## 代码位置

- `server/api/backend/[...path].ts`：同源代理、会话 Cookie、业务路由限制。
- `app/composables/useApi.ts`、`useAccount.ts`：统一请求、错误及账户状态。
- `app/services/comics.ts`、`app/utils/backendMapping.ts`：接口适配与前端模型映射。
- `app/types/backend.ts`：从提供的 OpenAPI 生成的后端类型。
- `app/components/PurchasePanel.vue`、`app/pages/payment/result.vue`：商品与支付流程。
- `tests/api.test.ts`、`tests/proxy.integration.ts`：协议、字段、鉴权和代理回归。

离线书库预览可设置 `NUXT_PUBLIC_USE_MOCK=true`；此模式禁用账户和支付服务，不伪造登录身份、余额、交易或提交成功。
