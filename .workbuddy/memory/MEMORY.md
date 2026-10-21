# 一班集 · 项目约定

## 设计系统
- 正文字体 `Reading Serif` 只有 400 字重（`tools/fonts` 仅 Regular）。标题用 400 + 字号/字距建立层级，禁止 600/700，避免中文伪粗体。
- 数字与编号统一：11px UI 字体、`tabular-nums`、字距 0.08–0.1em；不使用斜体 Georgia 大号编号。
- 站内跳转用 `→`；只有新窗口/外部链接用 `↗`。
- 交互控件两套：`.segmented`（视图切换，胶囊底槽）；`.catalog-filter`（多选/单选筛选，描边胶囊）。不要再新增第三种 tab 样式。
- 颜色对比：装饰性色块可用任意卷色；一旦作为文字颜色，需与 `var(--ink)` 混合（`color-mix` 60/40）或经 axe 验证，明暗两种主题都要过 AA。

## 结构
- 九卷颜色数组在 `src/pages/catalog.astro` 与 `src/pages/index.astro`（`volumeInks`），改色需同步两处。
- 首页热文 SSR 只是兜底，`scripts/home.ts` 会用 `community_highlights` 覆盖；改文案要同时改两处。
- 投稿筛选排序由 tab（`data-feed-tab` → `sortValue`）驱动，不要再加排序下拉。
- 个人菜单分组：阅读 / 写作 / 社区 + 账号操作；访客只显示登录、写文章、阅读设置、社区规范。

## 验证
- 常规：`npx astro check`、`npm run lint`、`npm run audit:styles`、`npm test`、`npm run test:content`。
- Playwright 需要 Chromium；本机下载被网络拦截时，用系统 Edge：`npx playwright test --config=tmp/playwright.edge.config.ts`（临时配置，勿提交）。
- 涉及 Supabase 的云写入 e2e 依赖 `supabase` CLI 与网络；`Database query failed (transport)` 属环境问题，不是 UI 回归。
