# 作者服务

作者网页和 API 共用一个 Cloudflare Worker 地址。GitHub OAuth 确认作者身份，D1 保存跨设备私稿、原稿版本、待选差异、会话和附件。读者使用原有 GitHub Pages。Obsidian 的设备密钥只允许向私稿送入笔记及选定的图片。

## 本地验证

使用 Node.js 24，在网站根目录安装锁定的依赖并构建作者界面，再安装本目录的 Wrangler。本服务复用网站已有的 Markdown 处理和网址规则。

```sh
npm ci
npm run author:assets
cd author-service
npm ci
npm test
npm run build
npm run test:workerd
```

`npm test` 用独立 SQLite 和模拟 GitHub 验证接口、提交冲突、断线恢复和发布状态。`npm run build` 用示例配置在本地打包 Worker。`npm run test:workerd` 使用临时 workerd 和本地 D1 导入一篇带图测试笔记。安装依赖后，这三条命令无需 Cloudflare 或 GitHub 账号授权。

## 启用线上作者后台

以下命令由账号持有人在 `author-service/` 中运行。首次运行前先按上节安装依赖。引导使用 `evan-author` Worker 和账号的 `workers.dev` 子域，预填作者 GitHub ID `216126717`、主站仓库和 `main` 分支。

### 1. 确认 Cloudflare 账号和 D1

在 Cloudflare 的 Workers & Pages 中查看账号的 `workers.dev` 子域，首次使用时先按控制台提示注册。确认 `evan-author` 这个 Worker 名称空闲，或者已由本作者服务使用。将下面的子域和 Account ID 替换为自己的值。该 ID 可在 `whoami` 的账号表中取得。[Cloudflare 子域](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [Wrangler 账号命令](https://developers.cloudflare.com/workers/wrangler/commands/general/#whoami)

```sh
npx wrangler login
npx wrangler whoami
export CLOUDFLARE_ACCOUNT_ID='填入 Account ID'
export AUTHOR_ORIGIN='https://evan-author.填入子域.workers.dev'
npx wrangler d1 list --config wrangler.example.jsonc
```

如果作者服务已绑定 D1，沿用现有 `DB` 绑定的 UUID。首次部署时，若列表中的 `evan-author` 是为本服务保留的空库，可直接取其 UUID。只有确认缺少本服务数据库且名称空闲时，才执行下面的创建命令并记录返回的 `database_id`。[D1 命令](https://developers.cloudflare.com/d1/wrangler-commands/)

```sh
npx wrangler d1 create evan-author --config wrangler.example.jsonc --update-config=false
```

### 2. 准备 GitHub 登录与发布凭据

1. 在 GitHub **Settings → Developer settings → OAuth Apps** 创建或沿用本服务的 OAuth App。`Homepage URL` 填作者页，`Authorization callback URL` 填回调地址，按下方命令输出的顺序复制。记下 `Client ID`，将 `Client Secret` 保存在密码管理器，部署时使用。[创建 OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
2. 在 **Developer settings → Personal access tokens → Fine-grained tokens** 创建发布令牌。Resource owner 选 `4520-Ui`，只授权 `4520-Ui/4520-Ui.github.io`。仓库权限设为 **Contents → Read and write** 与 **Actions → Read-only**。前者用于提交文章，后者用于查询发布工作流状态。将令牌保存在密码管理器，部署时使用。[创建细粒度令牌](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) · [提交权限](https://docs.github.com/en/rest/git/refs#update-a-reference) · [工作流查询权限](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow)

```sh
printf '%s\n' "$AUTHOR_ORIGIN/author/" "$AUTHOR_ORIGIN/auth/callback"
```

### 3. 生成配置并本地检查

把命令中后两项替换为已核对的 D1 UUID 和 OAuth `Client ID`。`wrangler.jsonc` 已由 Git 忽略。如果文件已存在，请沿用并核对原有 `account_id`、`DB` 的 `database_id`、`AUTHOR_ORIGIN` 和 `GITHUB_CLIENT_ID`。生成命令会保留现有文件。

```sh
npm run configure:deploy -- "$AUTHOR_ORIGIN" '填入 D1 UUID' '填入 OAuth Client ID'
(cd .. && SITE_URL=https://4520-ui.github.io BASE_PATH=/ PUBLIC_AUTHOR_ORIGIN="$AUTHOR_ORIGIN" npm run author:assets)
npm run check:deploy
```

`check:deploy` 检查实际配置的绑定并打包，可在离线环境运行。云端账号、数据库和凭据需在部署时确认。[Wrangler 部署参数](https://developers.cloudflare.com/workers/wrangler/commands/workers/#deploy)

### 4. 迁移并部署 Worker

若复用旧库，先核对表名。如果已有作者表 `sessions`、`devices`、`drafts` 或 `media`，确认 `d1_migrations` 中有 `0001_author.sql` 后再继续。缺少迁移记录或看到其他应用的表时，先核实数据库归属和迁移历史。[D1 迁移](https://developers.cloudflare.com/d1/reference/migrations/)

```sh
npx wrangler d1 execute DB --remote --config wrangler.jsonc \
  --command "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name"
```

仅在上面列出 `d1_migrations` 时查询迁移记录。

```sh
npx wrangler d1 execute DB --remote --config wrangler.jsonc \
  --command "SELECT name FROM d1_migrations ORDER BY id"
```

确认库是本服务的空库或已有正确的迁移记录后，应用待执行的迁移。首次部署时在终端分别粘贴 OAuth `Client Secret` 和发布令牌。命令隐藏输入，使用临时文件随 Worker 上传，并在退出时删除临时文件。日常更新继续使用同一个配置和数据库，完成第 3 节的构建检查后先应用待执行的迁移，再运行下方的更新命令。[Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/#upload-secrets-alongside-code)

```sh
npx wrangler d1 migrations apply DB --remote --config wrangler.jsonc
npm run deploy:secrets
```

日常更新使用此命令，Wrangler 保留已有 Secrets。

```sh
npx wrangler deploy --config wrangler.jsonc
```

### 5. 验证登录、私稿和主站入口

1. 在浏览器打开 `$AUTHOR_ORIGIN/author/`，用账号 `4520-Ui` 授权登录。在设备管理中配对 Obsidian，把一次性凭证和导入地址填入插件设置。使用虚构笔记在电脑导入并保存，再用手机重新登录查看同一私稿。
2. 主站仓库的 **Settings → Secrets and variables → Actions → Variables** 新建仓库变量 `PUBLIC_AUTHOR_ORIGIN`，值填上面同一个作者源，末尾省略斜杠。下一次正常的 Pages 发布会生成公开站的作者入口。[GitHub Actions 仓库变量](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables#creating-configuration-variables-for-a-repository)
3. 如需验证真实发布，先准备可公开的测试文章，再在作者页确认发布。等待 `Deploy personal site` 工作流完成，打开正式网址核对成稿和附件。

## 数据与发布

每次保存携带草稿修订号，两台设备同时修改会返回冲突。服务器成功写入才算已保存。设备密钥可随时撤销。单篇原稿正文最多 300 KiB，每次可带十张 PNG、JPEG、WebP 或 GIF，每张最多 1,500,000 字节，总请求最多 12 MiB。图片以内容摘要标识，原文件名只在作者侧使用。

明确发布后，服务校验正文、正式网址、日期、私人链接、附件清单与站内链接。只有白名单文章属性、已确认的正文和正文实际引用的图片能进入发布提交。成稿写入 `src/content/manual-notes/`，图片写入 `public/author-media/`。公开的 `public/author-release/` 标记只含成稿的 Git 对象摘要，用于验证 Pages 是否已提供该版。

文章和附件通过同一次 Git 引用更新提交。若主分支变化、原网址已存在或文章被外部编辑，服务会返回冲突。断线后可重新查询发布状态，服务按提交记录核对结果。Actions 失败时，作者可修稿后重试。
