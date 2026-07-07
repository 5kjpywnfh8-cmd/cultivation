/**
 * Tech tree system.
 *
 * Design source: 游戏制作/设计方案/玩法系统/16-科技树系统.md
 * Research now consumes crystal combinations. researchPoints is legacy-only.
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type {
  PlayerState,
  ResearchCrystalStock,
  ResearchCrystalType,
  ResearchStationState,
} from '../core/GameState';
import { removeFromInventory } from '../utils/inventory';

type TechBranch = 'gather' | 'production' | 'exploration' | 'combat' | 'building' | 'economy' | 'linkage' | 'infinite';
export type ResearchCrystalCost = Partial<ResearchCrystalStock>;

interface CrystalRecipe {
  inputs: Record<string, number>;
  daoYun?: number;
  unlockLevel: number;
  craftSeconds: number;
}

export interface CrystalResourceView {
  type: ResearchCrystalType;
  label: string;
  amount: number;
  recipeText: string;
  unlocked: boolean;
  canProduce: boolean;
  unlockText: string;
}

interface TechNodeConfig {
  id: string;
  name: string;
  description: string;
  branch: TechBranch;
  tier: number;
  cost: number;
  prerequisites: string[];
  effects: Record<string, number>;
  unlockCondition: Record<string, unknown> | null;
  repeatable?: boolean;
  maxLevel?: number | null;
  costCrystal?: ResearchCrystalType;
  costBase?: number;
  costGrowth?: number;
}

export interface TechNodeView {
  id: string;
  name: string;
  description: string;
  branch: string;
  tier: number;
  researched: boolean;
  canUnlock: boolean;
  cost: ResearchCrystalCost;
  costText: string;
  legacyCost: number;
  level: number;
  repeatable: boolean;
}

export interface ResearchStationStatus {
  available: boolean;
  level: number;
  count: number;
  reason: string;
}

const RESEARCH_CRYSTAL_TYPES: ResearchCrystalType[] = ['cyan', 'green', 'blue', 'purple', 'gold', 'red'];

const CRYSTAL_LABELS: Record<ResearchCrystalType, string> = {
  cyan: '青灵晶',
  green: '绿灵晶',
  blue: '蓝灵晶',
  purple: '紫灵晶',
  gold: '金灵晶',
  red: '红灵晶',
};

const CRYSTAL_RECIPES: Record<ResearchCrystalType, CrystalRecipe> = {
  cyan: { inputs: { iron_ore: 5, copper_ore: 5 }, unlockLevel: 1, craftSeconds: 10 },
  green: { inputs: { wood_crystal: 3, spirit_liquid: 3 }, unlockLevel: 11, craftSeconds: 15 },
  blue: { inputs: { sky_crystal: 2, thunder_marrow: 1 }, unlockLevel: 21, craftSeconds: 20 },
  purple: { inputs: { chaos_stone: 2, chaos_origin: 1 }, unlockLevel: 31, craftSeconds: 30 },
  gold: { inputs: { abyss_stone: 2 }, daoYun: 1, unlockLevel: 41, craftSeconds: 45 },
  red: { inputs: { void_essence: 2 }, daoYun: 2, unlockLevel: 51, craftSeconds: 60 },
};

const RECIPE_ITEM_NAMES: Record<string, string> = {
  iron_ore: '铁矿',
  copper_ore: '铜矿',
  wood_crystal: '木晶',
  spirit_liquid: '灵液',
  sky_crystal: '天晶',
  thunder_marrow: '雷髓',
  chaos_stone: '混沌石',
  chaos_origin: '混沌本源',
  abyss_stone: '深渊石',
  void_essence: '虚空精华',
  daoYun: '道韵',
};

const TECH_EFFECT_ALIASES: Record<string, string[]> = {
  allStatsPct: ['allStats'],
  prodSpeed: ['produceSpeed'],
  produceSpeed: ['prodSpeed'],
};

const LEGACY_RESEARCH_POINT_EXCHANGE_CAP = 5000;

function createEmptyCrystalStock(): ResearchCrystalStock {
  return { cyan: 0, green: 0, blue: 0, purple: 0, gold: 0, red: 0 };
}

export class TechTreeSystem implements GameSystem {
  readonly name = 'TechTree';

  private state: PlayerState;
  private events: EventBus;
  private nodeConfigs: Record<string, TechNodeConfig>;

  constructor(state: PlayerState, events: EventBus, nodeConfigs: Record<string, TechNodeConfig>) {
    this.state = state;
    this.events = events;
    this.nodeConfigs = nodeConfigs;
    this.normalizeState();
  }

  update(dt: number): void {
    this.normalizeState();
    this.processResearchStations(dt);
  }

  getResearchSpeedMultiplier(): number {
    this.normalizeState();
    if (!this.hasOperationalResearchStation()) return 0;
    const level = Math.max(0, this.state.techTree.researchStationLevel);
    return 1 + level * 0.3;
  }

  getResearchRate(): number {
    return 0;
  }

  getCrystalInventory(): ResearchCrystalStock {
    this.normalizeState();
    return { ...this.state.techTree.crystals };
  }

  getResearchStationStatus(): ResearchStationStatus {
    this.normalizeState();
    const stations = Object.values(this.state.techTree.researchStations)
      .filter(station => station.hp > 0);
    const count = stations.length;
    const level = Math.max(0, this.state.techTree.researchStationLevel);
    return {
      available: count > 0 && level > 0,
      level,
      count,
      reason: count > 0 && level > 0 ? '研究台可用' : '需要先在星球地图建造可用研究台',
    };
  }

  getCrystalResources(): CrystalResourceView[] {
    this.normalizeState();
    return RESEARCH_CRYSTAL_TYPES.map(type => {
      const recipe = CRYSTAL_RECIPES[type];
      const unlocked = this.isRecipeUnlocked(type);
      return {
        type,
        label: CRYSTAL_LABELS[type],
        amount: this.state.techTree.crystals[type],
        recipeText: this.formatRecipe(recipe),
        unlocked,
        canProduce: unlocked && this.canProduceCrystal(type),
        unlockText: this.getRecipeUnlockText(recipe.unlockLevel),
      };
    });
  }

  produceCrystal(type: ResearchCrystalType): boolean {
    this.normalizeState();
    const station = this.getIdleResearchStation();
    if (!station) return false;
    if (!this.canProduceCrystal(type)) return false;

    const recipe = CRYSTAL_RECIPES[type];
    for (const [itemId, amount] of Object.entries(recipe.inputs)) {
      removeFromInventory(this.state, itemId, amount);
    }
    if (recipe.daoYun) {
      this.state.currency.daoYun -= recipe.daoYun;
    }

    station.currentRecipe = type;
    station.progress = 0;
    this.events.emit('tech:crystalStarted', { type, craftSeconds: recipe.craftSeconds });
    return true;
  }

  unlockTech(nodeId: string): boolean {
    this.normalizeState();
    if (!this.hasOperationalResearchStation()) return false;
    const config = this.nodeConfigs[nodeId];
    if (!config) return false;

    const node = this.state.techTree.nodes[nodeId];
    if (!config.repeatable && node?.researched) return false;
    if (!this.arePrerequisitesMet(config)) return false;

    const cost = this.getCrystalCostForConfig(config, nodeId);
    if (!this.hasEnoughCrystals(cost)) return false;

    this.consumeCrystals(cost);
    const nextLevel = config.repeatable ? this.getNodeLevel(nodeId) + 1 : 1;
    this.state.techTree.nodes[nodeId] = {
      researched: true,
      progress: 1,
      level: nextLevel,
    };

    this.events.emit('tech:unlocked', { nodeId, effects: config.effects, level: nextLevel });
    return true;
  }

  getTechBonus(effectType: string): number {
    this.normalizeState();
    let bonus = 0;
    const effectTypes = [effectType, ...(TECH_EFFECT_ALIASES[effectType] ?? [])];
    for (const [nodeId, node] of Object.entries(this.state.techTree.nodes)) {
      const config = this.nodeConfigs[nodeId];
      if (!config) continue;
      const level = config.repeatable ? this.getNodeLevel(nodeId) : (node.researched ? 1 : 0);
      if (level <= 0) continue;
      for (const key of effectTypes) {
        const effectValue = config.effects[key];
        if (typeof effectValue === 'number') {
          bonus += effectValue * level;
        }
      }
    }
    return bonus;
  }

  getTechNodes(): TechNodeView[] {
    this.normalizeState();
    return Object.entries(this.nodeConfigs).map(([id, config]) => {
      const node = this.state.techTree.nodes[id];
      const level = this.getNodeLevel(id);
      const repeatable = config.repeatable === true;
      const researched = repeatable ? level > 0 : (node?.researched ?? false);
      const cost = this.getCrystalCostForConfig(config, id);
      return {
        id,
        name: config.name,
        description: config.description,
        branch: config.branch,
        tier: config.tier,
        researched,
        canUnlock: (repeatable || !researched) && this.canUnlock(id),
        cost,
        costText: this.formatCrystalCost(cost),
        legacyCost: config.cost,
        level,
        repeatable,
      };
    });
  }

  getCrystalLabel(type: ResearchCrystalType): string {
    return CRYSTAL_LABELS[type];
  }

  formatCrystalCost(cost: ResearchCrystalCost): string {
    const parts = this.getCostEntries(cost).map(([type, amount]) => `${CRYSTAL_LABELS[type]}×${amount}`);
    return parts.length > 0 ? parts.join(' + ') : '无';
  }

  reset(): void {
    this.normalizeState();
  }

  private normalizeState(): void {
    const techTree = this.state.techTree as PlayerState['techTree'] & {
      crystals?: Partial<ResearchCrystalStock>;
      legacyResearchPoints?: number;
      researchStations?: Record<string, ResearchStationState>;
    };

    if (!techTree.crystals) {
      techTree.crystals = createEmptyCrystalStock();
    } else {
      for (const type of RESEARCH_CRYSTAL_TYPES) {
        const normalized = Math.max(0, Math.floor(techTree.crystals[type] ?? 0));
        if (techTree.crystals[type] !== normalized) {
          techTree.crystals[type] = normalized;
        }
      }
    }

    if (!Number.isFinite(techTree.legacyResearchPoints) || (techTree.legacyResearchPoints ?? 0) < 0) {
      techTree.legacyResearchPoints = 0;
    }
    if (!techTree.researchStations) techTree.researchStations = {};
    if (!techTree.nodes) techTree.nodes = {};

    const legacyPoints = Math.max(0, Math.floor(techTree.researchPoints ?? 0));
    if (legacyPoints > 0) {
      techTree.legacyResearchPoints += legacyPoints;
      const exchangeable = Math.min(legacyPoints, LEGACY_RESEARCH_POINT_EXCHANGE_CAP);
      techTree.crystals.cyan += Math.floor(exchangeable / 100);
      techTree.crystals.green += Math.floor(exchangeable / 300);
      techTree.researchPoints = 0;
    }
  }

  private canUnlock(nodeId: string): boolean {
    const config = this.nodeConfigs[nodeId];
    if (!config) return false;
    if (config.repeatable && typeof config.maxLevel === 'number' && this.getNodeLevel(nodeId) >= config.maxLevel) return false;
    return this.hasOperationalResearchStation()
      && this.arePrerequisitesMet(config)
      && this.hasEnoughCrystals(this.getCrystalCostForConfig(config, nodeId));
  }

  private arePrerequisitesMet(config: TechNodeConfig): boolean {
    for (const prereq of config.prerequisites) {
      if (!this.state.techTree.nodes[prereq]?.researched) return false;
    }
    return true;
  }

  private getCrystalCostForConfig(config: TechNodeConfig, nodeId?: string): ResearchCrystalCost {
    if (config.repeatable) {
      const level = nodeId ? this.getNodeLevel(nodeId) : 0;
      const crystal = config.costCrystal ?? 'red';
      const base = Math.max(1, Math.floor(config.costBase ?? 10));
      const growth = Math.max(1.01, config.costGrowth ?? 1.2);
      return { [crystal]: Math.ceil(base * Math.pow(growth, level)) };
    }

    if (config.branch === 'linkage') {
      if (config.tier <= 1) return { cyan: 20, green: 20 };
      if (config.tier === 2) return { green: 30, blue: 20 };
      if (config.tier === 3) return { blue: 30, purple: 20 };
      if (config.tier === 4) return { purple: 40, gold: 20 };
      if (config.tier === 5) return { purple: 50, gold: 25 };
      return { gold: 60, red: 30 };
    }

    switch (config.tier) {
      case 1:
        return { cyan: 10 };
      case 2:
        return { cyan: 20, green: 10 };
      case 3:
        return { green: 30, blue: 15 };
      case 4:
        return { blue: 40, purple: 20 };
      case 5:
        return { purple: 50, gold: 25 };
      default:
        return { gold: 60, red: 30 };
    }
  }

  private hasEnoughCrystals(cost: ResearchCrystalCost): boolean {
    return this.getCostEntries(cost).every(([type, amount]) => this.state.techTree.crystals[type] >= amount);
  }

  private consumeCrystals(cost: ResearchCrystalCost): void {
    for (const [type, amount] of this.getCostEntries(cost)) {
      this.state.techTree.crystals[type] -= amount;
    }
  }

  private getCostEntries(cost: ResearchCrystalCost): Array<[ResearchCrystalType, number]> {
    return RESEARCH_CRYSTAL_TYPES
      .map(type => [type, Math.max(0, Math.floor(cost[type] ?? 0))] as [ResearchCrystalType, number])
      .filter(([, amount]) => amount > 0);
  }

  private canProduceCrystal(type: ResearchCrystalType): boolean {
    if (!this.getIdleResearchStation()) return false;
    if (!this.isRecipeUnlocked(type)) return false;
    const recipe = CRYSTAL_RECIPES[type];
    for (const [itemId, amount] of Object.entries(recipe.inputs)) {
      if ((this.state.inventory.items[itemId]?.quantity ?? 0) < amount) return false;
    }
    return (this.state.currency.daoYun ?? 0) >= (recipe.daoYun ?? 0);
  }

  private isRecipeUnlocked(type: ResearchCrystalType): boolean {
    return this.state.realm.level >= CRYSTAL_RECIPES[type].unlockLevel;
  }

  private processResearchStations(dt: number): void {
    if (dt <= 0) return;
    const speed = this.getResearchSpeedMultiplier();
    if (speed <= 0) return;

    for (const station of Object.values(this.state.techTree.researchStations)) {
      if (station.hp <= 0 || station.currentRecipe === null) continue;

      const type = station.currentRecipe;
      const recipe = CRYSTAL_RECIPES[type];
      station.progress += dt * speed;

      if (station.progress < recipe.craftSeconds) continue;

      const completed = Math.max(1, Math.floor(station.progress / recipe.craftSeconds));
      station.progress = station.progress % recipe.craftSeconds;
      station.currentRecipe = null;
      station.storedCrystals[type] = (station.storedCrystals[type] ?? 0) + completed;
      this.state.techTree.crystals[type] += completed;
      this.events.emit('tech:crystalProduced', { type, amount: completed, craftSeconds: recipe.craftSeconds });
    }
  }

  private getIdleResearchStation(): ResearchStationState | null {
    for (const station of Object.values(this.state.techTree.researchStations)) {
      if (station.hp > 0 && station.currentRecipe === null) {
        return station;
      }
    }
    return null;
  }

  private hasOperationalResearchStation(): boolean {
    const stations = Object.values(this.state.techTree.researchStations);
    return this.state.techTree.researchStationLevel > 0
      && stations.some(station => station.hp > 0);
  }

  private getNodeLevel(nodeId: string): number {
    const node = this.state.techTree.nodes[nodeId] as { researched: boolean; progress: number; level?: number } | undefined;
    if (!node) return 0;
    if (typeof node.level === 'number' && Number.isFinite(node.level)) {
      return Math.max(0, Math.floor(node.level));
    }
    return node.researched ? 1 : 0;
  }

  private formatRecipe(recipe: CrystalRecipe): string {
    const parts = Object.entries(recipe.inputs).map(([itemId, amount]) => `${RECIPE_ITEM_NAMES[itemId] ?? itemId}×${amount}`);
    if (recipe.daoYun) {
      parts.push(`${RECIPE_ITEM_NAMES.daoYun}×${recipe.daoYun}`);
    }
    return `${parts.join(' + ')} / ${recipe.craftSeconds}秒`;
  }

  private getRecipeUnlockText(unlockLevel: number): string {
    if (unlockLevel <= 1) return '初始';
    if (unlockLevel <= 20) return '筑基期';
    if (unlockLevel <= 30) return '金丹期';
    if (unlockLevel <= 40) return '元婴期';
    if (unlockLevel <= 50) return '化神期';
    return '渡劫期';
  }
}
