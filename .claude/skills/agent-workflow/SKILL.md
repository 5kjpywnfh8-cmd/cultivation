---
name: agent-workflow
description: Ralph 风格的本地长任务执行流程。用 coordinator 调 planner/developer/tester，按任务队列自动推进、测试、失败回修和提交。
model: sonnet
effort: xhigh
---

# Agent Workflow

这是项目内 AI 全流程开发入口说明。真实角色定义只维护在 `.claude/agents/`。

## 固定分工

- `coordinator`：主调度。选择任务、派发子 Agent、处理失败回环、通过后提交。
- `planner`：只读规划。读取制作计划和项目现状，生成任务队列。
- `developer`：单任务开发。只实现当前任务，不提交。
- `tester`：独立测试。不相信开发报告，不修业务代码。
- `run-cultivation`：项目运行和浏览器验证工具。

## 状态文件

推荐在项目根目录使用：

```text
.agent/
  tasks.json
  current-task.md
  handoff.md
  test-report.md
  decisions.md
  progress.md
  reports/
  archive/
```

`.agent/` 是执行现场，只保存当前任务、交接、测试、进度和决策；长期设计、计划、测试计划和正式审查报告仍以 `游戏制作/` 为准。

文件职责：

- `tasks.json`：任务队列，由 Coordinator 写入和更新。
- `current-task.md`：当前任务单，由 Coordinator 在每轮开始时写入。
- `handoff.md`：Developer 交接，记录改动、验证和风险。
- `test-report.md`：Tester 验证结论，记录 `PASS`、`FAIL` 或 `BLOCKED`。
- `decisions.md`：Coordinator 记录关键决策。
- `progress.md`：Coordinator 更新整体推进状态。
- `reports/`：保存历史执行报告，不放正式审查报告。

`tasks.json` 建议字段：

```json
{
  "tasks": [
    {
      "id": "phase1-001",
      "title": "实现修炼属性面板",
      "status": "pending",
      "priority": "P1",
      "depends_on": [],
      "allowed_paths": ["src/ui", "src/systems/cultivation"],
      "test_paths": [".agent/test-report.md", ".agent/reports/"],
      "forbidden_paths": [".claude/agents/", ".claude/commands/", ".claude/skills/", "游戏制作/", "package-lock.json"],
      "commit_paths": ["src/ui", "src/systems/cultivation", ".agent/"],
      "task_limits": {
        "max_files_changed": 5,
        "max_files_added": 3,
        "max_diff_lines": 300,
        "hard_max_diff_lines": 500,
        "max_added_lines_per_existing_large_file": 80,
        "file_size_limits": {
          "vue_component_recommended_lines": 300,
          "vue_component_hard_lines": 450,
          "ts_system_recommended_lines": 400,
          "ts_system_hard_lines": 600,
          "md_recommended_lines": 400
        }
      },
      "risk_level": "normal",
      "risk_flags": [],
      "acceptance": ["属性正确显示", "无数据时有空态", "移动端不重叠"],
      "verify_commands": ["npm run build"],
      "design_refs": [],
      "instruction_refs": [],
      "retry_count": 0,
      "max_retries": 3,
      "notes": ""
    }
  ]
}
```

## 执行流程

1. 用户运行 `/auto-dev` 或直接要求 `coordinator` 执行。
2. `coordinator` 缺少任务队列时先派发 `planner`。
3. `coordinator` 每轮只选一个可执行任务。
4. `coordinator` 确认任务包含路径边界、`task_limits`、`risk_level` 和 `risk_flags`，并记录任务开始前 dirty worktree。
5. `coordinator` 写入 `.agent/current-task.md`。
6. `developer` 只修改 `allowed_paths` 和 `.agent/handoff.md`，实现当前任务并更新交接。
7. `tester` 独立验证，默认只写 `.agent/test-report.md` 和 `.agent/reports/`，并记录 diff 范围、规模限制和风险验证。
8. `FAIL` 时回到同一任务修复，最多 `max_retries` 次。
9. `PASS` 后由 `coordinator` 更新 `.agent/tasks.json` 和 `.agent/progress.md`。
10. `coordinator` 提交前检查 `git status --short` 和 `git diff --name-only`，只 stage `commit_paths`，再优先使用 `/commit` 提交。

## 硬性规则

- 每轮只处理一个任务。
- 计划、开发、测试职责分离。
- 测试 Agent 必须独立验证，不能只复述开发报告。
- Developer 和 Tester 禁止 `git commit`。
- 只有 Coordinator 能在 Tester 判定 `PASS` 后提交。
- 失败报告必须包含命令、日志摘要、复现步骤和疑似责任文件。
- 通过后再提交，失败不提交。
- 遇到需求矛盾、数据模型不清、验证无法运行时，标记 `blocked` 并说明原因。
- `游戏制作/` 是长期文档源，`.agent/` 是当前执行现场；不要互相替代。
- `allowed_paths` 必须非空；不得生成或执行“全项目可改”的任务。
- Developer 不得修改 `test_paths` 或 `forbidden_paths`，除非任务明确允许。
- Tester 不得修改业务实现代码；测试文件必须位于 `test_paths`。
- 提交时禁止 `git add .` 和 `git add -A`，只能 stage `commit_paths`。
- 任务开始前已有 dirty 文件必须记录，并避免纳入本轮提交。
- 单任务默认修改文件 ≤ 5、新增文件 ≤ 3、diff ≤ 300 行，硬上限 500 行。
- Vue 组件硬上限 450 行，TS 系统文件硬上限 600 行；既有超大文件单次新增不得超过 80 行。
- 改 `GameState`、存档结构、配置 schema、事件名、资源 id、UI 数据绑定时必须设置 `risk_flags` 并额外验证。
- 前端功能不能只用 build 验证，必要时使用 `run-cultivation`、浏览器或截图。
- `/auto-dev` 不更新长期文档；阶段文档同步使用 `/update-docs`。

## 插件配合

- `typescript-lsp`：辅助所有 Agent 做类型和引用理解。
- `security-guidance`：作为安全护栏，不替代 Tester。
- `commit-commands`：Coordinator 在 `PASS` 后优先使用 `/commit`。
