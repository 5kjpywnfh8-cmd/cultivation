<template>
  <div class="achievement-panel">
    <h3>成就系统</h3>

    <!-- 追踪的成就 -->
    <div v-if="trackedAchievements.length > 0" class="tracked-section">
      <h4>📌 追踪中（{{ trackedAchievements.length }}/{{ MAX_TRACKED }}）</h4>
      <div
        v-for="achievement in trackedAchievements"
        :key="achievement.config.id"
        class="tracked-item"
      >
        <span class="tracked-icon">{{ achievement.config.icon }}</span>
        <span class="tracked-name">{{ achievement.config.name }}</span>
        <div class="tracked-progress">
          <div class="progress-bar mini">
            <div class="progress-fill" :style="{ width: getStagePct(achievement) + '%' }"></div>
          </div>
          <span class="progress-text">{{ getStageProgressText(achievement) }}</span>
        </div>
        <button class="btn-untrack" @click="$emit('untrack', achievement.config.id)">✕</button>
      </div>
    </div>

    <!-- 分类标签 -->
    <div class="category-tabs">
      <button
        v-for="cat in categories"
        :key="cat.id"
        class="tab-btn"
        :class="{ active: currentCategory === cat.id }"
        @click="currentCategory = cat.id"
      >
        {{ cat.name }}
      </button>
    </div>

    <!-- 成就列表 -->
    <div class="achievement-list">
      <div
        v-for="achievement in filteredAchievements"
        :key="achievement.config.id"
        class="achievement-card"
        :class="{ completed: achievement.completed }"
      >
        <div class="achievement-icon">{{ achievement.config.icon }}</div>
        <div class="achievement-info">
          <div class="achievement-name">{{ achievement.config.name }}</div>
          <div class="achievement-desc">{{ achievement.config.description }}</div>
          <div class="achievement-progress">
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: getStagePct(achievement) + '%' }"></div>
            </div>
            <span class="progress-text">{{ getStageProgressText(achievement) }}</span>
          </div>
        </div>
        <div class="achievement-reward">
          <span v-if="achievement.completed" class="reward-badge">✅</span>
          <span v-else class="stage-badge">{{ achievement.stage }}/3</span>
          <button
            v-if="!achievement.completed"
            class="btn-track"
            :class="{ tracked: trackedIdSet.has(achievement.config.id) }"
            @click="$emit('toggleTrack', achievement.config.id)"
            :title="trackedIdSet.has(achievement.config.id) ? '取消追踪' : '追踪'"
          >
            📌
          </button>
        </div>
      </div>

      <div v-if="filteredAchievements.length === 0" class="empty-state">
        暂无成就
      </div>
    </div>

    <!-- 称号展示 -->
    <div class="title-section">
      <h4>称号</h4>
      <div class="title-list">
        <div
          v-for="title in visibleTitles"
          :key="title.config.id"
          class="title-item"
          :class="{ unlocked: title.unlocked, equipped: title.equipped, legacy: title.config.legacy }"
        >
          <div class="title-header">
            <span class="title-name">{{ title.config.name }}</span>
            <span v-if="title.config.legacy" class="legacy-badge">历史</span>
            <span v-if="title.unlocked && !title.equipped" class="equip-btn" @click="$emit('equipTitle', title.config.id)">装备</span>
            <span v-if="title.equipped" class="equipped-badge">已装备</span>
          </div>
          <div class="title-desc">{{ title.config.description }}</div>
          <div class="title-meta">
            <span>{{ getTitleConditionText(title) }}</span>
            <span>{{ getTitleProgressText(title) }}</span>
          </div>
          <div class="title-bonus">{{ getTitleBonusText(title) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { displayValue } from '../utils/ScientificNumber';

interface Achievement {
  config: {
    id: string;
    name: string;
    description: string;
    icon: string;
    category: string;
    planet?: string;
    planetId?: string;
    thresholds: [number, number, number];
    rewardPerStage: number;
  };
  progress: number;
  stage: number;
  completed: boolean;
}

interface Title {
  config: {
    id: string;
    name: string;
    description: string;
    requiredAchievements?: string[];
    requiredAchievementGroup?: {
      type: 'planet' | 'category' | 'all';
      planet?: string;
      planetId?: string;
      category?: string;
    };
    bonus: Record<string, number>;
    legacy?: boolean;
  };
  unlocked: boolean;
  equipped: boolean;
}

const props = defineProps<{
  achievements: Achievement[];
  titles: Title[];
  trackedIds: string[];
}>();

defineEmits<{
  equipTitle: [titleId: string];
  toggleTrack: [achievementId: string];
  untrack: [achievementId: string];
}>();

const MAX_TRACKED = 3;

/** 追踪ID集合，用于快速查找 */
const trackedIdSet = computed(() => new Set(props.trackedIds));

/** 追踪中的未完成成就 */
const trackedAchievements = computed(() => {
  const idSet = trackedIdSet.value;
  return props.achievements.filter(a => idSet.has(a.config.id) && !a.completed);
});

const currentCategory = ref('all');

const categories = [
  { id: 'all', name: '全部' },
  { id: 'cultivation', name: '修炼' },
  { id: 'combat', name: '战斗' },
  { id: 'production', name: '生产' },
  { id: 'exploration', name: '探索' },
  { id: 'collection', name: '收集' },
  { id: 'enhance', name: '强化' },
  { id: 'challenge', name: '挑战' },
];

const filteredAchievements = computed(() => {
  if (currentCategory.value === 'all') return props.achievements;
  return props.achievements.filter(a => a.config.category === currentCategory.value);
});

const visibleTitles = computed(() => props.titles.filter(title => !title.config.legacy || title.unlocked));

/** 阶段名称 */
const STAGE_NAMES = ['铜', '银', '金'] as const;

/**
 * 获取当前阶段进度百分比（基于下一阶段阈值）
 */
function getStagePct(achievement: Achievement): number {
  const { thresholds } = achievement.config;
  const { stage, progress } = achievement;
  if (stage >= 3) return 100;
  const safeIdx = Math.min(stage, 2) as 0 | 1 | 2;
  const target = thresholds[safeIdx];
  if (target <= 0) return 0;
  return Math.min(100, (progress / target) * 100);
}

/**
 * 获取阶段进度文本
 */
function getStageProgressText(achievement: Achievement): string {
  const { thresholds } = achievement.config;
  const { stage, progress } = achievement;
  if (stage >= 3) return `${formatProgressValue(thresholds[2])}/${formatProgressValue(thresholds[2])}`;
  const safeIdx = Math.min(stage, 2) as 0 | 1 | 2;
  const target = thresholds[safeIdx];
  const stageName = STAGE_NAMES[safeIdx];
  return `${formatProgressValue(progress)}/${formatProgressValue(target)}（${stageName}）`;
}

function formatProgressValue(value: number): string {
  return displayValue(value, 0);
}

function getTitleConditionText(title: Title): string {
  const group = title.config.requiredAchievementGroup;
  if (group?.type === 'planet') return `条件：完成${getPlanetName(group.planetId ?? group.planet)}全部成就`;
  if (group?.type === 'category') return `条件：完成全部${getCategoryName(group.category)}成就`;
  if (group?.type === 'all') return '条件：完成全部成就';

  const required = title.config.requiredAchievements ?? [];
  if (required.length > 0) return `条件：完成指定成就 ${required.length} 个`;
  return title.config.legacy ? '条件：历史兼容称号' : '条件：未配置';
}

function getTitleProgressText(title: Title): string {
  if (title.unlocked) return '已解锁';

  const requiredAchievements = title.config.requiredAchievements ?? [];
  const group = title.config.requiredAchievementGroup;
  let related: Achievement[] = [];

  if (group?.type === 'planet') {
    const planetId = group.planetId ?? group.planet;
    related = props.achievements.filter(a => (a.config.planetId ?? a.config.planet) === planetId);
  } else if (group?.type === 'category') {
    related = props.achievements.filter(a => a.config.category === group.category);
  } else if (group?.type === 'all') {
    related = props.achievements;
  } else if (requiredAchievements.length > 0) {
    const requiredSet = new Set(requiredAchievements);
    related = props.achievements.filter(a => requiredSet.has(a.config.id));
  }

  if (related.length === 0) return '进度：0/0';
  const completed = related.filter(a => a.completed).length;
  return `进度：${completed}/${related.length}`;
}

function getTitleBonusText(title: Title): string {
  const entries = Object.entries(title.config.bonus ?? {});
  if (entries.length === 0) return '加成：无';
  return `加成：${entries.map(([key, value]) => `${getBonusName(key)} +${Math.round(value * 100)}%`).join('、')}`;
}

function getCategoryName(category?: string): string {
  const match = categories.find(c => c.id === category);
  return match?.name ?? category ?? '';
}

function getPlanetName(planetId?: string): string {
  const names: Record<string, string> = {
    origin: '起源星',
    xuantie: '玄铁星',
    lingzhi: '灵植星',
    youming: '幽冥星',
    tianjing: '天晶星',
    huoshan: '火山星',
    bingfeng: '冰封星',
    hundun: '混沌星',
    fukong: '浮空星',
    shenyuan: '深渊星',
    shenyu: '神域星',
    xuming: '虚明星',
  };
  return planetId ? names[planetId] ?? planetId : '';
}

function getBonusName(key: string): string {
  const names: Record<string, string> = {
    planetGather_xuantie: '玄铁星采集',
    planetGather_lingzhi: '灵植星采集',
    planetGather_youming: '幽冥星采集',
    planetGather_tianjing: '天晶星采集',
    planetGather_huoshan: '火山星采集',
    planetGather_bingfeng: '冰封星采集',
    planetGather_hundun: '混沌星采集',
    planetGather_fukong: '浮空星采集',
    planetGather_shenyuan: '深渊星采集',
    planetGather_shenyu: '神域星采集',
    planetGather_xuming: '虚明星采集',
    planetGather_all: '全星球采集',
    allStatsPct: '全属性',
    attackPct: '攻击',
    defensePct: '防御',
    hpPct: '生命',
    gatherSpeed: '采集速度',
    starYuanGain: '星元获取',
  };
  return names[key] ?? key;
}
</script>

<style scoped>
.achievement-panel {
  padding: 12px;
}

.category-tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 12px;
  overflow-x: auto;
}

.tab-btn {
  padding: 4px 10px;
  border: 1px solid var(--border-strong);
  background: var(--bg-card);
  color: var(--text-dim);
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  white-space: nowrap;
}

.tab-btn.active {
  background: var(--bg-success-stronger);
  color: var(--color-success-light);
  border-color: var(--border-success-alt);
}

.achievement-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  margin-bottom: 6px;
  background: var(--bg-body);
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
}

.achievement-card.completed {
  border-color: var(--border-success);
  background: var(--bg-success);
}

.tracked-section {
  margin-bottom: 16px;
  padding: 10px;
  background: var(--bg-info);
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.tracked-section h4 {
  margin: 0 0 8px;
  color: var(--accent-cyan);
  font-size: 14px;
}

.tracked-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--border-default);
}

.tracked-item:last-child {
  border-bottom: none;
}

.tracked-icon {
  font-size: 16px;
}

.tracked-name {
  flex: 1;
  color: var(--text-light);
  font-size: 13px;
}

.tracked-progress {
  display: flex;
  align-items: center;
  gap: 6px;
}

.progress-bar.mini {
  width: 60px;
  height: 4px;
}

.btn-untrack {
  background: none;
  border: none;
  color: var(--color-danger);
  cursor: pointer;
  font-size: 12px;
  padding: 2px;
}

.btn-track {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 14px;
  opacity: 0.3;
  transition: opacity 0.2s;
}

.btn-track:hover,
.btn-track.tracked {
  opacity: 1;
}

.achievement-icon {
  font-size: 24px;
  width: 36px;
  text-align: center;
}

.achievement-info {
  flex: 1;
  min-width: 0;
}

.achievement-name {
  font-weight: bold;
  color: var(--text-highlight);
  font-size: 13px;
}

.achievement-desc {
  color: var(--text-dimmer);
  font-size: 11px;
  margin-top: 2px;
}

.progress-bar {
  height: 4px;
  background: var(--border-subtle);
  border-radius: 2px;
  margin-top: 4px;
  overflow: hidden;
  width: 100%;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--bg-success-accent), var(--color-success-light));
  transition: width 0.3s;
}

.progress-text {
  position: static;
  inset: auto;
  transform: none;
  font-size: 10px;
  color: var(--text-dimmest);
  margin-top: 2px;
  display: block;
  line-height: 1.4;
  text-align: right;
  text-shadow: none;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.reward-badge {
  font-size: 18px;
}

.reward-preview {
  font-size: 12px;
  color: var(--color-success-light);
}

.title-section {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.title-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 6px;
}

.title-item {
  padding: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  font-size: 12px;
}

.title-header {
  display: flex;
  align-items: center;
  gap: 6px;
}

.title-name {
  flex: 1;
  color: var(--text-highlight);
  font-weight: bold;
}

.title-desc,
.title-meta,
.title-bonus {
  margin-top: 4px;
  color: var(--text-dim);
  font-size: 11px;
  line-height: 1.45;
}

.title-meta {
  display: flex;
  flex-direction: column;
}

.title-item.unlocked {
  border-color: var(--border-success-alt);
  color: var(--color-success-light);
}

.title-item.equipped {
  background: var(--bg-success-stronger);
  border-color: var(--color-success-light);
}

.equip-btn {
  color: var(--color-gold);
  cursor: pointer;
  white-space: nowrap;
}

.equipped-badge {
  color: var(--color-success-light);
  font-size: 10px;
  white-space: nowrap;
}

.legacy-badge {
  padding: 1px 4px;
  border-radius: 3px;
  background: var(--bg-warning-deep);
  color: var(--color-gold);
  font-size: 10px;
  white-space: nowrap;
}

.empty-state {
  text-align: center;
  color: var(--text-dimmest);
  padding: 20px;
}
</style>
