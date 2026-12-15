# 来源与许可

## 整站底稿

[VacuolePaoo / astro-blog-cupertino · 5ca69c5](https://github.com/VacuolePaoo/astro-blog-cupertino/tree/5ca69c51d5828bb5af67d20dddf9da48b8cc8d2a) 提供 Astro 站点、布局、导航、样式、内容集合、文章与搜索等功能。其 [README](https://github.com/VacuolePaoo/astro-blog-cupertino/blob/5ca69c51d5828bb5af67d20dddf9da48b8cc8d2a/README.md) 致谢 [MrWillCom / Hexo Theme Cupertino](https://github.com/MrWillCom/hexo-theme-cupertino)。

## 透明文件夹

[Fayaz Ahmed / portfolio-site-template · 4ab50de](https://github.com/fayazara/portfolio-site-template/tree/4ab50def06785c828cfdd7d12648b4cc7fcc073b) 的 [README 许可节](https://github.com/fayazara/portfolio-site-template/blob/4ab50def06785c828cfdd7d12648b4cc7fcc073b/README.md#license) 标明 MIT。该提交未另附 LICENSE 文件。下方保留作者署名和标准 MIT 许可文本，仅适用于移植部分。

- [Folder.astro](https://github.com/fayazara/portfolio-site-template/blob/4ab50def06785c828cfdd7d12648b4cc7fcc073b/src/components/Folder.astro) 的 SVG 轮廓、磨砂翻盖、分层阴影、悬停扇开和 Motion 弹簧逻辑移植到 [Folder.astro](./src/components/works/Folder.astro) 和 [folders.ts](./src/utils/folders.ts)。
- [Card.astro](https://github.com/fayazara/portfolio-site-template/blob/4ab50def06785c828cfdd7d12648b4cc7fcc073b/src/components/Card.astro) 的缩略图、手稿和图标按作品模型适配为 [Card.astro](./src/components/works/Card.astro) 内的封面、正文和仓库入口。
- [FolderGallery.astro](./src/components/works/FolderGallery.astro) 和 [Slide.astro](./src/components/works/Slide.astro) 让项目、摄影和音乐共用 Cupertino 宽版布局与 Fayaz 全屏横向画廊，保留相邻卡片缩放和倾斜算法、标题和关闭控件。用原生对话框承载原来的文件夹和卡片，增加了触屏轻扫、焦点恢复和 Lenis 滚动隔离。仅引入 Motion 依赖，未导入 Fayaz 的整站布局、个人资料、示例集合、Tailwind 或部署配置。
- [HomeArticles.astro](./src/components/HomeArticles.astro) 的首页头像样式参考 [About.astro](https://github.com/fayazara/portfolio-site-template/blob/4ab50def06785c828cfdd7d12648b4cc7fcc073b/src/components/About.astro)，照片由 Hurvin 提供。

### MIT License

Copyright (c) Fayaz Ahmed

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## 作品及图形

三项作品的介绍根据 Hurvin 公开仓库 [Window Docker](https://github.com/Hurvin/obsidian-window-docker)、[Cursor to Codex](https://github.com/Hurvin/cursor-to-codex)、[潮韵云脑](https://github.com/Hurvin/GEEKDAY) 的说明整理。每项作品都在 Markdown 中链接回原仓库。预览使用本地绘制的 SVG 封面和 H 图标，封面为概念插画。

## 音乐

「陈奕迅」的曲目及排序来自 [QQ 音乐歌单](https://y.qq.com/n/ryqq_v2/playlist/9806474459)。四个歌单中的单曲均链接到 QQ 音乐，专辑封面由 QQ 音乐图片服务提供，权利归各自权利人所有。本站不托管音频。
