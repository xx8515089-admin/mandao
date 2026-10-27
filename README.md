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
