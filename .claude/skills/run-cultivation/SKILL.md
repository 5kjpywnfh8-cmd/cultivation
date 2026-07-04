---
name: run-cultivation
description: 构建、启动、截图和交互星渊仙途（Vue+Vite 放置修仙游戏）。支持命令行驱动和 Playwright 浏览器交互。可通过 node driver.mjs 自动化操作。
model: sonnet
effort: xhigh
---

# 运行星渊仙途

Vue 3 + Vite + TypeScript 放置修仙游戏。通过 Playwright 驱动浏览器交互。

> 文件路径相对于 `d:/VScode/cultivation`。驱动脚本位于 `.claude/skills/run-cultivation/driver.mjs`。

## 构建

```bash
cd d:/VScode/cultivation
npm install
npm run build
```

## 启动 dev server

```bash
cd d:/VScode/cultivation
npm run dev
```

启动后访问 http://localhost:3000

## 驱动脚本（Agent 路径）

使用 Playwright 驱动：

```bash
cd d:/VScode/cultivation

# 截图
npx playwright install chromium 2>/dev/null
node .claude/skills/run-cultivation/driver.mjs --action screenshot

# 获取页面状态（标题、URL、文字内容）
node .claude/skills/run-cultivation/driver.mjs --action status

# 点击元素
node .claude/skills/run-cultivation/driver.mjs --action click --selector "text=修炼"

# 全页截图
node .claude/skills/run-cultivation/driver.mjs --action fullpage

# 等待元素出现
node .claude/skills/run-cultivation/driver.mjs --action wait --selector "text=战斗"

# 执行 JS
node .claude/skills/run-cultivation/driver.mjs --action eval --code "document.title"
```

截图默认输出到 `d:/VScode/cultivation/screenshot.png`。

## 验证步骤

```bash
cd d:/VScode/cultivation

# 类型检查
npm run type-check

# 构建
npm run build

# 启动 + 截图
npm run dev &
sleep 3
npx playwright install chromium 2>/dev/null
node .claude/skills/run-cultivation/driver.mjs --action screenshot
kill %1
```

## 已知问题

- Windows 路径需用反斜杠或正斜杠（driver.mjs 已自动处理）
- 首次运行需安装 Playwright 浏览器：`npx playwright install chromium`
