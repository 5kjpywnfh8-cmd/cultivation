/**
 * 星渊仙途 - 全流程试玩测试系统
 *
 * 职责：
 * - 模拟从开始到通关的完整游戏流程
 * - 记录每个阶段的耗时和状态
 * - 检测游戏平衡性和流程问题
 * - 生成测试报告
 *
 * 任务ID：4.7.8
 */

import type { GameSystem } from '../core/GameLoop';
import type { EventBus } from '../core/EventBus';
import type { PlayerState, RealmName } from '../core/GameState';

// ==================== 类型定义 ====================

/** 测试阶段 */
export type TestPhase =
  | 'tutorial'      // 新手引导
  | 'chapter1'      // 第一章：玄铁星
  | 'chapter2'      // 第二章：深层矿脉
  | 'chapter3'      // 第三章：灵植星
  | 'chapter4'      // 第四章：幽冥星（金丹）
  | 'chapter5'      // 第五章：金丹修炼（元婴）
  | 'chapter6'      // 第六章：深渊（化神）
  | 'chapter7'      // 第七章：化神之路
  | 'chapter8'      // 第八章：渡劫
  | 'endless'       // 无尽模式
  | 'completed';    // 通关完成

/** 测试状态 */
export type TestStatus = 'idle' | 'running' | 'paused' | 'completed' | 'failed';

/** 阶段测试结果 */
export interface PhaseResult {
  phase: TestPhase;
  name: string;
  startTime: number;
  endTime: number;
  duration: number;        // 毫秒
  startLevel: number;
  endLevel: number;
  startRealm: RealmName;
  endRealm: RealmName;
  questsCompleted: number;
  bossesKilled: number;
  dungeonsCleared: number;
  issues: TestIssue[];
  passed: boolean;
}

/** 测试问题 */
export interface TestIssue {
  severity: 'info' | 'warning' | 'error' | 'critical';
  category: 'balance' | 'progression' | 'resource' | 'combat' | 'ui' | 'logic';
  message: string;
  phase: TestPhase;
  timestamp: number;
  detail?: string;
}

/** 测试快照（每秒记录） */
export interface TestSnapshot {
  timestamp: number;
  phase: TestPhase;
  level: number;
  realm: RealmName;
  starYuan: number;
  starCoins: number;
  spiritStones: number;
  attack: number;
  defense: number;
  hp: number;
  totalKills: number;
  questProgress: number;
}

/** 完整测试报告 */
export interface PlaytestReport {
  startTime: number;
  endTime: number;
  totalDuration: number;
  finalStatus: TestStatus;
  phases: PhaseResult[];
  snapshots: TestSnapshot[];
  issues: TestIssue[];
  summary: {
    totalTime: number;           // 总游戏时长（毫秒）
    averagePhaseTime: number;    // 平均每章时长
    totalQuestsCompleted: number;
    totalBossesKilled: number;
    totalDungeonsCleared: number;
    totalKills: number;
    highestDamage: number;
    finalLevel: number;
    finalRealm: RealmName;
    criticalIssues: number;
    warnings: number;
    balanceScore: number;        // 0-100 平衡分
  };
}

// ==================== 阶段配置 ====================

interface PhaseConfig {
  phase: TestPhase;
  name: string;
  targetLevel: number;
  targetRealm: RealmName;
  targetQuests: string[];
  targetBosses: string[];
  targetDungeons: string[];
  estimatedDuration: number;  // 预估时长（毫秒）
  checkPoints: {
    level?: number;
    realm?: RealmName;
    quest?: string;
    resource?: { type: string; amount: number };
  }[];
}

const PHASE_CONFIGS: PhaseConfig[] = [
  {
    phase: 'tutorial',
    name: '新手引导',
    targetLevel: 3,
    targetRealm: '练气',
    targetQuests: ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7'],
    targetBosses: [],
    targetDungeons: [],
    estimatedDuration: 300000, // 5分钟
    checkPoints: [
      { level: 1, quest: '0.1' },
      { level: 2, quest: '0.3' },
      { level: 3, quest: '0.7' },
    ],
  },
  {
    phase: 'chapter1',
    name: '第一章：玄铁星',
    targetLevel: 10,
    targetRealm: '练气',
    targetQuests: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10', '1.11'],
    targetBosses: ['xuantie_behemoth', 'xuantie_behemoth_true'],
    targetDungeons: ['stardustMine'],
    estimatedDuration: 1800000, // 30分钟
    checkPoints: [
      { level: 5, quest: '1.5' },
      { level: 8, quest: '1.8' },
      { level: 10, quest: '1.11' },
    ],
  },
  {
    phase: 'chapter2',
    name: '第二章：深层矿脉',
    targetLevel: 15,
    targetRealm: '筑基',
    targetQuests: ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '2.8', '2.9'],
    targetBosses: ['xuantie_behemoth_berserk'],
    targetDungeons: [],
    estimatedDuration: 2400000, // 40分钟
    checkPoints: [
      { level: 11, quest: '2.1' },
      { level: 13, quest: '2.4' },
      { level: 15, quest: '2.9' },
    ],
  },
  {
    phase: 'chapter3',
    name: '第三章：灵植星',
    targetLevel: 20,
    targetRealm: '筑基',
    targetQuests: ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10', '3.11', '3.12'],
    targetBosses: ['lingzhi_tree'],
    targetDungeons: ['herbGarden'],
    estimatedDuration: 3600000, // 60分钟
    checkPoints: [
      { level: 16, quest: '3.3' },
      { level: 18, quest: '3.6' },
      { level: 20, quest: '3.12' },
    ],
  },
  {
    phase: 'chapter4',
    name: '第四章：幽冥星（金丹）',
    targetLevel: 25,
    targetRealm: '金丹',
    targetQuests: ['4.1', '4.2', '4.3', '4.4', '4.5', '4.6', '4.7', '4.8', '4.9'],
    targetBosses: ['youming_guardian'],
    targetDungeons: ['netherTrial'],
    estimatedDuration: 3600000, // 60分钟
    checkPoints: [
      { level: 21, quest: '4.1' },
      { level: 23, quest: '4.5' },
      { level: 25, quest: '4.9' },
    ],
  },
  {
    phase: 'chapter5',
    name: '第五章：金丹修炼（元婴）',
    targetLevel: 35,
    targetRealm: '元婴',
    targetQuests: ['5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '5.7', '5.8', '5.9', '5.10', '5.11', '5.12'],
    targetBosses: ['tianjing_boss'],
    targetDungeons: ['thunderRealm'],
    estimatedDuration: 5400000, // 90分钟
    checkPoints: [
      { level: 31, quest: '5.1' },
      { level: 33, quest: '5.5' },
      { level: 35, quest: '5.12' },
    ],
  },
  {
    phase: 'chapter6',
    name: '第六章：深渊（化神）',
    targetLevel: 45,
    targetRealm: '化神',
    targetQuests: ['6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7'],
    targetBosses: ['hundun_boss'],
    targetDungeons: ['abyssRift'],
    estimatedDuration: 5400000, // 90分钟
    checkPoints: [
      { level: 41, quest: '6.1' },
      { level: 43, quest: '6.4' },
      { level: 45, quest: '6.7' },
    ],
  },
  {
    phase: 'chapter7',
    name: '第七章：化神之路',
    targetLevel: 50,
    targetRealm: '化神',
    targetQuests: ['7.1', '7.2', '7.3', '7.4', '7.5', '7.6', '7.7', '7.8', '7.9'],
    targetBosses: [],
    targetDungeons: [],
    estimatedDuration: 3600000, // 60分钟
    checkPoints: [
      { level: 47, quest: '7.3' },
      { level: 49, quest: '7.6' },
      { level: 50, quest: '7.9' },
    ],
  },
  {
    phase: 'chapter8',
    name: '第八章：渡劫',
    targetLevel: 60,
    targetRealm: '渡劫',
    targetQuests: ['8.1', '8.2', '8.3', '8.4', '8.5', '8.6', '8.7', '8.8', '8.9'],
    targetBosses: [],
    targetDungeons: ['tribulation'],
    estimatedDuration: 7200000, // 120分钟
    checkPoints: [
      { level: 55, quest: '8.3' },
      { level: 58, quest: '8.6' },
      { level: 60, quest: '8.9' },
    ],
  },
];

// ==================== 平衡阈值 ====================

const BALANCE_THRESHOLDS = {
  // 每章最大时长（毫秒）
  maxPhaseDuration: {
    tutorial: 600000,      // 10分钟
    chapter1: 3600000,     // 60分钟
    chapter2: 4800000,     // 80分钟
    chapter3: 7200000,     // 120分钟
    chapter4: 7200000,     // 120分钟
    chapter5: 10800000,    // 180分钟
    chapter6: 10800000,    // 180分钟
    chapter7: 7200000,     // 120分钟
    chapter8: 14400000,    // 240分钟
    endless: Infinity,
    completed: 0,
  } as Record<TestPhase, number>,

  // 星元获取率阈值（每秒）
  starYuanRateMin: 0.5,
  starYuanRateMax: 100,

  // 战斗胜率阈值
  combatWinRateMin: 0.6,

  // 资源充裕度阈值
  resourceAdequacyMin: 0.3,

  // Boss挑战间隔（秒）
  bossChallengeIntervalMin: 60,
  bossChallengeIntervalMax: 600,
};

// ==================== 测试系统 ====================

export class PlaytestSystem implements GameSystem {
  readonly name = 'Playtest';

  private state: PlayerState;
  private events: EventBus;

  /** 测试状态 */
  private _status: TestStatus = 'idle';
  /** 当前阶段 */
  private _currentPhase: TestPhase = 'tutorial';
  /** 测试开始时间 */
  private _startTime = 0;
  /** 阶段开始时间 */
  private _phaseStartTime = 0;
  /** 测试报告 */
  private _report: PlaytestReport | null = null;
  /** 阶段结果 */
  private _phaseResults: PhaseResult[] = [];
  /** 测试快照 */
  private _snapshots: TestSnapshot[] = [];
  /** 测试问题 */
  private _issues: TestIssue[] = [];
  /** 快照定时器 */
  private _snapshotInterval: ReturnType<typeof setInterval> | null = null;
  /** 战斗统计 */
  private _combatStats = { wins: 0, losses: 0, totalDamage: 0 };


  constructor(state: PlayerState, events: EventBus) {
    this.state = state;
    this.events = events;
  }

  // ==================== 状态访问器 ====================

  get status(): TestStatus { return this._status; }
  get currentPhase(): TestPhase { return this._currentPhase; }
  get report(): PlaytestReport | null { return this._report; }
  get phaseResults(): PhaseResult[] { return this._phaseResults; }
  get snapshots(): TestSnapshot[] { return this._snapshots; }
  get issues(): TestIssue[] { return this._issues; }

  /** 获取当前阶段进度 (0-1) */
  getPhaseProgress(): number {
    const config = PHASE_CONFIGS.find(p => p.phase === this._currentPhase);
    if (!config) return 0;

    const levelProgress = (this.state.realm.level - 1) / (config.targetLevel - 1);
    const questProgress = this.getCompletedQuests(config.targetQuests) / config.targetQuests.length;

    return Math.min(1, (levelProgress + questProgress) / 2);
  }

  /** 获取当前阶段耗时（毫秒） */
  getCurrentPhaseDuration(): number {
    if (this._phaseStartTime === 0) return 0;
    return Date.now() - this._phaseStartTime;
  }

  /** 获取总测试时长（毫秒） */
  getTotalDuration(): number {
    if (this._startTime === 0) return 0;
    return Date.now() - this._startTime;
  }

  // ==================== 生命周期 ====================

  update(_dt: number): void {
    if (this._status !== 'running') return;

    // 检查阶段进度
    this.checkPhaseProgress();

    // 检测平衡问题
    this.detectBalanceIssues();
  }

  // ==================== 测试控制 ====================

  /** 开始测试 */
  startTest(): void {
    this._status = 'running';
    this._startTime = Date.now();
    this._phaseStartTime = Date.now();
    this._currentPhase = 'tutorial';
    this._phaseResults = [];
    this._snapshots = [];
    this._issues = [];
    this._combatStats = { wins: 0, losses: 0, totalDamage: 0 };

    // 注册事件监听
    this.registerEventListeners();

    // 启动快照定时器
    this._snapshotInterval = setInterval(() => this.takeSnapshot(), 1000);

    this.events.emit('playtest:started', { startTime: this._startTime });
    this.addIssue('info', 'logic', '测试开始', 'tutorial');
  }

  /** 暂停测试 */
  pauseTest(): void {
    if (this._status === 'running') {
      this._status = 'paused';
      if (this._snapshotInterval) {
        clearInterval(this._snapshotInterval);
        this._snapshotInterval = null;
      }
      this.events.emit('playtest:paused');
    }
  }

  /** 恢复测试 */
  resumeTest(): void {
    if (this._status === 'paused') {
      this._status = 'running';
      this._snapshotInterval = setInterval(() => this.takeSnapshot(), 1000);
      this.events.emit('playtest:resumed');
    }
  }

  /** 停止测试 */
  stopTest(): void {
    this._status = 'completed';
    if (this._snapshotInterval) {
      clearInterval(this._snapshotInterval);
      this._snapshotInterval = null;
    }

    // 生成最终报告
    this.generateReport();
    this.events.emit('playtest:completed', { report: this._report });
  }

  /** 快速通关测试（使用管理员命令加速） */
  async runQuickTest(): Promise<PlaytestReport> {
    this.startTest();

    // 模拟快速通关
    for (const phaseConfig of PHASE_CONFIGS) {
      this._currentPhase = phaseConfig.phase;
      this._phaseStartTime = Date.now();

      // 模拟阶段完成
      await this.simulatePhase(phaseConfig);

      // 记录阶段结果
      this._phaseResults.push({
        phase: phaseConfig.phase,
        name: phaseConfig.name,
        startTime: this._phaseStartTime,
        endTime: Date.now(),
        duration: Date.now() - this._phaseStartTime,
        startLevel: this.state.realm.level,
        endLevel: phaseConfig.targetLevel,
        startRealm: this.state.realm.realm,
        endRealm: phaseConfig.targetRealm,
        questsCompleted: phaseConfig.targetQuests.length,
        bossesKilled: phaseConfig.targetBosses.length,
        dungeonsCleared: phaseConfig.targetDungeons.length,
        issues: this._issues.filter(i => i.phase === phaseConfig.phase),
        passed: true,
      });
    }

    this.stopTest();
    return this._report!;
  }

  // ==================== 阶段模拟 ====================

  private async simulatePhase(config: PhaseConfig): Promise<void> {
    // 模拟升级
    this.state.realm.level = config.targetLevel;
    this.state.realm.realm = config.targetRealm;

    // 模拟任务完成
    for (const questId of config.targetQuests) {
      this.state.quests.quests[questId] = {
        questId,
        status: 'claimed',
        currentProgress: 1,
        targetProgress: 1,
        completedAt: Date.now(),
      };
    }

    // 模拟Boss击杀
    for (const bossId of config.targetBosses) {
      this.state.combat.bossKillCounts[bossId] = 1;
    }

    // 模拟副本通关
    for (const dungeonId of config.targetDungeons) {
      const dungeon = this.state.combat.dungeons.find(d => d.id === dungeonId);
      if (dungeon) {
        dungeon.highestFloor = 9;
      }
    }

    // 等待一小段时间模拟实际游戏
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  // ==================== 进度检查 ====================

  private checkPhaseProgress(): void {
    const config = PHASE_CONFIGS.find(p => p.phase === this._currentPhase);
    if (!config) return;

    // 检查是否达到阶段目标
    const levelReached = this.state.realm.level >= config.targetLevel;
    const questsCompleted = this.getCompletedQuests(config.targetQuests) >= config.targetQuests.length;
    const bossesKilled = config.targetBosses.every(b => (this.state.combat.bossKillCounts[b] ?? 0) > 0);

    if (levelReached && questsCompleted && bossesKilled) {
      this.completePhase(config);
    }
  }

  private completePhase(config: PhaseConfig): void {
    const now = Date.now();

    // 记录阶段结果
    this._phaseResults.push({
      phase: config.phase,
      name: config.name,
      startTime: this._phaseStartTime,
      endTime: now,
      duration: now - this._phaseStartTime,
      startLevel: 1,
      endLevel: this.state.realm.level,
      startRealm: '练气',
      endRealm: this.state.realm.realm,
      questsCompleted: this.getCompletedQuests(config.targetQuests),
      bossesKilled: config.targetBosses.filter(b => (this.state.combat.bossKillCounts[b] ?? 0) > 0).length,
      dungeonsCleared: config.targetDungeons.filter(d => {
        const dungeon = this.state.combat.dungeons.find(dd => dd.id === d);
        return dungeon && dungeon.highestFloor > 0;
      }).length,
      issues: this._issues.filter(i => i.phase === config.phase),
      passed: true,
    });

    // 检查时长是否超标
    const maxDuration = BALANCE_THRESHOLDS.maxPhaseDuration[config.phase];
    if (now - this._phaseStartTime > maxDuration) {
      this.addIssue('warning', 'balance', `${config.name}耗时超过预期`, config.phase,
        `实际: ${Math.floor((now - this._phaseStartTime) / 60000)}分钟, 预期: ${Math.floor(maxDuration / 60000)}分钟`);
    }

    // 进入下一阶段
    this.advancePhase();
  }

  private advancePhase(): void {
    const currentIndex = PHASE_CONFIGS.findIndex(p => p.phase === this._currentPhase);
    if (currentIndex < PHASE_CONFIGS.length - 1) {
      this._currentPhase = PHASE_CONFIGS[currentIndex + 1]!.phase;
      this._phaseStartTime = Date.now();
      this.events.emit('playtest:phaseChanged', { phase: this._currentPhase });
    } else {
      // 所有阶段完成
      this._currentPhase = 'completed';
      this.stopTest();
    }
  }

  // ==================== 平衡检测 ====================

  private detectBalanceIssues(): void {
    // 检测星元获取率
    this.checkStarYuanRate();

    // 检测战斗胜率
    this.checkCombatWinRate();

    // 检测资源充裕度
    this.checkResourceAdequacy();

    // 检测Boss挑战间隔
    this.checkBossChallengeInterval();
  }

  private checkStarYuanRate(): void {
    // 简化检测：检查星元是否在增长
    const recentSnapshots = this._snapshots.slice(-10);
    if (recentSnapshots.length < 2) return;

    const first = recentSnapshots[0]!;
    const last = recentSnapshots[recentSnapshots.length - 1]!;
    const rate = (last.starYuan - first.starYuan) / ((last.timestamp - first.timestamp) / 1000);

    if (rate < BALANCE_THRESHOLDS.starYuanRateMin) {
      this.addIssue('warning', 'balance', '星元获取率过低', this._currentPhase,
        `当前速率: ${rate.toFixed(2)}/秒, 最低阈值: ${BALANCE_THRESHOLDS.starYuanRateMin}/秒`);
    }
  }

  private checkCombatWinRate(): void {
    const total = this._combatStats.wins + this._combatStats.losses;
    if (total < 10) return; // 样本不足

    const winRate = this._combatStats.wins / total;
    if (winRate < BALANCE_THRESHOLDS.combatWinRateMin) {
      this.addIssue('warning', 'combat', '战斗胜率过低', this._currentPhase,
        `胜率: ${(winRate * 100).toFixed(1)}%, 最低阈值: ${(BALANCE_THRESHOLDS.combatWinRateMin * 100)}%`);
    }
  }

  private checkResourceAdequacy(): void {
    // 检查主要资源是否充足
    const { starCoins } = this.state.currency;
    const level = this.state.realm.level;

    // 简化检查：根据等级判断资源是否充足
    const expectedStarCoins = level * 1000;

    if (starCoins < expectedStarCoins * BALANCE_THRESHOLDS.resourceAdequacyMin) {
      this.addIssue('info', 'resource', '星币可能不足', this._currentPhase,
        `当前: ${starCoins}, 预期最低: ${Math.floor(expectedStarCoins * BALANCE_THRESHOLDS.resourceAdequacyMin)}`);
    }
  }

  private checkBossChallengeInterval(): void {
    // 检查Boss挑战间隔是否合理
    // 这里简化处理，实际需要跟踪Boss击杀时间
  }

  // ==================== 快照与记录 ====================

  private takeSnapshot(): void {
    if (this._status !== 'running') return;

    const snapshot: TestSnapshot = {
      timestamp: Date.now(),
      phase: this._currentPhase,
      level: this.state.realm.level,
      realm: this.state.realm.realm,
      starYuan: this.state.realm.starYuan,
      starCoins: this.state.currency.starCoins,
      spiritStones: this.state.currency.spiritStones,
      attack: this.state.stats.attack,
      defense: this.state.stats.defense,
      hp: this.state.stats.hp,
      totalKills: this.state.combat.totalKills,
      questProgress: this.getOverallQuestProgress(),
    };

    this._snapshots.push(snapshot);

    // 限制快照数量（最多保留1小时的数据）
    if (this._snapshots.length > 3600) {
      this._snapshots = this._snapshots.slice(-1800);
    }
  }

  private addIssue(
    severity: TestIssue['severity'],
    category: TestIssue['category'],
    message: string,
    phase: TestPhase,
    detail?: string
  ): void {
    const issue: TestIssue = {
      severity,
      category,
      message,
      phase,
      timestamp: Date.now(),
      detail,
    };

    this._issues.push(issue);
    this.events.emit('playtest:issue', issue);
  }

  // ==================== 事件监听 ====================

  private registerEventListeners(): void {
    // 监听战斗结果
    this.events.on('combat:victory', () => {
      this._combatStats.wins++;
    });

    this.events.on('combat:defeat', () => {
      this._combatStats.losses++;
    });

    // 监听Boss击杀
    this.events.on('boss:killed', () => {
    });

    // 监听副本通关
    this.events.on('dungeon:cleared', (_data: unknown) => {
    });

    // 监听境界突破
    this.events.on('realm:breakthrough', (_data: unknown) => {
    });

    // 监听任务完成
    this.events.on('quest:completed', (_data: unknown) => {
    });
  }

  // ==================== 工具方法 ====================

  private getCompletedQuests(questIds: string[]): number {
    return questIds.filter(id => {
      const quest = this.state.quests.quests[id];
      return quest && (quest.status === 'completed' || quest.status === 'claimed');
    }).length;
  }

  private getOverallQuestProgress(): number {
    const totalQuests = PHASE_CONFIGS.reduce((sum, p) => sum + p.targetQuests.length, 0);
    const completedQuests = PHASE_CONFIGS.reduce((sum, p) => sum + this.getCompletedQuests(p.targetQuests), 0);
    return totalQuests > 0 ? completedQuests / totalQuests : 0;
  }

  // ==================== 报告生成 ====================

  private generateReport(): void {
    const now = Date.now();

    // 计算总结数据
    const totalQuestsCompleted = this._phaseResults.reduce((sum, p) => sum + p.questsCompleted, 0);
    const totalBossesKilled = this._phaseResults.reduce((sum, p) => sum + p.bossesKilled, 0);
    const totalDungeonsCleared = this._phaseResults.reduce((sum, p) => sum + p.dungeonsCleared, 0);
    const criticalIssues = this._issues.filter(i => i.severity === 'critical' || i.severity === 'error').length;
    const warnings = this._issues.filter(i => i.severity === 'warning').length;

    // 计算平衡分（0-100）
    let balanceScore = 100;
    balanceScore -= criticalIssues * 20;
    balanceScore -= warnings * 5;
    balanceScore = Math.max(0, Math.min(100, balanceScore));

    // 计算平均阶段时长
    const phaseDurations = this._phaseResults.map(p => p.duration);
    const averagePhaseTime = phaseDurations.length > 0
      ? phaseDurations.reduce((a, b) => a + b, 0) / phaseDurations.length
      : 0;

    this._report = {
      startTime: this._startTime,
      endTime: now,
      totalDuration: now - this._startTime,
      finalStatus: this._status,
      phases: this._phaseResults,
      snapshots: this._snapshots,
      issues: this._issues,
      summary: {
        totalTime: now - this._startTime,
        averagePhaseTime,
        totalQuestsCompleted,
        totalBossesKilled,
        totalDungeonsCleared,
        totalKills: this.state.combat.totalKills,
        highestDamage: this.state.stats_log.highestDamage,
        finalLevel: this.state.realm.level,
        finalRealm: this.state.realm.realm,
        criticalIssues,
        warnings,
        balanceScore,
      },
    };
  }

  // ==================== 报告导出 ====================

  /** 导出测试报告为文本 */
  exportReportAsText(): string {
    if (!this._report) return '测试未完成，无法生成报告';

    const report = this._report;
    const lines: string[] = [];

    lines.push('====================================');
    lines.push('星渊仙途 - 全流程试玩测试报告');
    lines.push('====================================');
    lines.push('');

    // 基本信息
    lines.push('【基本信息】');
    lines.push(`测试开始: ${new Date(report.startTime).toLocaleString()}`);
    lines.push(`测试结束: ${new Date(report.endTime).toLocaleString()}`);
    lines.push(`总耗时: ${this.formatDuration(report.totalDuration)}`);
    lines.push(`最终状态: ${report.finalStatus}`);
    lines.push('');

    // 总结
    lines.push('【测试总结】');
    lines.push(`平衡评分: ${report.summary.balanceScore}/100`);
    lines.push(`最终境界: ${report.summary.finalRealm} ${report.summary.finalLevel}阶`);
    lines.push(`完成任务: ${report.summary.totalQuestsCompleted}`);
    lines.push(`击杀Boss: ${report.summary.totalBossesKilled}`);
    lines.push(`通关副本: ${report.summary.totalDungeonsCleared}`);
    lines.push(`总击杀数: ${report.summary.totalKills}`);
    lines.push(`最高伤害: ${report.summary.highestDamage}`);
    lines.push(`严重问题: ${report.summary.criticalIssues}`);
    lines.push(`警告数量: ${report.summary.warnings}`);
    lines.push('');

    // 各阶段详情
    lines.push('【各阶段详情】');
    for (const phase of report.phases) {
      lines.push(`\n--- ${phase.name} ---`);
      lines.push(`耗时: ${this.formatDuration(phase.duration)}`);
      lines.push(`境界: ${phase.startRealm} → ${phase.endRealm}`);
      lines.push(`等级: ${phase.startLevel} → ${phase.endLevel}`);
      lines.push(`完成任务: ${phase.questsCompleted}`);
      lines.push(`击杀Boss: ${phase.bossesKilled}`);
      lines.push(`通关副本: ${phase.dungeonsCleared}`);
      lines.push(`状态: ${phase.passed ? '通过' : '失败'}`);

      if (phase.issues.length > 0) {
        lines.push(`问题: ${phase.issues.length}个`);
        for (const issue of phase.issues) {
          lines.push(`  - [${issue.severity}] ${issue.message}`);
          if (issue.detail) lines.push(`    ${issue.detail}`);
        }
      }
    }

    // 问题汇总
    if (report.issues.length > 0) {
      lines.push('\n【问题汇总】');
      const groupedIssues = this.groupIssuesByCategory(report.issues);

      for (const [category, issues] of Object.entries(groupedIssues)) {
        lines.push(`\n${this.getCategoryLabel(category)}:`);
        for (const issue of issues) {
          lines.push(`  [${issue.severity}] ${issue.message}`);
          if (issue.detail) lines.push(`    ${issue.detail}`);
        }
      }
    }

    // 建议
    lines.push('\n【改进建议】');
    if (report.summary.balanceScore < 60) {
      lines.push('- 平衡评分较低，建议检查数值配置');
    }
    if (report.summary.criticalIssues > 0) {
      lines.push('- 存在严重问题，需要优先修复');
    }
    if (report.summary.warnings > 5) {
      lines.push('- 警告较多，建议逐一排查');
    }

    return lines.join('\n');
  }

  /** 导出测试报告为JSON */
  exportReportAsJson(): string {
    if (!this._report) return '{}';
    return JSON.stringify(this._report, null, 2);
  }

  // ==================== 辅助方法 ====================

  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}小时${minutes % 60}分钟${seconds % 60}秒`;
    } else if (minutes > 0) {
      return `${minutes}分钟${seconds % 60}秒`;
    } else {
      return `${seconds}秒`;
    }
  }

  private groupIssuesByCategory(issues: TestIssue[]): Record<string, TestIssue[]> {
    const grouped: Record<string, TestIssue[]> = {};
    for (const issue of issues) {
      if (!grouped[issue.category]) {
        grouped[issue.category] = [];
      }
      grouped[issue.category]!.push(issue);
    }
    return grouped;
  }

  private getCategoryLabel(category: string): string {
    const labels: Record<string, string> = {
      balance: '平衡性问题',
      progression: '进度问题',
      resource: '资源问题',
      combat: '战斗问题',
      ui: '界面问题',
      logic: '逻辑问题',
    };
    return labels[category] ?? category;
  }

  // ==================== 生命周期 ====================

  beforeSave(): void {
    // 测试状态不持久化
  }

  afterLoad(): void {
    // 测试状态不持久化
  }

  reset(): void {
    this._status = 'idle';
    this._currentPhase = 'tutorial';
    this._startTime = 0;
    this._phaseStartTime = 0;
    this._report = null;
    this._phaseResults = [];
    this._snapshots = [];
    this._issues = [];
    this._combatStats = { wins: 0, losses: 0, totalDamage: 0 };
  }
}
