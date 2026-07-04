<script setup lang="ts">
/**
 * 伤害飘字组件
 *
 * 浮动文字类型：
 * - damage  普通伤害（红色，上浮淡出）
 * - crit    暴击伤害（金色，弹跳放大后淡出）
 * - heal    治疗回复（绿色，柔和上浮）
 * - dodge   闪避（青色，水平滑动淡出）
 * - status  状态效果（紫色，脉冲上浮）
 * - buff    增益效果（蓝色，上浮）
 * - info    信息提示（灰色，小字上浮）
 * - combo   连击提示（橙色，弹跳缩放）
 *
 * 动画：每种类型独立关键帧，1.0~1.8秒后自动移除。
 * 玩家受伤飘字显示在上方区域，怪物受伤显示在中间区域。
 * 连击计数器追踪连续命中。
 *
 * 设计参考：06-战斗与Boss系统.md
 */
import { ref, onMounted, onUnmounted } from 'vue';
import type { EventBus } from '../core/EventBus';
import { displayValue } from '../utils/ScientificNumber';

// ==================== 类型定义 ====================

type FloatType = 'damage' | 'crit' | 'heal' | 'dodge' | 'status' | 'buff' | 'info' | 'combo';

interface FloatingNumber {
  id: number;
  value: string;
  type: FloatType;
  x: number;
  /** 垂直区域：'mid' 中间（怪物伤害），'top' 上方（玩家受伤/治疗） */
  zone: 'mid' | 'top';
  createdAt: number;
}

interface CombatDamageData {
  damage: number;
  isCrit: boolean;
  source: string;
  target: string;
}

interface HealData {
  amount: number;
  target?: string;
}

interface StatusData {
  effect: string;
  target?: string;
  duration?: number;
}

interface SkillUsedData {
  skillId: string;
  damage: number;
  isCrit: boolean;
  effects?: string[];
}

// ==================== Props ====================

const props = defineProps<{
  events: EventBus;
  /** 是否显示飘字（受设置控制） */
  visible?: boolean;
}>();

const numbers = ref<FloatingNumber[]>([]);
let nextId = 0;
const activeTimers = new Set<ReturnType<typeof setTimeout>>();

// ==================== 连击计数 ====================

let comboCount = 0;
let comboTimer: ReturnType<typeof setTimeout> | null = null;
const COMBO_TIMEOUT = 2000; // 2秒内无攻击重置连击

function tickCombo() {
  comboCount++;
  // 清除旧的重置定时器
  if (comboTimer) clearTimeout(comboTimer);
  comboTimer = setTimeout(() => { comboCount = 0; }, COMBO_TIMEOUT);
  // 每5连击显示一次连击提示
  if (comboCount > 0 && comboCount % 5 === 0) {
    spawn(`${comboCount} 连击！`, 'combo', 1200, 'mid');
  }
}

// ==================== 类型样式 ====================

const TYPE_STYLES: Record<FloatType, {
  color: string;
  fontSize: string;
  fontWeight: string;
  shadow: string;
  animation: string;
  duration: string;
}> = {
  damage: {
    color: '#ff6b6b',
    fontSize: '20px',
    fontWeight: '700',
    shadow: '0 0 6px rgba(255,107,107,0.6)',
    animation: 'float-up',
    duration: '1.2s',
  },
  crit: {
    color: '#ffd93d',
    fontSize: '28px',
    fontWeight: '900',
    shadow: '0 0 10px rgba(255,217,61,0.8), 0 2px 4px rgba(0,0,0,0.4)',
    animation: 'crit-bounce',
    duration: '1.8s',
  },
  heal: {
    color: '#6bcb77',
    fontSize: '20px',
    fontWeight: '700',
    shadow: '0 0 6px rgba(107,203,119,0.6)',
    animation: 'float-up-soft',
    duration: '1.5s',
  },
  dodge: {
    color: '#64ffda',
    fontSize: '16px',
    fontWeight: '600',
    shadow: '0 0 4px rgba(100,255,218,0.5)',
    animation: 'slide-right',
    duration: '1.0s',
  },
  status: {
    color: '#c084fc',
    fontSize: '16px',
    fontWeight: '600',
    shadow: '0 0 6px rgba(192,132,252,0.6)',
    animation: 'pulse-float',
    duration: '1.8s',
  },
  buff: {
    color: '#60a5fa',
    fontSize: '16px',
    fontWeight: '600',
    shadow: '0 0 6px rgba(96,165,250,0.6)',
    animation: 'float-up-soft',
    duration: '1.5s',
  },
  info: {
    color: '#9ca3af',
    fontSize: '14px',
    fontWeight: '500',
    shadow: 'none',
    animation: 'float-up',
    duration: '1.2s',
  },
  combo: {
    color: '#ff9f43',
    fontSize: '22px',
    fontWeight: '800',
    shadow: '0 0 8px rgba(255,159,67,0.7)',
    animation: 'combo-pop',
    duration: '1.2s',
  },
};

// ==================== 状态效果名称映射 ====================

const STATUS_NAMES: Record<string, string> = {
  burn: '灼烧',
  bleed: '流血',
  slow: '减速',
  freeze: '冰冻',
  paralyze: '麻痹',
  stun: '眩晕',
  knockback: '击退',
  bind: '束缚',
  breakDefense: '破防',
  penetrate: '穿透',
  fear: '恐惧',
  silence: '沉默',
  dot: '持续伤害',
  hot: '持续回复',
  atkUp: '攻击提升',
  defUp: '防御提升',
  critUp: '暴击提升',
  healBoost: '回复增强',
};

// ==================== 飘字生成 ====================

function spawn(
  value: string,
  type: FloatType,
  durationMs = 1500,
  zone: 'mid' | 'top' = 'mid',
) {
  if (props.visible === false) return;

  const id = ++nextId;
  // 水平位置：中心区域随机偏移，避免重叠
  const x = 25 + Math.random() * 50;

  numbers.value.push({ id, value, type, x, zone, createdAt: Date.now() });

  // 限制同屏最多15个飘字，移除最旧的
  if (numbers.value.length > 15) {
    numbers.value.shift();
  }

  const t = setTimeout(() => {
    numbers.value = numbers.value.filter(n => n.id !== id);
    activeTimers.delete(t);
  }, durationMs);
  activeTimers.add(t);
}

// ==================== 事件监听 ====================

function onDamage(data: unknown) {
  const d = data as CombatDamageData;

  if (d.target === 'player') {
    // 玩家受伤：显示在上方区域，半透明显著区分
    const value = displayValue(d.damage);
    spawn(value, d.isCrit ? 'crit' : 'damage', d.isCrit ? 1800 : 1200, 'top');
    return;
  }

  // 对怪物的伤害：显示在中间区域
  const value = displayValue(d.damage);
  spawn(value, d.isCrit ? 'crit' : 'damage', d.isCrit ? 1800 : 1200, 'mid');
  tickCombo();
}

function onDodge(_data: unknown) {
  // 玩家闪避怪物攻击
  spawn('闪避', 'dodge', 1000, 'mid');
}

function onHeal(data: unknown) {
  const d = data as HealData;
  const value = `+${displayValue(d.amount)}`;
  spawn(value, 'heal', 1500, 'top');
}

function onStatusEffect(data: unknown) {
  const d = data as StatusData;
  const name = STATUS_NAMES[d.effect] ?? d.effect;
  spawn(name, 'status', 1800, 'mid');
}

function onSkillUsed(data: unknown) {
  const d = data as SkillUsedData;
  // 技能伤害已在 onDamage 中处理
  // 这里只处理技能附带的效果提示
  if (d.effects && d.effects.length > 0) {
    for (const eff of d.effects) {
      const parts = eff.split(':');
      const effectName = parts[0]?.trim() ?? eff;
      const label = STATUS_NAMES[effectName] ?? effectName;
      spawn(label, 'buff', 1500, 'mid');
    }
  }
}

// ==================== 生命周期 ====================

onMounted(() => {
  props.events.on('combat:damage', onDamage);
  props.events.on('combat:dodge', onDodge);
  props.events.on('combat:heal', onHeal);
  props.events.on('combat:status', onStatusEffect);
  props.events.on('skill:used', onSkillUsed);
});

onUnmounted(() => {
  props.events.off('combat:damage', onDamage);
  props.events.off('combat:dodge', onDodge);
  props.events.off('combat:heal', onHeal);
  props.events.off('combat:status', onStatusEffect);
  props.events.off('skill:used', onSkillUsed);

  // 清理所有定时器
  for (const t of activeTimers) clearTimeout(t);
  activeTimers.clear();
  if (comboTimer) clearTimeout(comboTimer);
});
</script>

<template>
  <div v-if="visible !== false" class="damage-numbers">
    <TransitionGroup name="dmg">
      <div
        v-for="num in numbers"
        :key="num.id"
        class="damage-number"
        :class="[`type-${num.type}`, `zone-${num.zone}`]"
        :style="{
          left: num.x + '%',
          color: TYPE_STYLES[num.type]?.color ?? '#fff',
          fontSize: TYPE_STYLES[num.type]?.fontSize ?? '18px',
          fontWeight: TYPE_STYLES[num.type]?.fontWeight ?? '700',
          textShadow: TYPE_STYLES[num.type]?.shadow ?? 'none',
          animationName: TYPE_STYLES[num.type]?.animation ?? 'float-up',
          animationDuration: TYPE_STYLES[num.type]?.duration ?? '1.2s',
        }"
      >
        {{ num.value }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.damage-numbers {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 100;
}

.damage-number {
  position: absolute;
  white-space: nowrap;
  pointer-events: none;
  will-change: transform, opacity;
  animation-fill-mode: forwards;
  animation-timing-function: ease-out;
}

/* 区域定位 */
.damage-number.zone-mid {
  bottom: 40%;
}

.damage-number.zone-top {
  bottom: 72%;
  opacity: 0.85;
}

/* 普通伤害：上浮淡出 */
@keyframes float-up {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  15% {
    opacity: 1;
    transform: translateY(-12px) scale(1.05);
  }
  100% {
    opacity: 0;
    transform: translateY(-70px) scale(0.85);
  }
}

/* 暴击：弹跳放大后淡出 */
@keyframes crit-bounce {
  0% {
    opacity: 0;
    transform: translateY(0) scale(0.3);
  }
  10% {
    opacity: 1;
    transform: translateY(-5px) scale(1.3);
  }
  25% {
    transform: translateY(-15px) scale(1.1);
  }
  40% {
    transform: translateY(-25px) scale(1.2);
  }
  70% {
    opacity: 1;
    transform: translateY(-50px) scale(1.0);
  }
  100% {
    opacity: 0;
    transform: translateY(-80px) scale(0.8);
  }
}

/* 治疗：柔和上浮 */
@keyframes float-up-soft {
  0% {
    opacity: 0.6;
    transform: translateY(0) scale(0.9);
  }
  20% {
    opacity: 1;
    transform: translateY(-10px) scale(1.0);
  }
  100% {
    opacity: 0;
    transform: translateY(-60px) scale(0.9);
  }
}

/* 闪避：水平滑动 */
@keyframes slide-right {
  0% {
    opacity: 0;
    transform: translateX(-20px);
  }
  20% {
    opacity: 1;
    transform: translateX(0);
  }
  70% {
    opacity: 1;
    transform: translateX(15px);
  }
  100% {
    opacity: 0;
    transform: translateX(30px);
  }
}

/* 状态效果：脉冲上浮 */
@keyframes pulse-float {
  0% {
    opacity: 0.5;
    transform: translateY(0) scale(0.8);
  }
  15% {
    opacity: 1;
    transform: translateY(-8px) scale(1.15);
  }
  30% {
    transform: translateY(-16px) scale(1.0);
  }
  50% {
    opacity: 1;
    transform: translateY(-30px) scale(1.1);
  }
  100% {
    opacity: 0;
    transform: translateY(-65px) scale(0.85);
  }
}

/* 连击：弹跳缩放 */
@keyframes combo-pop {
  0% {
    opacity: 0;
    transform: translateY(0) scale(0.5);
  }
  15% {
    opacity: 1;
    transform: translateY(-10px) scale(1.25);
  }
  35% {
    transform: translateY(-20px) scale(1.05);
  }
  60% {
    opacity: 1;
    transform: translateY(-35px) scale(1.1);
  }
  100% {
    opacity: 0;
    transform: translateY(-60px) scale(0.9);
  }
}

/* 暴击额外样式 */
.type-crit {
  letter-spacing: 1px;
}

/* 连击额外样式 */
.type-combo {
  letter-spacing: 2px;
  text-transform: uppercase;
}

/* TransitionGroup 淡出（与动画结束同步） */
.dmg-leave-active {
  transition: opacity 0.15s ease-out;
}

.dmg-leave-to {
  opacity: 0;
}
</style>
