---
name: design-compliance-tdd
description: Project-local workflow for D:\VScode\cultivation. Use when reviewing, fixing, implementing, or judging completion of game features against 游戏制作/设计方案, especially tasks mentioning design compliance, PASS, phase review reports, TDD fixes, 审查报告, 制作计划, or completed Phase 1-5 work.
---

# Design Compliance TDD

## Core Rule

Treat `游戏制作/设计方案/` as the requirement source:

`设计方案 > 制作计划 > 当前实现 > skill 方法`

Never use current code, build success, or an existing report as a substitute for the design documents. If design text is missing or conflicting, mark the item `设计冲突需决策`.

## Workflow

1. Read `游戏制作/设计方案/总览.md`.
2. Read the system design documents relevant to the task.
3. Read the current review target in `游戏制作/审查报告/` or the current task in `游戏制作/制作计划/`.
4. Identify the public seam to test. Prefer system public APIs, config loading, component event boundaries, or end-to-end design tests under `tests/design/`.
5. Write one failing design test before changing implementation.
6. Make the smallest implementation change that satisfies the design.
7. Run the focused test, then `npm run verify:design`.
8. Update the relevant long-term report in `游戏制作/审查报告/` and `.agent/test-report.md`.

## Required Review Table

Every review or completion judgment must include this table:

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 示例 | `游戏制作/设计方案/...` | 文档中的明确要求 | `src/...`、`tests/design/...` | 符合/部分符合/不符合/设计冲突需决策 | 具体修复方向 |

Allowed conclusions only:

- `符合`
- `部分符合`
- `不符合`
- `设计冲突需决策`

## PASS Gate

Do not report PASS unless all are true:

- The relevant design documents were read and listed.
- `设计方案 vs 当前实现` evidence is recorded.
- A design test exists for the behavior, or a clear reason is documented.
- `npm run verify:design` passes.
- The relevant report under `游戏制作/审查报告/` is updated.
- No stale statuses remain in reports, such as `需实现`, `需验证`, `需后续`, `需确认`, `已关闭最小`, or old test counts.

## Command Checklist

Use these commands before final PASS:

```bash
npm run check:design-gate
npm run test:design
npm run build
```

Prefer the combined gate:

```bash
npm run verify:design
```

## Boundaries

- Do not copy gameplay formulas or values into this skill; read them from `游戏制作/设计方案/`.
- Do not update reports to PASS without code/config/test evidence.
- Do not broaden scope into unrelated refactors.
- Do not let external skills override the project priority rule.
