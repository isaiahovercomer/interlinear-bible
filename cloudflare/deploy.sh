#!/usr/bin/env bash
# 部署到 Cloudflare Pages（GitHub Pages 的備援）：主站 interlinear-bible ＋ 索引專案 interlinear-bible-index。
# 需要 wrangler 已登入；用法：bash cloudflare/deploy.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/index" "$STAGE/main"
cp -R "$ROOT/data/index/strong" "$STAGE/index/strong"
tar -C "$ROOT" --exclude=./.git --exclude=./cloudflare --exclude=./node_modules --exclude=./data/index -cf - . | tar -C "$STAGE/main" -xf -
cp "$ROOT/cloudflare/_worker.js" "$ROOT/cloudflare/_routes.json" "$STAGE/main/"
npx wrangler pages deploy "$STAGE/index" --project-name interlinear-bible-index --branch main --commit-dirty=true
npx wrangler pages deploy "$STAGE/main" --project-name interlinear-bible --branch main --commit-dirty=true
