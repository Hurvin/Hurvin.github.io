---
title: Cursor to Codex
description: 挑选本地 Cursor 对话，在指定的 Codex 项目里接着做。
category: 开发工具
badge: Python
repo_url: https://github.com/Hurvin/cursor-to-codex
cover: /works/transfer.svg
---

## 接着上次的对话工作

换一个编程工具时，最费时间的往往是重新解释需求。这个 Codex 技能会读取 Cursor 的本地索引，找到选中的对话记录，并为每段对话创建一个独立任务。

## 会带走哪些内容？

新任务保留对话标题、原始请求、来源路径和精简的上下文。迁移前会遮盖常见凭据，完成后再核对创建的任务。

整个过程只读取 Cursor 的原始记录，聊天界面的展示细节不会随任务一起迁移。
