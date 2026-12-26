#!/usr/bin/env bash
# 部署到 Cloudflare Pages：主站 interlinear-bible（含 _worker.js）＋ 可選索引專案 interlinear-bible-index。
# 用法：bash cloudflare/deploy.sh [--with-index]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/main"
tar -C "$ROOT" --exclude=./.git --exclude=./cloudflare --exclude=./node_modules --exclude=./data/index -cf - . | tar -C "$STAGE/main" -xf -
cp "$ROOT/cloudflare/_worker.js" "$ROOT/cloudflare/_routes.json" "$STAGE/main/"
if [ "${1:-}" = "--with-index" ] && [ -d "$ROOT/data/index/strong" ]; then
  mkdir -p "$STAGE/index"
  cp -R "$ROOT/data/index/strong" "$STAGE/index/strong"
  npx wrangler pages deploy "$STAGE/index" --project-name interlinear-bible-index --branch main --commit-dirty=true
fi
npx wrangler pages deploy "$STAGE/main" --project-name interlinear-bible --branch main --commit-dirty=true
