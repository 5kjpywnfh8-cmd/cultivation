# Model Routing

本项目使用供应商无关的模型档位，避免在仓库内硬编码具体模型名。你使用 `ccswitch` 或其他外部路由时，只需要把这些档位映射到实际 API 模型。

## Profiles

- `standard`: 日常主力模型。用于普通规划、开发、测试、文档维护。thinking 使用该模型可用的最高档，记为 `max`。
- `high`: 高风险开发或验证模型。用于命中 `risk_level: high` 或 `risk_flags` 的任务。thinking 使用 `xhigh`。
- `rescue`: 最高阶救场模型。用于 `BLOCKED`、连续失败、越界判断、提交范围冲突和跨系统决策。thinking 使用 `xhigh`。

## Thinking

- `standard` -> `thinking_profile: max`
- `high` -> `thinking_profile: xhigh`
- `rescue` -> `thinking_profile: xhigh`

不使用 `cheap` 或无 thinking 的低阶模型。长任务省成本主要依靠任务拆分、上下文裁剪、路径边界和按风险升级，而不是降低 thinking。

## Role Defaults

- `planner`: 默认 `standard/max`；大阶段拆分、依赖复杂或需求冲突时升 `high/xhigh`。
- `developer`: 默认 `standard/max`；高风险代码、跨系统逻辑、存档、事件、配置 schema 时升 `high/xhigh`。
- `tester`: 默认 `standard/max`；高风险验证、浏览器验证、存档兼容验证时升 `high/xhigh`。
- `coordinator`: 默认 `standard/max`；`BLOCKED`、`retry_count >= 2`、越界判断、提交范围冲突、跨系统决策时升 `rescue/xhigh`。
- `documenter`: 默认 `standard/max`；只维护长期文档，不参与 `/auto-dev` 执行现场。

## Escalation Rules

任务字段必须支持：

- `model_profile`: `standard | high | rescue`
- `thinking_profile`: `max | xhigh`
- `escalation_reasons`: 字符串数组，记录升级原因

默认路由：

- 普通任务：`standard/max`
- `risk_level: high` 或 `risk_flags` 非空：`high/xhigh`
- `retry_count >= 2`、`BLOCKED`、无法判断越界、提交范围冲突、跨系统架构决策：`rescue/xhigh`

升级只影响当前任务或当前决策，不永久污染后续低风险任务。

## Provider Mapping

仓库内不写死真实模型名。实际映射由 `ccswitch` 或本机配置负责，例如：

- `standard`: 日常主力代码模型
- `high`: 高质量代码/验证模型
- `rescue`: 最强推理/救场模型
