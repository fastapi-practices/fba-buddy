# FbaBuddy

基于 Electron、React 和 TypeScript 的桌面 AI 工作台，支持 Chat 与 Work 两种会话模式。渲染层使用 Vite，包管理器为 pnpm。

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

- `ai_buddy`：提供对话、工作、生图、知识库、技能、MCP 与 IM 通道等核心能力
- `config`、`s3`：`ai_buddy` 声明的依赖插件，必须同时安装并启用

`ai_buddy` 与基础 `ai` 插件互斥，不能同时启用。插件配置项和部署细节见 [AI Buddy 插件说明](https://github.com/fastapi-practices/fastapi-best-architecture/tree/master/backend/plugin/ai_buddy)。

### 3. 按需安装可选插件

- `ai_buddy_billing`：提供模型价格、用量、余额、预算和充值能力。未安装或停用不会影响 AI Buddy 的核心功能，客户端会隐藏 Billing 入口并停止请求计费接口；安装并启用后自动恢复
- `ai_buddy_group`：提供 AI Buddy 资源分组与可见性控制，权限范围由后端执行，客户端无需额外配置

上述插件均属于热插拔能力，安装或停用后应按 FBA 的运行要求刷新插件状态。客户端不依赖插件管理接口，也不会因为可选插件缺失而阻止应用启动。

## 本机 MCP

在桌面端的 MCP 页面新建 STDIO 服务，或粘贴含 `command`、`args` 和 `env` 的 `mcpServers` JSON。可执行程序及其依赖需要安装在当前设备，找不到命令时请填写绝对路径。配置按后端地址和账号在本机加密保存，导入或保存不会启动程序。

在 MCP 详情或对话工具菜单中启动服务。启动前请核对命令和参数，程序将使用当前操作系统账号的权限。连接期间，桌面会向对话提供工具名称、说明和参数结构。调用时可核对参数，在本机运行，再预览结果并决定是否发送。工具返回的内容可能包含本机文件或隐私数据。

取消勾选、停止服务、修改配置、退出账号或关闭窗口都会断开对应连接。网页、定时任务及离线运行不执行本机命令。远程 SSE 和 Streamable HTTP 服务仍由后端连接。

## 本地沙箱

在「设置 → 通用 → 本地沙箱」开启本机执行请求，进入工作模式并明确要求在本机运行。默认离线，命令在本次会话的临时目录中运行。只在需要时勾选联网、扩展工具路径或长任务。

- 勾选「选择其他目录」可通过系统对话框授权一个项目目录。命令可以读取、修改和删除其中的文件。请先备份重要文件，避免选择含有密钥的目录。更换目录会清除此前的会话临时目录。
- 选择「仅本次，预览结果」后，检查输出再决定是否发送给模型。选择「本会话执行并发送」后，同一会话按已批准的权限自动运行，成功输出自动发送。命令和已发送的输出可能进入会话历史。
- 重新选择目录或变更权限需再次确认。执行失败会暂停自动执行。关闭本地沙箱、退出登录或闲置 30 分钟会清除授权与临时目录，用户选定的项目目录会保留。

| 系统 | 依赖 |
| --- | --- |
| macOS | 系统自带的 `/usr/bin/sandbox-exec` 和 Seatbelt。该接口已标记弃用，缺失时无法本地执行 |
| Linux | `/usr/bin/bwrap`，需要支持 `--disable-userns` 的 bubblewrap 和可用的非特权用户命名空间 |
| Windows 10/11 | 先用 [Microsoft MXC](https://github.com/microsoft/mxc) 探测原生 ProcessContainer 支持，不支持时使用系统 [AppContainer](https://learn.microsoft.com/windows/win32/secauthz/appcontainer-isolation)。无需 WSL2 或虚拟机 |

macOS 和 Linux 使用 `/bin/sh`，Windows 使用 Windows PowerShell，均可运行多行脚本。扩展路径会尝试使用已安装的 Python、Node.js 和 Git，Windows 检查 Program Files 下的常见安装目录。此选项不会安装工具。

常规任务限时 60 秒，长任务 180 秒。Windows 的 Job Object 限制进程树最多 32 个进程，内存上限分别为 1 GiB 和 2 GiB。各平台标准输出和错误输出合计最多回传 16,000 字节。Windows 的 AppContainer 模式会为临时容器身份添加工作目录权限，结束后撤销，需要目录支持 Windows 访问控制列表。

如果隔离环境无法启动，客户端会显示错误。仅在云端可用且工具策略允许时，可主动选择请求模型改用 OpenSandbox + Kata。云端有独立的工作目录和审批策略，本地文件不会自动上传。

## 开发

```bash
pnpm install
pnpm dev
```

需要 Node.js 22+、pnpm 11+，以及配套的 `ai_buddy` 后端。Windows 上从源码开发或打包还需 Go 1.26+、Rustup 和 MSVC 构建工具。构建脚本校验 MXC 1.3.0 源码的 SHA-256，按上游锁文件编译执行器并[关闭诊断路由](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md)。`pnpm dev` 只启动桌面窗口，不自动打开浏览器。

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
