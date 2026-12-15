# Hurvin.github.io

Hurvin 的 Astro 个人主页，采用 Cupertino 宽版布局和 Fayaz 的透明文件夹组件。上游版本和许可见 [来源说明](./THIRD_PARTY_NOTICES.md)。

## 项目开放状态

在 Hurvin Studio 的「项目」列表上方切换「锁定项目文件夹」。开关自动保存到 `content/works/settings.json`。点击「预览」检查效果，点击「发布」并确认后同步到正式站。首页和项目页共用此设置。锁定后仍显示原来的封面和悬停动画，点击文件夹时显示建设提示。此设置只控制浏览交互，公开仓库和页面中的预览内容仍可见，未公开的项目请保持草稿状态。

左上角的签名来自 `src/assets/hurvin-signature.svg`，随亮暗主题自动换色。暂时不用的文章归档、分类、标签、友链、搜索和订阅路由保存在 `src/inactive-pages/`，不参与构建。

## Hurvin Studio

Mac 上双击 [Hurvin Studio.command](./studio/Hurvin%20Studio.command)，或在网站目录运行 `pnpm studio`。初次安装依赖请先用 Node.js 24 执行 `pnpm install --frozen-lockfile`。浏览器打开 [本地后台](http://127.0.0.1:4322/)，使用期间保留终端窗口，按 Control+C 退出。后台和预览仅监听本机，管理界面不进入网站的 `dist/`。

- **项目** 可填写 GitHub 仓库网址后点「读取资料」补全空白信息。可更换封面、修改分类、演示链接、Markdown 正文和文件夹标题。
- **摄影** 可多选或拖入照片，拖动左侧手柄或点击箭头排序。第一张照片作为封面。标题可省略，图片说明用于无障碍阅读。可用自己的描述替换默认说明。上传的图片由本机转成最长边 3000 像素以内的 WebP，移除 EXIF。原始文件不会被改写。
- **音乐** 可粘贴 QQ 音乐网页版歌单或单曲的完整链接导入，也能手动补录。再次导入会跳过同链接的已有歌曲。歌单不会自动同步删除或调整顺序。
- **活动** 在 `content/events/` 保存每条活动的日期、地点、正文和图片。活动页按日期从近到远展示。

「保存」或 Command+S 写入本地 `content/`。「预览」使用临时副本构建，完成后可打开 [预览网站](http://127.0.0.1:4323/) 或直接查看当前条目。预览单条草稿时仅临时显示它，其他草稿保持隐藏。覆盖或删除前的文件按时间保留在 `.studio/backups/`，可复制回对应路径恢复。备份、上传缓存和预览文件不进入发布清单。

「发布」列出本次将提交的文件。首次会包含本地尚未推送的站点改版和 Studio 源码，请核对清单与照片内容。点击「确认发布」才会检查 Git 状态、获取远程 main、检查并构建待发布版本、提交和正常推送到 `Hurvin/Hurvin.github.io`。需要本机 Git 已登录且具备推送权限。分支不一致或已有暂存内容时会停止，不会强推。推送后由 GitHub Pages 工作流部署，状态可在后台或 [Actions](https://github.com/Hurvin/Hurvin.github.io/actions/workflows/pages.yml) 查看。

草稿和本地示例不随 Studio 发布。将已上线的条目转为草稿并确认发布，会移除公开分支当前版本中的相应文件，保留本机原稿，不清除 Git 历史。手动操作 Git 时仍需检查暂存内容，避免提交草稿或不公开的图片。

## 私密提问箱

在 Hurvin Studio 的「提问箱」设置独立密码。访客可在 [本地提问页](http://127.0.0.1:4323/ask/) 署名或匿名留言，凭查询码查看自己的问题和回复。数据库、密码和密钥不进入发布清单。线上服务需要单独配置，详见 [提问箱说明](./box/README.md)。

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

构建默认使用 `https://hurvin.me` 生成规范链接和站点地图。本地如需覆盖，可运行 `BLOG_SITE_URL=http://127.0.0.1:4321 pnpm run build`。统计和评论均未启用。

## 部署

[GitHub Pages 工作流](./.github/workflows/pages.yml) 在推送到 `main` 时自动运行。构建使用 Node.js 24 和 `package.json` 指定的 pnpm 版本，按锁文件安装依赖并将 `dist/` 部署到 Pages。Pages 发布来源设置为 GitHub Actions，保留自定义域名 `hurvin.me` 和根目录的 `CNAME`。不要将密钥、私密草稿或本地配置提交到公开仓库。

## 维护作品

只需在 [content/works/](./content/works/) 增删或编辑 Markdown。每份文件对应一个文件夹。首页和作品页通过同一个 `getWorks()` 读取集合，按文件 ID 排序，跳过 `draft: true` 的条目。文件名也决定详情链接的 `#work=` 片段。

- 必填字段为 `title`、`description`、`category` 和 `repo_url`。
- 可选字段为 `cover`、`badge`、`preview_url` 和 `draft`。封面可使用相对路径、以 `/` 开头的 public 路径，或已在 `blog.config.ts` 的 `imageDomains` 中允许的远程图片。无封面时使用标题首字。
- 文件夹收起时显示分类，展开后显示当前文件夹内的卡片总数。数量自动计算，无需在 Markdown 中填写。画廊依次展示封面、介绍和仓库图标。介绍页由 Markdown 正文生成，可在纸张内滚动查看仓库和可选的在线演示链接。现有条目可直接参考 [Window Docker](./content/works/01-window-docker.md)。
- 有封面图时，底部默认显示项目名。可以用可选字段 `captions: { cover: "封面标题", note: "介绍标题", repo: "仓库标题" }` 分别设置三项标题。设置 `cover: ""` 可隐藏封面标题。未设置标题的介绍和仓库图标只显示合拢的左右箭头。
- 点击或按 Enter 打开文件夹。项目、摄影和音乐均可用鼠标滚轮、触控板、侧边预览、左右键或手机轻扫切换。鼠标在介绍正文上时优先滚动正文，读到边缘后再次滚动即可切换。点击居中的仓库图标即可打开项目仓库。用关闭按钮、Esc、空白背景或浏览器后退收起。

文章目录 `content/posts/` 暂时为空，因此构建时 Astro 会提示文章集合为空。首页自动隐藏最近文章区域，有文章后会恢复。关于页在 [content/about.md](./content/about.md)，导航在 [src/consts.ts](./src/consts.ts)。

## 摄影与音乐

每个相册或歌单使用一份 `.yaml` 文件。图片路径相对于这份文件，列表顺序就是浏览顺序，第一张图显示在最上层。文件夹按文件名排序，数量自动统计。可用 `draft: true` 隐藏整个文件夹。公开仓库中的源文件仍可被访问，上传前请检查图片内容和定位信息。

### 相册

在 [content/albums/](./content/albums/) 下创建文件，例如 `01-coast/album.yaml`。把照片放到同目录，`alt` 是图片说明，`title` 是可选的底部标题。照片或歌曲的标题留空或省略时，底部只显示合拢的左右箭头。

```yaml
title: 沿着海岸
photos:
  - src: ./shore.jpg
    alt: 傍晚的海岸线
    title: 潮落时分
  - src: ./wave.jpg
    alt: 浪花近看
```

### 歌单

[陈奕迅](./content/playlists/00-eason.yaml) 按 [QQ 音乐原歌单](https://y.qq.com/n/ryqq_v2/playlist/9806474459) 导入，曲目和顺序保存在本地，不会自动同步。其余三个歌单由本站编排，提供 QQ 音乐单曲链接。`cover` 支持本地图片或示例中的 QQ 音乐 500 像素专辑封面地址。

在 [content/playlists/](./content/playlists/) 下创建文件，例如 `01-walk/playlist.yaml`。两处 `share_url` 均可暂时留空，后续填入音乐平台提供的完整 HTTP 或 HTTPS 链接。第一处对应右上角的「打开歌单」，每首歌的链接对应居中的封面和歌名。

```yaml
title: 散步时听
share_url: ''
tracks:
  - title: 歌名
    artist: 艺人
    cover: ./cover.jpg
    share_url: ''
```

本机的 `albums/demo/` 和 `playlists/demo/` 是预览目录，Git 忽略这两个目录。每个栏目加入第一份正式文件后会自动隐藏该栏目的示例。GitHub Actions 构建不显示示例，尚无内容时沿用 `content/photography.md` 和 `content/music.md` 中的介绍。
