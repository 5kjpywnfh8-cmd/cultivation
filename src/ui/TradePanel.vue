<script setup lang="ts">
/**
 * 交易系统面板
 *
 * 展示交易统计、收集称号和活跃交易NPC。
 */
import { computed } from 'vue';
import type { TradeNpc } from '../systems/TradeSystem';
import type { TradeSystem } from '../systems/TradeSystem';

const props = defineProps<{
  tradeSystem: TradeSystem;
}>();

const emit = defineEmits<{
  trade: [npcId: string, itemId: string];
  refresh: [npcId: string];
}>();

const pityInfo = computed(() => props.tradeSystem.getPityInfo());
const collectionStats = computed(() => props.tradeSystem.getCollectionStats());
const collectionTitles = computed(() => props.tradeSystem.getCollectionTitles());
const activeNpcs = computed(() => props.tradeSystem.getActiveNpcs());
const tradeDiscount = computed(() => props.tradeSystem.getTradeDiscount());

function getNpcTypeName(type: string): string {
  const names: Record<string, string> = {
    starMerchant: '星际商人',
    scavenger: '拾荒者',
    spiritPavilion: '灵石阁',
    mysticMerchant: '神秘商人',
  };
  return names[type] ?? type;
}

function getRarityName(rarity: string): string {
  const names: Record<string, string> = {
    common: '普通',
    uncommon: '优秀',
    rare: '稀有',
    epic: '史诗',
    legendary: '传说',
  };
  return names[rarity] ?? rarity;
}

function getCurrencyName(itemId: string): string {
  const names: Record<string, string> = {
    starCoins: '星币',
    spiritStones: '灵石',
    daoYun: '道韵',
  };
  return names[itemId] ?? itemId;
}

function getGiveItemName(itemId: string): string {
  const names: Record<string, string> = {
    random_weapon: '随机武器',
    random_armor: '随机防具',
    random_talisman: '随机法宝',
  };
  return names[itemId] ?? itemId;
}

function getDiscountedAmount(amount: number): number {
  return Math.max(1, Math.floor(amount * (1 - tradeDiscount.value)));
}

function getRefreshCost(npc: TradeNpc): number {
  return Math.max(10, Math.floor((50 + npc.refreshCount * 20) * (1 - tradeDiscount.value)));
}
</script>

<template>
  <div class="panel trade-panel">
    <h3>🤝 交易系统</h3>

    <div class="trade-info">
      <div class="pity-info">
        <span class="info-label">保底计数：</span>
        <span class="info-value">{{ pityInfo.current }}/{{ pityInfo.threshold }}</span>
        <span class="pity-hint">（再交易{{ pityInfo.threshold - pityInfo.current }}次触发{{ pityInfo.nextRewardTier }}保底）</span>
      </div>
      <div class="collection-info">
        <span class="info-label">收集图鉴：</span>
        <span class="info-value">{{ collectionStats.total }} 种物品</span>
        <span v-if="tradeDiscount > 0" class="discount-badge">
          享{{ Math.floor(tradeDiscount * 100) }}%折扣
        </span>
      </div>
    </div>

    <div class="collection-titles">
      <h4>收集称号</h4>
      <div class="title-list">
        <div
          v-for="title in collectionTitles"
          :key="title.id"
          class="title-card"
          :class="{ 'title-unlocked': title.unlocked }"
        >
          <span class="title-icon">{{ title.unlocked ? '🏆' : '🔒' }}</span>
          <div class="title-info">
            <span class="title-name">{{ title.name }}</span>
            <span class="title-desc">{{ title.description }}</span>
          </div>
          <span class="title-progress">
            {{ collectionStats.total }}/{{ title.threshold }}
          </span>
        </div>
      </div>
    </div>

    <div class="npc-list">
      <h4>活跃交易NPC（{{ activeNpcs.length }}）</h4>
      <div v-if="activeNpcs.length === 0" class="empty-hint">
        暂无交易NPC，探索随机星球有机会发现星际商人（10%）或拾荒者（30%）
      </div>
      <div v-for="npc in activeNpcs" :key="npc.id" class="npc-card">
        <div class="npc-header">
          <span class="npc-name">{{ npc.name }}</span>
          <span class="npc-type">{{ getNpcTypeName(npc.type) }}</span>
          <span class="npc-planet">{{ npc.planetId }}</span>
        </div>
        <div class="npc-inventory">
          <div v-for="item in npc.inventory" :key="item.id" class="trade-item">
            <span class="item-rarity" :class="'rarity-' + item.rarity">{{ getRarityName(item.rarity) }}</span>
            <span class="item-name">{{ item.name }}</span>
            <span class="item-exchange">
              {{ getCurrencyName(item.wantItem) }} x{{ getDiscountedAmount(item.wantAmount) }}
              → {{ getGiveItemName(item.giveItem) }} x{{ item.giveAmount }}
            </span>
            <button class="btn-sm" @click="emit('trade', npc.id, item.id)">交易</button>
          </div>
        </div>
        <button class="btn-secondary" @click="emit('refresh', npc.id)">
          刷新物品（{{ getRefreshCost(npc) }} 灵石）
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.trade-panel {
  padding: 16px;
}

.trade-panel h3 {
  margin: 0 0 16px 0;
  color: var(--accent-primary);
}

.trade-info {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  padding: 12px;
  background: var(--bg-card);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.pity-info,
.collection-info {
  font-size: 14px;
  color: var(--text-primary);
}

.pity-hint {
  font-size: 12px;
  color: var(--text-secondary);
}

.npc-list h4 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
}

.npc-card {
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px;
  margin-bottom: 12px;
}

.npc-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.npc-name {
  font-weight: 600;
  color: var(--accent-primary);
}

.npc-type {
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--bg-header);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

.npc-inventory {
  margin-bottom: 12px;
}

.trade-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-default);
}

.trade-item:last-child {
  border-bottom: none;
}

.item-name {
  font-weight: 500;
  color: var(--text-primary);
  min-width: 100px;
}

.item-exchange {
  font-size: 13px;
  color: var(--text-secondary);
  flex: 1;
}

.collection-titles {
  margin: 16px 0;
  padding: 12px;
  background: var(--bg-card);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
}

.collection-titles h4 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
  font-size: 14px;
}

.title-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.title-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: var(--bg-header);
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  opacity: 0.6;
  transition: all 0.2s;
}

.title-card.title-unlocked {
  opacity: 1;
  border-color: var(--accent-primary);
  background: linear-gradient(135deg, var(--bg-header) 0%, rgba(var(--accent-primary-rgb), 0.1) 100%);
}

.title-icon {
  font-size: 20px;
}

.title-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.title-name {
  font-weight: 600;
  color: var(--text-primary);
  font-size: 13px;
}

.title-desc {
  font-size: 12px;
  color: var(--text-secondary);
}

.title-progress {
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--bg-card);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
}

.item-rarity {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  min-width: 32px;
  text-align: center;
}

.item-rarity.rarity-common {
  background: #6b7280;
  color: white;
}

.item-rarity.rarity-uncommon {
  background: #10b981;
  color: white;
}

.item-rarity.rarity-rare {
  background: #3b82f6;
  color: white;
}

.item-rarity.rarity-epic {
  background: #8b5cf6;
  color: white;
}

.item-rarity.rarity-legendary {
  background: linear-gradient(135deg, #f59e0b, #ef4444);
  color: white;
}

@media (max-width: 720px) {
  .npc-header,
  .trade-item,
  .title-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .item-name {
    min-width: 0;
  }
}
</style>
