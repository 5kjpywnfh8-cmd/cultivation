# Current Task

## Task

- id: phase4-task-001
- title: 成就配置扩展至115个
- status: testing
- priority: P1
- depends_on: []

## Retry

- retry_count: 0
- max_retries: 3

## Task Limits

- max_files_changed: 1
- max_files_added: 0
- max_diff_lines: 500
- hard_max_diff_lines: 800
- max_added_lines_per_existing_large_file: 80
- file_size_limits:
  - vue_component_recommended_lines: 300
  - vue_component_hard_lines: 450
  - ts_system_recommended_lines: 400
  - ts_system_hard_lines: 600
  - md_recommended_lines: 400

## Risk

- risk_level: high
- risk_flags:
  - config_schema
  - public_state_model

## Goal

将 achievement-config.json 从仅含15个修炼类成就扩展到115个成就，覆盖7大类。现有成就ID（cult_1~cult_15）保持不变。

## Scope

### Allowed Paths

- `src/config/achievement-config.json`

### Test Paths

- `.agent/test-report.md`
- `.agent/reports/`

### Forbidden Paths

- `.claude/agents/`
- `.claude/commands/`
- `.claude/skills/`
- `游戏制作/`
- `package-lock.json`
- `src/systems/`
- `src/ui/`
- `src/core/`

### Commit Paths

- `.agent/`
- `src/config/achievement-config.json`

### Out of Scope

- 不修改任何系统或 UI 代码
- 不改变现有成就的 ID 和结构
- 不涉及 PlayerState 或存档格式

## Dirty Worktree Before Start

```text

```

工作区干净。

## Acceptance

1. achievement-config.json 包含约115个成就条目，分布在7个category数组中
2. 每个成就有 id、name、description、icon、statField、thresholds（3个数）、rewardPerStage
3. npm run build 通过，无类型错误
4. 现有成就ID（cult_1~cult_15）保持不变，不破坏已有存档兼容性

## References

### Design Refs

- `游戏制作/设计方案/核心系统/07-任务与成就系统.md`

### Instruction Refs

- `游戏制作/制作计划/04-Phase4-终局内容.md#4.5.10`

## Verify Commands

```bash
npm run build
```

## Boundary Check

- Developer 只能修改 `allowed_paths` 和 `.agent/handoff.md`。
- Tester 默认只能写 `.agent/test-report.md`、`.agent/reports/`。
- 不触碰 `forbidden_paths`。

## Notes

- 只修改 achievement-config.json 一个文件
- 现有成就ID须保持不变以保证存档兼容
- 成就结构与现有格式一致：{ id, name, description, icon, thresholds: [bronze, silver, gold], rewardPerStage, category }
