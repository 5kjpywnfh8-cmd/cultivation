<script setup lang="ts">
/**
 * 战斗日志面板
 *
 * 可折叠的日志面板，显示战斗事件（伤害/暴击/闪避/胜利/失败）。
 * 支持过滤和自动滚动。
 */
import { ref, computed, watch, nextTick } from 'vue';

interface LogEntry {
  id: number;
  time: number;
  message: string;
  type: 'damage' | 'crit' | 'dodge' | 'victory' | 'defeat' | 'info' | 'heal';
}

const props = defineProps<{
  logs: string[];
}>();

const collapsed = ref(false);
const filter = ref<string>('all');
const logContainer = ref<HTMLDivElement | null>(null);

let logId = 0;
const entries = ref<LogEntry[]>([]);

/** 根据消息内容推断日志类型 */
function inferType(msg: string): LogEntry['type'] {
  if (msg.includes('暴击')) return 'crit';
  if (msg.includes('闪避')) return 'dodge';
  if (msg.includes('被') && msg.includes('击败')) return 'defeat'; // 必须在 victory 之前
  if (msg.includes('击败') || msg.includes('通关')) return 'victory';
  if (msg.includes('未能')) return 'defeat'; // 超时失败
  if (msg.includes('恢复') || msg.includes('治疗')) return 'heal';
  if (msg.includes('造成') || msg.includes('攻击')) return 'damage';
  return 'info';
}

/** 类型标签 */
const TYPE_LABELS: Record<string, string> = {
  all: '全部',
  damage: '伤害',
  crit: '暴击',
  dodge: '闪避',
  victory: '胜利',
  defeat: '失败',
  heal: '治疗',
  info: '信息',
};

/** 类型颜色 */
const TYPE_COLORS: Record<string, string> = {
  damage: '#ff6b6b',
  crit: '#ffd93d',
  dodge: '#64ffda',
  victory: '#6bcb77',
  defeat: '#ff4444',
  heal: '#4ecdc4',
  info: '#8892b0',
};

/** 过滤后的日志 */
const filteredEntries = computed(() => {
  if (filter.value === 'all') return entries.value;
  return entries.value.filter(e => e.type === filter.value);
});

/** 监听日志变化 */
watch(() => props.logs, (newLogs) => {
  // 日志被外部清空或缩短时，重新同步
  if (newLogs.length < entries.value.length) {
    entries.value = newLogs.map(msg => ({
      id: ++logId,
      time: Date.now(),
      message: msg,
      type: inferType(msg),
    }));
    return;
  }

  if (newLogs.length === 0) return;

  // 只处理新增的日志
  const newCount = newLogs.length - entries.value.length;
  if (newCount <= 0) return;

  const newEntries = newLogs.slice(0, newCount).map(msg => ({
    id: ++logId,
    time: Date.now(),
    message: msg,
    type: inferType(msg),
  }));

  entries.value = [...newEntries, ...entries.value].slice(0, 100);

  // 自动滚动
  nextTick(() => {
    if (logContainer.value) {
      logContainer.value.scrollTop = 0;
    }
  });
}, { immediate: true });

/** 清空日志 */
function clearLogs() {
  entries.value = [];
}

/** 格式化时间 */
function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
}
</script>

<template>
  <div class="combat-log" :class="{ collapsed }">
    <div class="log-header" @click="collapsed = !collapsed">
      <span class="log-title">📋 战斗日志</span>
      <span class="log-toggle">{{ collapsed ? '▼' : '▲' }}</span>
    </div>

    <div v-show="!collapsed" class="log-body">
      <!-- 过滤器 -->
      <div class="log-filters">
        <button
          v-for="(label, key) in TYPE_LABELS"
          :key="key"
          class="filter-btn"
          :class="{ active: filter === key }"
          :style="filter === key ? { borderColor: TYPE_COLORS[key] ?? '#8892b0', color: TYPE_COLORS[key] ?? '#8892b0' } : {}"
          @click="filter = key"
        >
          {{ label }}
        </button>
        <button class="filter-btn clear-btn" @click="clearLogs">清空</button>
      </div>

      <!-- 日志列表 -->
      <div ref="logContainer" class="log-list">
        <div
          v-for="entry in filteredEntries"
          :key="entry.id"
          class="log-entry"
          :style="{ borderLeftColor: TYPE_COLORS[entry.type] ?? '#8892b0' }"
        >
          <span class="log-time">{{ formatTime(entry.time) }}</span>
          <span class="log-msg" :style="{ color: TYPE_COLORS[entry.type] ?? '#e0e0e0' }">
            {{ entry.message }}
          </span>
        </div>

        <div v-if="filteredEntries.length === 0" class="log-empty">
          暂无战斗日志
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.combat-log {
  background: var(--bg-body);
  border: 1px solid var(--border-default);
  border-radius: 8px;
  overflow: hidden;
  max-width: 100%;
}

.log-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: var(--bg-header);
  cursor: pointer;
  user-select: none;
}

.log-header:hover {
  background: var(--bg-card);
}

.log-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-light);
}

.log-toggle {
  font-size: 12px;
  color: var(--text-secondary);
}

.log-body {
  max-height: 300px;
  display: flex;
  flex-direction: column;
}

.log-filters {
  display: flex;
  gap: 4px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--border-default);
  flex-wrap: wrap;
}

.filter-btn {
  padding: 2px 8px;
  background: transparent;
  border: 1px solid var(--border-default);
  border-radius: 4px;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 12px;
  transition: all 0.2s;
}

.filter-btn:hover {
  background: rgba(255, 255, 255, 0.05);
}

.filter-btn.active {
  font-weight: bold;
}

.clear-btn {
  margin-left: auto;
  color: var(--color-danger);
  border-color: var(--color-danger)40;
}

.log-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px 12px;
  max-height: 220px;
}

.log-entry {
  display: flex;
  gap: 8px;
  padding: 3px 0 3px 8px;
  border-left: 2px solid var(--text-secondary);
  font-size: 12px;
  line-height: 1.4;
}

.log-time {
  color: var(--text-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.log-msg {
  color: var(--text-light);
}

.log-empty {
  text-align: center;
  padding: 20px;
  color: var(--text-muted);
  font-size: 13px;
}

.collapsed .log-body {
  display: none;
}
</style>
