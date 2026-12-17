# ManDao H5 接口与页面逻辑手册

按 2026-12-16 的 web-comics 工作区源码整理。适用范围为 Nuxt 4 H5、Nitro 同源代理、随项目发布的静态服务页和 PWA。参数表记录前端实际发送的字段，返回表记录客户端使用的结构。后端内部校验、数据库结构及尚无调用样例的字段需要上游另行确认。

[请求链路](#transport) · [接口清单](#api) · [页面索引](#pages) · [弹窗与登录](#sheets) · [阅读与购买](#reader) · [支付](#payment) · [缓存与配置](#storage) · [联调清单](#checks) · [字段字典](#types)

共 45 个代理白名单接口，其中 35 个有当前业务调用，10 个仅放行。另列出 7 个站内路由处理器（含代理入口）、15 个 Vue 页面文件、7 个账号子页以及 18 个弹窗标识。

## 快速定位

| 需求 | 从这里开始 | 下一步 |
|---|---|---|
| 查一个 URL 由哪个页面处理 | 第 3 节按路由查找 | 打开对应页面，再查其调用的组件或 composable |
| 查接口参数及登录限制 | 第 2 节按路径搜索 | 对照末列的调用文件和第 9 节类型 |
| 排查首页切面或内容错误 | 第 1 节核对渠道、模式和首请求 | 第 7 节比对缓存上下文 |
| 排查购买后打不开章节 | 第 5 节检查目录位置和章节权限 | 第 6 节核对回调、订单状态与会话 |

<a id="transport"></a>

## 1. 从页面到业务后端

```text
页面 / SheetHost / 业务组件
  → useComicRepository、useAccount、useLibrary、useChapterPurchase 或直接 useApi
  → useRequestFetch 默认请求 /api/backend + 业务路径
  → server/api/backend/[...path].ts → proxyBackend → backendBase + 业务路径
  → decodeBackendResponse → checkEnvelope → 数据映射 → 当前上下文的界面
```

例如浏览器请求 `GET /api/backend/api/comics/details?comicsId=476&comics_language=en&mandoContentMode=0`。同源前缀是 `/api/backend`，业务路径是 `/api/comics/details`。查订单则走 `/api/backend/payment/orderQuery`。上游实际地址由服务端配置拼接。SSR 期间的请求可能只在服务端发生。

### 首次访问、渠道与 A/B 面

1. [comics-init.ts](../app/plugins/comics-init.ts) 在页面请求前解析 `channelId`、`fbclid`、`facebookPixelCode` 和 `comics`。URL 字符串去空白，空值视为缺失。SSR 读 Cookie，浏览器也读 localStorage。`comics=0` 对应 A 面，`comics=1` 对应 B 面。显式 0/1 优先，其次首次取得渠道默认 B，否则沿用已存模式，默认 A。
2. 渠道分为本地已保存值和本次有效值。已有本地渠道时保留它，当前路由显式渠道优先参与当次请求。客户端 push/replace 给缺失的归因参数补值。广告字段可更新。登录后本地仍无渠道时，先看当前 URL，再看登录资料和刷新资料的 `channelId`。
3. 首页开关在有有效渠道或存在来源页 Referer 时显示。用户手动关闭立即生效。手动打开时读取 `mando-age-confirmed=yes`，未确认则弹窗，确认后写入本地，存储受限时只在本页记住。入口自动选择模式与手动确认走不同函数。若 URL 已带有效 `comics`，切换同步改写该值。
4. 目录上下文由 API 基址、Mock 开关、语言、模式、有效渠道组成。详情、章节与个人数据另用账号版本等条件校验。历史仅按 A/B 分桶。渠道变更可能刷新推荐，同时沿用同一面历史。
5. [guest-visit.ts](../app/plugins/guest-visit.ts) 用 `comic_guest_uuid` 保存游客标识。有效 Cookie 优先，浏览器可从本地恢复，缺失时按需随机生成。仅漫画详情、章节详情、登录注册请求由封装附加 `X-UUID`。代理接受 1 至 100 位字母、数字及 `_.:-`，注册时同时写入 `body.uuid`。当前访问记录依靠这些请求，前端没有另发日志 POST。

### 通用请求约定

| 层次 | 行为 |
|---|---|
| [useApi](../app/composables/useApi.ts) | 默认 GET。统一添加 `comics_language`、可选 `mandoChannel`、`mandoContentMode`。语言 en/de/fr/ja/es/pt，pt-BR 映射为 pt，代理对未知语言回退 en。普通请求 20 秒，auth 45 秒，自动重试为 0。|
| [代理](../server/utils/backendProxy.ts) | 校验路径、方法和 POST Origin。上游 15 秒，重试为 0。注入 `X-Package-Name`、`device: web`、`R-18`，有令牌则加 `Authorization`。配置渠道写入 `X-Channel-Id` 与 `channelId` 请求头，业务渠道写入 Query 的 `channelId`。模式优先读请求值，再读 Cookie。|
| 参数清理 | 代理清除客户端伪造的同名渠道、设备、语言及模式字段，保留其他业务 Query，重复参数按项追加。注册仅接收语言 Query 和受控的归因字段，业务渠道取注册体或配置。|
| 会话 | 登录令牌由代理写入 HttpOnly 的 `mando-session`，SameSite=Lax，HTTPS 下 Secure。浏览器持有会话标识 `sessionKey`，有值时除登录外自动附加 `X-Mando-Session`。绑定请求要求标识和 Cookie 的会话一致。账号切换后旧响应丢弃。|
| [解析](../server/utils/backendResponse.ts) | 接受 JSON 对象或 Base64 编码的 AES-128-CTR 密文，密钥和 IV 各为 16 个 UTF-8 字节。校验解密结果的数字 code。代理响应为 private, no-store。|
| [业务信封](../app/utils/api.ts) | `{code, message?, msg?, data, totality?, requestRejected?}`。仅数字 `code=0` 成功。漫画和评论总数优先取 `data.totality`，其次外层 `totality`，再回退 0。订单、金币记录用 `records/total`。|

| 结果 | 当前代码的处理 |
|---|---|
| HTTP 400、403、404 | 不支持的登录类型、来源不符合要求、路径或方法未放行。Google 验证失败另返回 HTTP 401。|
| HTTP 502、503 | 上游不可用或响应无效、环境或解密参数缺失。useApi 捕获传输异常后抛出本地 `-503`。|
| 业务 `500` | 统一服务异常文案。HTTP 200 也需检查 code。|
| `-401`、`-409` | 会话失效或发生切换。使当前账号状态失效，重新登录或确认。仅代理在转发前拒绝时可标记 `requestRejected=true`。|
| `-404`、`-101`、`-102` | 资源缺失、需要解锁、金币不足。历史章节 ID 失效、付费与余额分支见第 5 节。|

<a id="api"></a>

## 2. 接口清单

### 2.1 站内端点

| 方法与路径 | 输入 | 返回及调用时机 | 实现 |
|---|---|---|---|
| GET `/api/session` | 同源 Cookie | `{authenticated,sessionKey}`。启动时查会话，超时 8 秒。 | [session.get](../server/api/session.get.ts) |
| DELETE `/api/session` | Cookie 和有值时的 X-Mando-Session | 核对来源与会话后删除 Cookie，返回 `{authenticated:false,sessionKey:null}`。不一致返回 -409。 | [session.delete](../server/api/session.delete.ts) |
| POST `/api/auth/google/challenge` | 同源 Origin | 返回 `{nonce}`，设置 600 秒 HttpOnly、Strict 的随机挑战 Cookie。客户端超时 12 秒。 | [challenge](../server/api/auth/google/challenge.post.ts) |
| POST `/api/auth/google` | `accessToken,nonce,channelId,click_id,pixel_id`，附 X-UUID | 校验挑战、Google 令牌及用户资料，删除挑战 Cookie，以服务端生成的 Google 资料复用注册代理。返回登录信封。 | [google.post](../server/api/auth/google.post.ts) |
| GET / POST `/api/backend/**` | 下表路径和对应方法 | [入口](../server/api/backend/%5B...path%5D.ts) 仅转发 [backendRoutes](../server/utils/backend.ts) 放行的组合。 | [backendProxy](../server/utils/backendProxy.ts) |
| GET `/payment/result` | 旧回调可带 `cancelled` | 302 至 `/bookshelf?paymentReturn=legacy`，有真值时追加 `paymentCancelled=1`。 | [result.get](../server/routes/payment/result.get.ts) |
| GET `/sw.js` | 无 | 生产环境动态注入构建 ID，脚本作用域为根路径。开发环境返回 404。 | [sw.js.get](../server/routes/sw.js.get.ts) |

外部依赖包括 Google Identity Services 的 `https://accounts.google.com/gsi/client`、服务端 Google OAuth2 客户端的 getTokenInfo 与 `GET https://openidconnect.googleapis.com/v1/userinfo`。支付地址由下单响应提供，封面与章节图片按数据地址加载。参见 [Google 校验](../server/utils/googleAuth.ts)、[Google 按钮](../app/components/GoogleSignInButton.vue)。

### 2.2 业务接口

以下路径均需在浏览器端加 `/api/backend`。GET 列出 Query，POST 列出 JSON Body。`?` 表示按条件发送。**绑定**表示代理强制校验会话，**普通**表示仍可能由界面或上游要求登录。**条件**表示代理在传入 discounts 且值不等于字符串 0 时强制绑定。文件链接指向实际请求发起处。



| 方法 | 业务路径 | 会话 | 参数 | 返回与用途 | 调用处 |
|---|---|---|---|---|---|
| POST | `/api/user/register` | 普通 | type=email, accountId=email, email, password, channelId?, click_id?, pixel_id? | 注册和登录共用。代理补 uuid，返回 info、sessionKey | [useAccount](../app/composables/useAccount.ts) |
| POST | `/api/user/queryExist` | 普通 | email | UserExistVO，按 status 及两个注册标志决定下一步 | [SheetHost](../app/components/SheetHost.vue) |
| POST | `/api/user/sendVerifyCode` | 普通 | email | 验证码发送，绑定邮箱和密码重置复用 | [SheetHost](../app/components/SheetHost.vue)、[AccountSettings](../app/components/AccountSettings.vue) |
| POST | `/api/user/resetEmailPassword` | 普通 | email, code, password | 要求 data=true，再调用登录 | [SheetHost](../app/components/SheetHost.vue) |
| POST | `/api/user/bindEmail` | 绑定 | verifyEmail, code | 成功后刷新账号 | [AccountSettings](../app/components/AccountSettings.vue) |
| POST | `/api/user/logout` | 绑定 | — | 注销账号，要求 true 后删除站内会话 | [useAccount](../app/composables/useAccount.ts) |
| GET | `/api/user/info` | 普通 | — | UserInfoVO，必须有 id，含余额、会员及渠道 | [useAccount](../app/composables/useAccount.ts) |
| GET | `/api/user/balance` | 普通 | — | balance，更新当前用户金币数 | [useAccount](../app/composables/useAccount.ts) |
| GET | `/api/comics/init` | 普通 | isWeb=1 | ComicsHomeVO，读取 init、genre、community | [comics](../app/services/comics.ts) |
| GET | `/api/comics/list` | 普通 | page, pageSize=21, searchTitle?, searchGenre?, searchState? | ComicPageVO，搜索、分类及首页降级 | [comics](../app/services/comics.ts) |
| GET | `/api/comics/details` | 普通 | comicsId | ComicVO 含 chapters，详情、阅读目录和历史补全 | [comics](../app/services/comics.ts) |
| GET | `/api/comics/similar` | 普通 | comicsId | ComicVO[]，详情推荐排除当前作品 | [comics](../app/services/comics.ts) |
| GET | `/api/comics/rank` | 普通 | comicsName? | ComicVO[]，首页、精选及搜索热门 | [comics](../app/services/comics.ts) |
| GET | `/api/comics/week` | 普通 | — | 按 monday 至 sunday 或数字 1–7 分组的 ComicVO[] | [comics](../app/services/comics.ts) |
| GET | `/api/comics/chapter/details` | 普通 | chapterId | ChapterVO，解析 pages 后用于试读及正文 | [comics](../app/services/comics.ts) |
| POST | `/api/comics/chapter/buy` | 绑定 | chapterId（正整数） | 按业务码确认单章购买，再刷新账号和阅读权限 | [useChapterPurchase](../app/composables/useChapterPurchase.ts) |
| GET | `/api/comics/collect/list` | 普通 | page, page_size=21 | ComicPageVO，已登录收藏列表 | [comics](../app/services/comics.ts) |
| POST | `/api/comics/collect/save` | 绑定 | comicsId（数字） | 单本收藏，成功同步收藏状态 | [useLibrary](../app/composables/useLibrary.ts) |
| POST | `/api/comics/collect/del` | 绑定 | comicsId（数字数组） | 取消收藏，单本也传数组 | [useLibrary](../app/composables/useLibrary.ts) |
| GET | `/api/comics/comment/list` | 普通 | comicsId, page, pageSize=20 | list、totality，匿名条目隐藏用户信息 | [ComicComments](../app/components/ComicComments.vue) |
| POST | `/api/comics/comment/save` | 绑定 | comicsId, comment, anonymity=0 或 comicsId, score | 评论和评分共用，页面检查布尔结果 | [ComicComments](../app/components/ComicComments.vue)、[SheetHost](../app/components/SheetHost.vue) |
| POST | `/api/feedback` | 普通 | email, content, orderId? | 反馈结果为布尔值，服务页单独 fetch | [FeedbackForm](../app/components/FeedbackForm.vue)、[mandao-studio](../public/mandao-studio.html) |
| GET | `/api/config/pay/way` | 普通 | — | ConfigPayWay[]，经 webPaymentWays 过滤 | [PurchasePanel](../app/components/PurchasePanel.vue) |
| GET | `/api/config/goods` | 条件 | discounts=0, payName? | PaymentCatalog，初始目录及按支付方式查询金币报价 | [PurchasePanel](../app/components/PurchasePanel.vue) |
| GET | `/payment/subscription/price/list` | 条件 | payName | SubscriptionPriceVO[]，会员首期和续费报价 | [PurchasePanel](../app/components/PurchasePanel.vue) |
| POST | `/api/payment/coin` | 绑定 | payName, coinId, targetUrl, cancelUrl, comicsId? | PaymentCreateVO，系统订单号与支付地址 | [PurchasePanel](../app/components/PurchasePanel.vue) |
| POST | `/api/payment/member` | 绑定 | payName, memberId, targetUrl, cancelUrl, comicsId?, expectedAmount?, discounts? | PaymentCreateVO，普通会员或套餐变更，详见第 6 节 | [PurchasePanel](../app/components/PurchasePanel.vue) |
| GET | `/payment/orderQuery` | 普通 | orderId | data.status 必须为数字 -1、0 或 1 | [usePaymentReturn](../app/composables/usePaymentReturn.ts) |
| GET | `/payment/orderRecord/list` | 普通 | page, pageSize=20 | PayOrderRecordVOPage，records 和 total | [AccountActivity](../app/components/AccountActivity.vue) |
| GET | `/user/coinRecord/list` | 普通 | page, pageSize=20 | UserCoinRecordPage，records 和 total | [AccountActivity](../app/components/AccountActivity.vue) |
| GET | `/payment/subscription/list` | 普通 | — | SubscriptionListVO，active 与 inactive | [AccountSubscriptions](../app/components/AccountSubscriptions.vue)、[PurchasePanel](../app/components/PurchasePanel.vue) |
| GET | `/payment/subscription/plan/change/list` | 普通 | — | SubscriptionPlanChangeListVO，当前、待生效及可选计划 | [AccountSubscriptions](../app/components/AccountSubscriptions.vue)、[PurchasePanel](../app/components/PurchasePanel.vue) |
| POST | `/payment/subscription/cancel` | 绑定 | orderId | SubscriptionCancelVO，根据 status 提示处理结果 | [AccountSubscriptions](../app/components/AccountSubscriptions.vue) |
| POST | `/payment/subscription/refund/apply` | 绑定 | orderId, reason | SubscriptionRefundRequestVO，原因去空白后 1–500 字符 | [AccountSubscriptions](../app/components/AccountSubscriptions.vue) |
| GET | `/payment/subscription/refund/list` | 普通 | — | SubscriptionRefundRequestVO[]，刷新退款进度 | [AccountSubscriptions](../app/components/AccountSubscriptions.vue) |

### 2.3 代理已放行、当前页面未调用的接口

下表只列可从源码确认的事实。缺少页面调用证据的参数和响应暂不推断。即使存在同名类型或测试夹具，也不能据此确定线上请求体。



| 方法 | 业务路径 | 会话 | 现有功能对应关系 |
|---|---|---|---|
| GET | `/api/comics/genre` | 普通 | 分类使用 init.genre |
| POST | `/api/comics/searchClick` | 普通 | 搜索使用 list，关键词记录在本地 |
| GET | `/api/comics/chapter/calculate` | 普通 | 当前按目录和正文访问结果判断解锁 |
| GET | `/api/comics/purchased` | 普通 | 书架展示历史和收藏 |
| GET | `/payment/payWay/list` | 普通 | 支付方式使用 /api/config/pay/way |
| GET | `/payment/coin/price/list` | 普通 | 金币报价使用 /api/config/goods |
| POST | `/payment/coin` | 绑定 | 实际下单使用 /api/payment/coin |
| POST | `/payment/member` | 绑定 | 实际下单使用 /api/payment/member |
| GET | `/api/activity/signin/init` | 普通 | 签到初始化，未发现页面入口 |
| POST | `/api/activity/signin/signin` | 绑定 | 签到提交，未发现页面入口 |

### 2.4 请求和返回示例

示例数据用于解释字段。浏览器直接访问 H5 时，Cookie 由浏览器管理，客户端封装按上下文补充请求头。不要将真实令牌或付款资料写入示例。

```http
GET /api/backend/api/comics/list?page=1&pageSize=21&searchState=0&comics_language=en&mandoContentMode=0
```

```json
{"code":0,"message":"success","data":{"list":[{"id":476,"title":"示例作品","state":0}],"totality":1}}
```

```json
{"code":0,"data":{"id":9001,"number":1,"pages":"[\"https://example.org/p1.webp\",\"https://example.org/p2.gif\"]"}}
```

上例第二段是章节业务响应。`pages` 为序列化 JSON 字符串。客户端取目录位置作为展示序号，校验每个图片 URL，只允许 HTTP(S)，协议相对地址补 https。解析失败或任一地址无效会报图片数据错误。动图沿用原图地址。详见 [backendMapping.ts](../app/utils/backendMapping.ts)。

<a id="pages"></a>

## 3. 页面与路由

[app.vue](../app/app.vue) 负责主题、语言、会话初始化、支付返回、全局导航、版权及延迟加载弹窗。开发配置关闭 SSR，常规 Node 生产构建开启 SSR，静态构建另有开关。仅在客户端渲染的入口可先展示公开页面，个人和阅读场景等待账号初始化。首页与个人中心由 KeepAlive 保留。阅读路由隐藏主导航。短页面用纵向布局把版权推到底部，长页面随正文滚动，固定按钮由外层留白避让。

### 3.1 发现、分类与搜索

| 页面 / 源码 | 入口与参数 | 读取、交互与异常 |
|---|---|---|
| [首页](../app/pages/index.vue) | `/`，可带 `tab` 和第 1 节参数 | 读首页、榜单和按需周更。tab 在挂载后从 URL 清理，当前分组找不到时回到首组。再次点击当前组回顶，切组先更新选中态，经过两帧挂载目标内容。首组展示 community，轮播后衔接继续阅读。各来源可单独重试。|
| [精选](../app/pages/featured.vue) | `/featured`、`/community` | home 各组模块漫画扁平化为推荐，rank 独立展示。目录上下文变化重取。主内容与榜单可单独重试。|
| [更多](../app/pages/more/%5Bid%5D.vue) | `/more/:id` | 首页点击 See all 先通过 useHomeCollection 保存列表副本、模块 ID 与目录上下文。仅 ID 和上下文同时匹配才展示，榜单附名次。直接刷新可能为空，返回时恢复 groupId。|
| [分类](../app/pages/explore.vue) | `/explore`、`/genres`，`genre, genre_name, status, sort` | 使用 init.genre，数字分类 ID 可直查，旧名称先解析。Completed→1，Ongoing→0，All 省略条件。忽略 q。切筛选更新路由并重置列表，每页 21 条，触底续载。生产列表没有发送 sort，Mock 可按评分、更新时间或人气排序。|
| [榜单兼容](../app/pages/rankings.vue) | `/rankings` | 保留 Query，规范化 sort，replace 到 `/explore`，SSR 301。首页真实排行走 rank 接口。|
| [搜索](../app/pages/search.vue) | `/search?q=...&genre=...` | 仅用 URL 初始化。关键词 trim 后截取 100 字符，提交、切分类回第 1 页。无条件展示 rank，有条件调用 list，页内翻页。最近搜索去重保留 8 条，可清空；本地存储异常时提示。|
| [关于](../app/pages/about.vue) | `/about` | 本地多语言介绍、权益与设备存储说明，按钮进入 `/explore`。|
| [语言](../app/pages/language.vue) | `/language` | 显示语言列表和当前标记，setLocale 持久化选择，返回 `/me`。|

**首页模块规则**见 [homeLayout.ts](../app/utils/homeLayout.ts)、[HomeModule.vue](../app/components/HomeModule.vue)、[ComicCarousel.vue](../app/components/ComicCarousel.vue)。

| style | 布局与来源 |
|---|---|
| 1 | 模块标题为空时为 hero 轮播，有标题为 rail 横排。判断依据是模块标题。|
| 2 / 4 / 5 | 分别为 grid、list、wide，使用模块的 comics。|
| 3 / 6 | 使用后台标题和位置，分别以 rank、week 替换模块数据。星期一至星期日独立映射。|
| 其他 | 默认 rail。普通空模块过滤，轮播排前，其余保留后台相对顺序。more 等于 1 表示允许查看更多。|

轮播用 2500 毫秒定时器，指示点最多 5 个。少于两张、减少动态效果、鼠标悬停、聚焦、标签隐藏、滚出视口、页面停用或弹窗显示时暂停。冷启动通过 [home-bootstrap](../app/plugins/home-bootstrap.server.ts) 并发启动 home 与 rank。已有预热标记时优先恢复本地快照。init 失败时 -401 和 -404 直接向上传递，其他错误尝试 list 加榜单、周更占位。带降级提示的数据不会替换已有正常快照。

### 3.2 漫画、阅读与书架

| 页面 / 源码 | 路由 | 逻辑 |
|---|---|---|
| [漫画详情](../app/pages/comic/%5Bslug%5D.vue) | `/comic/:slug`、`/detail/:slug` | 客户端可先用卡片预览，再用 details 校正收藏、章节与续读。SSR 等待详情并映射错误。Sneak Peek 请求首章，Episodes 初始显示 24 项，倒序保留原位置。More Like This 客户端取 similar，过滤本书。底部阅读按钮按进度选择章节。|
| [章节 ID 入口](../app/pages/comics/%5BcomicId%5D/%5BchapterId%5D.vue) | `/comics/:comicId/:chapterId` | 中间件取漫画详情，在排序后目录按真实 ID 查找，找不到报 404。成功后保留 Query、Hash，replace 到阅读页，序号为索引加 1。|
| [阅读器](../app/pages/read/%5Bslug%5D/%5Bchapter%5D.vue) | `/read/:slug/:chapter` | chapter 为从 1 开始的目录位置，须为正安全整数。按上下文、作品、序号加载正文。包含上下章、目录、点击显隐控制栏、拖动条、末尾拉动、解锁与进度恢复，详见第 5 节。|
| [书架](../app/pages/bookshelf.vue) | `/bookshelf`、`/label` | 默认 Current Reads 读设备历史。Saved 读登录收藏，未登录点击时拉起登录。两个页签分别分页。编辑支持选择、当页全选和批量移除。切页签、账号或历史桶清理编辑状态。|
| [历史](../app/pages/history.vue) | `/history` | useRecentLibrary 按 updatedAt 降序，每页 21 条，日期本地化。旧记录缺卡片资料时最多 3 个并发补查当页详情，失败项可重试。点击按记录生成续读路由。|

示例：`/read/476/1` 表示作品 476 的第一章。若第一章后台 ID 为示例值 9001，则对应投放入口为 `/comics/476/9001`。两个入口都要经过章节权限判断。

### 3.3 账号与充值

[个人中心](../app/pages/account/index.vue) 处理 `/account` 和 `/me`。读取用户资料与缓存预览，优先显示昵称、邮箱或账号；无头像时使用默认图。展示会员、金币、账号菜单、语言、外观和安装入口。登录状态影响菜单目的地。独立 [充值页](../app/pages/recharge.vue) 为 `/recharge`，`type=member` 进入会员，其他值默认金币，`tabs=1` 显示类别切换。切换 replace 当前 Query，忙碌时拦截返回，缺少站内来源时回 `/me`。

[账号子页](../app/pages/account/%5Bsection%5D.vue) 只允许以下七个 section，其他值进入 404。

| 路由 | 组件 | 逻辑 |
|---|---|---|
| `/account/settings` | AccountSettings | 发送验证码、绑定邮箱、刷新资料、退出及注销确认。退出与注销见第 4 节。|
| `/account/coins` | AccountActivity | 按页加载金币流水，展示收支、余额与时间。|
| `/account/orders` | AccountActivity | 每页 20 条订单，展示订单号、状态、金额，支持关联订单反馈。|
| `/account/subscription` | AccountSubscriptions | 读取订阅、变更计划和退款列表，合并有效与失效记录。按服务端能力字段展示操作。|
| `/account/feedback` | FeedbackForm | `orderId` 可选。预填可用邮箱，校验邮箱最长 254、正文去空白后 1–2000 字符。|
| `/account/terms` | LegalDocument | 同源 iframe 载入 `/terms_and_Conditions.html?embedded=1`，加载完成前显示等待状态。|
| `/account/privacy` | LegalDocument | 同源 iframe 载入 `/privacy_Policy.html?embedded=1`。两份协议都由外层提供返回栏和版权。|

### 3.4 独立页面及错误入口

- [服务页](../public/mandao-studio.html) 的 `/mandao-studio.html` 通过 `#home`、`#unsubscribe`、`#contact`、`#faqs`、`#terms`、`#privacy` 切换内容，含独立多语言文案与协议副本。取消申请先复核再发反馈，联系表单拼接姓名和消息。附件控件限制 6 个、单个 10 MB，当前提交体只有 email、content，未上传附件。此入口提交取消申请，自动续订状态仍以订阅接口为准。
- [隐私政策](../public/privacy_Policy.html) 和 [用户协议](../public/terms_and_Conditions.html) 可独立访问。[legal-page.js](../public/legal-page.js) 仅在 iframe 且 embedded=1 时进入嵌入模式；独立访问保留返回入口。修改协议时同步检查服务页副本。
- [离线页](../public/offline.html) 配合 offline.js 按 Cookie 读取语言和外观，直接访问离线页重试回首页，导航失败时可重试原地址。[错误页](../app/error.vue) 区分 404 和一般错误，支持返回首页，一般错误可重载。[SPA 启动模板](../app/spa-loading-template.html) 用于加载阶段。


<a id="sheets"></a>

## 4. 弹窗、登录和账号状态

[useSheet.ts](../app/composables/useSheet.ts) 以 `?sheet=` 表示弹窗栈，点号分隔，末项为当前面板。例如 `/comic/476?sheet=comments.login`。最多 8 层，任一名称非法则整栈失效。首次普通打开通常 push，嵌套、当前阅读页对应的解锁及充值使用 replace。关闭时优先回到记录的来源，否则清理相关参数。[SheetHost.vue](../app/components/SheetHost.vue) 处理内容及登录后续动作。

| 弹窗名 | 状态、动作与调用 |
|---|---|
| `login` | 邮箱或 Google 入口。`loginReturnTo` 限 settings、coins、orders、subscription 四个账号目的地。`loginChapter` 记录待续章节位置。|
| `email`、`register`、`reset` | 用 queryExist 分流。status=0 注册；status=1 且 emailRegisterStatus 和 tripartiteEmailBindStatus 都为 0 时重置，其他有效组合登录。非法值提示错误。登录与注册共用 register。密码非空且最长 72 个 UTF-8 字节。重置需 6 位验证码，成功后清码并进入登录阶段，失败重试不重复使用已消费的验证码。|
| `language`、`appearance` | 异步加载语言包后保存，旧请求不得覆盖新选择。外观可选 dark、light、system。|
| `premium`、`coins`、`checkout` | 共用充值组件。`rechargeTabs` 控制页签，`rechargeComic/rechargeChapter/rechargePosition` 传递作品、真实章节 ID 和序号。登录或回跳后校验目标。|
| `feedback`、`category` | 都渲染 FeedbackForm，`feedbackOrderId` 可关联订单。|
| `profile` | useProfile 管理本地昵称、简介、颜色，昵称上限 20、简介 80。与后端账号资料分开保存。|
| `chapters`、`unlock`、`reader-settings` | 章节目录、`unlockChapter` 对应的解锁面板、阅读外观与宽度。会员等条件变化时重新判断访问权限。|
| `share`、`rating`、`comments` | 分享当前内容、按作品提交评分、评论分页和发言。评论草稿按作品隔离；评论与评分均走 comment/save，字段不同。|

### 会话生命周期

1. [useAccount](../app/composables/useAccount.ts) 初始化 GET session，只有 authenticated 和 sessionKey 有效时再拉 info。`member===1` 视为会员。资料缓存属于显示预览，余额和权限以新响应为准。
2. 邮箱及 Google 成功都进入 acceptLogin。接收 info 和 sessionKey，接纳渠道、增加 revision、广播会话、同步资料，再请求 `/api/user/info`。资料刷新暂时失败会保留错误供重试，避免重复提交登录。
3. 登录归因取当次 URL 快照，`channelId` 同名，`fbclid→click_id`、`facebookPixelCode→pixel_id`。与目录有效渠道的回退规则不同。跨标签登录/退出有 Web Locks 时串行执行；信号或 revision 不符时中止过期操作。
4. **退出登录**走 DELETE `/api/session`，清除本地账号后回 `/account`。**注销账号**由 deleteAccount 调用 POST `/api/user/logout`，要求 data 为 true 后再删除原会话。两种操作不可互换。
5. [AccountActivity](../app/components/AccountActivity.vue) 只在登录后加载。金币流水每批 20 条触底追加，订单按页切换，仅展示 type 为 1 或 2 的记录。语言、账号版本或登录状态改变后重置页码。

<a id="reader"></a>

## 5. 章节访问、扣币与续读

### 5.1 从漫画卡片到正文

- [映射层](../app/utils/backendMapping.ts) 将 ID 转字符串，按章节 number 升序排目录，`user_buy===1` 映射为 readable，`is_login===1` 映射为 requiresLogin，coin 默认 0。漫画 `state===1` 为完结，`is_collect===1` 已收藏，展示评分为后端 score 乘 2。
- [访问判断](../app/utils/chapterAccess.ts) 先检查游客登录要求。游客遇到需登录或未购买的收费章节会进入登录；非会员遇到未购收费章节且自动解锁关闭时进入解锁确认。直接进入阅读 URL 时仍会通过正文接口判断权限。
- [读取章节](../app/utils/readerChapter.ts) 先复用与账号、版本、作品、序号匹配的一次性已准备章节。已有目录时按位置查 ID，缺目录且历史有匹配 ID 时可先请求章节。历史 ID 返回 -404 才用最新目录修正，且只有 ID 确实改变才再请求。登录、付费和网络错误保留原语义。
- [阅读页](../app/pages/read/%5Bslug%5D/%5Bchapter%5D.vue) 的 SSR 检查详情和序号边界。客户端按请求键隔离旧结果。已登录、非会员、开启自动解锁、目录已知收费且无已购凭据时可先走解锁分支，避免重复请求被拒的图片。-101 进入解锁，-102 刷余额并打开会员面板，-401 登录后续接。
- [试读](../app/components/ComicChapterPreview.vue) 复用第一章的访问接口。末尾手势判断依赖图片就绪和实际滚动位置。阅读页的 [拖动条](../app/components/ReaderScrollHandle.vue) 将指针 Y 映射到可滚动距离，按动画帧更新，尺寸变化后重新测量轨道。

### 5.2 单章购买的重复请求防护

[useChapterPurchase](../app/composables/useChapterPurchase.ts) → [协调器](../app/utils/chapterPurchaseCoordinator.ts) → [凭据存储](../app/utils/chapterPurchaseReceipts.ts)。

| 情形 | 代码动作 |
|---|---|
| 同账号、同章节并发点击 | 按用户和 chapterId 共享进行中的 Promise。支持时使用浏览器锁，IndexedDB 原子预留，缺少 IndexedDB 时依赖锁和 localStorage。两种能力都缺失则停止购买。|
| 首次提交 | 校验页面、用户和 revision，先保存 buying，再调用 buy。已是会员直接返回。客户端缓存余额只作展示，扣款结果取业务响应。|
| 成功 | 保存 purchased，记录当前账号版本已确认的章节，刷新 info，重新获取正文。会员权限与单章所有权分别处理。|
| 网络中断、结果未知或已有凭据 | 保留恢复记录，再次操作先读章节验证权限。仍返回 -101 时提示确认中，避免盲目再次扣币。|
| 明确拒绝 | -102、-401 或代理明确标记请求未发出的 -409 可移除本次预留。存储无法安全读写则先提示核对购买。|

### 5.3 进度读写

[useReaderPosition](../app/composables/useReaderPosition.ts) 记录章节位置、更新时间、作品卡片快照，以及 scrollY、percent、chapterId、pageIndex、pageOffset。图片下标从 0 开始，图内偏移为 0 至 1。通过二分查找当前图片，在加载和尺寸变化时校正恢复位置。

1. 有效非负 `scrollTop` 最高优先。否则 `readType=0` 跳过历史恢复；其余情况下核对章节序号和可用的真实 ID。
2. 恢复时优先加载锚点之前所需图片，完成前防止顶部零进度覆盖旧记录；用户指针、滚轮或键盘操作可中止自动恢复。滚动及 pagehide 等事件触发保存。
3. [useLibrary](../app/composables/useLibrary.ts) 校验当前历史桶。恢复链接带有效 channelId，但存储键仅取 A/B。同一浏览器不同账号也共享该设备的同面历史。真实收藏走服务端，Mock 收藏保存在设备。
4. [迁移](../app/utils/library.ts) 仅在对应 v3 键缺失时执行。A 面合并早期通用历史，两面分别收集 v2 各渠道同模式记录，同漫画保留更新时间较新的条目。空桶也会写入，避免删除后再次导入。

<a id="payment"></a>

## 6. 充值、订阅与支付回跳

### 商品与报价

[RechargePanel](../app/components/RechargePanel.vue) 包装 [PurchasePanel](../app/components/PurchasePanel.vue)。基础目录请求 goods，`discounts=0`。支付方式从 config/pay/way 获取。金币按 disposable_coin、coin 顺序合并，选择渠道后带 payName 重取。会员根据 payName 取订阅报价，按商品 ID 匹配。字段转换见 [purchase.ts](../app/utils/purchase.ts)。

- 普通会员下单的 expectedAmount 取匹配渠道、币种 USD 且 priceFinal 或 taxPending 为 true 的首期费用。续费价使用 renewalCost。只有实际使用优惠的普通会员下单才附 `discounts="1"`。
- 已登录会员购买页检查订阅。有效且自动续订的计划按 currentMemberId 确认，查可变更计划并沿用原支付方式。变更状态 1 需要继续支付授权，状态 2 可展示计划生效信息。以返回的计划、价格和生效日期为准。
- [AccountSubscriptions](../app/components/AccountSubscriptions.vue) 取消要求 canCancel=1 且 autoRenew=1。manual_cancel_required 指引到支付商，cancelled / already_cancelled 显示已取消，其余提示处理中。退款要求 canRefund=1，状态 0–4 依次为申请、处理中、已退、拒绝、失败。操作后刷新对应资料与记录。

### 下单与回跳顺序

1. 用户点击付款，先校验登录、选中商品、报价和忙碌状态。同步打开空白支付窗口，拦截时提示允许弹窗。清空 opener。按用户及随机 attempt ID 登记操作，阻止同账号并发下单或同时修改订阅。
2. 普通订单要求非空 `order_id`。`targetUrl` 使用当前站点 origin 加清理后的来源路径和 `paymentReturn=<attemptId>`；`cancelUrl` 另带 `paymentCancelled=1`。返回地址只允许合法站内路径，剔除弹窗和支付临时参数，异常回落 `/bookshelf`。
3. 按用户与 attempt 在 sessionStorage 保存订单，把所需记录复制到支付窗口，用 location.replace 打开经过校验的 HTTPS 地址。缺少跳转 URL 但已有订单时进入回调核单。再次主动付款会新建订单，不提供恢复旧收银台入口。
4. [usePaymentReturn](../app/composables/usePaymentReturn.ts) 等账号就绪。支付标签通过 BroadcastChannel 通知原页，收到接受消息后关闭；1.5 秒无接收方则自行处理。原页先 replace 清理 URL，再核验用户与会话。已有计划变更走独立刷新分支。
5. 普通订单查询 orderQuery。status 为 1 刷新 info、balance、关联订单、订阅和章节数据，会员成功时清理首购状态。0 为待定，-1 为失败终态。非取消时待定或异常约每 3 秒重查，窗口约 60 秒。取消也可查一次已有订单。终态清理对应记录，临时异常保留供回调恢复。只有回调标记不足以判断到账。

参见 [usePayment](../app/composables/usePayment.ts)、[checkoutAttempt](../app/utils/checkoutAttempt.ts)、[paymentContinuation](../app/utils/paymentContinuation.ts)。

<a id="storage"></a>

## 7. 缓存、配置和 PWA

| 载体与键 | 作用和失效条件 |
|---|---|
| Cookie `mando-channel`、`mando-nsfw` | 渠道与模式供 SSR 使用，保存期一年。localStorage 还保存 channelId、fbclid、facebookPixelCode。|
| Cookie / localStorage `comic_guest_uuid` | 同一游客的详情、章节和注册关联。Cookie 一年。|
| localStorage `mando-age-confirmed`、`mando-search-history-v1` | 手动开启确认、关键词历史。|
| `mando-home-v1:<context>`、`mando-home-v1:recent` | [首页快照](../app/composables/useHomeCache.ts) 最多 8 个上下文，保存 home、ranking、week，持久化时剔除 collected、chapterList。`mando-home-cache` 是 30 天预热标记，实际快照需通过结构检查。|
| 应用请求缓存 | [仓库](../app/services/comics.ts) 浏览器 page/home/rank/week 使用 60 秒缓存，fresh 可强制刷新。init 按上下文复用，缓存容量 1，fresh 可覆盖。SSR 预取仅限单次请求。|
| `mando-history-v3:A`、`mando-history-v3:B`、`mando-library-v1` | 设备阅读进度及旧数据、Mock 收藏。storage 事件和切面触发同步。|
| `mando-session`、`mando-account-profile-v1`、`mando-account-change-v1` | 分别用于 HttpOnly 会话、与会话标识匹配的资料预览和跨标签状态通知。`mando-profile-v1` 单独保存本地资料编辑。|
| `mando-language`、`mando-appearance`、`mando-auto-unlock` | 语言默认 en，外观默认 dark，自动解锁默认 off。阅读器另用 `mando-reader-theme`、`mando-reader-width`。|
| `mando-chapter-purchase-v1:…` | 账号和章节维度的购买恢复凭据。|
| `mando-pending-order-v2:…`、`mando-plan-change:…`、`mando-external-checkout-tab` | 支付尝试、套餐变更和支付窗口标识。跨窗口通信频道为 `mando-checkout-return-v1`。|

[nuxt.config.ts](../nuxt.config.ts) 的服务端配置包括 `NUXT_BACKEND_BASE`、`NUXT_PACKAGE_NAME`、`NUXT_CHANNEL_ID`、`NUXT_BACKEND_ENCRYPTION_KEY`、`NUXT_BACKEND_ENCRYPTION_IV`。公开配置包括 `NUXT_PUBLIC_API_BASE`、`NUXT_PUBLIC_USE_MOCK` 和 `NUXT_PUBLIC_GOOGLE_CLIENT_ID`。Mock 模式由 app/data 提供示例目录及演示章节，useApi 禁用真实账号与支付。独立静态文件仍须有代理服务才能提交反馈。

[PWA 插件](../app/plugins/pwa.client.ts) 在生产安全上下文、支持 Service Worker 时注册。安装入口消费一次性 beforeinstallprompt，其他情况根据平台展示引导。更新通过 SKIP_WAITING 切换。[Service Worker](../pwa/service-worker.js) 按构建号缓存 offline.html、offline.js、favicon.svg，激活时清理旧同前缀缓存。同源 GET 导航优先访问网络，网络失败显示离线页。API、跨域图片、SSR 业务 HTML 与用户数据不写入此缓存。安装名称见 [manifest](../public/manifest.webmanifest)。

<a id="checks"></a>

## 8. 联调与回归检查清单

以下为可复现的检查步骤，涉及扣费、退款和注销的场景使用隔离测试数据。

| 场景 | 观察点 |
|---|---|
| 首次访问 `/?channelId=demo&fbclid=test&facebookPixelCode=example` | 无旧渠道时默认 B；追加 `&comics=0` 显式选 A。查看首个 init 的模式和渠道，注意 SSR 请求。|
| 同浏览器更换渠道与切面 | 比对 routeChannel、已存值、首屏快照和 v3 历史键。切回原模式可恢复历史；请求失败保留有效快照。|
| 游客进入漫画再登录 | details、chapter/details 与 register 的 X-UUID 一致，注册代理补 uuid；随后请求 info。Google 另检查 challenge 与验证路由。|
| 收藏与阅读恢复 | save 发送数字，del 发送数组。滚至长章中部离开，从历史恢复，比较章节 ID、图片下标及偏移。|
| 支付与异常 | 检查新订单、取消标记、成功后余额刷新及回到来源页。模拟扣币超时后先核权，核对是否避免重复 buy。|
| 页面版本 | 同时对比 `/_nuxt/builds/latest.json`、HTML 引用的入口 CSS/JS 与实际渲染。静态构建号变化不能单独证明 Node 已切换版本。|
| 代码自检 | `npm test` 执行单测，`pnpm exec nuxi typecheck` 检查类型，`npm run test:integration` 的前置条件以 [集成测试](../tests/proxy.integration.ts) 为准。|

<a id="types"></a>

## 9. 字段字典

以下摘录当前项目直接相关的 TypeScript 声明，便于查阅可选字段、数组以及 null 的兼容处理。`?` 表示声明允许字段缺失，实际必填校验以调用处为准。账号登录上游的 authorization 仅由服务端处理。PaymentCatalog 与订阅报价结构不同，表中字段以各自的接口为准。


### 目录、用户和阅读数据

来源 [app/types/readerApi.ts](../app/types/readerApi.ts)

```ts
// Reader response models from 前端接口文档.md, 2026-10-12.
// Requests use camelCase; the comic VO deliberately retains documented snake_case fields.

export interface GenreVO {
  id?: number | null
  genre?: string | null
  recommend?: number | null
  cover?: string | null
}

export interface ComicVO {
  genres?: Array<GenreVO> | null
  chapters?: Array<ChapterVO> | null
  portrait?: Array<string> | null
  id?: number | null
  title?: string | null
  author?: string | null
  description?: string | null
  image?: string | null
  banner?: string | null
  latestChapter?: number | null
  updatedDate?: string | null
  score?: number | null
  view_times?: number | null
  collect_times?: number | null
  state?: number | null
  r_18?: number | null
  comics_language?: string | null
  is_shelf?: number | null
  is_collect?: number | null
  href?: string | null
  cartoon_country?: string | null
  status?: string | null
  platform?: number | null
  remark?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface ChapterVO {
  id?: number | null
  comics_id?: number | null
  image?: string | null
  title?: string | null
  number?: number | null
  date?: string | null
  is_login?: number | null
  need_pay?: number | null
  coin?: number | null
  is_pay?: number | null
  is_vip?: number | null
  user_buy?: number | null
  pages?: string | null
  comics?: ComicVO | null
  comment?: Array<ChapterCommentVO> | null
  comment_attitude?: number | null
}

export interface ChapterCommentVO {
  id?: number | null
  content?: string | null
  attitude?: number | null
  chapter_id?: number | null
}

export interface ComicPageVO {
  list?: Array<ComicVO> | null
  totality?: number | null
}

export interface ComicHomeModuleVO {
  id?: number | null
  template_id?: number | null
  order?: number | null
  type?: number | null
  title?: string | null
  subtitle?: string | null
  style?: number | string | null
  more?: number | null
  advertising?: unknown | null
  channelIds?: string | null
  free_ratio?: number | null
  img_size?: number | null
  created_at?: string | null
  updated_at?: string | null
  comics?: Array<ComicVO> | null
}

export interface ComicHomeGroupVO {
  id?: number | null
  title?: string | null
  module?: Array<ComicHomeModuleVO> | null
}

export interface ComicCommunityVO {
  comics_id?: number | null
  preview?: unknown | null
  order?: number | null
  genre?: Array<GenreVO> | null
  chapters?: ChapterPointerVO | null
  portrait?: Array<string> | null
  id?: number | null
  title?: string | null
  author?: string | null
  description?: string | null
  image?: string | null
  banner?: string | null
  latestChapter?: number | null
  updatedDate?: string | null
  score?: number | null
  view_times?: number | null
  collect_times?: number | null
  state?: number | null
  r_18?: number | null
  comics_language?: string | null
  is_shelf?: number | null
  is_collect?: number | null
  href?: string | null
  cartoon_country?: string | null
  status?: string | null
  platform?: number | null
  remark?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface ChapterPointerVO {
  id?: number | null
  comics_id?: number | null
}

export interface ComicMobileVO {
  id?: number | null
  app_id?: string | null
  app_token?: string | null
  status?: number | null
  channel_id?: string | null
  deep_link?: string | null
  is_web?: number | null
  score_pop_chapter?: number | null
  payment_page_type?: boolean | null
  app_version?: string | null
  apple_id?: string | null
}

export interface ComicsHomeVO {
  init?: Array<ComicHomeGroupVO> | null
  genre?: Array<GenreVO> | null
  community?: Array<ComicCommunityVO> | null
  comics_count?: number | null
  mobile?: ComicMobileVO | null
}

export interface UserInfoVO {
  id?: number | null
  type?: string | null
  accountId?: string | null
  nickname?: string | null
  email?: string | null
  verifyEmail?: string | null
  bindEmail?: string | null
  googleAccount?: string | null
  appleAccount?: string | null
  facebookAccount?: string | null
  balance?: number | null
  profile?: string | null
  member?: number | null
  memberType?: number | null
  memberDate?: string | null
  disposableBuy?: number | null
  channelId?: string | null
  userDiscounts?: number | null
  coinsDiscount?: number | null
  discountStyle?: number | null
  discountTime?: number | null
  dsLink?: string | null
  memberPopUp?: number | null
}

export interface UserLoginVO {
  authorization?: string | null
  info?: UserInfoVO | null
}

export interface ChapterPurchaseVO {
  balance?: number | null
  consume_icon_amount?: number | null
  chapter_count?: number | null
  discount?: number | null
}

export interface ActivitySigninReward {
  continuousSignin?: number | null
  award?: number | null
  type?: number | null
}

export interface SigninStateVO {
  todaySignin?: boolean | null
  continuousSignin?: number | null
}

export interface SigninInitVO {
  rewards?: Array<ActivitySigninReward> | null
  signinInfo?: SigninStateVO | null
}

export interface SigninResultVO {
  continuousSignin?: number | null
  type?: number | null
  award?: number | null
}
```

### 支付、记录与评论

来源 [app/types/backend.ts](../app/types/backend.ts)

```ts
export type PaymentCreateVO = {
  url?: string | null
  order_id?: string | null
  pay_order_id?: string | null
  plan_change_scheduled?: boolean | null
  effective_date?: string | null
  plan_change_status?: number | null
}

export type PayOrderRecordVO = {
  id?: number | null
  date?: string | null
  orderId?: string | null
  payName?: string | null
  money?: number | null
  type?: number | null
  status?: number | null
  isRenew?: number | null
  remark?: string | null
  subscriptionStatus?: number | null
  lastRenewalTime?: string | null
  coinId?: number | null
  coin?: number | null
  digitalHumanPointConfigId?: number | null
  digitalHumanPoints?: number | null
  memberId?: number | null
  memberType?: number | null
  member?: number | null
  isRefund?: number | null
  device?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export type SubscriptionCancelVO = {
  status?: string | null
  cancelRequestId?: string | null
  payName?: string | null
  subscriptionId?: string | null
  orderId?: string | null
  memberDate?: string | null
}

export type SubscriptionListVO = {
  logo?: string | null
  name?: string | null
  active?: Array<SubscriptionListItemVO> | null
  inactive?: Array<SubscriptionListItemVO> | null
}

export type SubscriptionListItemVO = {
  orderId?: string | null
  memberId?: number | null
  name?: string | null
  description?: string | null
  payName?: string | null
  price?: number | null
  currency?: string | null
  periodMonths?: number | null
  status?: number | null
  autoRenew?: number | null
  canCancel?: number | null
  canRefund?: number | null
  refundMethod?: number | null
  cancellationMethod?: number | null
  purchaseDate?: string | null
  renewalDate?: string | null
  expirationDate?: string | null
}

export type SubscriptionPlanChangeListVO = {
  currentMemberId?: number | null
  selectedMemberId?: number | null
  changeScheduled?: number | null
  changeStatus?: number | null
  effectiveDate?: string | null
  canChange?: number | null
  plans?: Array<SubscriptionPlanChangeItemVO> | null
}

export type SubscriptionPlanChangeItemVO = {
  memberId?: number | null
  title?: string | null
  priceText?: string | null
  billingPriceText?: string | null
  priceDescription?: string | null
  amount?: number | null
  currency?: string | null
  periodWeeks?: number | null
  periodMonths?: number | null
  periodUnit?: string | null
  current?: number | null
  selected?: number | null
  canSelect?: number | null
  recommended?: number | null
  sort?: number | null
}

export type SubscriptionPriceVO = Omit<ConfigGoodsMember, 'currentCost' | 'originalCost'> & {
  week?: number | null
  currentCost?: number | string | null
  originalCost?: number | string | null
  firstPeriodCost?: number | string | null
  renewalCost?: number | string | null
  payName?: string | null
  currency?: string | null
  priceFinal?: boolean | null
  taxPending?: boolean | null
}

export type SubscriptionRefundRequestVO = {
  id?: number | null
  requestNo?: string | null
  orderId?: string | null
  payName?: string | null
  refundAmount?: number | null
  reason?: string | null
  refundMethod?: number | null
  status?: number | null
  reviewRemark?: string | null
  errorMessage?: string | null
  reviewedAt?: string | null
  refundedAt?: string | null
  createdAt?: string | null
}

export type CommentUserVo = { id?: number | null, nickname?: string | null, profile?: string | null }

export type ConfigGoodsCoin = {
  device?: string | null
  channelId?: string | null
  disposable?: number | null
  googleGoodsId?: string | null
  id?: number | null
  coin?: number | null
  awardCoin?: number | null
  originalCost?: number | null
  currentCost?: number | null
  appleGoodsId?: string | null
  describe?: string | null
  priceDescribe?: string | null
  isHot?: number | null
  sort?: number | null
  status?: number | null
  createdAt?: string | null
  updatedAt?: string | null
}

export type ConfigGoodsMember = {
  device?: string | null
  channelId?: string | null
  googleGoodsId?: string | null
  id?: number | null
  name?: string | null
  type?: number | null
  month?: number | null
  originalCost?: number | null
  currentCost?: number | null
  appleGoodsId?: string | null
  describe?: string | null
  priceDescribe?: string | null
  isHot?: number | null
  sort?: number | null
  status?: number | null
  createdAt?: string | null
  updatedAt?: string | null
}

export type ConfigPayWay = {
  id?: number | null
  channelId?: string | null
  name?: string | null
  device?: string | null
  r18?: string | null
  logo?: string | null
  sort?: number | null
  status?: number | null
  createdAt?: string | null
  updatedAt?: string | null
}

export type UserCoinRecord = {
  id?: number | null
  userId?: number | null
  coin?: string | null
  description?: string | null
  balance?: string | null
  comicsId?: number | null
  comicsName?: string | null
  dramaId?: number | null
  dramaName?: string | null
  recordInfo?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  source?: string | null
  sourceType?: number | null
}

export type ComicsComment = {
  id?: number | null
  comicsId?: number | null
  chapterId?: number | null
  anonymity?: number | null
  userId?: number | null
  score?: number | null
  comment?: string | null
  image?: string | null
  favour?: number | null
  timestamp?: string | null
  deleted?: number | null
  createdAt?: string | null
  updatedAt?: string | null
  user?: unknown | null
  comics_id?: number | null
  user_id?: number | null
  chapter_id?: number | null
}

export type PayOrderRecordVOPage = { total?: number, pageSize?: number, pages?: number, page?: number, records?: Array<PayOrderRecordVO> }

export type UserCoinRecordPage = { total?: number, pageSize?: number, pages?: number, page?: number, records?: Array<UserCoinRecord> }

```

### 统一商品目录

来源 [app/utils/purchase.ts](../app/utils/purchase.ts)

```ts
export interface CatalogProduct {
  id?: number | null
  cost?: string | number | null
  original_cost?: string | number | null
  coin?: number | null
  award_coin?: number | null
  title?: string | null
  month?: number | null
  week?: number | null
  firstPeriodCost?: string | number | null
  renewalCost?: string | number | null
  payName?: string | null
  currency?: string | null
  priceFinal?: boolean | null
  taxPending?: boolean | null
  describe?: string | null
  price_describe?: string | null
  is_hot?: number | null
}

export interface PaymentCatalog {
  disposable_coin?: CatalogProduct[] | null
  coin?: CatalogProduct[] | null
  member?: CatalogProduct[] | null
}

```

### 邮箱分流

来源 [app/utils/emailAuth.ts](../app/utils/emailAuth.ts)

```ts
export interface UserExistVO {
  status?: number | null
  emailRegisterStatus?: number | null
  tripartiteEmailBindStatus?: number | null
}

```

### 前端漫画与进度模型

来源 [app/types/comic.ts](../app/types/comic.ts)

```ts
export type Genre = string
export interface ChapterSummary {
  requiresLogin?: boolean
  id: string
  number: number
  title: string
  coverUrl?: string
  date?: string
  readable: boolean
  coins: number
}
export interface Comic {
  id: string
  title: string
  englishTitle: string
  author: string
  genres: Genre[]
  genreIds?: Record<string, string>
  description: string
  cover: number
  coverUrl?: string
  bannerUrl?: string
  chapterList?: ChapterSummary[]
  collected?: boolean
  color: string
  rating: number
  readers: number
  chapters: number
  status: 'Ongoing' | 'Completed'
  updatedAt: string
  badge?: string
}
export interface ComicQuery {
  search?: string
  genre?: string
  status?: string
  sort?: string
}
export interface Chapter {
  id?: string
  number: number
  title: string
  pages: string[]
  demo: boolean
}
export interface ReadingProgress {
  chapter: number
  updatedAt: string
  position?: ReadingPosition
  comic?: Pick<Comic, 'title' | 'cover' | 'coverUrl' | 'genres' | 'status'> & Partial<Pick<Comic, 'chapters'>>
}
export interface ReadingPosition {
  chapterId?: string
  scrollY: number
  pageIndex?: number
  pageOffset?: number
  percent?: number
}
```
