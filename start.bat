@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules (
  echo [1/3] 安装依赖...
  call npm install
)
echo [2/3] 构建前端...
call npm run build
echo [3/3] 启动服务...
start "" http://127.0.0.1:3760
node server/index.js
