<template>
  <div class="daily-quest-panel">
    <h3>每日任务</h3>

    <!-- 连续完成信息 -->
    <div class="streak-info">
      <span class="streak-label">连续完成：</span>
      <span class="streak-count">{{ streak }}天</span>
      <span v-if="nextStreakReward" class="next-reward">下次奖励：{{ nextStreakReward }}天</span>
      <span v-else class="next-reward complete">已全部达成</span>
    </div>

    <!-- 任务列表 -->
    <div class="quest-list">
      <div
        v-for="quest in quests"
        :key="quest.id"
        class="quest-card"
        :class="{ completed: quest.completed, claimed: quest.claimed }"
      >
        <div class="quest-info">
          <div class="quest-name">{{ quest.config.name }}</div>
          <div class="quest-desc">{{ quest.config.description.replace('{count}', String(quest.config.count)) }}</div>
          <div class="quest-progress">
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: getProgress(quest) + '%' }"></div>
            </div>
            <span class="progress-text">{{ quest.progress }}/{{ quest.config.count }}</span>
          </div>
        </div>
        <div class="quest-reward">
          <div v-if="quest.config.rewards.starCoins" class="reward-item">💰 {{ formatNumber(quest.config.rewards.starCoins) }}</div>
          <div v-if="quest.config.rewards.spiritStones" class="reward-item">💎 {{ quest.config.rewards.spiritStones }}</div>
        </div>
        <div class="quest-actions">
          <button
            v-if="quest.completed && !quest.claimed"
            class="btn btn-claim"
            @click="$emit('claimReward', quest.id)"
          >
            领取
          </button>
          <button
            v-else-if="!quest.completed"
            class="btn btn-abandon"
            @click="$emit('abandonQuest', quest.id)"
          >
            放弃
          </button>
          <span v-else class="claimed-badge">已领取</span>
        </div>
      </div>
    </div>

    <!-- 刷新时间 -->
    <div class="refresh-info">
      刷新时间：{{ formatTime(nextRefreshTime / 1000) }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface DailyQuest {
  id: string;
  config: {
    name: string;
    description: string;
    count: number;
    rewards: { starCoins?: number; spiritStones?: number };
  };
  progress: number;
  completed: boolean;
  claimed: boolean;
}

const props = defineProps<{
  quests: DailyQuest[];
  streak: number;
  nextRefreshTime: number;
}>();

defineEmits<{
  claimReward: [questId: string];
  abandonQuest: [questId: string];
}>();

const nextStreakReward = computed(() => {
  const rewards = [3, 7, 14, 30];
  return rewards.find(r => r > props.streak) ?? null;
});

function getProgress(quest: DailyQuest): number {
  if (quest.config.count <= 0) return 0;
  return Math.min(100, (quest.progress / quest.config.count) * 100);
}

function formatNumber(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}

function formatTime(seconds: number): string {
  if (seconds <= 0) return '即将刷新';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}时${m}分`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}
</script>

<style scoped>
.daily-quest-panel {
  padding: 12px;
}

.streak-info {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 8px;
  background: var(--bg-body);
  border-radius: 6px;
}

.streak-label {
  color: var(--text-dim);
  font-size: 12px;
}

.streak-count {
  font-weight: bold;
  color: var(--color-gold);
  font-size: 14px;
}

.next-reward {
  margin-left: auto;
  color: var(--text-dimmer);
  font-size: 11px;
}

.next-reward.complete {
  color: var(--color-success-light);
}

.quest-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  margin-bottom: 6px;
  background: var(--bg-body);
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
}

.quest-card.completed {
  border-color: var(--border-success);
}

.quest-card.claimed {
  opacity: 0.6;
}

.quest-info {
  flex: 1;
}

.quest-name {
  font-weight: bold;
  color: var(--text-highlight);
  font-size: 13px;
}

.quest-desc {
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

.quest-reward {
  text-align: right;
  min-width: 60px;
}

.reward-item {
  font-size: 12px;
  color: var(--text-dim);
}

.btn {
  padding: 4px 12px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}

.btn-claim {
  background: var(--bg-success-accent);
  color: #fff;
}

.btn-abandon {
  background: var(--bg-danger-stronger);
  color: var(--color-danger-light);
}

.claimed-badge {
  color: var(--text-dimmest);
  font-size: 11px;
}

.refresh-info {
  margin-top: 12px;
  text-align: center;
  color: var(--text-dimmest);
  font-size: 11px;
}
</style>
