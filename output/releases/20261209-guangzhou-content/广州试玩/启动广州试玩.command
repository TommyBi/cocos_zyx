#!/bin/zsh
set -eu
cd "${0:A:h}"
export PREVIEW_BUILD_DIR="$PWD/build/web-mobile"
export PREVIEW_PORT=7597 PREVIEW_API_PORT=8197
export GZ_PREVIEW_SAVE_DIR="$HOME/Library/Application Support/cocos-zyx-guangzhou-preview-20261209"
mkdir -p "$GZ_PREVIEW_SAVE_DIR"
export DB_PATH="$GZ_PREVIEW_SAVE_DIR/trial.sqlite"
export FOOTPRINTS_CONTENT_DIR="$GZ_PREVIEW_SAVE_DIR/content"
url="http://127.0.0.1:$PREVIEW_PORT/guangzhou.html"
show_page() { if [[ "${GZ_PREVIEW_OPEN:-1}" = 1 ]]; then open "$url"; fi; }
if curl -fsS --max-time 2 "$url" 2>/dev/null | grep -q '广州 · 等你收腔'; then show_page; exit 0; fi
./runtime/node scripts/preview/footprints-v4.cjs &
worker=$!
trap 'kill "$worker" 2>/dev/null || true' EXIT
for i in {1..50}; do
 if curl -fsS --max-time 1 "$url" >/dev/null 2>&1; then
   print "广州试玩已启动 $url"
   show_page
   wait "$worker"
   exit 0
 fi
 kill -0 "$worker" || exit 1
 sleep .2
done
print -u2 '启动未完成，请检查上方端口信息。'
exit 1
