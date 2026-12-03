# Evan Wu · 个人网站

Evan Wu 的个人主页、作品集与技术记录。当前采用用户通过设计访谈选定的 **02「趣味拼贴」**：蓝橙套印、纸刊标题、便签与纸贴标签，原有动漫 IP 作为页边小编辑。首页侧重个人介绍、经历和技能，最下方是一款真正可玩的纸上跑酷。

原创改版说明、选定视觉稿和参考分析保存在本机 `docs/`。

使用 **Astro 7 + TypeScript + 原生 CSS** 静态生成，通过 GitHub Actions 发布到 GitHub Pages。Obsidian 负责笔记写作，网站保存经过筛选的公开快照。正式地址为 [Evan Wu 个人网站](https://4520-ui.github.io/)。

## 安装与启动

需要 **Node.js 24** 和 npm。请在包含本文件的 `personal-site/` 目录运行：

```sh
node --version
npm ci
npm run dev
```

默认地址为 `http://127.0.0.1:4321/`。端口被占用时，Astro 会选择下一个可用端口；以终端显示的地址为准。本次改版预览使用 **4323**。也可以显式指定：

```sh
npm run dev -- --port 4323
```

构建静态文件与预览构建结果：

```sh
npm run build
npm run preview
```

构建输出在 `dist/`。`build` 会先运行 Astro / TypeScript 检查；默认没有生产域名配置时使用本地 canonical，并对本地页面设置 `noindex`。

## 页面结构

| 路径 | 内容 |
| --- | --- |
| `/` | 自我介绍、经历、技能纸贴、当前项目和页底纸上跑酷 |
| `/portfolio/` | 已公开项目、可调卡片尺寸和继续探索的方向 |
| `/projects/<slug>/` | 项目详情、正文和目录 |
| `/aboutme/` | 兴趣拼贴、图片作品墙、动画与游戏区、阅读书墙、兴趣筛选、低调角落档案 |
| `/notes/` | 全部公开记录 |
| `/notes/knowledge/` | 按主题筛选的知识分享 |
| `/notes/journal/` | 按时间排列的成长记录 |
| `/notes/<slug>/` | 正文、目录、标签、更新日期、关联与反向链接 |
| `/author/` | 作者工作台，服务配置后从页脚进入 |
| `/contact/` | 邮箱、复制邮箱和 GitHub 入口 |
| `/404.html` | 静态托管可用的错误页 |

主导航包含首页、作品集、记录、关于我；联系方式从页脚进入。旧版 `/projects/` 与 `/about/` 保留兼容页面，既有笔记的稳定网址不变。

## 项目组织

```text
personal-site/
├── .github/workflows/deploy.yml    # GitHub Pages 构建与部署
├── docs/                           # 本机参考分析、决策、视觉审查、素材清单
│   └── screenshots/               # 参考与本站截图，不参与网页构建
├── examples/web-publish/           # 默认不发布的 Obsidian 模板
├── public/                         # 自有 SVG、分享封面、字体许可、公开附件
├── scripts/obsidian/               # 本地内容筛选与导出工具
├── src/
│   ├── assets/profile/            # 原始头像与透明跑酷动作条
│   ├── components/                # 导航、页脚、卡片、首页与游戏组件
│   ├── content/projects/          # 手工维护的项目 Markdown
│   ├── content/notes/             # 由 Web-Publish 同步的笔记快照
│   ├── content/manual-notes/      # 在网站维护的已公开成稿
│   ├── data/                      # 身份、首页、领域、兴趣配置
│   ├── generated/                 # 笔记引用关系
│   ├── layouts/                   # 全局与文章布局
│   ├── pages/                     # 静态路由
│   ├── plugins/                   # Markdown、Callout、Mermaid 处理
│   ├── scripts/                   # 页面交互、跑酷逻辑与独立物理模块
│   └── styles/                    # 字体、设计变量、公共与页面样式
├── tests/                          # 内容、游戏与浏览器测试
├── astro.config.mjs
├── playwright.config.ts
├── PROGRESS.md                     # 本机任务进度
└── README.md
```

## 修改个人信息与视觉

| 要修改的内容 | 文件 |
| --- | --- |
| 姓名、邮箱、教育背景与基本资料 | `src/data/profile.ts` |
| 网站简介、各页SEO摘要、GitHub、主导航与页脚简介 | `src/data/site.ts`；站点姓名默认从 `profile.ts` 生成 |
| 首页标题、介绍要点、经历、技能 | `src/data/home.ts` |
| 作品集简介和学习方向 | `src/data/portfolio.ts` |
| 兴趣卡片、动漫/书籍收藏、分类、标签与旅程文字 | `src/data/interests.ts` |
| 关于页拼贴和收藏封面 | `src/assets/interests/`，构建时生成不同尺寸的 WebP |
| 主题颜色、字体、尺寸与动效变量 | `src/styles/tokens.css` |
| 公共样式、响应式基础 | `src/styles/global.css` |
| 作品、关于、联系、笔记与文章样式 | `src/styles/pages.css` |
| 头像与形象 IP 原图 | `src/assets/profile/leo-ip.png`，统一入口为 `src/data/brand.ts` |
| 浏览器图标、Apple图标与社交分享图片 | 从 `brand.avatar` 经 Astro 自动生成，无需维护多份素材 |

首页技能的 `practiced` 用于区分已有实践与正在学习，请按真实情况维护。纸上跑酷的最高纪录保存在访客本机浏览器中，不依赖账户或服务端；旧全站等级条和游戏换色机制已撤下。

头像使用用户在2026-10-26提供的蓝橙双色原图，保留纸张底纹与原始配色。导航、关于、页脚、浏览器图标、Apple图标和社交分享统一从 `brand.ts` 读取；替换原图后重新构建即可同步更新。Astro仅生成所需尺寸，不对头像做灰度、滤色或混色处理。

修改 `profile.name` 和 `profile.displayName` 会同步头像说明、关于标题、联系署名、文章作者及各页摘要中的姓名。刊头、页脚英文署名与首页英文姓名统一从 `home.name` 读取；首页大标题、便签短句和介绍在 `home.ts` 中维护。关于页语录位于 `src/pages/aboutme.astro`。

卡片摘要与简短说明使用 `supporting-copy` 类，字体由 `tokens.css` 的 `--font-supporting` 单独管理：Mac 优先苹方常规体，其他平台使用系统中文字体回退。此类只设置字体和字重；字号、颜色和行距由原组件维护，标题、导航、代码和文章正文沿用原字体。

中文优先使用系统字体。正文采用苹方、微软雅黑等无衬线字体，纸刊标题采用宋体。系统缺少相应字形时使用站内提供的 Noto 字体。

三篇完整技术文章和改版后的开站记录在 `src/content/manual-notes/` 维护。完整原稿的来源、章节和代码块核对记录保存在本机 `docs/ARTICLE_IMPORT_AUDIT.md`。由 Obsidian 定期更新的笔记从 `Web-Publish` 导出。

跑酷动作条为 `src/assets/profile/leo-runner.png`，按横向四等分读取：跑步 A、跑步 B、跳跃、摔倒。组件通过 Astro 生成 1200px 宽的透明 WebP，避免把约 2MB 的原始 PNG 直接发送给访客。`src/scripts/games/runner-physics.ts` 管理跳跃、障碍、折页、收集与难度；`paper-run.ts` 管理画布、暂停和本机纪录（键 `leo.paper-run.v1`）。角色素材与字体来源保存在本机 `docs/ASSETS.md`。

当前公开两个项目：**RISC-V 五级流水线 CPU** 与 **CATS-R4 架构整理**。CATS-R4 只呈现第二层架构说明，不写入比赛来源、内部路径、团队信息或未核实指标。关于页的动画、游戏和书籍精选使用少量可追溯的 Steam、AniList、Open Library 图片；当前 19 部动漫、3 个游戏和 13 本书均有图片；其中四张中文书封来自已核对书目对应的书店商品页。图片来源与页面入口见 `public/licenses/interest-sources.md`。个人原始简历与完整 Obsidian 知识库均不在网站仓库内。

## 添加或更新项目

项目放在 `src/content/projects/`，可复制 `riscv-pipeline.md` 或 `cats-r4.md` 作为格式参考。顶部属性由 `src/content.config.ts` 验证：

| 属性 | 说明 |
| --- | --- |
| `title`、`summary` | 标题与摘要 |
| `slug` | 唯一稳定网址标识，改名时保持不变 |
| `date` | 发布日期，`YYYY-MM-DD` |
| `period` | 项目时间或阶段，可选 |
| `role`、`status` | 本人职责与当前状态 |
| `category` | `cpu`、`fpga`、`ai`、`systems`；省略时为 `cpu` |
| `tags` | 标签数组 |
| `order` | 展示顺序，数值越小越靠前 |
| `cover` | 公开封面路径，例如 `/images/riscv-cover.svg` |
| `links` | 外部链接数组，每项含 `label` 与完整 `url`；无链接时用 `[]` |

项目正文使用 Markdown。项目所属分区及数量会依据 `category` 自动更新；只有没有项目的分区显示“资料整理中”。封面放在 `public/images/` 或由适合的内容路径引用，不要搬用参考作者的项目媒体。

## 在作者工作台独立编辑和发布文章

作者用 GitHub 登录，设备配对后，在 Obsidian 的命令面板执行“送到网站草稿”。所选笔记和引用的图片进入私稿，正文中的未解析双链保留给作者处理。再次发送同一篇笔记会列出原稿改动，由作者勾选需要采纳的差异。电脑与手机登录后可以继续编辑，只有确认发布才会生成公开提交。

作者服务及线上接入步骤见 [作者服务说明](author-service/README.md)。Obsidian 安装包随构建生成。作者后台和现有同步流程写入的公开 Markdown 均由网站构建重新计算关联与反向链接。

## 从 Obsidian 同步公开知识与成长记录

Obsidian 原库与网站分开存放。在知识库中建立公开成稿目录：

```text
Web-Publish/
├── knowledge/    # 知识分享，可以继续按主题分子目录
├── journal/      # 成长记录
└── assets/       # 准备公开的图片与 PDF
```

参考 `examples/web-publish/` 的模板。在网站根目录创建 `.obsidian-publish.local.json`，填写本机实际目录；这个配置已被 Git 忽略：

```json
{
  "source": "/absolute/path/to/Web-Publish"
}
```

笔记通过 Obsidian 属性填写 `title`、`slug`、`summary`、`date`，以及可选的 `updated`、`tags`。类型由所在的 `knowledge/` 或 `journal/` 决定。只有明确写入 `publish: true` 的笔记才会进入网站公开快照；没有这个属性的笔记不会被导出。

```sh
# 只检查，显示新增、修改、下架清单，不写文件
npm run obsidian:check

# 检查通过后同步公开快照
npm run obsidian:sync

# 同步后启动本地网站
npm run obsidian:preview
```

也可通过 `npm run obsidian:check -- --source /absolute/path/to/Web-Publish` 临时指定目录。

同步稿在 `Web-Publish` 编辑。导出器以已开启发布的笔记及其实际引用的附件生成 `src/content/notes/`、`public/published-assets/` 和 `src/generated/note-graph.json`。

网站手动稿在 `src/content/manual-notes/` 编辑，相关图片可存放在 `public/images/`。两类成稿都使用 `/notes/<slug>/`。手动稿和 `Web-Publish` 同名时，预演和同步会明确列出采用手动稿的 `slug`。要转交给 Obsidian 管理，先把当前成稿迁入 `Web-Publish` 并沿用 `slug`，再移出手动稿文件，通过预演确认待生成的快照后同步。

已支持双链、别名、中文标题锚点、关联和反向链接、图片尺寸、表格、代码、脚注、Callout、KaTeX 公式和 Mermaid 图表。引用私有笔记、缺失附件、重名目标、重复 slug 或不支持的嵌入会产生清楚的校验错误；常规校验失败保留旧快照。具体限制与恢复边界见 [发布工具说明](scripts/obsidian/README.md)。

重命名时保持 `slug` 不变；基于文件名的双链仍需由 Obsidian 更新，或在原稿保留旧名别名。关闭发布、删除或移出公开区后，下次成功同步会清除当前快照；Git 历史和外部缓存不会因此自动消失。

## 检查与浏览器测试

```sh
npm run check
npm test
npm run build
```

`check` 执行 Astro / TypeScript 检查，`test` 运行有明确断言的单元测试；没有单独引入一个空的 lint 步骤。`build` 自带类型检查。

首次使用 Playwright 时安装其 Chromium 浏览器：

```sh
npx playwright install chromium
```

E2E 测试需要一个已经启动的本地网站。保持一个终端运行 `npm run dev`，在另一个终端运行：

```sh
npm run test:e2e

# 网站实际使用 4323 时
E2E_BASE_URL=http://127.0.0.1:4323 npm run test:e2e
```

`playwright.config.ts` 默认使用 `http://127.0.0.1:4321`。已有独立 Chromium 时可以用 `PLAYWRIGHT_EXECUTABLE_PATH` 指定浏览器可执行文件。测试覆盖路由、响应式、导航、交互和资源。改版验收与截图审查保存在本机 `docs/REDESIGN_REPORT.md`。

可重复生成三视口截图和 DOM 尺寸：

```sh
E2E_BASE_URL=http://127.0.0.1:4323 node --import tsx scripts/visual-audit.ts review
```

输出为 `docs/screenshots/redesign/review/`，覆盖首页、作品、关于、记录、笔记、联系和实际游戏画面。脚本逐张滚动并等待可见图片解码，避免懒加载图片在长截图中留白；关于页另生成兴趣介绍区的局部截图。需先安装 Playwright 浏览器。

运行时来源和历史验收记录保存在本机 `docs/TEST_REPORT.md`。构建预览使用 `npm run preview -- --port 4399`，只监听回环地址。完整 E2E 通过 Astro 预览测试，包括自定义 404。

如果当前 macOS 环境没有可用的 Playwright Chromium，可以使用系统 Safari WebDriver 做本批次的本地内容与响应式抽查。先在 Safari 设置中允许远程自动化，再启动本地静态目录：

```sh
python3 -m http.server 4399 --directory dist
safaridriver -p 4444
python3 scripts/safari-audit.py --base-url http://127.0.0.1:4399
```

脚本只访问本机页面，输出 `docs/screenshots/content-audit/` 下的三视口截图与 `report.json`；它是 Chromium E2E 的环境备用检查，不替代完整 Playwright 套件。

静态构建后可检查 HTML、图片、字体、游戏动作图和中文锚点；子路径构建时把对应前缀作为参数：

```sh
python3 scripts/check-build.py /
python3 scripts/check-build.py /personal-site/
```

## GitHub Pages 部署

发布仓库为 `4520-Ui/4520-Ui.github.io`。检查 Git 差异、测试与构建后，推送 `main` 会触发正式部署。

仓库 **Settings → Pages → Build and deployment → Source** 应选择 **GitHub Actions**。已有 `.github/workflows/deploy.yml`：

- `main` 推送与 Pull Request 执行单元测试、构建、站内链接和标题锚点检查，再对构建产物运行 Chromium 浏览器测试。
- 非 Pull Request 的运行通过 `configure-pages` 获取正式域名与路径，再构建、上传并部署。
- 支持从 Actions 页面手动触发。
- 全部检查通过后才上传和发布构建产物。

本地模拟正式域名和子路径：

```sh
# 个人主页仓库，域名根路径
SITE_URL=https://4520-ui.github.io BASE_PATH=/ npm run build

# 普通项目仓库，例如仓库名 personal-site
SITE_URL=https://4520-ui.github.io BASE_PATH=/personal-site/ npm run build
```

`SITE_URL` 只填写域名来源，不包含项目路径；`BASE_PATH` 单独填写路径。正式 Actions 构建会使用 GitHub Pages 输出的实际值。更改路径后检查导航、笔记链接、图片、canonical、站点地图与404页面。

## 本地设计与验收资料

- 原创改版说明与范围 `docs/REDESIGN_BRIEF.md`
- 改版验收、测试与已知限制 `docs/REDESIGN_REPORT.md`
- 风格访谈与选择记录 `docs/STYLE_DISCOVERY.md`
- 参考网站分析 `docs/REFERENCE_ANALYSIS.md`
- huxx 关于页图片墙与响应式分析 `docs/HUXX_ABOUTME_ANALYSIS.md`
- 公开样式与交互证据 `docs/reference-source-notes.md`
- 实施计划 `docs/IMPLEMENTATION_PLAN.md`
- 设计与工程决策 `docs/DECISIONS.md`
- 视觉审查与修正记录 `docs/VISUAL_AUDIT.md`
- 工程测试结果与已知限制 `docs/TEST_REPORT.md`
- 目标逐项验收 `docs/COMPLETION_AUDIT.md`
- 素材来源与许可 `docs/ASSETS.md`
- 任务进度 `PROGRESS.md`
- 内容与关于页重做计划 `docs/CONTENT_REWRITE_PLAN.md`

参考站的照片、头像、个人文案、公司标志、项目封面和收藏数据没有移入网站。`docs/screenshots/reference/` 只记录历史比对证据，不作为网页资源；当前原创改版截图放在 `docs/screenshots/redesign/`，之前的重建截图保存在 `docs/screenshots/implementation/`。
