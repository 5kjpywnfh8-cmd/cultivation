<script setup lang="ts">
/**
 * 周目过渡 UI
 *
 * 功能：
 * - 通关动画
 * - 继承结算界面（显示继承内容清单）
 * - 难度选择
 * - 进入新周目
 * - 新周目开始时全屏提示当前周目和难度倍率
 */

import { ref, computed } from 'vue';

interface InheritanceData {
  equipmentIds: string[];
  skillIds: string[];
  deviceLevels: Record<string, number>;
  starCoins: number;
  spiritStones: number;
  daoYun: number;
}

const props = defineProps<{
  show: boolean;
  currentCycle: number;
  cycleName: string;
  difficulty: string;
  inheritance: InheritanceData | null;
  canStartNewCycle: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'startNewCycle'): void;
}>();

const step = ref<'intro' | 'inheritance' | 'confirm' | 'transition'>('intro');
const showTransition = ref(false);

/** 继承清单 */
const inheritanceItems = computed(() => {
  if (!props.inheritance) return [];
  const items: Array<{ icon: string; name: string; detail: string }> = [];

  if (props.inheritance.equipmentIds.length > 0) {
    items.push({ icon: '⚔', name: '装备', detail: `${props.inheritance.equipmentIds.length} 件装备 100% 继承` });
  }
  if (props.inheritance.skillIds.length > 0) {
    items.push({ icon: '📖', name: '功法', detail: `${props.inheritance.skillIds.length} 个功法 100% 继承` });
  }
  if (props.inheritance.starCoins > 0) {
    items.push({ icon: '💰', name: '星币', detail: `${props.inheritance.starCoins.toLocaleString()} 星币 (50%，上限5000万)` });
  }
  if (props.inheritance.spiritStones > 0) {
    items.push({ icon: '💎', name: '灵石', detail: `${props.inheritance.spiritStones.toLocaleString()} 灵石 100% 继承` });
  }
  if (props.inheritance.daoYun > 0) {
    items.push({ icon: '✨', name: '道韵', detail: `${props.inheritance.daoYun.toLocaleString()} 道韵 100% 继承` });
  }
  for (const [deviceType, level] of Object.entries(props.inheritance.deviceLevels)) {
    items.push({ icon: '🏭', name: `生产设备·${deviceType}`, detail: `等级 ${level} 100% 继承` });
  }
  return items;
});

/** 下一周目难度 */
const nextCycleDifficulty = computed(() => {
  const nextCycle = props.currentCycle + 1;
  const difficulties: Record<number, string> = {
    2: '怪物 x2.0 / Boss x2.5 / 掉落 x1.5',
    3: '怪物 x4.0 / Boss x5.0 / 掉落 x2.0',
    4: '怪物 x8.0 / Boss x10.0 / 掉落 x3.0',
    5: '怪物 x12.0 / Boss x15.0 / 掉落 x5.0',
  };
  return difficulties[nextCycle] ?? '未知难度';
});

function nextStep() {
  if (step.value === 'intro') {
    step.value = 'inheritance';
  } else if (step.value === 'inheritance') {
    step.value = 'confirm';
  }
}

function startNewCycle() {
  step.value = 'transition';
  showTransition.value = true;
  emit('startNewCycle');

  // 3秒后关闭过渡动画
  setTimeout(() => {
    showTransition.value = false;
    emit('close');
  }, 3000);
}

function close() {
  emit('close');
}
</script>

<template>
  <Teleport to="body">
    <Transition name="cycle-modal">
      <div v-if="show" class="cycle-overlay" @click.self="close">
        <!-- 通关动画/全屏提示 -->
        <div v-if="showTransition" class="transition-fullscreen">
          <div class="transition-content">
            <div class="transition-icon">🌟</div>
            <h1 class="transition-title">进入 {{ cycleName }}</h1>
            <p class="transition-difficulty">{{ nextCycleDifficulty }}</p>
            <p class="transition-hint">境界已重置，继承物品已到账</p>
          </div>
        </div>

        <!-- 主面板 -->
        <div v-else class="cycle-panel">
          <!-- 介绍 -->
          <div v-if="step === 'intro'" class="step-content">
            <h2>🌀 二周目系统</h2>
            <p class="intro-text">通关渡劫副本第9重后，可开启新周目旅程。</p>
            <div class="intro-features">
              <div class="feature">
                <span class="feature-icon">⚔</span>
                <div>
                  <h4>更高难度</h4>
                  <p>怪物属性大幅提升，Boss更加强大</p>
                </div>
              </div>
              <div class="feature">
                <span class="feature-icon">📦</span>
                <div>
                  <h4>继承系统</h4>
                  <p>装备/功法/货币部分继承到新周目</p>
                </div>
              </div>
              <div class="feature">
                <span class="feature-icon">🎁</span>
                <div>
                  <h4>更丰厚奖励</h4>
                  <p>掉落倍率提升，星元获取加速</p>
                </div>
              </div>
            </div>
            <div class="step-actions">
              <button class="btn btn-secondary" @click="close">返回</button>
              <button class="btn btn-primary" @click="nextStep" :disabled="!canStartNewCycle">
                {{ canStartNewCycle ? '查看继承' : '未通关渡劫副本' }}
              </button>
            </div>
          </div>

          <!-- 继承清单 -->
          <div v-else-if="step === 'inheritance'" class="step-content">
            <h2>📦 继承清单</h2>
            <p class="inheritance-hint">以下物品将继承到新周目：</p>
            <div class="inheritance-list">
              <div v-for="item in inheritanceItems" :key="item.name" class="inheritance-item">
                <span class="item-icon">{{ item.icon }}</span>
                <div class="item-info">
                  <span class="item-name">{{ item.name }}</span>
                  <span class="item-detail">{{ item.detail }}</span>
                </div>
              </div>
            </div>
            <div class="step-actions">
              <button class="btn btn-secondary" @click="step = 'intro'">返回</button>
              <button class="btn btn-primary" @click="nextStep">确认继承</button>
            </div>
          </div>

          <!-- 确认开始新周目 -->
          <div v-else-if="step === 'confirm'" class="step-content">
            <h2>🌀 确认开启新周目</h2>
            <div class="confirm-info">
              <div class="confirm-item">
                <span class="label">当前周目</span>
                <span class="value">{{ cycleName }}</span>
              </div>
              <div class="confirm-item">
                <span class="label">下一周目</span>
                <span class="value">周目 {{ currentCycle + 1 }}</span>
              </div>
              <div class="confirm-item">
                <span class="label">难度提升</span>
                <span class="value difficulty">{{ nextCycleDifficulty }}</span>
              </div>
              <div class="confirm-item">
                <span class="label">境界重置</span>
                <span class="value">练气 1 阶</span>
              </div>
            </div>
            <div class="step-actions">
              <button class="btn btn-secondary" @click="step = 'inheritance'">返回</button>
              <button class="btn btn-primary btn-confirm" @click="startNewCycle">
                开启新周目
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cycle-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.cycle-panel {
  background: linear-gradient(135deg, var(--bg-body) 0%, var(--bg-header) 100%);
  border: 2px solid var(--color-gold);
  border-radius: 16px;
  padding: 2rem;
  max-width: 500px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
}

.step-content h2 {
  text-align: center;
  color: var(--color-gold);
  margin-bottom: 1rem;
  font-size: 1.5rem;
}

.intro-text {
  text-align: center;
  color: var(--text-dim);
  margin-bottom: 1.5rem;
}

.intro-features {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.feature {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  padding: 0.75rem;
  background: rgba(255, 215, 0, 0.05);
  border-radius: 8px;
}

.feature-icon {
  font-size: 1.5rem;
}

.feature h4 {
  color: var(--color-gold);
  margin: 0 0 0.25rem;
}

.feature p {
  color: var(--text-dim);
  margin: 0;
  font-size: 0.9rem;
}

.inheritance-hint {
  color: var(--text-dim);
  margin-bottom: 1rem;
}

.inheritance-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  max-height: 300px;
  overflow-y: auto;
}

.inheritance-item {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  padding: 0.5rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 6px;
}

.item-icon {
  font-size: 1.2rem;
}

.item-info {
  display: flex;
  flex-direction: column;
}

.item-name {
  color: #fff;
  font-weight: 500;
}

.item-detail {
  color: var(--text-dim);
  font-size: 0.85rem;
}

.confirm-info {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
  padding: 1rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
}

.confirm-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.confirm-item .label {
  color: var(--text-dim);
}

.confirm-item .value {
  color: #fff;
  font-weight: 500;
}

.confirm-item .difficulty {
  color: var(--color-danger);
}

.step-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
}

.btn {
  padding: 0.5rem 1.5rem;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.2s;
}

.btn-secondary {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.btn-secondary:hover {
  background: rgba(255, 255, 255, 0.2);
}

.btn-primary {
  background: linear-gradient(135deg, var(--color-gold) 0%, var(--accent-orange) 100%);
  color: #000;
  font-weight: 600;
}

.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(255, 215, 0, 0.3);
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.btn-confirm {
  background: linear-gradient(135deg, var(--quality-mythic) 0%, var(--color-danger) 100%);
  color: #fff;
}

/* 全屏过渡动画 */
.transition-fullscreen {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, var(--bg-body) 0%, #000 100%);
  z-index: 1001;
  animation: fadeIn 0.5s ease;
}

.transition-content {
  text-align: center;
  animation: scaleIn 0.8s ease;
}

.transition-icon {
  font-size: 4rem;
  animation: pulse 1.5s infinite;
}

.transition-title {
  color: var(--color-gold);
  font-size: 2.5rem;
  margin: 1rem 0;
  text-shadow: 0 0 20px rgba(255, 215, 0, 0.5);
}

.transition-difficulty {
  color: var(--color-danger);
  font-size: 1.2rem;
  margin-bottom: 0.5rem;
}

.transition-hint {
  color: var(--text-dim);
  font-size: 1rem;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes scaleIn {
  from { transform: scale(0.5); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.2); }
}

/* 模态框过渡 */
.cycle-modal-enter-active,
.cycle-modal-leave-active {
  transition: opacity 0.3s ease;
}

.cycle-modal-enter-from,
.cycle-modal-leave-to {
  opacity: 0;
}
</style>
