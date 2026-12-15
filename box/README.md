# Hurvin 提问箱

## 本地使用

运行 `pnpm studio`，在 [Hurvin Studio](http://127.0.0.1:4322/) 的「提问箱」设置至少 10 位的独立密码。点击「预览」构建页面，再打开 [访客提问页](http://127.0.0.1:4323/ask/)。本机提问不会同步到线上。退出收件箱或解锁满 15 分钟后需重新输入密码。

访客可留空昵称。查询码只显示一次，凭码可以查看该条留言及其回复。查询码丢失后不能凭昵称找回。请勿把查询码放入网址、评论或截图。删除留言后原查询码失效。昵称不代表经过验证的真实身份。

访客可用按钮、拖放或粘贴添加附件。每条最多 4 个文件，合计上限 16 MB，支持 JPG、PNG、WebP、GIF、MP4、WebM 和 MOV。视频播放取决于浏览器是否支持其编码。原文件加密保存，不包含原文件名，但文件内部可能保留拍摄时间和位置等元数据。删除留言会同时移除附件。

本地数据保存在仓库忽略的 `.studio/inbox/` 中。数据库保存查询码摘要和加密的昵称、正文与回复。创建和回复时间用于排序和显示。预览数据库和本地解密密钥保存在同一台机器，能访问这些文件的本机账户应当可信。不要提交这个目录。收件箱密码与线上服务令牌相互独立。

## 线上启用

GitHub Pages 负责静态页面。线上收件、查询、回复和删除由单独的 Cloudflare Worker 和 D1 处理，附件加密后保存在私有 Workers KV 命名空间中，无需更改网站域名或 DNS。未配置线上地址时网站禁用提交和查询。以下操作会创建或更新云端资源，仅在准备上线时执行。

1. 在 `box/` 中登录自己的 Cloudflare 账户，创建 D1 数据库和独立的 Workers KV 命名空间。若已创建，请直接使用已有数据库，不要覆盖原配置。

```sh
npx wrangler login
npx wrangler d1 create hurvin-inbox
npx wrangler kv namespace create hurvin-inbox-media
cp -n wrangler.example.jsonc wrangler.jsonc
```

2. 将返回的数据库 ID 填入本机 `wrangler.jsonc` 的 `database_id`，将 KV 命名空间的 ID 填入 `kv_namespaces` 下的 `id`，保留绑定名 `DB` 和 `MEDIA_KV`。运行以下命令创建数据表和部署 Worker。

```sh
npx wrangler d1 execute hurvin-inbox --remote --file=./schema.sql
npx wrangler deploy
```

3. 仅首次部署时生成两组不同的随机密钥。下面的脚本会在目标文件已存在时退出，避免意外轮换密钥。先在密码管理器中安全备份这两个文件。丢失或更换 `DATA_KEY` 会导致既有消息无法解密。线上密钥必须与本地测试密钥分开。

```sh
(
  set -eu
  umask 077
  mkdir -p ../.studio/inbox
  test ! -e ../.studio/inbox/remote-token
  test ! -e ../.studio/inbox/remote-data-key
  openssl rand -hex 32 > ../.studio/inbox/remote-token
  openssl rand -hex 32 > ../.studio/inbox/remote-data-key
)
```

把密钥分别作为 Worker 的私密变量写入。Studio 的服务端将从 `remote-token` 读取令牌。密钥不会传入访客端。切勿将任何密钥写进 `config.mjs`。

```sh
npx wrangler secret put ADMIN_TOKEN < ../.studio/inbox/remote-token
npx wrangler secret put DATA_KEY < ../.studio/inbox/remote-data-key
```

4. 把 Worker 的公开 HTTPS 地址填入 `config.mjs` 中的 `ASK_ORIGIN`，不含末尾斜杠或路径。重启 Studio，确认「线上」可以读取收件箱，再发布网站。访客接口只为 `https://hurvin.me` 和 `https://www.hurvin.me` 返回跨域许可。使用线上页面测试新建、查询及回复，确认后删除测试记录。发布网站不会自动部署 Worker。

5. 日后在 Studio 的「线上」收件箱操作。回复和删除立即生效，不需要提交 Git 或重新发布。服务端按分钟使用加密密钥派生的网络地址摘要做限流，不把访客 IP 存入留言表。匿名仅表示无需署名，网络服务商仍会处理连接信息。消息在服务端解密，能管理 Worker 及其密钥的人应当可信。

在项目根目录运行 `node --test box/verify.mjs` 可用内存数据库验证访客与管理员权限、凭码查询、加密附件、回复和限流。[Workers KV](https://developers.cloudflare.com/kv/concepts/how-kv-works/) 的写入在不同地区之间同步可能有延迟，刚提交后如果附件暂时不可用，请稍后重试。可查看 [KV 存储与请求限额](https://developers.cloudflare.com/kv/platform/limits/)。参见 [D1 使用说明](https://developers.cloudflare.com/d1/get-started/) 和 [Worker 私密变量](https://developers.cloudflare.com/workers/configuration/secrets/)。
