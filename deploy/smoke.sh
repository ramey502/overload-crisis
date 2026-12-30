#!/usr/bin/env bash
set -euo pipefail

base=${1:?Expected the site URL}
revision=${2:?Expected the Git commit SHA}

curl -fsS --retry 10 --retry-all-errors --retry-delay 1 --max-time 3 "$base/healthz" >/dev/null
[[ $(curl -fsS "$base/revision.txt") == "$revision" ]]
html=$(curl -fsS "$base/")
[[ $html == *'<title>超载危机 · 猫船要翻了</title>'* ]]
[[ $html == *'catboat-record-v1'* && $html == *'data:image/png;base64,'* ]]
[[ $html != *'<script src='* && $html != *'type="module" src='* ]]
for old in garage.html hook.html stack.html rescue.html src/game.mjs assets/yard.webp; do
  [[ $(curl -sS -o /dev/null -w '%{http_code}' "$base/$old") == 404 ]]
done
