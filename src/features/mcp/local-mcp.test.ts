/// <reference types="node" />
import { expect, it } from "vitest"
import { LocalMcpSession } from "../../../electron/local-mcp"

it("discovers and invokes only tools from the active STDIO process once per request", async () => {
  const program = `
    const reader = require("node:readline").createInterface({input: process.stdin})
    reader.on("line",line=>{
      const message=JSON.parse(line)
      if (message.id==null) return
      const result = message.method==="initialize"
        ? {protocolVersion:message.params.protocolVersion,capabilities:{tools:{},resources:{},prompts:{}},serverInfo:{name:"unit",version:"1"}}
        : message.method==="resources/list" ? { resources:[{uri:"file:///report",name:"report"},{uri:"ui://app",name:"app"}] }
        : message.method==="prompts/list" ? { prompts:[{name:"summary",arguments:[{name:"title",required:true}]}] }
        : message.method==="resources/read" ? {contents:[{uri:"file:///report",text:"local document"}]}
        : message.method==="prompts/get" ? {messages:[{role:"user",content:{type:"text",text:message.params.arguments.title}}]}
        : message.method==="tools/list"
        ? {tools:[{name:"echo",inputSchema:{type:"object",properties:{text:{type:"string"}}}}]}
        : {content:[{type:"text",text:message.params.name+" "+message.params.arguments.text}]}
      console.log(JSON.stringify({jsonrpc:"2.0",id:message.id,result}))
    })
  `
  const session = new LocalMcpSession()
  try {
    await session.connect(
      {
        name: "Test",
        command: process.execPath,
        args: ["-e", program],
        env: { TOKEN: "private-value" },
      },
      () => {}
    )
    expect(JSON.stringify(session.tools)).not.toContain("private-value")
    const catalog = await session.inspect()
    expect(catalog.resources).toHaveLength(1)
    expect(await session.read(catalog.resources[0], {})).toBe("local document")
    await expect(
      session.read({ ...catalog.resources[0], uri: "file:///unknown" }, {})
    ).rejects.toThrow()
    expect(await session.read(catalog.prompts[0], { title: "sample" })).toBe(
      "sample"
    )
    const request = {
      requestId: "a".repeat(32),
      expiresAt: Date.now() / 1000 + 60,
      tool: session.tools[0].name,
      arguments: JSON.stringify({ text: "hello" }),
      source: { backendUrl: "https://example.com", accountId: "1" },
    }
    await expect(
      session.call({ ...request, tool: "unlisted" })
    ).rejects.toThrow()
    expect(JSON.parse(await session.call(request)).content).toEqual([
      { type: "text", text: "echo hello" },
    ])
    await expect(session.call(request)).rejects.toThrow()
  } finally {
    await session.close()
  }
  expect(session.tools).toEqual([])
})
