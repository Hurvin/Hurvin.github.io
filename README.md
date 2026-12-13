# Hurvin.github.io

Hurvin 的 Astro 个人主页，采用 Cupertino 宽版布局和 Fayaz 的透明文件夹组件。上游版本和许可见 [来源说明](./THIRD_PARTY_NOTICES.md)。

## 本地使用

需要标准 Node.js 22.22 以上版本和 pnpm。本次验证使用 Node.js 24。所有命令均在仓库根目录运行。

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run check
pnpm run lint
pnpm run build
pnpm run preview --host 127.0.0.1 --port 4321
```

打开 [首页](http://127.0.0.1:4321/) 或 [作品页](http://127.0.0.1:4321/works/)。预览服务读取构建后的 `dist/`。修改内容后重新构建即可。需要热更新时，先用 `pnpm exec astro preview stop` 停止预览，再运行 `pnpm run dev --host 127.0.0.1 --port 4321`。

构建默认使用 `https://hurvin.me` 生成规范链接、站点地图和订阅链接。本地如需覆盖，可运行 `BLOG_SITE_URL=http://127.0.0.1:4321 pnpm run build`。统计和评论均未启用。

## 部署

[GitHub Pages 工作流](./.github/workflows/pages.yml) 在推送到 `main` 时自动运行。构建使用 Node.js 24 和 `package.json` 指定的 pnpm 版本，按锁文件安装依赖并将 `dist/` 部署到 Pages。Pages 发布来源设置为 GitHub Actions，保留自定义域名 `hurvin.me` 和根目录的 `CNAME`。不要将密钥、私密草稿或本地配置提交到公开仓库。

## 维护作品

只需在 [content/works/](./content/works/) 增删或编辑 Markdown。每份文件对应一个文件夹。首页和作品页通过同一个 `getWorks()` 读取集合，按文件 ID 排序，跳过 `draft: true` 的条目。文件名也决定详情链接的 `#work=` 片段。

- 必填字段为 `title`、`description`、`category` 和 `repo_url`。
- 可选字段为 `cover`、`badge`、`preview_url` 和 `draft`。封面可使用相对路径、以 `/` 开头的 public 路径，或已在 `blog.config.ts` 的 `imageDomains` 中允许的远程图片。无封面时使用标题首字。
- 文件夹收起时显示分类，展开后显示当前文件夹内的卡片总数。数量自动计算，无需在 Markdown 中填写。画廊依次展示封面、介绍和仓库图标。介绍页由 Markdown 正文生成，可在纸张内滚动查看仓库和可选的在线演示链接。现有条目可直接参考 [Window Docker](./content/works/01-window-docker.md)。
- 点击或按 Enter 打开文件夹。点击侧边预览、使用左右键或在手机上轻扫，就能切换当前文件夹里的内容。点击居中的仓库图标即可打开项目仓库。用关闭按钮、Esc、空白背景或浏览器后退收起。

文章目录 `content/posts/` 暂时为空，因此构建时 Astro 会提示文章集合为空。首页自动隐藏最近文章区域，有文章后会恢复。关于页在 [content/about.md](./content/about.md)，导航在 [src/consts.ts](./src/consts.ts)。
