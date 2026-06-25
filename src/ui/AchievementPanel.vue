<template>
  <div class="achievement-panel">
    <h3>成就系统</h3>

    <!-- 追踪的成就 -->
    <div v-if="trackedAchievements.length > 0" class="tracked-section">
      <h4>📌 追踪中</h4>
      <div
        v-for="achievement in trackedAchievements"
        :key="achievement.config.id"
        class="tracked-item"
      >
        <span class="tracked-icon">{{ achievement.config.icon }}</span>
        <span class="tracked-name">{{ achievement.config.name }}</span>
        <div class="tracked-progress">
          <div class="progress-bar mini">
            <div class="progress-fill" :style="{ width: getProgress(achievement) + '%' }"></div>
          </div>
          <span class="progress-text">{{ achievement.progress }}/{{ achievement.config.thresholds[2] ?? 0 }}</span>
        </div>
        <button class="btn-untrack" @click="untrack(achievement.config.id)">✕</button>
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
              <div class="progress-fill" :style="{ width: getProgress(achievement) + '%' }"></div>
            </div>
            <span class="progress-text">{{ achievement.progress }}/{{ achievement.config.thresholds[2] ?? 0 }}</span>
          </div>
        </div>
        <div class="achievement-reward">
          <span v-if="achievement.completed" class="reward-badge">✅</span>
          <span v-else class="stage-badge">{{ achievement.stage }}/3</span>
          <button
            v-if="!achievement.completed"
            class="btn-track"
            :class="{ tracked: trackedIds.has(achievement.config.id) }"
            @click="toggleTrack(achievement.config.id)"
            :title="trackedIds.has(achievement.config.id) ? '取消追踪' : '追踪'"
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
          v-for="title in titles"
          :key="title.config.id"
          class="title-item"
          :class="{ unlocked: title.unlocked, equipped: title.equipped }"
        >
          <span class="title-name">{{ title.config.name }}</span>
          <span v-if="title.unlocked && !title.equipped" class="equip-btn" @click="$emit('equipTitle', title.config.id)">装备</span>
          <span v-if="title.equipped" class="equipped-badge">已装备</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface Achievement {
  config: {
    id: string;
    name: string;
    description: string;
    icon: string;
    category: string;
    thresholds: [number, number, number];
    rewardPerStage: number;
  };
  progress: number;
  stage: number;
  completed: boolean;
}

const trackedIds = ref<Set<string>>(new Set());
const MAX_TRACKED = 3;

const trackedAchievements = computed(() => {
  return props.achievements.filter(a => trackedIds.value.has(a.config.id) && !a.completed);
});

function toggleTrack(id: string) {
  if (trackedIds.value.has(id)) {
    trackedIds.value.delete(id);
  } else if (trackedIds.value.size < MAX_TRACKED) {
    trackedIds.value.add(id);
  }
}

function untrack(id: string) {
  trackedIds.value.delete(id);
}

interface Title {
  config: {
    id: string;
    name: string;
    description: string;
  };
  unlocked: boolean;
  equipped: boolean;
}

const props = defineProps<{
  achievements: Achievement[];
  titles: Title[];
}>();

defineEmits<{
  equipTitle: [titleId: string];
}>();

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

function getProgress(achievement: Achievement): number {
  const maxTarget = achievement.config.thresholds[2];
  if (maxTarget <= 0) return 0;
  return Math.min(100, (achievement.progress / maxTarget) * 100);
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
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--bg-success-accent), var(--color-success-light));
  transition: width 0.3s;
}

.progress-text {
  font-size: 10px;
  color: var(--text-dimmest);
  margin-top: 2px;
  display: block;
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
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.title-item {
  padding: 4px 8px;
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  font-size: 12px;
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
  margin-left: 6px;
  color: var(--color-gold);
  cursor: pointer;
}

.equipped-badge {
  margin-left: 6px;
  color: var(--color-success-light);
  font-size: 10px;
}

.empty-state {
  text-align: center;
  color: var(--text-dimmest);
  padding: 20px;
}
</style>
