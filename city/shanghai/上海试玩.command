#!/bin/zsh
set -eu
cd "${0:A:h}/../.."
export PREVIEW_PORT=7629 PREVIEW_API_PORT=8229
url="http://127.0.0.1:$PREVIEW_PORT/footprints-v4.html?city=shanghai"
if ! curl -fsS --max-time 1 "$url" >/dev/null 2>&1; then
    node city/shanghai/trial.cjs &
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
