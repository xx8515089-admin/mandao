# MANDO 漫画阅读站

Nuxt 4 + Vue 3 + TypeScript。

## 纯静态资源包

构建机器需要 Node.js 22.12+；部署服务器只需 Nginx 等静态文件服务。

```sh
npm ci --include=dev
npm run build:static
```

生成 `dist/` 和 `dist.zip`，包含 HTML、JavaScript、CSS、图片、字体和静态 Service Worker。包内不含 Node 服务、PM2、运行依赖、`.env` 或私有解密密钥。

把 dist 目录内容上传到 Nginx 站点根目录，前端路由配置：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}

location = /sw.js {
    add_header Cache-Control "no-cache, no-store, must-revalidate" always;
    try_files $uri =404;
}
```

当前页面通过 `/api/backend`、`/api/session` 和 `/api/auth` 调用接口。原有 Nuxt 服务负责响应解密、HttpOnly 登录会话和 Google 登录验证；纯静态构建不包含这些接口。使用静态部署时，需由独立后端提供相同接口协议，再单独配置 `/api/` 的反向代理。仅转发到原始 Java REST 接口不能替代这层协议转换。

## 开发与验证

复制 `.env.example` 为 `.env`，填写实际运行配置。开发环境和原有服务端构建继续使用 `.env` 中的私有配置。

```sh
npm run dev
npm run check
```

本地地址为 `http://127.0.0.1:3000`。原有服务端构建命令为 `npm run build`；静态部署使用 `npm run build:static`。

开发模式使用客户端渲染，先显示启动界面和页面框架，再并行加载首页内容、账号信息，避免后端慢请求阻塞整页。订单、订阅和阅读权限仍在账号初始化结束后加载；生产服务端构建继续使用 SSR。JavaScript 尚在编译或下载时显示 MANDO 启动提示。

同一项目只运行一份开发服务。`pnpm dev` 会检查 3000 和热更新使用的 24678 端口，端口被占用时直接报错，不再自动切到 3001。需要重启时先在原终端按 Ctrl+C，再执行 `pnpm dev`。

## Web 支付

按 2026-11-18 支付协议接入 Stripe、Pay Pal、Airwallex 的托管收银台。充值页从 `/api/config/goods` 与 `/api/config/pay/way` 读取商品和渠道，选定渠道后重新报价。会员页展示首期应付、划线价、商品说明和待确认税费，并将报价中的 `firstPeriodCost` 原样作为 `expectedAmount` 提交。已领取的首订优惠可在当前会话中继续使用。

系统订单号和收银台地址在跳转前按账号保存。回跳 `/payment/result` 后查询到账状态，用户可手动重查或继续付款。同一标签页已有待查订单时，购买入口会引导用户查看该订单。因章节金币不足而充值时，到账后重新报价，用户确认后才购买章节。

`/account/subscription` 支持按服务端权限取消续订、预约换套餐、申请退款与查看退款进度。退款申请不视为退款完成，预约套餐不立即变更当前会员权益。PayPal 内嵌 SDK、原生 App 内购和独立信用卡表单未启用，页面只显示已支持且服务端返回的 Web 渠道。

目录、下单、查单共用 `NUXT_BACKEND_BASE`、`NUXT_PACKAGE_NAME`、`NUXT_CHANNEL_ID` 配置，代理发送原始登录 token 和 `device: web`。后端需部署文档对应接口，支付渠道配置的允许回跳域名需包含实际站点。验证命令：`npm run check`，以及构建后的 `npm run test:integration`；集成测试使用本地模拟后端，不会发起真实扣款。
