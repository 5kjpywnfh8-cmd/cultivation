<script setup lang="ts">
/**
 * 全流程试玩测试面板 UI
 *
 * 显示测试进度、阶段状态、问题列表和测试报告。
 * 任务ID：4.7.8
 */
import { computed, ref, onMounted, onUnmounted } from 'vue';
import type { PlaytestSystem, TestPhase, TestIssue } from '../systems/PlaytestSystem';

const props = defineProps<{
  playtestSystem: PlaytestSystem;
}>();

const emit = defineEmits<{
  close: [];
}>();

// ==================== 状态 ====================

const currentTab = ref<'progress' | 'issues' | 'report'>('progress');
const showExportMenu = ref(false);

// ==================== 计算属性 ====================

const status = computed(() => props.playtestSystem.status);
const currentPhase = computed(() => props.playtestSystem.currentPhase);
const phaseProgress = computed(() => props.playtestSystem.getPhaseProgress());
const totalDuration = computed(() => props.playtestSystem.getTotalDuration());
const phaseResults = computed(() => props.playtestSystem.phaseResults);
const issues = computed(() => props.playtestSystem.issues);
const report = computed(() => props.playtestSystem.report);

/** 当前阶段名称 */
const currentPhaseName = computed(() => {
  const names: Record<TestPhase, string> = {
    tutorial: '新手引导',
    chapter1: '第一章：玄铁星',
    chapter2: '第二章：深层矿脉',
    chapter3: '第三章：灵植星',
    chapter4: '第四章：幽冥星',
    chapter5: '第五章：金丹修炼',
    chapter6: '第六章：深渊',
    chapter7: '第七章：化神之路',
    chapter8: '第八章：渡劫',
    endless: '无尽模式',
    completed: '通关完成',
  };
  return names[currentPhase.value] ?? currentPhase.value;
});

/** 状态标签 */
const statusLabel = computed(() => {
  const labels: Record<string, string> = {
    idle: '未开始',
    running: '测试中',
    paused: '已暂停',
    completed: '已完成',
    failed: '失败',
  };
  return labels[status.value] ?? status.value;
});

/** 状态颜色 */
const statusColor = computed(() => {
  const colors: Record<string, string> = {
    idle: '#909399',
    running: '#409eff',
    paused: '#e6a23c',
    completed: '#67c23a',
    failed: '#f56c6c',
  };
  return colors[status.value] ?? '#909399';
});

/** 问题统计 */
const issueStats = computed(() => {
  const stats = { critical: 0, error: 0, warning: 0, info: 0 };
  for (const issue of issues.value) {
    stats[issue.severity]++;
  }
  return stats;
});

/** 按阶段分组的问题 */
const issuesByPhase = computed(() => {
  const grouped: Record<TestPhase, TestIssue[]> = {} as any;
  for (const issue of issues.value) {
    if (!grouped[issue.phase]) {
      grouped[issue.phase] = [];
    }
    grouped[issue.phase].push(issue);
  }
  return grouped;
});

// ==================== 方法 ====================

/** 格式化时长 */
function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

/** 格式化日期 */
function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** 获取严重级别标签 */
function getSeverityLabel(severity: string): string {
  const labels: Record<string, string> = {
    critical: '严重',
    error: '错误',
    warning: '警告',
    info: '信息',
  };
  return labels[severity] ?? severity;
}

/** 获取严重级别颜色 */
function getSeverityColor(severity: string): string {
  const colors: Record<string, string> = {
    critical: '#f56c6c',
    error: '#f56c6c',
    warning: '#e6a23c',
    info: '#909399',
  };
  return colors[severity] ?? '#909399';
}

/** 获取类别标签 */
function getCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    balance: '平衡',
    progression: '进度',
    resource: '资源',
    combat: '战斗',
    ui: '界面',
    logic: '逻辑',
  };
  return labels[category] ?? category;
}

/** 获取阶段标签 */
function getPhaseLabel(phase: TestPhase): string {
  const labels: Record<TestPhase, string> = {
    tutorial: '新手',
    chapter1: '第一章',
    chapter2: '第二章',
    chapter3: '第三章',
    chapter4: '第四章',
    chapter5: '第五章',
    chapter6: '第六章',
    chapter7: '第七章',
    chapter8: '第八章',
    endless: '无尽',
    completed: '通关',
  };
  return labels[phase] ?? phase;
}

// ==================== 操作 ====================

function handleStart() {
  props.playtestSystem.startTest();
}

function handlePause() {
  if (status.value === 'running') {
    props.playtestSystem.pauseTest();
  } else {
    props.playtestSystem.resumeTest();
  }
}

function handleStop() {
  props.playtestSystem.stopTest();
}

function handleReset() {
  props.playtestSystem.reset();
}

function handleExportText() {
  const text = props.playtestSystem.exportReportAsText();
  downloadFile('playtest-report.txt', text, 'text/plain');
  showExportMenu.value = false;
}

function handleExportJson() {
  const json = props.playtestSystem.exportReportAsJson();
  downloadFile('playtest-report.json', json, 'application/json');
  showExportMenu.value = false;
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function handleClose() {
  emit('close');
}

// ==================== 定时刷新 ====================

const refreshTimer = ref<ReturnType<typeof setInterval> | null>(null);

onMounted(() => {
  refreshTimer.value = setInterval(() => {
    // 触发响应式更新
  }, 1000);
});

onUnmounted(() => {
  if (refreshTimer.value) {
    clearInterval(refreshTimer.value);
  }
});
</script>

<template>
  <div class="playtest-overlay" @click.self="handleClose">
    <div class="playtest-panel">
      <!-- 头部 -->
      <div class="panel-header">
        <h2>🎮 全流程试玩测试</h2>
        <div class="header-right">
          <div class="status-badge" :style="{ backgroundColor: statusColor }">
            {{ statusLabel }}
          </div>
          <button class="btn-close" @click="handleClose">✕</button>
        </div>
      </div>

      <!-- 控制栏 -->
      <div class="control-bar">
        <button
          v-if="status === 'idle'"
          class="btn btn-primary"
          @click="handleStart"
        >
          ▶ 开始测试
        </button>
        <button
          v-if="status === 'running' || status === 'paused'"
          class="btn btn-warning"
          @click="handlePause"
        >
          {{ status === 'running' ? '⏸ 暂停' : '▶ 继续' }}
        </button>
        <button
          v-if="status === 'running' || status === 'paused'"
          class="btn btn-danger"
          @click="handleStop"
        >
          ⏹ 停止
        </button>
        <button
          v-if="status === 'completed' || status === 'failed'"
          class="btn btn-secondary"
          @click="handleReset"
        >
          🔄 重置
        </button>

        <!-- 导出按钮 -->
        <div v-if="report" class="export-dropdown">
          <button class="btn btn-secondary" @click="showExportMenu = !showExportMenu">
            📥 导出报告
          </button>
          <div v-if="showExportMenu" class="export-menu">
            <button @click="handleExportText">📄 文本格式 (.txt)</button>
            <button @click="handleExportJson">📊 JSON格式 (.json)</button>
          </div>
        </div>

        <!-- 测试时长 -->
        <div v-if="status !== 'idle'" class="duration-display">
          ⏱ {{ formatDuration(totalDuration) }}
        </div>
      </div>

      <!-- 标签页 -->
      <div class="tab-bar">
        <button
          class="tab"
          :class="{ active: currentTab === 'progress' }"
          @click="currentTab = 'progress'"
        >
          进度
        </button>
        <button
          class="tab"
          :class="{ active: currentTab === 'issues' }"
          @click="currentTab = 'issues'"
        >
          问题
          <span v-if="issues.length > 0" class="badge">{{ issues.length }}</span>
        </button>
        <button
          class="tab"
          :class="{ active: currentTab === 'report' }"
          @click="currentTab = 'report'"
        >
          报告
        </button>
      </div>

      <!-- 内容区 -->
      <div class="content-area">
        <!-- 进度标签页 -->
        <div v-if="currentTab === 'progress'" class="tab-content">
          <!-- 当前阶段 -->
          <div v-if="status === 'running' || status === 'paused'" class="current-phase">
            <div class="phase-header">
              <h3>{{ currentPhaseName }}</h3>
              <span class="phase-progress">{{ (phaseProgress * 100).toFixed(1) }}%</span>
            </div>
            <div class="progress-bar">
              <div
                class="progress-fill"
                :style="{ width: `${phaseProgress * 100}%` }"
              ></div>
            </div>
          </div>

          <!-- 阶段列表 -->
          <div class="phase-list">
            <div
              v-for="(result, index) in phaseResults"
              :key="index"
              class="phase-item"
              :class="{ passed: result.passed, failed: !result.passed }"
            >
              <div class="phase-item-header">
                <span class="phase-name">{{ result.name }}</span>
                <span class="phase-duration">{{ formatDuration(result.duration) }}</span>
              </div>
              <div class="phase-details">
                <span>{{ result.startRealm }} → {{ result.endRealm }}</span>
                <span>任务: {{ result.questsCompleted }}</span>
                <span>Boss: {{ result.bossesKilled }}</span>
                <span>副本: {{ result.dungeonsCleared }}</span>
              </div>
              <div v-if="result.issues.length > 0" class="phase-issues">
                <span class="issue-count">{{ result.issues.length }} 个问题</span>
              </div>
            </div>
          </div>

          <!-- 空状态 -->
          <div v-if="status === 'idle'" class="empty-state">
            <p>点击"开始测试"启动全流程试玩测试</p>
            <p class="hint">测试将模拟从新手引导到通关的完整游戏流程</p>
          </div>
        </div>

        <!-- 问题标签页 -->
        <div v-if="currentTab === 'issues'" class="tab-content">
          <!-- 问题统计 -->
          <div class="issue-stats">
            <div class="stat-item critical">
              <span class="stat-value">{{ issueStats.critical }}</span>
              <span class="stat-label">严重</span>
            </div>
            <div class="stat-item error">
              <span class="stat-value">{{ issueStats.error }}</span>
              <span class="stat-label">错误</span>
            </div>
            <div class="stat-item warning">
              <span class="stat-value">{{ issueStats.warning }}</span>
              <span class="stat-label">警告</span>
            </div>
            <div class="stat-item info">
              <span class="stat-value">{{ issueStats.info }}</span>
              <span class="stat-label">信息</span>
            </div>
          </div>

          <!-- 问题列表 -->
          <div class="issue-list">
            <div
              v-for="(issue, index) in issues"
              :key="index"
              class="issue-item"
            >
              <div class="issue-header">
                <span
                  class="severity-badge"
                  :style="{ backgroundColor: getSeverityColor(issue.severity) }"
                >
                  {{ getSeverityLabel(issue.severity) }}
                </span>
                <span class="category-badge">{{ getCategoryLabel(issue.category) }}</span>
                <span class="phase-badge">{{ getPhaseLabel(issue.phase) }}</span>
                <span class="issue-time">{{ formatDate(issue.timestamp) }}</span>
              </div>
              <div class="issue-message">{{ issue.message }}</div>
              <div v-if="issue.detail" class="issue-detail">{{ issue.detail }}</div>
            </div>
          </div>

          <!-- 空状态 -->
          <div v-if="issues.length === 0" class="empty-state">
            <p>暂无问题记录</p>
          </div>
        </div>

        <!-- 报告标签页 -->
        <div v-if="currentTab === 'report'" class="tab-content">
          <div v-if="report" class="report-content">
            <!-- 总结卡片 -->
            <div class="summary-cards">
              <div class="summary-card">
                <div class="card-icon">⏱</div>
                <div class="card-content">
                  <div class="card-value">{{ formatDuration(report.summary.totalTime) }}</div>
                  <div class="card-label">总耗时</div>
                </div>
              </div>
              <div class="summary-card">
                <div class="card-icon">⭐</div>
                <div class="card-content">
                  <div class="card-value">{{ report.summary.balanceScore }}/100</div>
                  <div class="card-label">平衡评分</div>
                </div>
              </div>
              <div class="summary-card">
                <div class="card-icon">🎯</div>
                <div class="card-content">
                  <div class="card-value">{{ report.summary.finalRealm }} {{ report.summary.finalLevel }}</div>
                  <div class="card-label">最终境界</div>
                </div>
              </div>
              <div class="summary-card">
                <div class="card-icon">⚔</div>
                <div class="card-content">
                  <div class="card-value">{{ report.summary.totalBossesKilled }}</div>
                  <div class="card-label">Boss击杀</div>
                </div>
              </div>
            </div>

            <!-- 详细数据 -->
            <div class="report-details">
              <h3>详细数据</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">完成任务</span>
                  <span class="detail-value">{{ report.summary.totalQuestsCompleted }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">通关副本</span>
                  <span class="detail-value">{{ report.summary.totalDungeonsCleared }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">总击杀数</span>
                  <span class="detail-value">{{ report.summary.totalKills }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">最高伤害</span>
                  <span class="detail-value">{{ report.summary.highestDamage }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">严重问题</span>
                  <span class="detail-value" :class="{ 'text-danger': report.summary.criticalIssues > 0 }">
                    {{ report.summary.criticalIssues }}
                  </span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">警告数量</span>
                  <span class="detail-value" :class="{ 'text-warning': report.summary.warnings > 5 }">
                    {{ report.summary.warnings }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 阶段耗时图表 -->
            <div class="phase-chart">
              <h3>各阶段耗时</h3>
              <div class="chart-bars">
                <div
                  v-for="phase in report.phases"
                  :key="phase.phase"
                  class="chart-bar-item"
                >
                  <div class="bar-label">{{ getPhaseLabel(phase.phase) }}</div>
                  <div class="bar-container">
                    <div
                      class="bar-fill"
                      :style="{ width: `${(phase.duration / report.totalDuration) * 100}%` }"
                    ></div>
                  </div>
                  <div class="bar-value">{{ formatDuration(phase.duration) }}</div>
                </div>
              </div>
            </div>

            <!-- 问题分布 -->
            <div v-if="report.issues.length > 0" class="issue-distribution">
              <h3>问题分布</h3>
              <div class="distribution-grid">
                <div
                  v-for="(issues, phase) in issuesByPhase"
                  :key="phase"
                  class="distribution-item"
                >
                  <div class="distribution-header">
                    <span class="distribution-phase">{{ getPhaseLabel(phase as TestPhase) }}</span>
                    <span class="distribution-count">{{ issues.length }} 个问题</span>
                  </div>
                  <div class="distribution-issues">
                    <div
                      v-for="(issue, index) in issues.slice(0, 3)"
                      :key="index"
                      class="distribution-issue"
                    >
                      <span
                        class="mini-severity"
                        :style="{ backgroundColor: getSeverityColor(issue.severity) }"
                      ></span>
                      <span class="issue-text">{{ issue.message }}</span>
                    </div>
                    <div v-if="issues.length > 3" class="more-issues">
                      还有 {{ issues.length - 3 }} 个问题...
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 空状态 -->
          <div v-else class="empty-state">
            <p>测试完成后将显示报告</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.playtest-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.playtest-panel {
  background: #1a1a2e;
  border-radius: 12px;
  width: 90%;
  max-width: 900px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}

/* 头部 */
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #2a2a4a;
}

.panel-header h2 {
  margin: 0;
  font-size: 18px;
  color: #fff;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.status-badge {
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  color: #fff;
  font-weight: 500;
}

.btn-close {
  background: none;
  border: none;
  color: #909399;
  font-size: 18px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 4px;
}

.btn-close:hover {
  background: #2a2a4a;
  color: #fff;
}

/* 控制栏 */
.control-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid #2a2a4a;
  flex-wrap: wrap;
}

.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary {
  background: #409eff;
  color: #fff;
}

.btn-primary:hover {
  background: #66b1ff;
}

.btn-warning {
  background: #e6a23c;
  color: #fff;
}

.btn-warning:hover {
  background: #ebb563;
}

.btn-danger {
  background: #f56c6c;
  color: #fff;
}

.btn-danger:hover {
  background: #f78989;
}

.btn-secondary {
  background: #4a4a6a;
  color: #fff;
}

.btn-secondary:hover {
  background: #5a5a8a;
}

.export-dropdown {
  position: relative;
}

.export-menu {
  position: absolute;
  top: 100%;
  left: 0;
  background: #2a2a4a;
  border-radius: 6px;
  padding: 8px 0;
  min-width: 180px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 10;
}

.export-menu button {
  display: block;
  width: 100%;
  padding: 8px 16px;
  background: none;
  border: none;
  color: #fff;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.export-menu button:hover {
  background: #3a3a5a;
}

.duration-display {
  margin-left: auto;
  font-size: 16px;
  color: #409eff;
  font-weight: 500;
}

/* 标签页 */
.tab-bar {
  display: flex;
  border-bottom: 1px solid #2a2a4a;
}

.tab {
  flex: 1;
  padding: 12px;
  background: none;
  border: none;
  color: #909399;
  font-size: 14px;
  cursor: pointer;
  position: relative;
  transition: all 0.2s;
}

.tab:hover {
  color: #fff;
  background: #2a2a4a;
}

.tab.active {
  color: #409eff;
}

.tab.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: #409eff;
}

.badge {
  display: inline-block;
  padding: 2px 6px;
  background: #f56c6c;
  color: #fff;
  font-size: 11px;
  border-radius: 10px;
  margin-left: 4px;
}

/* 内容区 */
.content-area {
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;
}

.tab-content {
  min-height: 300px;
}

/* 当前阶段 */
.current-phase {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 16px;
}

.phase-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.phase-header h3 {
  margin: 0;
  font-size: 16px;
  color: #fff;
}

.phase-progress {
  font-size: 18px;
  font-weight: 600;
  color: #409eff;
}

.progress-bar {
  height: 8px;
  background: #3a3a5a;
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #409eff, #67c23a);
  border-radius: 4px;
  transition: width 0.3s ease;
}

/* 阶段列表 */
.phase-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.phase-item {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 12px 16px;
  border-left: 3px solid #909399;
}

.phase-item.passed {
  border-left-color: #67c23a;
}

.phase-item.failed {
  border-left-color: #f56c6c;
}

.phase-item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.phase-name {
  font-size: 14px;
  font-weight: 500;
  color: #fff;
}

.phase-duration {
  font-size: 13px;
  color: #909399;
}

.phase-details {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: #909399;
}

.phase-issues {
  margin-top: 8px;
}

.issue-count {
  font-size: 12px;
  color: #e6a23c;
}

/* 问题统计 */
.issue-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 16px;
}

.stat-item {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 12px;
  text-align: center;
}

.stat-value {
  display: block;
  font-size: 24px;
  font-weight: 600;
  color: #fff;
}

.stat-label {
  font-size: 12px;
  color: #909399;
}

.stat-item.critical .stat-value,
.stat-item.error .stat-value {
  color: #f56c6c;
}

.stat-item.warning .stat-value {
  color: #e6a23c;
}

.stat-item.info .stat-value {
  color: #909399;
}

/* 问题列表 */
.issue-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.issue-item {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 12px 16px;
}

.issue-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.severity-badge,
.category-badge,
.phase-badge {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  color: #fff;
}

.severity-badge {
  font-weight: 500;
}

.category-badge {
  background: #4a4a6a;
}

.phase-badge {
  background: #3a3a5a;
}

.issue-time {
  margin-left: auto;
  font-size: 11px;
  color: #909399;
}

.issue-message {
  font-size: 14px;
  color: #fff;
  margin-bottom: 4px;
}

.issue-detail {
  font-size: 12px;
  color: #909399;
  padding: 8px;
  background: #1a1a2e;
  border-radius: 4px;
}

/* 报告内容 */
.summary-cards {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 20px;
}

.summary-card {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.card-icon {
  font-size: 24px;
}

.card-value {
  font-size: 18px;
  font-weight: 600;
  color: #fff;
}

.card-label {
  font-size: 12px;
  color: #909399;
}

.report-details {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 20px;
}

.report-details h3 {
  margin: 0 0 12px 0;
  font-size: 15px;
  color: #fff;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.detail-item {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid #3a3a5a;
}

.detail-label {
  font-size: 13px;
  color: #909399;
}

.detail-value {
  font-size: 14px;
  font-weight: 500;
  color: #fff;
}

.text-danger {
  color: #f56c6c !important;
}

.text-warning {
  color: #e6a23c !important;
}

/* 阶段图表 */
.phase-chart {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 20px;
}

.phase-chart h3 {
  margin: 0 0 12px 0;
  font-size: 15px;
  color: #fff;
}

.chart-bars {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chart-bar-item {
  display: flex;
  align-items: center;
  gap: 12px;
}

.bar-label {
  width: 60px;
  font-size: 12px;
  color: #909399;
  text-align: right;
}

.bar-container {
  flex: 1;
  height: 20px;
  background: #3a3a5a;
  border-radius: 4px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  background: linear-gradient(90deg, #409eff, #67c23a);
  border-radius: 4px;
  min-width: 2px;
}

.bar-value {
  width: 80px;
  font-size: 12px;
  color: #909399;
}

/* 问题分布 */
.issue-distribution {
  background: #2a2a4a;
  border-radius: 8px;
  padding: 16px;
}

.issue-distribution h3 {
  margin: 0 0 12px 0;
  font-size: 15px;
  color: #fff;
}

.distribution-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.distribution-item {
  background: #1a1a2e;
  border-radius: 6px;
  padding: 12px;
}

.distribution-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.distribution-phase {
  font-size: 13px;
  font-weight: 500;
  color: #fff;
}

.distribution-count {
  font-size: 12px;
  color: #909399;
}

.distribution-issues {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.distribution-issue {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mini-severity {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.issue-text {
  font-size: 12px;
  color: #909399;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.more-issues {
  font-size: 11px;
  color: #606266;
  font-style: italic;
}

/* 空状态 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px;
  color: #909399;
}

.empty-state p {
  margin: 0 0 8px 0;
  font-size: 14px;
}

.empty-state .hint {
  font-size: 12px;
  color: #606266;
}

/* 响应式 */
@media (max-width: 768px) {
  .playtest-panel {
    width: 95%;
    max-height: 90vh;
  }

  .summary-cards {
    grid-template-columns: repeat(2, 1fr);
  }

  .detail-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .issue-stats {
    grid-template-columns: repeat(2, 1fr);
  }

  .phase-details {
    flex-wrap: wrap;
    gap: 8px;
  }
}
</style>
