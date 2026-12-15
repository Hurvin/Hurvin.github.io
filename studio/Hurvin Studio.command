#!/bin/zsh
set -eu
cd "${0:A:h:h}"
address=http://127.0.0.1:4322/
running() {
  /usr/bin/curl -fsS --max-time 1 "$address" 2>/dev/null | /usr/bin/grep -q '<title>Hurvin Studio</title>'
}
if running; then
  open "$address"
  exit 0
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'require("sharp")' 2>/dev/null; then
  export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH"
fi
if ! node -e 'require("sharp")' 2>/dev/null; then
  echo "请使用 Node.js 24 在网站目录执行 pnpm install。"
  exit 1
fi
(
  for attempt in {1..40}; do
    if running; then open "$address"; exit 0; fi
    sleep 0.25
  done
) &
echo "保留这个窗口即可使用 Hurvin Studio。按 Control+C 停止。"
exec node studio/server.mjs
