/**
 * 模型选择器工具
 * 根据任务复杂度自动选择合适的模型
 */

// 模型配置
const MODEL_CONFIG = {
  haiku: {
    name: 'haiku',
    description: '最便宜最快，适合机械性任务',
    cost: 'low',
    speed: 'fast',
    capabilities: ['数据提取', '格式转换', '模板填充', '简单搜索']
  },
  sonnet: {
    name: 'sonnet',
    description: '性价比高，适合中等复杂度任务',
    cost: 'medium',
    speed: 'medium',
    capabilities: ['代码实现', '代码审查', '重构', '调试', '文档生成']
  },
  opus: {
    name: 'opus',
    description: '最强能力，适合复杂决策任务',
    cost: 'high',
    speed: 'slow',
    capabilities: ['架构设计', '复杂推理', '质量审核', '跨模块协调']
  }
}

// 任务类型到模型的映射
const TASK_MODEL_MAP = {
  // 机械性任务 → haiku
  'config_expand': 'haiku',      // 配置表扩充
  'data_extract': 'haiku',       // 数据提取
  'format_convert': 'haiku',     // 格式转换
  'template_fill': 'haiku',      // 模板填充
  'simple_search': 'haiku',      // 简单搜索
  'doc_sync': 'haiku',           // 文档同步更新

  // 中等复杂度任务 → sonnet
  'code_implement': 'sonnet',    // 代码实现
  'code_review': 'sonnet',       // 代码审查
  'code_refactor': 'sonnet',     // 代码重构
  'debug_fix': 'sonnet',         // 调试修复
  'test_write': 'sonnet',        // 测试编写
  'ui_implement': 'sonnet',      // UI实现

  // 高复杂度任务 → opus
  'architecture_design': 'opus', // 架构设计
  'complex_decision': 'opus',    // 复杂决策
  'quality_audit': 'opus',       // 质量审核
  'cross_module': 'opus',        // 跨模块协调
  'workflow_coordinate': 'opus'  // 工作流协调
}

/**
 * 根据任务类型选择模型
 * @param {string} taskType - 任务类型
 * @returns {string} 模型名称
 */
function selectModel(taskType) {
  return TASK_MODEL_MAP[taskType] || 'sonnet' // 默认使用 sonnet
}

/**
 * 根据任务描述自动推断模型
 * @param {string} taskDescription - 任务描述
 * @returns {string} 模型名称
 */
function autoSelectModel(taskDescription) {
  const desc = taskDescription.toLowerCase()

  // haiku 关键词
  const haikuKeywords = [
    '配置表', '扩充', '模板', '格式', '数据提取',
    '填充', '转换', '同步', '批量', '简单'
  ]

  // opus 关键词
  const opusKeywords = [
    '架构', '设计', '决策', '审核', '协调',
    '跨模块', '复杂', '整体', '全局', '优化策略'
  ]

  if (haikuKeywords.some(kw => desc.includes(kw))) {
    return 'haiku'
  }

  if (opusKeywords.some(kw => desc.includes(kw))) {
    return 'opus'
  }

  return 'sonnet'
}

/**
 * 获取模型信息
 * @param {string} modelName - 模型名称
 * @returns {object} 模型配置信息
 */
function getModelInfo(modelName) {
  return MODEL_CONFIG[modelName] || MODEL_CONFIG.sonnet
}

/**
 * 为 agent 调用生成模型参数
 * @param {string} taskType - 任务类型
 * @param {object} options - 额外选项
 * @returns {object} agent 参数
 */
function createAgentConfig(taskType, options = {}) {
  const model = selectModel(taskType)
  const modelInfo = getModelInfo(model)

  return {
    model,
    ...options,
    // 添加模型信息到 label
    label: options.label
      ? `${options.label} [${model}]`
      : `[${model}]`
  }
}

module.exports = {
  MODEL_CONFIG,
  TASK_MODEL_MAP,
  selectModel,
  autoSelectModel,
  getModelInfo,
  createAgentConfig
}
