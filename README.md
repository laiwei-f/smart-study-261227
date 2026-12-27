# Vibe Learning

一个本地运行的图解式 AI 学习应用。输入一个想弄懂的问题，AI 会一边讲一边画 SVG 图解，把复杂概念拆成一步步可翻看的结构，并把你的追问、笔记和复述沉淀到本地。

## 主要功能

- **图解与分步讲解**：回答自动配图，涉及流程、因果或结构变化的内容支持逐步翻看，图文紧邻呈现。
- **选中追问与学习地图**：划选回答中的任意片段即可追问，追问自动挂在侧边备注，并可展开成独立页面；左侧目录与顶部地图记录整个提问路径。
- **复述自测与思维模型**：用自己的话讲一遍，AI 会对比校正你的理解，并可把整理好的图解收进首页的「思维模型」。
- **内置多协议接口设置**：右上角「接口设置」支持直接配置并切换四类主流协议，无需依赖外部命令行工具。
- **离线笔记自动导出**：学习记录变更后，后台会自动生成可独立打开的离线 HTML 笔记（默认导出到桌面 `Vibe Learning 离线笔记` 文件夹）。

## 支持的 AI 协议与联网搜索

在右上角打开「接口设置」即可配置，所有设置仅保存在本机：

| 接口协议 | 默认地址 | 联网搜索方式 |
| --- | --- | --- |
| Gemini 官方格式 | `https://generativelanguage.googleapis.com` | Gemini 原生 Google 搜索 |
| OpenAI 兼容格式 | `https://api.openai.com/v1` | Keenable 联网搜索 |
| OpenAI Responses | `https://api.openai.com/v1` | Keenable 联网搜索 |
| Anthropic 原生 | `https://api.anthropic.com` | Keenable 联网搜索 |

- **Keenable 搜索说明**：留空 API Key 时会自动走免 Key 公共接口；填写 `keen_...` 密钥后走专属接口，弹窗内提供「测试搜索」按钮。搜索暂时不可用时会自动回退为直接回答，不中断提问。
- **多方案一键切换**：弹窗顶部「方案」栏只占一行，支持保存最多 30 套配置（每套独立保存协议、地址、模型、模型密钥与 Keenable 密钥），下拉即可切换，点图标可原地重命名、新建或删除（删除需二次点击确认）。
- **模型列表与连通性测试**：支持从当前接口在线拉取模型列表，并可在保存前直接测试连接。
- **兼容本地模型服务**：OpenAI 兼容格式和 OpenAI Responses 允许留空 API Key，可直接连接 Ollama、LM Studio 等本地服务。

## 快速开始

### 方式一：直接下载 Windows 单文件版（推荐）

无需安装 Node.js 或其他依赖：

1. 前往本仓库 **Releases** 页面下载 `VibeLearning-win-x64.exe`（或在 **Actions → Build Windows EXE** 的最新成功记录中下载 Artifact）。
2. 双击 `VibeLearning-win-x64.exe` 运行，程序会在本机 `127.0.0.1:4178` 启动并自动打开浏览器。
3. 点击右上角「接口设置」，填入你的接口地址、模型和 API Key，点击「测试连接」确认可用后保存即可开始学习。

### 方式二：使用 Node.js 从源码运行

需要 **Node.js 22 及以上版本**（运行时零第三方依赖）：

```bash
# 检查所有源码语法
npm run build

# 启动服务（默认监听 0.0.0.0:3000）
npm start

# 停止后台服务
npm run stop
```

打开浏览器访问 `http://127.0.0.1:3000/` 即可使用。若希望同时运行前端检查脚本，可执行 `npm run check`。

## 在 GitHub 云端编译 Windows EXE

仓库已内置自动化打包工作流 `.github/workflows/build-windows-exe.yml`，使用 Node.js 22 Single Executable Application (SEA) 将服务端、前端模板、静态依赖和图标打成单个 `VibeLearning-win-x64.exe`：

- **自动构建**：推送代码到 `main` 或 `master` 分支时自动编译，并上传为 `VibeLearning-win-x64` Artifact。
- **手动触发**：在 GitHub 仓库 **Actions → Build Windows EXE → Run workflow** 可随时手动编译。
- **自动发布 Release**：推送形如 `v1.0.0` 的标签时，构建并通过自检后会自动创建 GitHub Release 并附上 exe 文件。
- **内置冒烟测试**：每次云端打包都会用临时数据目录启动生成的 `VibeLearning.exe`，自动验证首页、内嵌脚本与字体、接口设置 UI、配置接口、新建主题页及删除流程全部通过后再产出制品。

如需在 Windows 本机打包：

```bash
npm install --no-save esbuild@0.25.0 postject@1.0.0-alpha.6 rcedit@5.0.2
npm run build:exe
```

产物输出在 `dist/VibeLearning.exe`。

## 数据与隐私

所有学习内容与接口配置均保存在本机数据目录（默认 `~/.vibe-learning/`）：

- `data/ai_profiles.json`：已保存的多套 AI 接口方案。
- `data/ai_config.json`：当前生效的接口配置（与所选方案自动同步；旧版单份配置升级时会自动迁移为第一个方案）。
- `<主题目录>/`：各学习主题的 `topic.json`、`data/qa/` 问答记录与 `files/` 附件。
- `_deleted/`：删除的主题或备注会先移入此目录，避免误删无法找回。

API Key 与 Keenable API Key 仅保存在本机文件中；页面接口只返回脱敏后的提示，报错信息也会自动隐藏密钥内容，请求由本机服务直接发往你配置的接口地址。

## 环境变量

全部可选，按需设置：

| 变量名 | 说明 | 默认值 |
| --- | --- | --- |
| `VIBE_LEARNING_HOME` | 数据存放目录 | `~/.vibe-learning` |
| `VIBE_LEARNING_PORT` | 服务端口（优先于 `PORT`） | 打包版 `4178`，源码模式 `3000` |
| `PORT` | 通用端口回退值 | `3000` |
| `HOST` | 监听地址 | 打包版 `127.0.0.1`，源码模式 `0.0.0.0` |
| `APP_URL` | 反向代理部署时的外部访问地址 | 空 |
| `VIBE_LEARNING_EXPORT_DIR` | 离线 HTML 笔记导出目录 | 桌面 `Vibe Learning 离线笔记` |
| `VIBE_LEARNING_NO_OPEN` | 设为 `1` 时启动后不自动打开浏览器 | 空 |
| `KEENABLE_API_BASE` | 自定义 Keenable 搜索服务地址 | `https://api.keenable.ai` |

## 项目结构

```text
serve.mjs              启动入口（调用 src/main.mjs）
render.mjs             渲染兼容入口（导出 src/render.mjs）
home.html              首页模板（新建主题、历史记录、思维模型）
template.html          学习页模板（图解、分步翻看、备注与复述）
answer-spec.md         回答与 SVG 图解格式规范
topic-spec.md          新主题开题规范
src/
  config.mjs           路径、端口与运行环境配置
  assets.mjs           开发盘读与 EXE 内嵌资源统一读取
  storage.mjs          主题记录与多套 AI 方案读写、自动迁移
  ai-client.mjs        四协议流式请求、模型列表、Keenable/Google 联网搜索
  agent.mjs            回答与开题调度
  offline.mjs          进程内离线 HTML 笔记导出
  render.mjs           页面与首页数据渲染
  server.mjs           HTTP 服务与本地 API 路由
  main.mjs             启停控制与桌面启动入口
  ui/ai-settings.*     接口设置弹窗样式与交互
scripts/build-exe.mjs  Windows 单文件 EXE 打包脚本（Node 22 SEA）
vendor/                本地打包的前端依赖（marked、DOMPurify、KaTeX）
.github/workflows/     GitHub Actions 云端自动编译 Windows EXE
```

## 开源协议

基于 [MIT License](LICENSE) 发布。
