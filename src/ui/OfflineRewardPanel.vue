<script setup lang="ts">
/**
 * 离线收益面板
 *
 * 功能：
 * - 离线时长显示（含上限提示）
 * - 收益预览（星币/星元/资源）
 * - 收益明细（系数、基础速率、有效时长）
 * - 领取按钮 + 关闭
 *
 * 设计参考：子任务 4.6.13
 */
import { computed } from 'vue';
import { displayValue } from '../utils/ScientificNumber';

interface OfflineRewardBreakdown {
  coefficients: {
    autoCombat: number;
    autoCollect: number;
    buildingProduction: number;
    farm: number;
    starYuan: number;
  };
  rewardScale: number;
  combatStarCoins: number;
  gatherResources: Record<string, number>;
  buildingProductionItems: Record<string, number>;
  legacyProductionItems: Record<string, number>;
  farmItems: Record<string, number>;
  realmStarYuan: number;
  consumedMaterials: Record<string, number>;
}

const props = defineProps<{
  visible: boolean;
  offlineMinutes: number;
  starCoins: number;
  starYuan: number;
  resources: Record<string, number>;
  breakdown?: OfflineRewardBreakdown;
  /** 实际离线分钟数（未截断），用于明细展示 */
  rawOfflineMinutes?: number;
  /** 当前境界名称 */
  realmName?: string;
  /** 当前境界等级 */
  realmLevel?: number;
}>();

const emit = defineEmits<{
  claim: [];
  close: [];
}>();

// ==================== 格式化 ====================

function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const rh = h % 24;
    return rh > 0 ? `${d}天${rh}小时${m}分钟` : `${d}天${m > 0 ? m + '分钟' : ''}`;
  }
  if (h > 0) return `${h}小时${m > 0 ? m + '分钟' : ''}`;
  return `${m}分钟`;
}

/** 资源 ID → 中文名映射 */
const resourceNameMap: Record<string, string> = {
  iron_ore: '玄铁矿',
  copper_ore: '赤铜矿',
  spirit_herb: '灵草',
  herb: '灵草',
  star_dust: '星尘',
  void_crystal: '虚空晶石',
  spirit_liquid: '灵液',
  alloy_ingot: '合金锭',
  essence: '精华',
  enhancement_stone: '强化石',
  life_pill: '生命丹',
  refined_alloy: '精炼合金',
  equipment_core: '装备核心',
};

function getResName(id: string): string {
  return resourceNameMap[id] ?? id;
}

// ==================== 计算属性 ====================

/** 是否被截断（实际离线时间 > 有效时间） */
const isCapped = computed(() => {
  if (!props.rawOfflineMinutes) return false;
  return props.rawOfflineMinutes > props.offlineMinutes;
});

function formatRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function formatResourceRecord(record: Record<string, number> | undefined): string {
  const entries = Object.entries(record ?? {}).filter(([, amount]) => amount > 0);
  if (entries.length === 0) return '无';
  return entries
    .map(([id, amount]) => `${getResName(id)} +${displayValue(amount)}`)
    .join('、');
}

/** 离线系数 */
const coefficients = computed(() => {
  const rates = props.breakdown?.coefficients ?? {
    autoCombat: 0.2,
    autoCollect: 0.5,
    buildingProduction: 0.5,
    farm: 1.0,
    starYuan: 0.3,
  };

  return [
    { label: '自动战斗', value: formatRate(rates.autoCombat), icon: '⚔' },
    { label: '自动采集', value: formatRate(rates.autoCollect), icon: '⛏' },
    { label: '建筑生产', value: formatRate(rates.buildingProduction), icon: '🏗' },
    { label: '灵田', value: formatRate(rates.farm), icon: '🌱' },
    { label: '星元', value: formatRate(rates.starYuan), icon: '✨' },
  ];
});

const sourceBreakdown = computed(() => {
  const breakdown = props.breakdown;
  return [
    {
      label: '自动战斗',
      value: `星币 +${displayValue(breakdown?.combatStarCoins ?? props.starCoins)}`,
    },
    {
      label: '建筑生产',
      value: formatResourceRecord(breakdown?.buildingProductionItems),
    },
    {
      label: '灵田',
      value: formatResourceRecord(breakdown?.farmItems),
    },
    {
      label: '星元',
      value: `星元 +${displayValue(breakdown?.realmStarYuan ?? props.starYuan)}`,
    },
    {
      label: '自动采集',
      value: formatResourceRecord(breakdown?.gatherResources),
    },
  ];
});

/** 收益明细列表 */
const details = computed(() => {
  const items: { icon: string; label: string; value: string }[] = [];

  // 基础速率
  const level = props.realmLevel ?? 1;
  const baseCoinsPerMin = 50 + level * 30;
  const baseYuanPerMin = 10 + level * 5;

  items.push({ icon: '💰', label: '基础星币速率', value: `${baseCoinsPerMin}/分钟` });
  items.push({ icon: '✨', label: '基础星元速率', value: `${baseYuanPerMin.toFixed(1)}/分钟` });

  // 有效时长
  items.push({ icon: '⏱', label: '有效离线时长', value: formatTime(props.offlineMinutes) });

  // 被截断提示
  if (isCapped.value) {
    items.push({
      icon: '⚠',
      label: '实际离线时长',
      value: formatTime(props.rawOfflineMinutes!),
    });
  }

  return items;
});

</script>

<template>
  <Transition name="offline">
    <div v-if="visible" class="offline-overlay" @click.self="emit('close')">
      <div class="offline-panel">
        <!-- 标题 -->
        <div class="offline-header">
          <span class="offline-icon">🌙</span>
          <h2 class="offline-title">离线收益</h2>
        </div>

        <!-- 离线时长 -->
        <div class="offline-time-section">
          <div class="time-display">
            <span class="time-label">离线时长</span>
            <span class="time-value">{{ formatTime(offlineMinutes) }}</span>
          </div>
          <div v-if="isCapped" class="time-cap-hint">
            实际离线 {{ formatTime(rawOfflineMinutes!) }}，已按{{ realmName ?? '练气' }}境上限截断
          </div>
          <div v-if="realmName" class="time-realm-hint">
            {{ realmName }}境离线上限：{{ Math.floor(offlineMinutes / 60) > 0 ? '' : '≤' }}{{ offlineMinutes >= 60 ? Math.floor(offlineMinutes / 60) : offlineMinutes }}{{ offlineMinutes >= 60 ? '小时' : '分钟' }}
          </div>
        </div>

        <!-- 收益预览 -->
        <div class="rewards-section">
          <h3 class="section-title">收益预览</h3>
          <div class="rewards-grid">
            <div class="reward-item currency">
              <span class="reward-icon">💰</span>
              <div class="reward-info">
                <span class="reward-label">星币</span>
                <span class="reward-value gold">+{{ displayValue(starCoins) }}</span>
              </div>
            </div>
            <div class="reward-item currency">
              <span class="reward-icon">✨</span>
              <div class="reward-info">
                <span class="reward-label">星元</span>
                <span class="reward-value purple">+{{ displayValue(starYuan) }}</span>
              </div>
            </div>
            <div
              v-for="(amount, id) in resources"
              :key="id"
              class="reward-item resource"
            >
              <span class="reward-icon">📦</span>
              <div class="reward-info">
                <span class="reward-label">{{ getResName(id as string) }}</span>
                <span class="reward-value green">+{{ displayValue(amount) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 收益明细 -->
        <div class="details-section">
          <h3 class="section-title">收益明细</h3>
          <div class="details-list">
            <!-- 离线系数 -->
            <div class="detail-group">
              <span class="detail-group-label">离线效率系数</span>
              <div class="coefficients">
                <span
                  v-for="coeff in coefficients"
                  :key="coeff.label"
                  class="coeff-tag"
                >
                  {{ coeff.icon }} {{ coeff.label }} {{ coeff.value }}
                </span>
              </div>
              <div v-if="breakdown" class="reward-scale">
                后置缩放 {{ formatRate(breakdown.rewardScale) }}
              </div>
            </div>
            <div class="detail-group">
              <span class="detail-group-label">分档收益来源</span>
              <div class="source-breakdown">
                <div
                  v-for="source in sourceBreakdown"
                  :key="source.label"
                  class="source-row"
                >
                  <span>{{ source.label }}</span>
                  <strong>{{ source.value }}</strong>
                </div>
              </div>
            </div>
            <!-- 逐条明细 -->
            <div
              v-for="detail in details"
              :key="detail.label"
              class="detail-row"
            >
              <span class="detail-icon">{{ detail.icon }}</span>
              <span class="detail-label">{{ detail.label }}</span>
              <span class="detail-value">{{ detail.value }}</span>
            </div>
          </div>
        </div>

        <!-- 操作按钮 -->
        <div class="offline-actions">
          <button class="btn-claim" @click="emit('claim')">
            <span class="btn-icon">🎁</span>
            <span>领取全部收益</span>
          </button>
          <button class="btn-close" @click="emit('close')">
            暂不领取
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.offline-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: var(--space-lg);
}

.offline-panel {
  background: var(--bg-card);
  border: 1px solid var(--accent-primary);
  border-radius: var(--radius-xl);
  padding: var(--space-xl);
  min-width: 340px;
  max-width: 420px;
  width: 100%;
  box-shadow: var(--shadow-lg), 0 0 40px rgba(74, 144, 226, 0.15);
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
}

/* ===== 标题 ===== */
.offline-header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
}

.offline-icon {
  font-size: 24px;
}

.offline-title {
  color: var(--accent-primary);
  font-size: var(--font-xl);
  font-weight: 700;
}

/* ===== 离线时长 ===== */
.offline-time-section {
  text-align: center;
  padding: var(--space-md);
  background: var(--bg-content);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-default);
}

.time-display {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: var(--space-sm);
}

.time-label {
  color: var(--text-secondary);
  font-size: var(--font-sm);
}

.time-value {
  color: var(--accent-gold);
  font-size: var(--font-xl);
  font-weight: 700;
}

.time-cap-hint {
  margin-top: var(--space-xs);
  font-size: var(--font-xs);
  color: var(--accent-orange);
}

.time-realm-hint {
  margin-top: 2px;
  font-size: var(--font-xs);
  color: var(--text-muted);
}

/* ===== 通用 section ===== */
.section-title {
  font-size: var(--font-sm);
  color: var(--text-secondary);
  font-weight: 600;
  margin-bottom: var(--space-sm);
  letter-spacing: 0.5px;
}

/* ===== 收益预览 ===== */
.rewards-section {
  display: flex;
  flex-direction: column;
}

.rewards-grid {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

.reward-item {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  background: var(--bg-content);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.reward-icon {
  font-size: 18px;
  width: 28px;
  text-align: center;
  flex-shrink: 0;
}

.reward-info {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
}

.reward-label {
  color: var(--text-primary);
  font-size: var(--font-md);
}

.reward-value {
  font-weight: 700;
  font-size: var(--font-md);
}

.reward-value.gold {
  color: var(--accent-gold);
}

.reward-value.purple {
  color: var(--accent-purple);
}

.reward-value.green {
  color: var(--color-success);
}

/* ===== 收益明细 ===== */
.details-section {
  display: flex;
  flex-direction: column;
}

.details-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

.detail-group {
  padding: var(--space-sm) var(--space-md);
  background: var(--bg-content);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.detail-group-label {
  display: block;
  font-size: var(--font-xs);
  color: var(--text-muted);
  margin-bottom: var(--space-xs);
}

.coefficients {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-xs);
}

.coeff-tag {
  font-size: var(--font-xs);
  color: var(--text-secondary);
  background: var(--bg-header);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  white-space: nowrap;
}

.reward-scale {
  margin-top: var(--space-xs);
  font-size: var(--font-xs);
  color: var(--text-muted);
}

.source-breakdown {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.source-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-sm);
  font-size: var(--font-xs);
}

.source-row span {
  color: var(--text-secondary);
  white-space: nowrap;
}

.source-row strong {
  color: var(--text-primary);
  font-weight: 500;
  text-align: right;
  overflow-wrap: anywhere;
}

.detail-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-xs) var(--space-md);
  background: var(--bg-content);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.detail-icon {
  font-size: 14px;
  width: 20px;
  text-align: center;
  flex-shrink: 0;
}

.detail-label {
  flex: 1;
  font-size: var(--font-sm);
  color: var(--text-secondary);
}

.detail-value {
  font-size: var(--font-sm);
  color: var(--text-primary);
  font-weight: 500;
}

/* ===== 操作按钮 ===== */
.offline-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.btn-claim {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
  width: 100%;
  padding: 12px;
  background: linear-gradient(135deg, var(--accent-primary), var(--accent-primary));
  border: none;
  border-radius: var(--radius-md);
  color: #fff;
  font-size: var(--font-md);
  font-weight: 700;
  cursor: pointer;
  transition: all var(--transition-normal);
}

.btn-claim:hover {
  filter: brightness(1.1);
  box-shadow: 0 2px 12px rgba(74, 144, 226, 0.4);
}

.btn-claim:active {
  transform: scale(0.98);
}

.btn-icon {
  font-size: 18px;
}

.btn-close {
  width: 100%;
  padding: 8px;
  background: transparent;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  color: var(--text-muted);
  font-size: var(--font-sm);
  cursor: pointer;
  transition: all var(--transition-normal);
}

.btn-close:hover {
  color: var(--text-secondary);
  border-color: var(--text-muted);
}

/* ===== 动画 ===== */
.offline-enter-active {
  transition: opacity 0.3s ease;
}

.offline-enter-active .offline-panel {
  transition: transform 0.3s ease, opacity 0.3s ease;
}

.offline-leave-active {
  transition: opacity 0.2s ease;
}

.offline-leave-active .offline-panel {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.offline-enter-from {
  opacity: 0;
}

.offline-enter-from .offline-panel {
  transform: scale(0.92) translateY(12px);
  opacity: 0;
}

.offline-leave-to {
  opacity: 0;
}

.offline-leave-to .offline-panel {
  transform: scale(0.95);
  opacity: 0;
}

/* ===== 移动端适配 ===== */
@media (max-width: 768px) {
  .offline-overlay {
    padding: var(--space-sm);
    align-items: flex-end;
  }

  .offline-panel {
    max-width: 100%;
    border-radius: var(--radius-xl) var(--radius-xl) 0 0;
    padding: var(--space-lg);
    max-height: 85vh;
    overflow-y: auto;
  }

  .btn-claim {
    padding: 14px;
    font-size: var(--font-lg);
    /* 最小触摸目标 */
    min-height: 48px;
  }

  .btn-close {
    min-height: 44px;
  }
}
</style>
