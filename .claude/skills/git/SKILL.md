---
name: git
description: Git操作，支持提交、分支、状态查询
model: sonnet
effort: xhigh
---

Git版本控制操作。

【参数】
- "状态"：查看当前工作区状态
- "提交"：提交当前更改
- "分支"：查看/切换分支
- "日志"：查看提交历史
- "差异"：查看文件变更

【提交规则】
1. 提交前运行 `npm run build` 确保构建通过
2. 使用中文提交信息，格式：`@类型: 简要描述`
3. 类型：feat/fix/docs/refactor/test/chore
4. 不提交临时文件、构建产物、node_modules

【提交信息格式】
```
@feat: 新增xxx功能
@fix: 修复xxx问题
@docs: 更新xxx文档
@refactor: 重构xxx模块
@test: 添加xxx测试
@chore: 工程配置变更
```

【输出】
- 操作结果
- 变更文件列表
- 提交ID（如有）

示例调用：
- `/git 状态`
- `/git 提交 @feat: 建筑系统高级功能`
- `/git 日志 最近10条`
