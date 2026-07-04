<script setup lang="ts">
/**
 * 战斗日志面板（结构化版）
 *
 * 消费 CombatSystem.structuredLog（CombatLogEntry[]），展示战斗过程记录。
 * 支持按类型过滤（伤害/暴击/闪避/技能/状态/掉落/治疗/胜利/失败/信息），
 * 自动滚动到最新条目，可折叠。
 *
 * 设计参考：06-战斗与Boss系统.md
 */
import { ref, computed, watch, nextTick } from 'vue';
import type { CombatLogEntry, CombatLogType } from '../systems/CombatSystem';
import { displayValue } from '../utils/ScientificNumber';

const props = defineProps<{
  /** 结构化战斗日志（来自 CombatSystem.structuredLog） */
  log: CombatLogEntry[];
  /** 最大显示条数，默认 200 */
  maxEntries?: number;
}>();

// ---- 折叠 / 过滤状态 ----
const collapsed = ref(false);
const autoScroll = ref(true);
const activeFilter = ref<CombatLogType | 'all'>('all');
const logContainer = ref<HTMLDivElement | null>(null);

// ---- 类型元数据 ----
const TYPE_LABELS: Record<string, string> = {
  all: '全部',
  damage: '伤害',
  crit: '暴击',
  dodge: '闪避',
  skill: '技能',
  status: '状态',
  drop: '掉落',
  heal: '治疗',
  victory: '胜利',
  defeat: '失败',
  info: '信息',
};

const TYPE_COLORS: Record<string, string> = {
  damage: 'var(--color-danger-light, #ff6b6b)',
  crit: 'var(--color-warning, #ffd93d)',
  dodge: 'var(--accent-cyan, #64ffda)',
  skill: 'var(--accent-orange, #ff9f43)',
  status: 'var(--quality-epic, #a855f7)',
  drop: 'var(--color-gold, #f0c040)',
  heal: 'var(--color-success, #4ecdc4)',
  victory: 'var(--color-success, #6bcb77)',
  defeat: 'var(--color-danger, #ff4444)',
  info: 'var(--text-secondary, #8892b0)',
};

const TYPE_ICONS: Record<string, string> = {
  damage: '⚔',
  crit: '💥',
  dodge: '💨',
  skill: '✨',
  status: '🔮',
  drop: '🎁',
  heal: '💚',
  victory: '🏆',
  defeat: '💀',
  info: 'ℹ',
};

// ---- 过滤后的日志（最新在后） ----
const filteredEntries = computed(() => {
  const src = props.log;
  const filtered = activeFilter.value === 'all'
    ? src
    : src.filter(e => e.type === activeFilter.value);
  // 限制显示条数，取尾部（最新）
  const max = props.maxEntries ?? 200;
  return filtered.slice(-max);
});

/** 各类型在当前日志中的计数 */
const typeCounts = computed(() => {
  const counts: Record<string, number> = { all: props.log.length };
  for (const entry of props.log) {
    counts[entry.type] = (counts[entry.type] ?? 0) + 1;
  }
  return counts;
});

/** 有数据的过滤器列表 */
const filterKeys = computed(() => {
  const keys: string[] = ['all'];
  const order: CombatLogType[] = ['damage', 'crit', 'dodge', 'skill', 'status', 'drop', 'heal', 'victory', 'defeat', 'info'];
  for (const key of order) {
    if (typeCounts.value[key]) keys.push(key);
  }
  return keys;
});

// ---- 自动滚动 ----
watch(() => props.log.length, () => {
  if (!autoScroll.value) return;
  nextTick(() => {
    if (logContainer.value) {
      logContainer.value.scrollTop = logContainer.value.scrollHeight;
    }
  });
});

function onScroll() {
  if (!logContainer.value) return;
  const { scrollTop, scrollHeight, clientHeight } = logContainer.value;
  // 距底部 30px 以内视为"在底部"
  autoScroll.value = scrollHeight - scrollTop - clientHeight < 30;
}

function scrollToBottom() {
  autoScroll.value = true;
  nextTick(() => {
    if (logContainer.value) {
      logContainer.value.scrollTop = logContainer.value.scrollHeight;
    }
  });
}

// ---- 格式化 ----
function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
}

/** 渲染一条日志的核心内容（高亮数值和名称） */
function renderEntry(entry: CombatLogEntry): string {
  return entry.message;
}
</script>

<template>
  <div class="combat-log" :class="{ collapsed }">
    <!-- 头部：标题 + 折叠 -->
    <div class="log-header" @click="collapsed = !collapsed">
      <span class="log-title">战斗日志</span>
      <span class="log-count" v-if="log.length > 0">{{ log.length }}</span>
      <span class="log-toggle">{{ collapsed ? '▼' : '▲' }}</span>
    </div>

    <div v-show="!collapsed" class="log-body">
      <!-- 过滤器 -->
      <div class="log-filters">
        <button
          v-for="key in filterKeys"
          :key="key"
          class="filter-btn"
          :class="{ active: activeFilter === key }"
          :style="activeFilter === key ? { borderColor: TYPE_COLORS[key] ?? 'var(--text-secondary)', color: TYPE_COLORS[key] ?? 'var(--text-secondary)' } : {}"
          :title="TYPE_LABELS[key] ?? key"
          @click="activeFilter = key as CombatLogType | 'all'"
        >
          <span class="filter-icon">{{ TYPE_ICONS[key] ?? '•' }}</span>
          <span class="filter-label">{{ TYPE_LABELS[key] ?? key }}</span>
          <span class="filter-count" v-if="typeCounts[key]">{{ typeCounts[key] }}</span>
        </button>
      </div>

      <!-- 日志列表 -->
      <div
        ref="logContainer"
        class="log-list"
        @scroll="onScroll"
      >
        <div
          v-for="entry in filteredEntries"
          :key="entry.id"
          class="log-entry"
          :class="[`type-${entry.type}`]"
        >
          <span class="entry-time">{{ formatTime(entry.timestamp) }}</span>
          <span
            class="entry-icon"
            :style="{ color: TYPE_COLORS[entry.type] ?? 'var(--text-secondary)' }"
          >{{ TYPE_ICONS[entry.type] ?? '•' }}</span>
          <span class="entry-msg" :style="{ color: TYPE_COLORS[entry.type] ?? 'var(--text-light)' }">
            {{ renderEntry(entry) }}
          </span>
          <span v-if="entry.value != null" class="entry-value" :style="{ color: TYPE_COLORS[entry.type] ?? 'var(--text-light)' }">
            {{ displayValue(entry.value) }}
          </span>
        </div>

        <div v-if="filteredEntries.length === 0" class="log-empty">
          暂无战斗日志
        </div>
      </div>

      <!-- 底部：滚动到底部按钮 -->
      <div v-if="!autoScroll && log.length > 0" class="log-scroll-hint" @click="scrollToBottom">
        ↓ 有新日志
      </div>
    </div>
  </div>
</template>

<style scoped>
.combat-log {
  background: var(--bg-body, #1a1a2e);
  border: 1px solid var(--border-default, #2a2a4a);
  border-radius: 8px;
  overflow: hidden;
  max-width: 100%;
}

/* ---- 头部 ---- */
.log-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: var(--bg-header, #16162a);
  cursor: pointer;
  user-select: none;
}

.log-header:hover {
  background: var(--bg-card, #22223a);
}

.log-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-light, #e0e0e0);
}

.log-count {
  font-size: 11px;
  color: var(--text-muted, #555);
  margin-left: 6px;
  background: var(--bg-card, #22223a);
  padding: 1px 6px;
  border-radius: 10px;
}

.log-toggle {
  font-size: 12px;
  color: var(--text-secondary, #888);
}

/* ---- 过滤器 ---- */
.log-filters {
  display: flex;
  gap: 4px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--border-default, #2a2a4a);
  flex-wrap: wrap;
  row-gap: 4px;
}

.filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  background: transparent;
  border: 1px solid var(--border-default, #2a2a4a);
  border-radius: 4px;
  color: var(--text-secondary, #888);
  cursor: pointer;
  font-size: 12px;
  transition: all 0.15s;
  line-height: 1.5;
}

.filter-btn:hover {
  background: rgba(255, 255, 255, 0.05);
}

.filter-btn.active {
  font-weight: 600;
  background: rgba(255, 255, 255, 0.06);
}

.filter-icon {
  font-size: 11px;
}

.filter-label {
  font-size: 11px;
}

.filter-count {
  font-size: 10px;
  opacity: 0.6;
  margin-left: 1px;
}

/* ---- 日志列表 ---- */
.log-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 10px;
  max-height: 260px;
  scroll-behavior: smooth;
}

.log-entry {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 3px 0 3px 6px;
  border-left: 2px solid var(--border-default, #2a2a4a);
  font-size: 12px;
  line-height: 1.5;
  transition: background 0.1s;
}

.log-entry:hover {
  background: rgba(255, 255, 255, 0.02);
}

.log-entry.type-victory {
  border-left-color: var(--color-success, #6bcb77);
  background: rgba(107, 203, 119, 0.04);
}

.log-entry.type-defeat {
  border-left-color: var(--color-danger, #ff4444);
  background: rgba(255, 68, 68, 0.04);
}

.log-entry.type-crit {
  border-left-color: var(--color-warning, #ffd93d);
}

.log-entry.type-drop {
  border-left-color: var(--color-gold, #f0c040);
  background: rgba(240, 192, 64, 0.04);
}

.entry-time {
  color: var(--text-muted, #555);
  white-space: nowrap;
  flex-shrink: 0;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.entry-icon {
  flex-shrink: 0;
  font-size: 11px;
  width: 14px;
  text-align: center;
}

.entry-msg {
  color: var(--text-light, #e0e0e0);
  flex: 1;
  min-width: 0;
  word-break: break-all;
}

.entry-value {
  flex-shrink: 0;
  font-weight: 600;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.log-empty {
  text-align: center;
  padding: 24px 12px;
  color: var(--text-muted, #555);
  font-size: 13px;
}

/* ---- 滚动提示 ---- */
.log-scroll-hint {
  text-align: center;
  padding: 4px;
  font-size: 12px;
  color: var(--accent-cyan, #64ffda);
  cursor: pointer;
  border-top: 1px solid var(--border-default, #2a2a4a);
  background: var(--bg-header, #16162a);
}

.log-scroll-hint:hover {
  background: var(--bg-card, #22223a);
}

/* ---- 折叠态 ---- */
.collapsed .log-body {
  display: none;
}
</style>
