# 一班集工程结构

## 内容与运行边界

- 原稿放在 `content/`，目录和文件清单在 `data/`。新增作品时分别登记 `book-meta.js` 的卷目 ID 和 `content-manifest.js` 的文件路径及篇数。长篇沿用《天花板》的 `meta.js` 与独立章节文件。
- [内容加载器](../tools/load-book.mjs) 在隔离的 VM 中执行本地注册表。开发、构建、正文完整性和排版检查共用这一入口。构建生成的 `src/generated/book.json` 不提交。按卷展示的页面从 [book.ts](../src/lib/book.ts) 取有序的 `volumes`，避免分别筛选和排序。
- Astro 负责静态文章、章节、目录和搜索索引。个人主页、作者及动态详情使用服务端路由。页面在 `src/pages`，公共外壳在 `src/layouts`，可复用界面在 `src/components`。
- 浏览器交互在 `src/scripts`，数据读取和展示规则在 `src/lib`。首页的组件、脚本、样式按 `home/` 对应组织。文集搜索本地执行，选择远程来源时才加载 [远程检索](../src/lib/search-remote.ts)。任何用户输入均按文本显示。
- [共享样式](../src/styles/global.css) 定义基础样式、控件、站点框架和共用功能。首页、阅读、PDF、作品列表、收藏与写作样式由使用方导入。每个独立样式入口声明相同层序，避免加载顺序改变优先级。用 `npm run audit:styles` 检查重复规则。
- 账户数据交给 Supabase 鉴权及 RLS。前端仅接收公开配置。数据库版本由 `supabase/migrations/` 管理。详见[数据库](DATABASE.md)和[徽标](COVER_AND_BADGES.md)。

## 构建与缓存

[构建入口](../tools/build.mjs) 只装载一次原稿。开发和类型检查使用 content 模式，独立出刊使用 pdf 模式。生产构建先出刊再调用 Astro，默认生成 Node standalone，vercel 模式生成平台函数及静态目录。

[PDF 清单](../tools/pdf/library.mjs) 逐篇及逐章计算指纹。指纹含排版代码、字体、排版依赖版本及该文件引用的内容。复用前比对文件散列。修改一章会重建该章和全书，改字体或排版器会重建全部。缓存保存在 `.astro/pdf-cache.json`，发布文件放在 `public/pdf/`。两者均不入库，空白构建机可从原稿独立生成全部文件，性能不依赖托管平台保留缓存。

[断行](../tools/pdf/wrap.mjs) 先按中西文字宽估计一行能容纳的字符数，再用 PDFKit 在候选断点附近测量实际宽度。[版面](../tools/pdf/render.mjs) 单独负责注释、落款、分章、页眉页码和字体嵌入。

## 变更验证

1. `npm run typecheck`、`npm run lint`、`npm test`、`npm run test:content` 检查代码和逐篇 SHA-256。基线禁止为通过重构检查而重新生成。
2. `npm run build` 后用 `python tools/verify-pdfs.py` 比对 PDF 正文、空白页和字体。此项需要 PyMuPDF。
3. `npm run test:deploy` 检查 Vercel 产物、动态路由和所有 PDF。可在干净工作区先执行 `npm ci --omit=dev --no-audit --no-fund` 模拟部署依赖。开发与完整浏览器回归仍需普通 `npm ci`。
4. 登录、私密数据及写入权限的端到端验证需要已配置的测试项目。离线浏览器用例模拟成功、权限失败与旧版接口，无法代替真实数据库验证。
