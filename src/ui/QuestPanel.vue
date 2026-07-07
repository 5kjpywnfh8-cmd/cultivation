<script setup lang="ts">
/**
 * 任务 UI 面板
 *
 * 当前任务追踪面板（章节名/任务目标/进度/奖励/前往按钮）、任务日志。
 */
import { computed } from 'vue';
import type { PlayerState } from '../core/GameState';
import type { QuestSystem } from '../systems/QuestSystem';
import questConfig from '../config/quest-config.json';

const props = defineProps<{
  state: PlayerState;
  questSystem: QuestSystem;
}>();

const emit = defineEmits<{
  accept: [questId: string];
  claim: [questId: string];
  navigate: [route: string];
}>();

interface QuestEntry { id: string; chapter: number; name: string; description: string; objectives: { type: string; target: string; count: number }[]; rewards: { starCoins?: number; spiritStones?: number; items?: Record<string, number> }; unlockCondition?: { level?: number; questId?: string } }

const allQuests = computed(() => {
  const cfg = questConfig as { quests: Record<string, QuestEntry> };
  return Object.values(cfg.quests);
});

const chapters = computed(() => {
  const map = new Map<number, { id: number; name: string; quests: QuestEntry[] }>();
  const chapterNames: Record<number, string> = {
    0: '起源觉醒', 1: '星舟启航', 2: '深层矿脉', 3: '新世界', 4: '金丹大道',
  };
  for (const q of allQuests.value) {
    if (!map.has(q.chapter)) {
      map.set(q.chapter, { id: q.chapter, name: chapterNames[q.chapter] ?? `第${q.chapter}章`, quests: [] });
    }
    map.get(q.chapter)!.quests.push(q);
  }
  return Array.from(map.values()).sort((a, b) => a.id - b.id);
});

const currentChapterId = computed(() => props.state.quests.currentChapter);

const currentChapter = computed(() =>
  chapters.value.find(c => c.id === currentChapterId.value)
);

const activeQuestId = computed(() => props.state.quests.activeQuestId);

const activeQuestConfig = computed(() => {
  if (!activeQuestId.value) return null;
  return allQuests.value.find(q => q.id === activeQuestId.value) ?? null;
});

const activeQuestProgress = computed(() => {
  if (!activeQuestId.value) return null;
  return props.state.quests.quests[activeQuestId.value] ?? null;
});

function getQuestStatus(questId: string) {
  return props.state.quests.quests[questId]?.status ?? 'locked';
}

function getQuestProgress(questId: string) {
  const q = props.state.quests.quests[questId];
  if (!q) return { current: 0, target: 0 };
  return { current: q.currentProgress, target: q.targetProgress };
}

/** 根据任务目标类型推断导航目标 */
function getNavigateRoute(quest: QuestEntry): string {
  const objType = quest.objectives[0]?.type ?? '';
  switch (objType) {
    case 'gather': return 'planet';
    case 'craft': return 'equipment';
    case 'equip': return 'equipment';
    case 'kill': return 'combat';
    case 'explore': return 'planet';
    case 'research': return 'tech';
    case 'produce': return 'production';
    default: return 'planet';
  }
}

const statusLabel: Record<string, string> = {
  locked: '🔒 未解锁',
  active: '🔵 进行中',
  completed: '✅ 已完成',
  claimed: '🎁 已领取',
  skipped: '🛠 调试跳过',
};

const statusClass: Record<string, string> = {
  locked: 'status-locked',
  active: 'status-active',
  completed: 'status-completed',
  claimed: 'status-claimed',
  skipped: 'status-skipped',
};
</script>

<template>
  <div class="panel quest-panel">
    <h2>📜 主线任务</h2>

    <!-- 当前任务追踪 -->
    <div v-if="activeQuestConfig && activeQuestProgress" class="active-quest">
      <div class="quest-header">
        <span class="chapter-name">{{ currentChapter?.name ?? '未知章节' }}</span>
        <span class="quest-name">{{ activeQuestConfig.name }}</span>
      </div>
      <div class="quest-desc">{{ activeQuestConfig.description }}</div>
      <div class="quest-progress">
        <div class="progress-bar">
          <div
            class="progress-fill"
            :style="{ width: (activeQuestProgress.currentProgress / activeQuestProgress.targetProgress * 100) + '%' }"
          ></div>
        </div>
        <span class="progress-text">{{ activeQuestProgress.currentProgress }} / {{ activeQuestProgress.targetProgress }}</span>
      </div>
      <div class="quest-rewards">
        <span class="rewards-label">奖励：</span>
        <span v-if="activeQuestConfig.rewards.starCoins" class="reward-item">💰{{ activeQuestConfig.rewards.starCoins }}</span>
        <span v-if="activeQuestConfig.rewards.spiritStones" class="reward-item">💎{{ activeQuestConfig.rewards.spiritStones }}</span>
        <span v-for="(amount, itemId) in (activeQuestConfig.rewards.items ?? {})" :key="itemId" class="reward-item">
          {{ itemId }}×{{ amount }}
        </span>
      </div>
      <div class="quest-actions">
        <button
          v-if="activeQuestProgress.status === 'completed'"
          class="btn btn-claim"
          @click="emit('claim', activeQuestId!)"
        >
          🎁 领取奖励
        </button>
        <button
          v-if="activeQuestProgress.status === 'active' && activeQuestConfig"
          class="btn btn-go"
          @click="emit('navigate', getNavigateRoute(activeQuestConfig))"
        >
          📍 前往
        </button>
      </div>
    </div>

    <div v-else-if="!activeQuestId" class="no-quest">
      暂无进行中的任务
    </div>

    <!-- 章节列表 -->
    <div class="chapters">
      <div v-for="chapter in chapters" :key="chapter.id" class="chapter-section">
        <div class="chapter-title" :class="{ current: chapter.id === currentChapterId }">
          第{{ chapter.id }}章：{{ chapter.name }}
        </div>
        <div class="quest-list">
          <div
            v-for="quest in chapter.quests"
            :key="quest.id"
            class="quest-item"
            :class="statusClass[getQuestStatus(quest.id)]"
          >
            <div class="quest-info">
              <span class="quest-name-sm">{{ quest.name }}</span>
              <span class="quest-status">{{ statusLabel[getQuestStatus(quest.id)] }}</span>
            </div>
            <div v-if="getQuestStatus(quest.id) === 'active'" class="quest-progress-sm">
              {{ getQuestProgress(quest.id).current }} / {{ getQuestProgress(quest.id).target }}
            </div>
            <button
              v-if="getQuestStatus(quest.id) === 'locked' && chapter.id <= currentChapterId"
              class="btn btn-accept"
              @click="emit('accept', quest.id)"
            >
              接受
            </button>
            <button
              v-if="getQuestStatus(quest.id) === 'completed'"
              class="btn btn-claim-sm"
              @click="emit('claim', quest.id)"
            >
              领取
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.quest-panel { padding: 16px; }
.active-quest { background: var(--bg-info); border: 1px solid var(--btn-primary-hover); border-radius: 8px; padding: 16px; margin-bottom: 16px; }
.quest-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.chapter-name { font-size: 12px; color: var(--accent-blue-light); background: var(--btn-primary); padding: 2px 8px; border-radius: 4px; }
.quest-name { font-size: 16px; font-weight: 600; }
.quest-desc { font-size: 13px; color: var(--text-dim); margin-bottom: 12px; }
.quest-progress { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.progress-bar { flex: 1; height: 8px; background: var(--border-subtle); border-radius: 4px; overflow: hidden; }
.progress-fill { height: 100%; background: linear-gradient(90deg, var(--btn-primary-hover), var(--accent-blue)); transition: width 0.3s; }
.progress-text { font-size: 13px; color: var(--text-dim); min-width: 60px; text-align: right; }
.quest-rewards { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
.rewards-label { font-size: 13px; color: var(--text-dimmer); }
.reward-item { font-size: 12px; color: var(--color-warning); background: var(--bg-warning); padding: 2px 6px; border-radius: 4px; }
.quest-actions { display: flex; gap: 8px; }
.btn-go { background: var(--btn-primary); color: #fff; padding: 6px 12px; border: none; border-radius: 4px; cursor: pointer; font-size: 13px; }
.btn-go:hover { background: var(--btn-primary-hover); }
.no-quest { text-align: center; color: var(--text-dimmest); padding: 24px 0; }
.chapters { display: flex; flex-direction: column; gap: 16px; }
.chapter-section { background: var(--bg-body); border-radius: 8px; overflow: hidden; }
.chapter-title { padding: 10px 16px; font-weight: 600; background: var(--bg-card-alt); border-bottom: 1px solid var(--border-subtle); }
.chapter-title.current { color: var(--accent-blue); }
.quest-list { padding: 8px; }
.quest-item { display: flex; align-items: center; gap: 8px; padding: 8px; border-radius: 4px; margin-bottom: 4px; }
.quest-item.status-locked { opacity: 0.5; }
.quest-item.status-active { background: rgba(25, 118, 210, 0.1); }
.quest-item.status-completed { background: rgba(76, 175, 80, 0.1); }
.quest-item.status-claimed { opacity: 0.6; }
.quest-info { flex: 1; display: flex; align-items: center; gap: 8px; }
.quest-name-sm { font-size: 14px; }
.quest-status { font-size: 12px; color: var(--text-dimmer); }
.quest-progress-sm { font-size: 12px; color: var(--text-dim); }
.btn { padding: 4px 10px; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
.btn-accept { background: var(--btn-primary); color: #fff; }
.btn-accept:hover { background: var(--btn-primary-hover); }
.btn-claim { background: var(--color-gold-warm); color: var(--bg-body); font-weight: 600; padding: 8px 16px; font-size: 14px; }
.btn-claim:hover { background: var(--color-gold-hover); }
.btn-claim-sm { background: var(--color-gold-warm); color: var(--bg-body); font-weight: 600; }
.btn-claim-sm:hover { background: var(--color-gold-hover); }
</style>
