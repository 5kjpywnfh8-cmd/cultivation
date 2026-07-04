<script setup lang="ts">
/**
 * 建筑选择面板 - BuildPanel
 *
 * 功能：
 * - 展示全部12种建筑类型（图标/名称/消耗/描述）
 * - 显示建筑上限（当前/最大）
 * - 点击选择建筑 → 进入建造模式
 * - 显示解锁条件和材料是否充足
 * - 确认/取消建造
 *
 * 设计参考：13-建筑系统设计.md §2.2 摆放UI设计
 */

import { ref, computed } from 'vue';

export interface BuildItemConfig {
  type: string;
  icon: string;
  name: string;
  desc: string;
  cost: Record<string, number>;
  buildPosition: string; // 'mine' | 'farm' | 'empty'
  unlockCondition: string; // 'initial' | '筑基' | '金丹' | '元婴' etc.
  category: string; // 'production' | 'defense' | 'utility'
}

const props = defineProps<{
  /** 所有建筑配置 */
  buildingConfigs: BuildItemConfig[];
  /** 建筑上限 */
  buildingCap: { current: number; max: number };
  /** 玩家背包（用于检查材料） */
  inventoryItems?: Record<string, { quantity: number }>;
  /** 玩家当前境界 */
  playerRealm?: string;
  /** 当前选中的建筑类型 */
  selectedType?: string | null;
}>();

const emit = defineEmits<{
  (e: 'select', buildingType: string): void;
  (e: 'cancel'): void;
  (e: 'confirm', buildingType: string): void;
}>();

/** 展开详情 */
const expandedType = ref<string | null>(null);

/** 筛选分类 */
const activeCategory = ref<string>('all');

const categories = [
  { key: 'all', label: '全部' },
  { key: 'production', label: '生产' },
  { key: 'defense', label: '防御' },
  { key: 'utility', label: '辅助' },
];

/** 筛选后的建筑列表 */
const filteredBuildings = computed(() => {
  let list = props.buildingConfigs;
  if (activeCategory.value !== 'all') {
    list = list.filter(b => b.category === activeCategory.value);
  }
  return list;
});

/** 建筑上限百分比 */
const capPercent = computed(() => {
  if (props.buildingCap.max <= 0) return 100;
  return Math.min(100, (props.buildingCap.current / props.buildingCap.max) * 100);
});

/** 检查建筑是否解锁 */
function isUnlocked(config: BuildItemConfig): boolean {
  if (config.unlockCondition === 'initial') return true;
  if (!props.playerRealm) return true; // 无境界信息时默认解锁
  const realmOrder = ['练气', '筑基', '金丹', '元婴', '化神', '渡劫', '无限'];
  const requiredIdx = realmOrder.indexOf(config.unlockCondition);
  const currentIdx = realmOrder.indexOf(props.playerRealm);
  if (currentIdx === -1) return true;
  return currentIdx >= requiredIdx;
}

/** 检查材料是否足够 */
function hasMaterials(config: BuildItemConfig): boolean {
  if (!props.inventoryItems) return false;
  for (const [matId, needed] of Object.entries(config.cost)) {
    const owned = props.inventoryItems[matId]?.quantity ?? 0;
    if (owned < needed) return false;
  }
  return true;
}

/** 获取材料名称显示 */
function materialDisplay(matId: string): string {
  const names: Record<string, string> = {
    iron_ore: '铁矿', copper_ore: '铜矿', wood_crystal: '木晶',
    spirit_liquid: '灵液', star_dust: '星尘', alloy_ingot: '合金锭',
    refined_iron: '精铁', sky_crystal: '天晶', chaos_stone: '混沌石',
    essence: '精华', enhancement_stone: '强化石', dark_moss: '暗苔',
    herb: '灵草',
  };
  return names[matId] ?? matId;
}

/** 建造位置显示 */
function positionLabel(pos: string): string {
  const labels: Record<string, string> = {
    mine: '矿脉', farm: '灵田', empty: '空地',
  };
  return labels[pos] ?? pos;
}

function handleSelect(config: BuildItemConfig) {
  if (!isUnlocked(config)) return;
  emit('select', config.type);
}

function handleToggleExpand(config: BuildItemConfig) {
  expandedType.value = expandedType.value === config.type ? null : config.type;
}

function handleConfirm() {
  if (props.selectedType) {
    emit('confirm', props.selectedType);
  }
}
</script>

<template>
  <div class="build-panel">
    <!-- 建筑上限条 -->
    <div class="cap-bar">
      <div class="cap-label">
        <span>🏗 建筑上限</span>
        <span>{{ buildingCap.current }}/{{ buildingCap.max }}</span>
      </div>
      <div class="cap-track">
        <div
          class="cap-fill"
          :class="{ 'cap-full': capPercent >= 100 }"
          :style="{ width: capPercent + '%' }"
        />
      </div>
      <div v-if="capPercent >= 100" class="cap-warn">建筑数量已达上限，无法继续建造</div>
    </div>

    <!-- 分类筛选 -->
    <div class="category-tabs">
      <button
        v-for="cat in categories"
        :key="cat.key"
        class="cat-tab"
        :class="{ active: activeCategory === cat.key }"
        @click="activeCategory = cat.key"
      >
        {{ cat.label }}
      </button>
    </div>

    <!-- 建筑列表 -->
    <div class="building-list">
      <div
        v-for="config in filteredBuildings"
        :key="config.type"
        class="building-card"
        :class="{
          selected: selectedType === config.type,
          locked: !isUnlocked(config),
          'no-mats': isUnlocked(config) && !hasMaterials(config),
        }"
        @click="handleSelect(config)"
      >
        <div class="card-main">
          <span class="card-icon">{{ config.icon }}</span>
          <div class="card-info">
            <div class="card-name">{{ config.name }}</div>
            <div class="card-desc">{{ config.desc }}</div>
          </div>
          <button
            class="card-expand"
            @click.stop="handleToggleExpand(config)"
          >
            {{ expandedType === config.type ? '▲' : '▼' }}
          </button>
        </div>

        <!-- 展开详情 -->
        <div v-if="expandedType === config.type" class="card-details">
          <div class="detail-row">
            <span class="detail-label">建造位置</span>
            <span class="detail-value">{{ positionLabel(config.buildPosition) }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">解锁条件</span>
            <span class="detail-value">{{ config.unlockCondition === 'initial' ? '初始解锁' : config.unlockCondition + '期' }}</span>
          </div>
          <div class="detail-row cost-row">
            <span class="detail-label">建造消耗</span>
            <div class="cost-list">
              <span
                v-for="(amount, matId) in config.cost"
                :key="matId"
                class="cost-item"
                :class="{ insufficient: (inventoryItems?.[matId]?.quantity ?? 0) < amount }"
              >
                {{ materialDisplay(matId) }}×{{ amount }}
              </span>
            </div>
          </div>
        </div>

        <!-- 材料不足标记 -->
        <div
          v-if="isUnlocked(config) && !hasMaterials(config) && expandedType !== config.type"
          class="card-warn"
        >
          材料不足
        </div>

        <!-- 未解锁标记 -->
        <div v-if="!isUnlocked(config)" class="card-locked">
          🔒 {{ config.unlockCondition }}期解锁
        </div>
      </div>
    </div>

    <!-- 操作按钮 -->
    <div v-if="selectedType" class="action-bar">
      <button class="btn btn-cancel" @click="emit('cancel')">
        取消建造
      </button>
      <button class="btn btn-confirm" @click="handleConfirm">
        确认放置 ✓
      </button>
    </div>
  </div>
</template>

<style scoped>
.build-panel {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  background: rgba(15, 15, 35, 0.95);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 0.75rem;
  max-height: 420px;
  overflow: hidden;
}

.cap-bar {
  padding: 0.5rem;
  background: var(--bg-card);
  border-radius: 6px;
}

.cap-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.cap-label span:last-child {
  color: var(--text-light);
  font-weight: 600;
}

.cap-track {
  height: 6px;
  background: var(--bg-card-alt);
  border-radius: 3px;
  overflow: hidden;
}

.cap-fill {
  height: 100%;
  background: var(--accent-cyan);
  border-radius: 3px;
  transition: width 0.3s ease;
}

.cap-fill.cap-full {
  background: var(--color-danger);
}

.cap-warn {
  margin-top: 4px;
  font-size: 11px;
  color: var(--color-danger);
}

.category-tabs {
  display: flex;
  gap: 4px;
}

.cat-tab {
  flex: 1;
  padding: 4px 8px;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.cat-tab:hover {
  background: var(--bg-card-hover);
  color: var(--text-light);
}

.cat-tab.active {
  background: var(--color-primary-20);
  border-color: var(--color-primary);
  color: var(--color-primary);
  font-weight: 600;
}

.building-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
}

.building-list::-webkit-scrollbar {
  width: 4px;
}

.building-list::-webkit-scrollbar-thumb {
  background: var(--border-subtle);
  border-radius: 2px;
}

.building-card {
  padding: 8px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
}

.building-card:hover {
  background: var(--bg-card-hover);
  border-color: var(--border-strong);
}

.building-card.selected {
  border-color: var(--accent-cyan);
  background: rgba(100, 255, 218, 0.08);
}

.building-card.locked {
  opacity: 0.5;
  cursor: not-allowed;
}

.building-card.no-mats {
  border-left: 3px solid var(--accent-orange);
}

.card-main {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-icon {
  font-size: 22px;
  flex-shrink: 0;
  width: 28px;
  text-align: center;
}

.card-info {
  flex: 1;
  min-width: 0;
}

.card-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-light);
}

.card-desc {
  font-size: 11px;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.card-expand {
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 10px;
  padding: 2px 4px;
  flex-shrink: 0;
}

.card-details {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.detail-label {
  color: var(--text-dim);
}

.detail-value {
  color: var(--text-light);
}

.cost-row {
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.cost-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cost-item {
  padding: 2px 6px;
  background: var(--bg-card);
  border-radius: 3px;
  color: var(--text-secondary);
  font-size: 11px;
  border: 1px solid var(--border-subtle);
}

.cost-item.insufficient {
  color: var(--color-danger);
  border-color: rgba(255, 107, 107, 0.3);
}

.card-warn {
  margin-top: 4px;
  font-size: 10px;
  color: var(--accent-orange);
}

.card-locked {
  margin-top: 4px;
  font-size: 10px;
  color: var(--text-muted);
}

.action-bar {
  display: flex;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--border-subtle);
}

.btn {
  flex: 1;
  padding: 8px;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel {
  background: var(--bg-card);
  color: var(--text-secondary);
  border: 1px solid var(--border-subtle);
}

.btn-cancel:hover {
  background: var(--bg-card-hover);
  color: var(--text-light);
}

.btn-confirm {
  background: var(--accent-cyan);
  color: var(--bg-body);
}

.btn-confirm:hover {
  filter: brightness(1.1);
}
</style>
