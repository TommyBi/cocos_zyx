#!/bin/zsh
set -eu
cd "${0:A:h}/../.."
export PREVIEW_PORT=7673 PREVIEW_API_PORT=8273
url="http://127.0.0.1:$PREVIEW_PORT/hongkong.html"
if ! curl -fsS --max-time 1 "$url" >/dev/null 2>&1; then
    if ! command -v node >/dev/null 2>&1; then
        runtimes=("$HOME"/.nvm/versions/node/*/bin/node(Nn))
        if (( ! ${#runtimes} )); then
            echo "未找到 Node.js，请先安装项目使用的 Node.js。"
            exit 1
        fi
        export PATH="${runtimes[-1]:h}:$PATH"
    fi
    node city/hongkong/trial.cjs &
    worker=$!
    trap 'kill "$worker" 2>/dev/null || true' EXIT
    for i in {1..60}; do
        curl -fsS --max-time 1 "$url" >/dev/null 2>&1 && break
        kill -0 "$worker" || exit 1
        sleep .25
    done
    curl -fsS "$url" >/dev/null
    open "$url"
    wait "$worker"
else
    open "$url"
fi
