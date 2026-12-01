# 学习助手.ky.1.1.0 · Study Assistant

一款本地运行的 AI 学习工具。填入学习方向，自动生成学习计划，帮你找到高质量学习资源，并陪你把知识真正学透。

A local-first AI learning tool. Tell it what you want to learn — it builds your study plan, finds high-quality resources, and helps you actually master the knowledge.

---

## ✨ 核心功能 · Features

- 🎯 **学习规划**：LLM 生成学习模块树 + 每日计划，可自由增删改
- 🔍 **资源检索**：B站 / GitHub / 知网 / 自定义知识库，按质量信号评分（播放量、stars、被引量），每条带推荐理由
- 📅 **打卡日历**：连续天数、最长纪录、月度热力图
- 📝 **周测 + 错题本**：LLM 出题判分，错题按 FSRS 间隔自动重测
- 💬 **苏格拉底式教学**：AI 导师不直接给答案，用提问引导你自己想明白
- 🎤 **模拟面试**：AI 面试官按你的学习内容出题，检验真实掌握度
- 📖 **学习笔记**：AI 一键摘要
- 🎨 **四套主题**：浅色 / 深色 / 护眼绿 / 自定义背景色

## 🚀 快速开始 · Quick Start

```bash
# 安装依赖 + 构建
npm install && npm run build

# 启动（自动打开浏览器）
npm start
```

Windows 用户也可双击 `start.bat`，自动完成安装、构建、启动。

访问 http://127.0.0.1:3760

## 🤖 接入 AI 模型 · Connect LLM

进入「模型配置」页，二选一：

**方式一：API Key** —— 填名称 + 接口地址 + Key，模型自动探测。

**方式二：本机已登录的 Agent** —— 一键检测并接入本机已登录的 Agent（如 WorkBuddy / Qoder / OFM 聚合网关），无需手动填 Key。

> 支持任意 OpenAI 兼容接口，本机 Agent 反代或远程 API 均可。

## 📚 内容来源 · Content Sources

| 来源 | 质量信号 |
|---|---|
| B站 Bilibili | 播放/点赞/投币/收藏/弹幕 |
| GitHub | stars/forks/活跃度 |
| 知网 CNKI | 被引/下载/期刊（详情需登录） |
| 自定义知识库 | 粘贴链接或文本 |

## 💾 数据存储 · Data Storage

所有数据存于本地 `data/` 文件夹（SQLite 单文件 + 加密密钥），**不上传任何服务器**。

- 备份 = 复制 `data/` 文件夹
- 删除 `data/` = 恢复出厂

## 🛠️ 技术栈 · Tech Stack

- **后端**：Node.js + Fastify + SQLite（node:sqlite）
- **前端**：React 18 + Vite
- **算法**：FSRS 间隔重复调度
- **LLM**：OpenAI 兼容接口

## 📁 目录结构 · Structure

```
server/          # 后端
  lib/           # 数据层 / FSRS / 业务逻辑
  llm/           # LLM 客户端 / Agent 检测 / Prompt
  adapters/      # B站 / GitHub / 知网 / 知识库
src/             # 前端 (React)
  components/    # 页面组件
```

## 📄 License

[Apache-2.0](LICENSE)
