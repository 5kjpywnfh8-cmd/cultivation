export const meta = {
  name: 'auto-dev-cycle',
  description: '全自动开发循环，fable协调 + opus执行，按子任务逐个实现→审查→修复→验证→提交',
  phases: [
    { title: '任务解析', detail: 'fable解析制作计划，生成任务队列' },
    { title: '开发执行', detail: 'opus逐个子任务实现→审查→修复→验证→提交' },
    { title: '模块验证', detail: 'fable模块整体审查和验证' },
    { title: '阶段报告', detail: 'fable输出最终统计报告' }
  ]
}

// ============================================================
// 模型配置（实际映射）
//   sonnet = Flash（轻量快）
//   opus   = Kimi 2.7 Code（最强代码模型）
//   fable  = GLM 5.2（最强通用）
// ============================================================
const MODELS = {
  coordinator: 'fable',    // 协调者：任务解析、整体审查、报告
  executor: 'opus',        // 执行者：代码实现、修复、验证、提交
  reviewer: 'fable',       // 审查者：深度审查
  helper: 'sonnet'         // 辅助者：简单数据处理
}

// ============================================================
// Effort 配置
//   opus / fable → xhigh（尽全力）
//   sonnet       → xhigh
// ============================================================
const EFFORT = {
  coordinator: 'xhigh',
  executor: 'xhigh',
  reviewer: 'xhigh',
  helper: 'xhigh'
}

// ============================================================
// 任务队列 Schema（强制 agent 返回结构化数据）
// ============================================================
const TASK_QUEUE_SCHEMA = {
  type: 'object',
  properties: {
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '子任务编号，如 4.5.5' },
          name: { type: 'string', description: '子任务名称' },
          files: { type: 'array', items: { type: 'string' }, description: '涉及文件' },
          dependencies: { type: 'array', items: { type: 'string' }, description: '依赖任务' },
          status: { type: 'string', enum: ['pending', 'completed'], description: '当前状态' }
        },
        required: ['id', 'name', 'status']
      }
    }
  },
  required: ['tasks']
}

// ============================================================
// 解析参数
// ============================================================
const target = args?.[0] || 'Phase4'
log(`开始执行全自动开发循环: ${target}`)
log(`模型配置: 协调者=${MODELS.coordinator}(effort=${EFFORT.coordinator}), 执行者=${MODELS.executor}(effort=${EFFORT.executor})`)

// ============================================================
// 阶段1：任务解析（fable 协调）
// ============================================================
phase('任务解析')

// 读取制作计划 - fable 负责理解复杂文档结构
const planContent = await agent(`读取制作计划文档，解析任务清单。

【严格规则】
1. 只读取 游戏制作/制作计划/ 目录下 "${target}" 对应的计划文件
2. 只提取该文件中的子任务，不要读取其他 Phase 的文件
3. 识别所有子任务及其状态（✅已完成 / ⏳待完成）
4. 只返回 ⏳待完成 的子任务

目标阶段: ${target}`, {
  label: '解析制作计划',
  phase: '任务解析',
  model: MODELS.coordinator,
  effort: EFFORT.coordinator
})

// 解析任务队列 - fable 负责生成高质量任务列表
const taskQueue = await agent(`从 "${target}" 的制作计划中提取待完成子任务，生成执行队列。

【严格规则】
1. 只提取 "${target}" 阶段的任务，绝对不要包含其他 Phase 的任务
2. 只返回状态为 ⏳ 的待完成任务
3. 按照开发优先级排序（立即执行 > 短期 > 中期）
4. 每个任务必须有 id、name、status 字段
5. files 字段列出涉及的源码文件
6. dependencies 字段列出前置任务ID

目标阶段: ${target}（只包含此阶段）`, {
  label: '生成任务队列',
  phase: '任务解析',
  model: MODELS.coordinator,
  effort: EFFORT.coordinator,
  schema: TASK_QUEUE_SCHEMA
})

const tasks = taskQueue?.tasks || []
log(`任务队列已生成: ${tasks.length} 个待完成任务`)

if (tasks.length === 0) {
  log('无待完成任务，跳过开发执行阶段')
} else {
  // ============================================================
  // 阶段2：开发执行（opus 执行）
  // ============================================================
  phase('开发执行')

  const results = await pipeline(
    tasks,
    // 阶段1：实现子任务 - opus 编写代码
    async (task, index) => {
      log(`[${index + 1}/${tasks.length}] 执行子任务 ${task.id}: ${task.name}`)

      const implementResult = await agent(`实现子任务 ${task.id}: ${task.name}

【执行规则】
1. 读取设计文档，理解需求
2. 编写代码实现
3. 运行 npm run build 验证编译
4. 遵循现有代码风格和架构
5. 使用中文命名（物品名、系统名）

【任务信息】
- 任务ID: ${task.id}
- 任务名称: ${task.name}
- 涉及文件: ${task.files?.join(', ') || '待确定'}
- 依赖任务: ${task.dependencies?.join(', ') || '无'}

开始实现。`, {
        label: `实现 ${task.id}`,
        phase: '开发执行',
        model: MODELS.executor,
        effort: EFFORT.executor
      })

      return { task, implementResult, status: 'implemented' }
    },
    // 阶段2：审查子任务 - fable 深度审查
    async (result) => {
      if (!result) return null

      const { task } = result
      log(`审查子任务 ${task.id}`)

      const reviewResult = await agent(`审查子任务 ${task.id} 的实现

【审查维度】
1. 功能正确性：逻辑是否符合设计文档，边界情况是否处理
2. 数据一致性：数值/公式/配置是否与设计文档一致
3. 类型安全：无 as any，null 处理
4. 边界处理：0值、负值、溢出
5. 代码质量：命名规范、错误处理

【输出格式】
- 问题清单（按严重度排序）
- 每个问题：描述、文件、修复建议
- 统计：致命/重要/轻微数量

如果无问题，输出"审查通过"。`, {
        label: `审查 ${task.id}`,
        phase: '开发执行',
        model: MODELS.reviewer,
        effort: EFFORT.reviewer
      })

      return { ...result, reviewResult, status: 'reviewed' }
    },
    // 阶段3：修复问题 - opus 修复代码
    async (result) => {
      if (!result) return null

      const { task, reviewResult } = result

      // 检查是否有问题需要修复
      if (reviewResult?.includes('审查通过')) {
        log(`子任务 ${task.id} 审查通过`)
        return { ...result, status: 'verified' }
      }

      log(`修复子任务 ${task.id} 的问题`)

      const fixResult = await agent(`修复子任务 ${task.id} 的问题

【修复规则】
1. 先定位问题涉及的文件和代码
2. 分析根本原因，不是只修表面
3. 修复后检查是否影响其他模块
4. 修复后重新审查该问题
5. 确认修复不会引入新问题

【审查结果】
${reviewResult}

开始修复。`, {
        label: `修复 ${task.id}`,
        phase: '开发执行',
        model: MODELS.executor,
        effort: EFFORT.executor
      })

      return { ...result, fixResult, status: 'fixed' }
    },
    // 阶段4：验证和提交 - opus 验证构建
    async (result) => {
      if (!result) return null

      const { task } = result
      log(`验证并提交子任务 ${task.id}`)

      // 验证构建
      await agent(`验证子任务 ${task.id} 的构建状态

1. 运行 npm run build 确保编译通过
2. 检查无 TypeScript 类型错误
3. 确认无运行时错误

如果构建失败，分析并修复问题。`, {
        label: `验证 ${task.id}`,
        phase: '开发执行',
        model: MODELS.executor,
        effort: EFFORT.executor
      })

      // 自动提交
      const commitResult = await agent(`提交子任务 ${task.id} 的代码

【提交规则】
1. git add . 添加所有变更
2. git commit -m "@feat: ${task.id} - ${task.name}" 提交
3. 确认提交成功

输出提交结果。`, {
        label: `提交 ${task.id}`,
        phase: '开发执行',
        model: MODELS.executor,
        effort: EFFORT.executor
      })

      log(`子任务 ${task.id} 完成`)

      return {
        ...result,
        commitResult,
        status: 'completed',
        output: `✅ 子任务 ${task.id} 完成\n\n【实现内容】\n${result.implementResult}\n\n【审查结果】\n${result.reviewResult}\n\n【Git提交】\n${commitResult}`
      }
    }
  )

  log(`开发执行完成: ${results.filter(Boolean).length} 个子任务`)
}

// ============================================================
// 阶段3：模块验证（fable 协调）
// ============================================================
phase('模块验证')

// fable 负责整体审查，需要全局理解能力
const moduleResults = await agent(`执行模块整体审查

【审查内容】
1. 运行 npm run build 确认构建通过
2. 检查模块间接口的正确性
3. 事件总线通信是否正确
4. 存档兼容性

【输出】
- 模块统计：代码行数、文件数量
- 发现的问题及修复
- 下一个待执行模块

如果发现问题，直接修复。`, {
  label: '模块整体审查',
  phase: '模块验证',
  model: MODELS.coordinator,
  effort: EFFORT.coordinator
})

// ============================================================
// 阶段4：阶段报告（fable 协调）
// ============================================================
phase('阶段报告')

// fable 负责生成高质量报告
const finalReport = await agent(`生成阶段完成报告

【报告内容】
1. 完成模块列表
2. 整体统计：总子任务、总代码行数、总审查轮次、总修复问题数
3. 验证结果：构建状态、类型检查、核心循环
4. 遗留问题（如有）

【输出格式】
使用清晰的markdown格式，包含emoji图标。`, {
  label: '生成报告',
  phase: '阶段报告',
  model: MODELS.coordinator,
  effort: EFFORT.coordinator
})

return {
  success: true,
  target,
  tasksFound: tasks.length,
  moduleResults,
  finalReport,
  message: `全自动开发循环完成: ${target}`,
  modelUsage: {
    coordinator: MODELS.coordinator,
    executor: MODELS.executor,
    helper: MODELS.helper,
    effort: EFFORT.coordinator
  }
}
