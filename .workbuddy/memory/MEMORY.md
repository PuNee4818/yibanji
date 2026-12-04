# 一班集 · 项目约定

## 设计系统（液态玻璃 · 第四次重构后）
- 基调：暖纸白 + 一张「失焦的照片」当画布 + 压在上面的玻璃。**玻璃必须透出背后的颜色**，底色是一块平米白时，backdrop-filter 无从下手，玻璃就退化成白塑料。
- 画布在 `layout.css` 的 `body::before`：五团色池（`--bloom-1..4` / `--bloom-sun`）+ `var(--canvas-grad)`。色池写成 `radial-gradient(26% 22% at 84% 0%, var(--bloom-1) 0 22%, transparent 100%)`——**必须带保持段**，只写「色 → transparent 62%」时衰减是线性的，大面积上几乎看不见。`body::after` 是颗粒（overlay 0.16），别调高，会糊一层灰。
- 玻璃原语 `src/styles/glass.css`，四层构成：模糊提饱和的背 → 顶部略厚的一层乳白（`--glass-bg-hi 0.4 / --glass-bg 0.14`）→ 上缘湿光（`::before` 的 0–44px 竖直线性渐变）+ 渐变描边环（`::after` mask 抠 1px）→ 三层落影。上缘亮线用**显式 1px**，不要用 `--hair`，2x 下 0.5px 看不见。
- 大面积玻璃（首屏卡、编辑器）单独把 `backdrop-filter` 提到 28–30px，小面积保持 `--glass-blur: 17px`。模糊越小越「透」，越大越「奶」。
- 主题令牌必须成对：`--canvas-grad`、`--white`、`--well`、`--shade`、`--sky/--window`、`--chevron`。任何背景里写死 `#fff` 都会在暗色下变成白块。
- **按钮不许出现「上亮—实色—下暗」的三段渐变，也不许叠 `0 0 0 hair 深色` 外环**——那是塑料圆柱 + 贴纸边的画法。次按钮 = 一层左上径向高光 + 很薄的上下回光、`blur(24px) saturate(2)`、1px 顶光与底回光、接触影 + 宽柔环境影；中段要让背景透上来。
- **有色玻璃主按钮**（`--tint*` 令牌，`tokens.css`）：色浓度只给 64% 且用更深的 `--accent-deep` 打底，透出背后的光；体内两团斜光（`--tint-spec` = 左上集中高光 + 底部渐深），底部再压一道暗内影建立厚度；`::after` 用 mask 抠 1px 做**色散环**（顶暖白 → 斜下朱暗 → 底回亮）；`::before` 是常驻湿光。84% 不透明红 + 白纱 = 实心塑料，绝不要退回。暗色用 `accent 30%` 的暖暗玻璃 + `color: var(--accent)`。
- **顶栏小玻璃片**（`--mini-fill/hi/rim/lo/shadow`）：每一枚都要有自己的 `backdrop-filter`，否则只是画在 bar 上的白块。`::before` 铺一层「顶白 → 底 accent 16%」的渐变让下半透出暖色；选中导航项另加一圈色散环。参考插件 MARGIN 的做法就是 `blur(16px) saturate(1.6)` + `inset 0 1px 0 #ffffff8c` + 短落影，克制、不叠层。
- **手绘插画系统**：`src/components/Sketch.astro`（7 幅：desk/book/quill/shelf/cup/window/letter）+ `src/styles/sketch.css` + `Layout.astro` 里的两个全局 SVG filter（`yb-sketch` 让线条抖、`yb-wash` 让淡彩洇出线外）。线条走 `currentColor` 两级墨色，淡彩走 `--art-*` 低透明；深色带里用 `sketch--light` 换亮墨。小插画**必须跟着标题行做静态 flex item**，绝对定位一定会压到右侧链接或按钮。
- 输入/下拉：`color-mix(ink 8%)` 无描边、只留 1px 顶内影。**灰底 + 1px 描边 = 2005 年控件**。勾选框自绘 18px 凹面 + accent 填充 + clip-path 对勾。
- 分段控件（`.segmented` / `.catalog-genres`）只留 `--well` 底，不做凹坑内影与内描边。
- 次要动作（写作页顶栏、quiet-button、标签建议、搜索试例）一律纯文字 + 悬停极淡底；一屏只有一个「实体按钮」。
- 排版语言：**玻璃面与「非玻璃」交替**。全程圆角玻璃盒是廉价感的主因。首页节奏 = 手绘 hero + 一枚玻璃书签条 → 细线目录带（卷首）→ 一整块玻璃三栏（近期文章）→ 细线带（投稿）→ 3×3 目录网格（九卷）→ 深色玻璃带（社区）。深色带是整页唯一的暗面，用来压住眼睛。首屏右侧不再用大玻璃卡，改成整幅手绘；玻璃只留底部一条。
- **文案**：不写 xx篇 / xx卷 / xx位作者 这类统计，不写「按近七日排序」「输入几个字，从这里找起」这类解释性小字，也不写三点式功能罗列。让版面、标题层级和链接自己说明。必要的读屏反馈放 `sr-only`（如 `data-feed-description`、目录筛选结果数），视觉上不留小字行。九卷格删掉描述与篇数后，靠把卷名字号提到 25px 撑住，而不是补小字。
- 抽屉式的「信息栏」（说明、奖励、侧栏元数据）一律用细线清单，不要小玻璃卡。投稿页 masthead = 左大标题 / 右下简介+动作，下面横贯全宽的四栏细线带。
- 一屏里只能有一件「真纸」：写作页的稿纸用 `--raised` + `--r-sm` + 宽落影，不用玻璃（纸不透明）。`fieldset` 记得 `border: 0`，否则会多一圈灰边。
- 一个玻璃面里放多栏时，栏间用 `border-left: var(--hair)`，不要再拆成多张浮动卡。
- 圆角分层：大面 `--r-xl 28`、内部 `--r-lg 20`、控件 `--r-md 14`、胶囊 `--r-pill`。全站同一个圆角值是第二个廉价感来源。
- 标题无衬线（Inter + Noto Sans SC），500 字重；正文 `.prose` 仍用 `Reading Serif`。首字下沉 `72px/1`（行高 1.95×19px×2 ≈ 74），浮动盒高才对得上两行。
- **品牌印记**：`BrandMark.astro` 是一枚竖长引首章（哑光朱泥 + 手刻边栏 + 白文手写「文」），字标是 `--serif` 400 + `letter-spacing .14em`，不加粗、不配数字年份。禁止回到「圆角方块 app 图标 + 粗无衬线字标」。印里别刻「一」（会和字标首字重复），也别用「圆印 + 一道横」（读成减号）或「框 + 三行等距线」（读成笔记/列表图标）。

## 结构
- 九卷颜色数组在 `src/pages/catalog.astro` 与 `src/pages/index.astro`（`volumeInks`），改色需同步两处。
- 首页热文 SSR 只是兜底，`scripts/home.ts` 会用 `community_highlights` 覆盖；改文案要同时改两处。
- 投稿筛选排序由 tab（`data-feed-tab` → `sortValue`）驱动，不要再加排序下拉。
- 个人菜单分组：阅读 / 写作 / 社区 + 账号操作；访客只显示登录、写文章、阅读设置、社区规范。
- 改 logo 图形要同步 `src/components/BrandMark.astro` 与 `public/favicon.svg`（后者用 `scale(1.44)` 复用 48 网格路径），改完跑 `node tools/generate-brand-icons.mjs` 重建 ICO / Apple touch / 192 / 512；该脚本走 sharp，不需要浏览器。

## 墨色层级（可访问性约束）
- **`--ink-4` 不能承担正文级小字**：它在 `--bg` 上只有约 3:1，axe 一条 `/catalog/` 就能报 138 个节点。现在全部小字用 `--ink-3`（浅色 `#66625a` / 暗色 `#948e80`），`--ink-4` 只留给线条、圆点、装饰。加新的淡色小字前先算对比度。
- 反色带 `.band--ink` 里 `--ink-3/--ink-4` 单独一套值，暗色主题下整条带反相成奶油底，也要保证 4.5:1。

## 验证
- 常规：`npx astro check`、`npm run lint`、`npm run audit:styles`、`npm test`、`npm run test:content`。
- `audit:styles` 已改为**递归**扫描 `src/styles`，并从 `global.css` 的 `@import ... layer(x)` 反查文件所属层，把 layer 并入 scope：跨层同名覆盖合法，同层同选择器同属性才 fail。`!important` 白名单只放 `global.css`、`core/reset.css`、`pages/reader.css` 的 print；其他必需处要在规则正上方写 `/* audit-allow: 理由 */`。改样式先想清楚归属层与文件。
- 无障碍基线：axe AA 在 1280 与 390 两个视口、日/夜两主题下全部页面必须 0 violation 且 `scrollWidth - clientWidth === 0`。脚本见 `tmp/a11y-sweep.mjs`（临时，勿提交）。
- 生产构建要 `PUBLIC_SUPABASE_PUBLISHABLE_KEY` 以 `sb_publishable_` 开头；本地 `.env.local` 写占位值即可 build，`.env` 会被 `.env.local` 覆盖。
- `npm test` 里的仓库测试依赖 `.env.local` 与 `dist/client`，先 `npm run build` 再跑。
- Playwright 需要 Chromium；本机下载被网络拦截时，用系统 Edge：`npx playwright test --config=tmp/pw.edge.ts`（临时配置，勿提交；`testDir` 要写绝对路径）。
- 涉及 Supabase 的云写入 e2e 依赖 `supabase` CLI 与网络；`Database query failed (transport)` 属环境问题，不是 UI 回归。
