# Model Routing

本项目使用供应商无关的模型档位，避免在仓库内硬编码具体模型名。你使用 `ccswitch` 或其他外部路由时，只需要把这些档位映射到实际 API 模型。

## Profiles

- `standard`: 日常主力模型。用于规划、开发、测试、文档维护和大多数高风险任务。thinking 统一使用 `xhigh`。
- `rescue`: 最高阶救场模型。用于 `BLOCKED`、连续失败、越界判断、提交范围冲突和跨系统决策。thinking 使用 `xhigh`。

## Thinking

- `standard` -> `thinking_profile: xhigh`
- `rescue` -> `thinking_profile: xhigh`

不使用 `cheap` 或无 thinking 的低阶模型。长任务省成本主要依靠任务拆分、上下文裁剪、路径边界和减少模型切换，而不是降低 thinking。

## Role Defaults

- `planner`: 默认 `standard/xhigh`；需求冲突或大阶段拆分失败时交给 `rescue/xhigh` 重新判断。
- `developer`: 默认 `standard/xhigh`；遇到跨系统决策、任务边界错误或连续失败时停止并交给 `rescue/xhigh`。
- `tester`: 默认 `standard/xhigh`；遇到提交范围冲突、越界判断或高风险缺证据时交给 `rescue/xhigh`。
- `coordinator`: 默认 `standard/xhigh`；`BLOCKED`、`retry_count >= 2`、越界判断、提交范围冲突、跨系统决策时升 `rescue/xhigh`。
- `documenter`: 默认 `standard/xhigh`；只维护长期文档，不参与 `/auto-dev` 执行现场。

## Escalation Rules

任务字段必须支持：

- `model_profile`: `standard | rescue`
- `thinking_profile`: `xhigh`
- `escalation_reasons`: 字符串数组，记录升级原因

默认路由：

- 普通任务和高风险任务：`standard/xhigh`
- `risk_level: high` 或 `risk_flags` 非空：记录到 `escalation_reasons`，但不自动切换模型
- `retry_count >= 2`、`BLOCKED`、无法判断越界、提交范围冲突、跨系统架构决策：`rescue/xhigh`

升级只影响当前任务或当前决策，不永久污染后续低风险任务。

## Provider Mapping

仓库内不写死真实模型名。实际映射由 `ccswitch` 或本机配置负责，例如：

- `standard`: 日常主力代码模型，要求开启该模型可用的最高 thinking
- `rescue`: 最强推理/救场模型
