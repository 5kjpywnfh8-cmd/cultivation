# Current Task

当前没有进行中的任务。由 Coordinator 在每轮 `/auto-dev` 开始时写入本文件。

## Task

- id:
- title:
- status:
- priority:
- depends_on:

## Retry

- retry_count:
- max_retries:

## Task Limits

- max_files_changed: 5
- max_files_added: 3
- max_diff_lines: 300
- hard_max_diff_lines: 500
- max_added_lines_per_existing_large_file: 80
- file_size_limits:
  - vue_component_recommended_lines: 300
  - vue_component_hard_lines: 450
  - ts_system_recommended_lines: 400
  - ts_system_hard_lines: 600
  - md_recommended_lines: 400

## Risk

- risk_level: normal
- risk_flags:
  - save_migration:
  - public_state_model:
  - config_schema:
  - event_contract:
  - resource_id:
  - ui_data_binding:

## Goal

-

## Scope

### Allowed Paths

-

### Test Paths

- `.agent/test-report.md`
- `.agent/reports/`

### Forbidden Paths

- `.claude/agents/`
- `.claude/commands/`
- `.claude/skills/`
- `游戏制作/`
- `package-lock.json`

### Commit Paths

- `.agent/`
- 由 Coordinator 根据 `allowed_paths + test_paths + .agent/` 填写

### Out of Scope

-

## Dirty Worktree Before Start

Coordinator 在任务开始前记录 `git status --short`。已有无关改动不得纳入本轮提交。

```text
未记录
```

## Acceptance

-

## References

### Design Refs

-

### Instruction Refs

-

## Verify Commands

```bash
npm run build
```

## Boundary Check

- Developer 只能修改 `allowed_paths` 和 `.agent/handoff.md`。
- Tester 默认只能写 `.agent/test-report.md`、`.agent/reports/`；只有本任务列出 `test_paths` 时才可写测试文件。
- Coordinator 提交前必须检查 `git status --short` 和 `git diff --name-only`，只提交 `commit_paths`。
- 单轮修改文件、diff 行数和目标文件长度必须符合 `Task Limits`。
- 触发 `risk_flags` 时，验收必须包含对应的额外验证。

## Notes

-
