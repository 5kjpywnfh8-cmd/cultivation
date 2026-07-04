---
name: expand
description: 扩充游戏配置表（装备、怪物、材料等）
model: sonnet
effort: xhigh
---

扩充游戏配置表。

【模型选择】
本任务为机械性数据填充，使用 sonnet 模型执行。

【参数】
- 配置类型：装备/怪物/材料/技能/套装/称号/商店/任务
- 数量：目标数量（如"100件"）
- 境界：指定境界范围（如"练气到金丹"）

【扩充规则】
1. 读取现有配置表，分析结构和命名规则
2. 保持与现有配置一致的格式和风格
3. 数值按境界递增，参考 realm-stats.json 公式
4. 中文命名（物品名、描述）
5. 扩充后检查是否有重复ID

【支持的配置表】
| 类型 | 文件 | 说明 |
|------|------|------|
| 装备 | equipment-templates.json | 按境界x部位生成 |
| 怪物 | monster-templates.json | 按星球生成 |
| 材料 | planet-config.json | 按星球生成 |
| 技能 | skill-templates.json | 按类型生成 |
| 套装 | set-bonus.json | 按境界生成 |
| 称号 | title-config.json | 按成就类型生成 |
| 商店 | shop-config.json | 按商品类型生成 |
| 任务 | quest-config.json | 按章节生成 |

【自动提交】
完成扩充后自动提交到git：
1. `git add src/config/` 添加配置变更
2. `git commit -m "@feat: 扩充配置表 - 类型 数量"` 提交

【输出】
- 新增条目数量
- 配置文件路径
- 扩充内容摘要（前10条示例）
- Git提交结果

示例调用：
- `/expand 装备 100件`
- `/expand 怪物 60个 练气到化神`
- `/expand 材料 50种`
