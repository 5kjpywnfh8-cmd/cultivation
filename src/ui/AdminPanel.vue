<script setup lang="ts">
/**
 * 管理员面板 UI
 *
 * 快捷键 ~ 或顶栏按钮打开。
 * 提供资源添加、境界跳过、解锁、重置等测试功能。
 */
import { computed, ref } from 'vue';
import type { AdminSystem } from '../systems/AdminSystem';

const props = defineProps<{
  adminSystem: AdminSystem;
}>();

const emit = defineEmits<{
  execute: [commandId: string];
  close: [];
}>();

const selectedCategory = ref('resource');

const CATEGORY_LABELS: Record<string, string> = {
  resource: '💰 资源',
  realm: '👤 境界',
  unlock: '🔓 解锁',
  combat: '⚔ 战斗',
  reset: '🔄 重置',
  debug: '🐛 调试',
};

const categories = computed(() => props.adminSystem.getCommandsByCategory());

const currentCommands = computed(() => {
  return categories.value[selectedCategory.value] ?? [];
});

function handleExecute(commandId: string) {
  emit('execute', commandId);
}

function handleClose() {
  emit('close');
}
</script>

<template>
  <div class="admin-overlay" @click.self="handleClose">
    <div class="admin-panel">
      <div class="admin-header">
        <h2>🛠 管理员模式</h2>
        <button class="btn-close" @click="handleClose">✕</button>
      </div>

      <!-- 分类标签 -->
      <div class="category-tabs">
        <button
          v-for="(label, key) in CATEGORY_LABELS"
          :key="key"
          class="category-tab"
          :class="{ active: selectedCategory === key }"
          @click="selectedCategory = key"
        >
          {{ label }}
        </button>
      </div>

      <!-- 命令列表 -->
      <div class="command-list">
        <div
          v-for="cmd in currentCommands"
          :key="cmd.id"
          class="command-item"
        >
          <div class="command-info">
            <span class="command-name">{{ cmd.name }}</span>
            <span class="command-desc">{{ cmd.description }}</span>
          </div>
          <button
            class="btn btn-execute"
            :class="{ danger: cmd.category === 'reset' }"
            @click="handleExecute(cmd.id)"
          >
            执行
          </button>
        </div>
      </div>

      <div class="admin-footer">
        <span class="admin-hint">按 ` 键关闭</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
}

.admin-panel {
  background: var(--bg-body);
  border: 2px solid var(--color-danger);
  border-radius: 12px;
  width: 500px;
  max-width: 90vw;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.8);
}

.admin-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid var(--border-default);
}

.admin-header h2 {
  color: var(--color-danger);
  font-size: 18px;
}

.btn-close {
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
}

.btn-close:hover {
  color: var(--color-danger);
}

.category-tabs {
  display: flex;
  gap: 4px;
  padding: 12px 16px;
  overflow-x: auto;
  border-bottom: 1px solid var(--border-default);
}

.category-tab {
  padding: 6px 12px;
  background: var(--border-default);
  border: 1px solid var(--border-alt);
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  white-space: nowrap;
  font-size: 13px;
}

.category-tab.active {
  background: var(--color-danger);
  color: #fff;
  border-color: var(--color-danger);
}

.command-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.command-item {
  background: var(--bg-card);
  padding: 12px;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.command-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.command-name {
  font-size: 14px;
  color: var(--text-light);
  font-weight: bold;
}

.command-desc {
  font-size: 12px;
  color: var(--text-secondary);
}

.btn-execute {
  padding: 6px 16px;
  background: var(--bg-success-strong);
  border: 1px solid var(--accent-cyan);
  border-radius: 4px;
  color: var(--accent-cyan);
  cursor: pointer;
  font-size: 13px;
  white-space: nowrap;
}

.btn-execute:hover {
  background: var(--bg-success-stronger);
}

.btn-execute.danger {
  background: var(--bg-danger-strong);
  border-color: var(--color-danger);
  color: var(--color-danger);
}

.btn-execute.danger:hover {
  background: var(--bg-danger-stronger);
}

.admin-footer {
  padding: 12px 16px;
  border-top: 1px solid var(--border-default);
  text-align: center;
}

.admin-hint {
  font-size: 12px;
  color: var(--border-alt);
}
</style>
