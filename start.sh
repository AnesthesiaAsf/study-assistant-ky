#!/usr/bin/env bash
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  echo "[1/3] 安装依赖..."; npm install
fi
echo "[2/3] 构建前端..."; npm run build
echo "[3/3] 启动服务..."
( sleep 1; (xdg-open http://127.0.0.1:3760 || open http://127.0.0.1:3760) &>/dev/null & )
node server/index.js
