# FbaBuddy

基于 Electron、React 和 TypeScript 的桌面 AI 工作台，支持 Chat、Work、Coding 三种会话模式。渲染层使用 Vite，包管理器为 pnpm。

## 部署前置条件

FbaBuddy 不是可独立运行的桌面产品，必须先部署并配置 FBA 后端，再安装对应的 AI Buddy 插件。只启动本仓库的 Electron 客户端无法完成登录、对话或工作区操作。

### 1. 部署 FBA 后端

按照 [FBA 部署文档](https://github.com/fastapi-practices/fastapi-best-architecture)完成数据库、Redis、后端服务及管理员账号的部署。客户端通过 `VITE_GLOB_API_URL` 连接后端，开发时可复制 `.env.example` 为 `.env` 并修改地址：

```env
# fba 后端地址，不要末尾斜杠
VITE_GLOB_API_URL=http://127.0.0.1:8000
```

### 2. 安装必需插件

在 FBA 插件管理中安装并启用以下插件：

- `ai_buddy`：提供对话、工作、编码、生图、知识库、技能、MCP 与 IM 通道等核心能力
- `config`、`s3`：`ai_buddy` 声明的依赖插件，必须同时安装并启用

`ai_buddy` 与基础 `ai` 插件互斥，不能同时启用。插件配置项和部署细节见 [AI Buddy 插件说明](https://github.com/fastapi-practices/fastapi-best-architecture/tree/master/backend/plugin/ai_buddy)。

### 3. 按需安装可选插件

- `ai_buddy_billing`：提供模型价格、用量、余额、预算和充值能力。未安装或停用不会影响 AI Buddy 的核心功能，客户端会隐藏 Billing 入口并停止请求计费接口；安装并启用后自动恢复
- `ai_buddy_group`：提供 AI Buddy 资源分组与可见性控制，权限范围由后端执行，客户端无需额外配置

上述插件均属于热插拔能力，安装或停用后应按 FBA 的运行要求刷新插件状态。客户端不依赖插件管理接口，也不会因为可选插件缺失而阻止应用启动。

## 开发

```bash
pnpm install
pnpm dev
```

需要 Node.js 22+、pnpm 11+，以及配套的 `ai_buddy` 后端。`pnpm dev` 只启动桌面窗口，不自动打开浏览器。

## 检查

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:smoke
```

`pnpm test:smoke` 只验证桌面进程启动、主窗口创建和渲染根节点挂载，不覆盖业务流程。

## 打包

构建当前平台安装包：

```bash
pnpm dist
```

产物写入 `release/`，默认只构建当前平台和架构。

指定平台打包：

```bash
node scripts/pack.mjs --mac --x64 --arm64 --publish never
node scripts/pack.mjs --win --x64 --publish never
node scripts/pack.mjs --linux --x64 --publish never
```

构建使用 ad-hoc 签名或未签名发布，未配置 Apple 公证和 Windows 代码签名。首次安装时，macOS 需在「隐私与安全性」中允许打开，Windows SmartScreen 需选择「仍要运行」。

## 发布

先确保 `package.json` 的 `version` 与标签一致，再推送 tag：

```bash
git tag -a v0.2.0 -m "v0.2.0"
git push origin v0.2.0
```

`v*` tag 会触发三端打包；全部成功后创建 GitHub Release，并上传安装包及 `latest*.yml` 更新清单。普通 push 和 PR 只运行 CI，不构建安装包。

## 目录

```text
electron/   主进程、预加载脚本与原生模块
src/        渲染层
scripts/    开发、构建与打包脚本
.github/    CI 与发布工作流
```
