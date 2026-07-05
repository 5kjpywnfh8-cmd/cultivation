---
name: run-cultivation
description: 启动和验证修仙游戏前端。提供 Vite 启动、Playwright 截图、点击、等待、页面状态和 JS eval，供 Tester 做浏览器验证。
model: sonnet
effort: xhigh
---

# Run Cultivation

Vue 3 + Vite + TypeScript 修仙放置游戏的本地运行和浏览器验证工具。

驱动脚本：`.claude/skills/run-cultivation/driver.mjs`

## 验证命令

```bash
npm run type-check
npm run build
```

## 浏览器驱动

```bash
node .claude/skills/run-cultivation/driver.mjs --action screenshot
node .claude/skills/run-cultivation/driver.mjs --action status
node .claude/skills/run-cultivation/driver.mjs --action click --selector "text=修炼"
node .claude/skills/run-cultivation/driver.mjs --action fullpage
node .claude/skills/run-cultivation/driver.mjs --action wait --selector "text=战斗"
node .claude/skills/run-cultivation/driver.mjs --action eval --code "document.title"
```

默认输出：`screenshot.png`

## Tester 使用规则

- 前端任务至少运行 `npm run build`。
- 涉及 UI 的任务尽量截图或读取页面状态。
- 失败时报告命令、日志摘要、截图路径和复现步骤。
- 本 skill 只用于验证，不负责业务实现或提交。
