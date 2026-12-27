import { describe, expect, it } from "vitest"

import {
  filterSettingsNavItems,
  getSettingsNavItem,
  normalizeSettingsSection,
} from "@/features/settings/settings-nav"

describe("settings-nav", () => {
  it("falls back to general for unknown sections", () => {
    expect(normalizeSettingsSection("nope")).toBe("general")
    expect(normalizeSettingsSection(null)).toBe("general")
    expect(normalizeSettingsSection("chat")).toBe("general")
    expect(normalizeSettingsSection("phrases")).toBe("general")
    expect(normalizeSettingsSection("providers")).toBe("general")
    expect(normalizeSettingsSection("archived")).toBe("archived")
    expect(normalizeSettingsSection("storage")).toBe("general")
  })

  it("returns the nav item the settings sidebar and page both read", () => {
    expect(getSettingsNavItem("shortcuts").label).toBe("common.shortcuts")
    expect(getSettingsNavItem("display").label).toBe("common.appearance")
    expect(getSettingsNavItem("assistant").label).toBe("common.aiSettings")
    expect(getSettingsNavItem("models").label).toBe("models.providerManagement")
    expect(getSettingsNavItem("general").id).toBe("general")
  })

  it("filters sidebar entries by label or description", () => {
    for (const query of [
      "AI 配置",
      "AI Settings",
      "顾问模型",
      "访问策略",
      "advisor model",
      "access policy",
    ]) {
      expect(filterSettingsNavItems(query).map((item) => item.id)).toEqual([
        "assistant",
      ])
    }
    expect(filterSettingsNavItems("主题").map((item) => item.id)).toEqual([
      "display",
    ])
    expect(filterSettingsNavItems("字号").map((item) => item.id)).toEqual([
      "display",
    ])
    expect(filterSettingsNavItems("桌面通知").map((item) => item.id)).toEqual([
      "general",
    ])
    for (const query of ["编码执行", "工具运行时", "tool runtimes"]) {
      expect(filterSettingsNavItems(query)).toEqual([])
    }
    for (const query of ["Worktree", "独立 Git 工作区"]) {
      expect(filterSettingsNavItems(query)).toEqual([])
    }
    expect(filterSettingsNavItems("快捷键").map((item) => item.id)).toEqual([
      "shortcuts",
    ])
    expect(filterSettingsNavItems("theme").map((item) => item.id)).toEqual([
      "display",
    ])
    expect(filterSettingsNavItems("飞书").map((item) => item.id)).toEqual([])
    expect(filterSettingsNavItems("密钥").map((item) => item.id)).toEqual([
      "models",
    ])
    expect(filterSettingsNavItems("调度").map((item) => item.id)).toEqual([])
    expect(filterSettingsNavItems("存储").map((item) => item.id)).toEqual([])
    expect(
      filterSettingsNavItems("", { billing: true }).map((item) => item.id)
    ).toEqual([
      "general",
      "display",
      "shortcuts",
      "models",
      "assistant",
      "billing",
      "memories",
      "archived",
    ])
    expect(filterSettingsNavItems("归档").map((item) => item.id)).toEqual([
      "archived",
    ])
    expect(
      filterSettingsNavItems("已归档的聊天").map((item) => item.id)
    ).toEqual(["archived"])
  })

  it("exposes runtime management only on desktops with the runtime bridge", () => {
    expect(filterSettingsNavItems("Python")).toEqual([])
    expect(
      filterSettingsNavItems("Python", { runtimeTools: true }).map(
        (item) => item.id
      )
    ).toEqual(["environment"])
    expect(getSettingsNavItem("environment").group).toBe("system")
    expect(normalizeSettingsSection("environment")).toBe("environment")
  })

  it("finds billing under one usage entry regardless of the search term", () => {
    for (const query of ["我的用量", "预算", "余额"]) {
      expect(
        filterSettingsNavItems(query, { billing: true }).map((item) => item.id)
      ).toEqual(["billing"])
    }
  })

  it("hides billing until the server confirms availability", () => {
    expect(filterSettingsNavItems("").map((item) => item.id)).not.toContain(
      "billing"
    )
    expect(
      filterSettingsNavItems("", { billing: false }).map((item) => item.id)
    ).not.toContain("billing")
    expect(filterSettingsNavItems("用量", { billing: false })).toEqual([])
  })
})
