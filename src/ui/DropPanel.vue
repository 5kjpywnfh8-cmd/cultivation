<script setup lang="ts">
/**
 * 掉落展示面板
 *
 * 显示最近战斗的掉落物品列表，
 * 含品质颜色标记、掉落历史记录、一键收取。
 */
import { computed, ref } from 'vue';
import type { PlayerState } from '../core/GameState';

const props = defineProps<{
  state: PlayerState;
}>();

const emit = defineEmits<{
  clearDrops: [];
}>();

/** 品质→颜色映射 */
const QUALITY_COLORS: Record<string, string> = {
  common: '#d0d0d0', fine: '#4ade80', rare: '#60a5fa',
  epic: '#a78bfa', legendary: '#fbbf24',
};

/** 品质→中文名 */
const QUALITY_NAMES: Record<string, string> = {
  common: '普通', fine: '精良', rare: '稀有',
  epic: '史诗', legendary: '传说',
};

/** 掉落记录 */
interface DropRecord {
  id: string;
  name: string;
  amount: number;
  quality: string;
  time: number;
}

/** 当前掉落（从 combat state 读取） */
const currentDrops = computed<DropRecord[]>(() => {
  const lastDrop = props.state.combat.lastDropItems;
  if (!lastDrop || lastDrop.length === 0) return [];

  return lastDrop.map(item => ({
    id: item.itemId,
    name: item.itemName,
    amount: item.quantity,
    quality: item.quality ?? 'common',
    time: Date.now(),
  }));
});

/** 历史记录 */
const dropHistory = ref<DropRecord[]>([]);
const showHistory = ref(false);

/** 是否有掉落 */
const hasDrops = computed(() => currentDrops.value.length > 0);

/** 记录当前掉落到历史 */
function recordToHistory() {
  if (currentDrops.value.length === 0) return;
  for (const drop of currentDrops.value) {
    dropHistory.value.unshift({ ...drop });
  }
  // 保留最近 10 条
  if (dropHistory.value.length > 10) {
    dropHistory.value = dropHistory.value.slice(0, 10);
  }
}

/** 一键收取 */
function collectAll() {
  if (currentDrops.value.length === 0) return;
  recordToHistory();
  emit('clearDrops');
}

/** 格式化时间 */
function fmtTime(ts: number): string {
  const sec = Math.floor((Date.now() - ts) / 1000);
  if (sec < 60) return `${sec}秒前`;
  if (sec < 3600) return `${Math.floor(sec / 60)}分前`;
  return `${Math.floor(sec / 3600)}小时前`;
}
</script>

<template>
  <div class="drop-panel">
    <div class="drop-header">
      <h3>🎁 掉落记录</h3>
      <button class="btn-toggle-history" @click="showHistory = !showHistory">
        {{ showHistory ? '当前掉落' : '历史记录' }}
      </button>
    </div>

    <!-- 当前掉落 -->
    <div v-if="!showHistory" class="drop-current">
      <div v-if="hasDrops" class="drop-items">
        <div
          v-for="(item, i) in currentDrops"
          :key="i"
          class="drop-item"
          :style="{ borderLeftColor: QUALITY_COLORS[item.quality] ?? '#aaa' }"
        >
          <span class="drop-quality" :style="{ color: QUALITY_COLORS[item.quality] ?? '#aaa' }">
            {{ QUALITY_NAMES[item.quality] ?? '普通' }}
          </span>
          <span class="drop-name">{{ item.name }}</span>
          <span class="drop-amount">×{{ item.amount }}</span>
        </div>
      </div>
      <div v-else class="drop-empty">
        <p>暂无掉落记录</p>
        <p class="hint">击败怪物后掉落物品将显示在这里</p>
      </div>

      <button
        v-if="hasDrops"
        class="btn-collect"
        @click="collectAll"
      >
        📥 一键收取（{{ currentDrops.length }} 件）
      </button>
    </div>

    <!-- 历史记录 -->
    <div v-else class="drop-history">
      <div v-if="dropHistory.length > 0" class="drop-items">
        <div
          v-for="(item, i) in dropHistory"
          :key="'h' + i"
          class="drop-item"
          :style="{ borderLeftColor: QUALITY_COLORS[item.quality] ?? '#aaa' }"
        >
          <span class="drop-quality" :style="{ color: QUALITY_COLORS[item.quality] ?? '#aaa' }">
            {{ QUALITY_NAMES[item.quality] ?? '普通' }}
          </span>
          <span class="drop-name">{{ item.name }}</span>
          <span class="drop-amount">×{{ item.amount }}</span>
          <span class="drop-time">{{ fmtTime(item.time) }}</span>
        </div>
      </div>
      <div v-else class="drop-empty">
        <p>暂无历史记录</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.drop-panel {
  padding: 16px;
  color: var(--text, #eee);
}

.drop-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}
.drop-header h3 {
  margin: 0;
  font-size: 16px;
}

.btn-toggle-history {
  background: var(--btn-bg, #444);
  border: 1px solid var(--btn-border, #666);
  color: var(--text, #eee);
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
}
.btn-toggle-history:hover {
  background: var(--btn-hover-bg, #555);
}

.drop-items {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.drop-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: var(--item-bg, rgba(255,255,255,0.04));
  border-radius: 6px;
  border-left: 3px solid;
}

.drop-quality {
  font-size: 11px;
  font-weight: 600;
  width: 40px;
  flex-shrink: 0;
}

.drop-name {
  flex: 1;
  font-size: 14px;
}

.drop-amount {
  font-size: 13px;
  color: var(--text-muted, #aaa);
}

.drop-time {
  font-size: 11px;
  color: var(--text-muted, #888);
  width: 60px;
  text-align: right;
}

.drop-empty {
  text-align: center;
  padding: 40px 20px;
  color: var(--text-muted, #999);
}
.drop-empty .hint {
  font-size: 12px;
  margin-top: 4px;
  opacity: 0.7;
}

.btn-collect {
  width: 100%;
  margin-top: 16px;
  padding: 10px;
  background: var(--accent, #e8b84b);
  color: #1a1a2e;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s;
}
.btn-collect:hover {
  opacity: 0.85;
}
</style>
