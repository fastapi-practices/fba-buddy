import { runtimeManager } from "./runtime-ipc"
import { randomBytes } from "node:crypto"
import { homedir } from "node:os"
import path from "node:path"
import type { McpCatalog, McpEntry } from "../src/shared/local-mcp"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { z } from "zod"

import type { LocalMcpCall, LocalMcpTool } from "../src/shared/local-mcp"

const field = z
  .string()
  .max(16384)
  .refine((value) => !value.includes("\0"))
export const localMcpConfig = z.object({
  name: z.string().trim().min(1).max(128),
  command: z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .regex(/^[^\0\r\n]+$/),
  args: z.array(field).max(256),
  env: z.record(z.string().regex(/^[a-zA-Z_][a-zA-Z_0-9]*$/), field),
})

export class LocalMcpSession {
  private readonly client = new Client({ name: "fba-buddy", version: "1.0.0" })
  private readonly used = new Set<string>()
  readonly tools: LocalMcpTool[] = []
  connected = false
  private entries: McpEntry[] = []

  async connect(config: z.infer<typeof localMcpConfig>, onClose: () => void) {
    const { command, args, env, name } = localMcpConfig.parse(config)
    const service = runtimeManager()
    const customPath = Object.keys(env).some(
      (key) => key.toLowerCase() === "path"
    )
    const useManaged =
      service &&
      !customPath &&
      !path.isAbsolute(command) &&
      !command.includes("/") &&
      !command.includes("\\")
    const paths = useManaged ? service.paths() : undefined
    const pathValue = [
      ...(paths?.bins ?? []),
      process.env.PATH,
      ...(process.platform === "darwin"
        ? [
            "/opt/homebrew/bin",
            "/usr/local/bin",
            path.join(homedir(), ".local/bin"),
          ]
        : []),
    ]
      .filter(Boolean)
      .join(path.delimiter)
    const transport = new StdioClientTransport({
      ...(service && paths
        ? service.resolve(command, args, paths)
        : { command, args }),
      env: {
        ...(!customPath ? { PATH: pathValue } : {}),
        ...(useManaged
          ? {
              ...(paths?.pythonPath && /^python3?(\.exe)?$/i.test(command)
                ? { PYTHONPATH: paths.pythonPath }
                : {}),
              ...(paths?.nodePath && /^node(\.exe)?$/i.test(command)
                ? { NODE_PATH: paths.nodePath }
                : {}),
              UV_CACHE_DIR: path.join(service.cache, "mcp-uv"),
              UV_PYTHON_INSTALL_DIR: path.join(service.cache, "mcp-python"),
              npm_config_cache: path.join(service.cache, "mcp-npm"),
              npm_config_prefix: path.join(service.cache, "mcp-prefix"),
            }
          : {}),
        ...env,
      },
      stderr: "ignore",
      maxBufferSize: 4 * 1024 * 1024,
    })
    this.client.onclose = onClose
    const timeout = 60000
    try {
      await this.client.connect(transport, { timeout })
      const tools: LocalMcpTool[] = []
      let cursor: string | undefined
      let pages = 0
      const capabilities = this.client.getServerCapabilities()
      if (capabilities?.tools)
        do {
          const page = await this.client.listTools({ cursor }, { timeout })
          for (const tool of page.tools) {
            if (
              tools.length >= 128 ||
              JSON.stringify(tool.inputSchema).length > 64000
            ) {
              throw new Error("MCP tool limit exceeded")
            }
            const tag = randomBytes(12).toString("hex")
            const suffix =
              tool.name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 29) || "tool"
            tools.push({
              name: "local_mcp_" + tag + "_" + suffix,
              original: tool.name,
              description: (
                name +
                " / " +
                tool.name +
                "\n" +
                (tool.description ?? "")
              ).slice(0, 4096),
              parameters: tool.inputSchema,
            })
          }
          cursor = page.nextCursor
        } while (cursor && ++pages < 16)
      if (
        cursor ||
        (!tools.length && !capabilities?.prompts && !capabilities?.resources)
      )
        throw new Error("MCP tool list unavailable")
      this.tools.push(...tools)
      this.connected = true
    } catch (cause) {
      await this.close()
      if (cause instanceof Error && "code" in cause && cause.code === "ENOENT")
        throw new Error(
          "未找到本机 MCP 启动程序，请先安装所需工具或在 MCP 配置中填写可执行文件的完整路径",
          { cause }
        )
      throw new Error("MCP 启动失败，请检查本机命令、参数和工具列表", { cause })
    }
  }

  async inspect(): Promise<McpCatalog> {
    const start = performance.now()
    const capabilities = this.client.getServerCapabilities()
    const [prompts, resources] = await Promise.all([
      capabilities?.prompts ? this.client.listPrompts() : undefined,
      capabilities?.resources ? this.client.listResources() : undefined,
    ])
    const catalog: McpCatalog = {
      elapsed_ms: Math.round(performance.now() - start),
      tools: this.tools.map((tool) => ({
        name: tool.original,
        description: tool.description,
        read_only: false,
        policy: "ask",
      })),
      prompts: (prompts?.prompts ?? []).map((item) => ({
        name: item.name,
        description: item.description,
        arguments: Object.fromEntries(
          (item.arguments ?? []).map((arg) => [arg.name, !!arg.required])
        ),
      })),
      resources: (resources?.resources ?? [])
        .filter((item) => !item.uri.startsWith("ui://"))
        .map((item) => ({
          name: item.name,
          description: item.description,
          uri: item.uri,
          arguments: {},
        })),
    }
    this.entries = [...catalog.prompts, ...catalog.resources]
    return catalog
  }

  async read(selected: McpEntry, args: Record<string, string>) {
    const entry = this.entries.find(
      (item) => item.name === selected.name && item.uri === selected.uri
    )
    if (
      !entry ||
      Object.keys(args).some((key) => !Object.hasOwn(entry.arguments, key)) ||
      Object.entries(entry.arguments).some(
        ([key, required]) => required && !args[key]
      )
    )
      throw new Error("MCP 条目或参数无效")
    const chunks = entry.uri
      ? (await this.client.readResource({ uri: entry.uri })).contents
      : (
          await this.client.getPrompt({ name: entry.name, arguments: args })
        ).messages.map((message) => message.content)
    const text = chunks
      .map((item) => {
        if (!("text" in item) || typeof item.text !== "string")
          throw new Error("仅支持预览文本内容")
        return item.text
      })
      .join("\n\n")
    if (Buffer.byteLength(text) > 256 * 1024) throw new Error("内容超过 256 KB")
    return text
  }

  async call(request: LocalMcpCall) {
    const tool = this.tools.find((item) => item.name === request.tool)
    const seconds = request.expiresAt - Date.now() / 1000
    if (
      !tool ||
      !/^[a-f0-9]{32}$/.test(request.requestId) ||
      this.used.has(request.requestId) ||
      !Number.isFinite(seconds) ||
      seconds <= 0 ||
      typeof request.arguments !== "string" ||
      request.arguments.length > 64000
    )
      throw new Error("本机 MCP 请求无效或已处理")
    const args: unknown = JSON.parse(request.arguments)
    if (!args || typeof args !== "object" || Array.isArray(args))
      throw new Error("MCP 参数无效")
    this.used.add(request.requestId)
    try {
      const result = await this.client.callTool(
        { name: tool.original, arguments: args as Record<string, unknown> },
        undefined,
        { timeout: Math.min(120000, Math.ceil(seconds * 1000)) }
      )
      const output = JSON.stringify({
        content: result.content,
        structuredContent: result.structuredContent,
        isError: result.isError,
      })
      return output.length <= 64000
        ? output
        : "本机 MCP 返回内容过长，请缩小查询范围"
    } catch {
      return "本机 MCP 调用失败或超时，请检查本机服务状态"
    }
  }

  async close() {
    this.connected = false
    this.entries = []
    this.tools.length = 0
    await this.client.close().catch(() => undefined)
  }
}
