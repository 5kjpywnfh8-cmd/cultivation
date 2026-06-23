<template>
  <div class="achievement-panel">
    <h3>成就系统</h3>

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
  border: 1px solid #444;
  background: #222;
  color: #aaa;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  white-space: nowrap;
}

.tab-btn.active {
  background: #3a5a3a;
  color: #80ff80;
  border-color: #6a8a6a;
}

.achievement-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  margin-bottom: 6px;
  background: #1a1a2a;
  border-radius: 6px;
  border: 1px solid #333;
}

.achievement-card.completed {
  border-color: #4a6a4a;
  background: #1a2a1a;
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
  color: #e0e0ff;
  font-size: 13px;
}

.achievement-desc {
  color: #888;
  font-size: 11px;
  margin-top: 2px;
}

.progress-bar {
  height: 4px;
  background: #333;
  border-radius: 2px;
  margin-top: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #4a8a4a, #80ff80);
  transition: width 0.3s;
}

.progress-text {
  font-size: 10px;
  color: #666;
  margin-top: 2px;
  display: block;
}

.reward-badge {
  font-size: 18px;
}

.reward-preview {
  font-size: 12px;
  color: #80ff80;
}

.title-section {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid #333;
}

.title-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.title-item {
  padding: 4px 8px;
  background: #222;
  border: 1px solid #444;
  border-radius: 4px;
  font-size: 12px;
}

.title-item.unlocked {
  border-color: #6a8a6a;
  color: #80ff80;
}

.title-item.equipped {
  background: #3a5a3a;
  border-color: #80ff80;
}

.equip-btn {
  margin-left: 6px;
  color: #ffcc00;
  cursor: pointer;
}

.equipped-badge {
  margin-left: 6px;
  color: #80ff80;
  font-size: 10px;
}

.empty-state {
  text-align: center;
  color: #666;
  padding: 20px;
}
</style>
