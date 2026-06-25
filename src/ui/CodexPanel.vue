<script setup lang="ts">
/**
 * 图鉴系统 UI
 *
 * 功能：
 * - 材料图鉴（收集过的材料详情/来源/用途）
 * - 装备图鉴（拥有过的装备属性/套装归属）
 * - 怪物图鉴（击杀过的怪物属性/掉落表）
 * - 功法图鉴（学习过的功法详情）
 */

import { ref, computed } from 'vue';

interface CodexEntry {
  id: string;
  name: string;
  icon: string;
  description: string;
  discovered: boolean;
  category: string;
  details?: Record<string, unknown>;
}

const props = defineProps<{
  discoveredMaterials: Set<string>;
  discoveredEquipment: Set<string>;
  discoveredMonsters: Set<string>;
  discoveredSkills: Set<string>;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const activeTab = ref<'materials' | 'equipment' | 'monsters' | 'skills'>('materials');

/** 材料图鉴数据 */
const MATERIALS_CODEX: CodexEntry[] = [
  { id: 'iron_ore', name: '玄铁矿', icon: '⛏', description: '基础矿物，用于打造装备', discovered: false, category: 'mineral' },
  { id: 'copper_ore', name: '赤铜矿', icon: '⛏', description: '稀有矿物，用于高级装备', discovered: false, category: 'mineral' },
  { id: 'gold_ore', name: '星辰金', icon: '✨', description: '珍贵矿物，用于传说装备', discovered: false, category: 'mineral' },
  { id: 'herb', name: '灵草', icon: '🌿', description: '基础药材，用于炼丹', discovered: false, category: 'herb' },
  { id: 'spirit_flower', name: '灵花', icon: '🌸', description: '稀有药材，用于高级丹药', discovered: false, category: 'herb' },
  { id: 'ghost_fire', name: '幽冥火', icon: '🔥', description: '冥界特产，用于暗属性装备', discovered: false, category: 'special' },
  { id: 'thunder_crystal', name: '雷晶', icon: '⚡', description: '天晶星特产，用于雷属性装备', discovered: false, category: 'special' },
  { id: 'enhancementStone', name: '强化石', icon: '💎', description: '用于装备强化', discovered: false, category: 'material' },
  { id: 'breakthrough_stone', name: '突破石', icon: '🌟', description: '用于境界突破', discovered: false, category: 'material' },
  { id: 'evolution_essence', name: '进化精华', icon: '🔮', description: '用于功法进化', discovered: false, category: 'material' },
  { id: 'star_core_fragment', name: '星核碎片', icon: '💫', description: '用于装备进化', discovered: false, category: 'material' },
  { id: 'chaos_origin', name: '混沌本源', icon: '🌀', description: '用于武器进化', discovered: false, category: 'material' },
  { id: 'nether_stone', name: '冥界之石', icon: '💀', description: '用于护甲进化', discovered: false, category: 'material' },
  { id: 'thunder_blood', name: '雷神之血', icon: '⚡', description: '用于饰品进化', discovered: false, category: 'material' },
  { id: 'life_essence', name: '生命精华', icon: '❤', description: '用于头盔进化', discovered: false, category: 'material' },
  { id: 'primordial_essence', name: '太古精华', icon: '✴', description: '用于升级太古品质', discovered: false, category: 'material' },
];

/** 怪物图鉴数据 */
const MONSTERS_CODEX: CodexEntry[] = [
  { id: 'slime', name: '星元史莱姆', icon: '🟢', description: '练气期常见怪物', discovered: false, category: 'normal', details: { hp: 50, attack: 8, defense: 3 } },
  { id: 'goblin', name: '矿脉妖精', icon: '👹', description: '玄铁星怪物', discovered: false, category: 'normal', details: { hp: 120, attack: 15, defense: 8 } },
  { id: 'wolf', name: '星狼', icon: '🐺', description: '碧木星怪物', discovered: false, category: 'normal', details: { hp: 200, attack: 25, defense: 12 } },
  { id: 'ghost', name: '冥火幽魂', icon: '👻', description: '幽冥星怪物', discovered: false, category: 'normal', details: { hp: 350, attack: 40, defense: 20 } },
  { id: 'thunder_beast', name: '雷霆兽', icon: '⚡', description: '天晶星怪物', discovered: false, category: 'normal', details: { hp: 500, attack: 60, defense: 30 } },
  { id: 'boss_1', name: '矿脉巨兽', icon: '🗿', description: '玄铁星Boss', discovered: false, category: 'boss', details: { hp: 5000, attack: 200, defense: 100 } },
  { id: 'boss_2', name: '万藤之母', icon: '🌳', description: '碧木星Boss', discovered: false, category: 'boss', details: { hp: 15000, attack: 500, defense: 250 } },
  { id: 'boss_3', name: '冥焰领主', icon: '🔥', description: '幽冥星Boss', discovered: false, category: 'boss', details: { hp: 50000, attack: 1500, defense: 700 } },
  { id: 'boss_4', name: '雷霆之主', icon: '⚡', description: '天晶星Boss', discovered: false, category: 'boss', details: { hp: 150000, attack: 5000, defense: 2500 } },
  { id: 'boss_5', name: '混沌古神', icon: '🌀', description: '混沌星Boss', discovered: false, category: 'boss', details: { hp: 500000, attack: 15000, defense: 8000 } },
];

/** 功法图鉴数据 */
const SKILLS_CODEX: CodexEntry[] = [
  { id: 'basic_sword_art', name: '基础剑诀', icon: '⚔', description: '基础攻击技能，造成120%伤害', discovered: false, category: 'active' },
  { id: 'gathering_art', name: '聚灵术', icon: '✨', description: '被动提升星元获取10%', discovered: false, category: 'passive' },
  { id: 'iron_wall_art', name: '铁壁功', icon: '🛡', description: '被动提升防御15%', discovered: false, category: 'passive' },
  { id: 'starfire', name: '星火术', icon: '🔥', description: '星火攻击，造成200%伤害，附加灼烧', discovered: false, category: 'active' },
  { id: 'swift_step', name: '疾风步', icon: '💨', description: '提升闪避30%，持续5秒', discovered: false, category: 'active' },
  { id: 'ice_arts', name: '玄冰诀', icon: '❄', description: '玄冰攻击，造成250%伤害，减速50%', discovered: false, category: 'active' },
  { id: 'sword_dance', name: '御剑术', icon: '⚔', description: '御剑攻击，造成350%伤害，附加流血', discovered: false, category: 'active' },
  { id: 'diamond_body', name: '金刚护体', icon: '💎', description: '无敌2秒', discovered: false, category: 'active' },
  { id: 'thunder_guide', name: '雷引术', icon: '⚡', description: '雷引攻击，造成300%伤害，麻痹1秒', discovered: false, category: 'active' },
  { id: 'thunder_strike', name: '雷霆万钧', icon: '⚡', description: '雷霆攻击，造成500%伤害，眩晕2秒', discovered: false, category: 'active' },
  { id: 'mixed_yuan', name: '混元功', icon: '🌀', description: '被动全属性+15%', discovered: false, category: 'passive' },
  { id: 'void_slash', name: '破空斩', icon: '💫', description: '破空攻击，造成700%伤害，无视30%防御', discovered: false, category: 'active' },
  { id: 'immortal_body', name: '不灭金身', icon: '🛡', description: '致死时免疫1次伤害（5分钟冷却）', discovered: false, category: 'passive' },
  { id: 'endless_slash', name: '无尽斩', icon: '⚔', description: '无尽之力斩击，造成2000%伤害', discovered: false, category: 'active' },
  { id: 'endless_shield', name: '无尽护盾', icon: '🛡', description: '生成护盾，吸收100%最大生命值伤害', discovered: false, category: 'active' },
  { id: 'endless_power', name: '无尽之力', icon: '💪', description: '被动全属性+50%', discovered: false, category: 'passive' },
];

/** 获取当前标签的图鉴列表 */
const currentCodex = computed(() => {
  let entries: CodexEntry[];
  let discovered: Set<string>;

  switch (activeTab.value) {
    case 'materials':
      entries = MATERIALS_CODEX;
      discovered = props.discoveredMaterials;
      break;
    case 'monsters':
      entries = MONSTERS_CODEX;
      discovered = props.discoveredMonsters;
      break;
    case 'skills':
      entries = SKILLS_CODEX;
      discovered = props.discoveredSkills;
      break;
    default:
      entries = [];
      discovered = new Set();
  }

  return entries.map(entry => ({
    ...entry,
    discovered: discovered.has(entry.id),
  }));
});

/** 发现进度 */
const discoveryProgress = computed(() => {
  const total = currentCodex.value.length;
  const discovered = currentCodex.value.filter(e => e.discovered).length;
  return { discovered, total, percentage: total > 0 ? Math.round((discovered / total) * 100) : 0 };
});
</script>

<template>
  <Teleport to="body">
    <div class="codex-overlay" @click.self="emit('close')">
      <div class="codex-panel">
        <div class="codex-header">
          <h2>📚 图鉴</h2>
          <button class="btn-close" @click="emit('close')">×</button>
        </div>

        <!-- 进度条 -->
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: discoveryProgress.percentage + '%' }"></div>
          <span class="progress-text">{{ discoveryProgress.discovered }}/{{ discoveryProgress.total }} ({{ discoveryProgress.percentage }}%)</span>
        </div>

        <!-- 标签页 -->
        <div class="codex-tabs">
          <button
            v-for="tab in (['materials', 'monsters', 'skills'] as const)"
            :key="tab"
            class="tab-btn"
            :class="{ active: activeTab === tab }"
            @click="activeTab = tab"
          >
            {{ tab === 'materials' ? '🧪 材料' : tab === 'monsters' ? '👹 怪物' : '📖 功法' }}
          </button>
        </div>

        <!-- 图鉴列表 -->
        <div class="codex-list">
          <div
            v-for="entry in currentCodex"
            :key="entry.id"
            class="codex-item"
            :class="{ undiscovered: !entry.discovered }"
          >
            <div class="item-icon">{{ entry.discovered ? entry.icon : '❓' }}</div>
            <div class="item-info">
              <div class="item-name">{{ entry.discovered ? entry.name : '???' }}</div>
              <div class="item-desc">{{ entry.discovered ? entry.description : '尚未发现' }}</div>
              <div v-if="entry.discovered && entry.details" class="item-details">
                <span v-for="(value, key) in entry.details" :key="key" class="detail-tag">
                  {{ key }}: {{ value }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.codex-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.codex-panel {
  background: var(--bg-body);
  border: 2px solid var(--border-subtle);
  border-radius: 12px;
  width: 90%;
  max-width: 600px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
}

.codex-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border-subtle);
}

.codex-header h2 {
  margin: 0;
  color: var(--color-gold);
}

.btn-close {
  background: none;
  border: none;
  color: var(--text-dimmer);
  font-size: 1.5rem;
  cursor: pointer;
}

.btn-close:hover {
  color: #fff;
}

.progress-bar {
  position: relative;
  height: 24px;
  margin: 0.75rem 1.5rem;
  background: var(--border-subtle);
  border-radius: 12px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--color-gold) 0%, var(--accent-orange) 100%);
  border-radius: 12px;
  transition: width 0.3s ease;
}

.progress-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 0.85rem;
  font-weight: 600;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}

.codex-tabs {
  display: flex;
  border-bottom: 1px solid var(--border-subtle);
}

.tab-btn {
  flex: 1;
  padding: 0.75rem;
  background: none;
  border: none;
  color: var(--text-dimmer);
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.2s;
}

.tab-btn:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.05);
}

.tab-btn.active {
  color: var(--color-gold);
  border-bottom: 2px solid var(--color-gold);
}

.codex-list {
  padding: 1rem;
  overflow-y: auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.codex-item {
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
  transition: all 0.2s;
}

.codex-item:hover {
  background: rgba(255, 255, 255, 0.08);
}

.codex-item.undiscovered {
  opacity: 0.5;
}

.item-icon {
  font-size: 1.5rem;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 8px;
}

.item-info {
  flex: 1;
}

.item-name {
  color: #fff;
  font-weight: 600;
  margin-bottom: 0.25rem;
}

.item-desc {
  color: var(--text-dimmer);
  font-size: 0.85rem;
}

.item-details {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.detail-tag {
  padding: 0.2rem 0.5rem;
  background: rgba(255, 215, 0, 0.1);
  border: 1px solid rgba(255, 215, 0, 0.3);
  border-radius: 4px;
  color: var(--color-gold);
  font-size: 0.75rem;
}
</style>
