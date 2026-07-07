import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map();

function loadTsModule(filePath) {
  const absolutePath = path.resolve(root, filePath);
  if (moduleCache.has(absolutePath)) return moduleCache.get(absolutePath).exports;

  const source = fs.readFileSync(absolutePath, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  moduleCache.set(absolutePath, mod);

  const dirname = path.dirname(absolutePath);
  const localRequire = specifier => {
    if (!specifier.startsWith('.')) return nodeRequire(specifier);

    const basePath = path.resolve(dirname, specifier);
    const candidates = [
      basePath,
      `${basePath}.ts`,
      `${basePath}.json`,
      path.join(basePath, 'index.ts'),
    ];

    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      if (candidate.endsWith('.json')) {
        return JSON.parse(fs.readFileSync(candidate, 'utf8'));
      }
      if (candidate.endsWith('.ts')) {
        return loadTsModule(candidate);
      }
      return nodeRequire(candidate);
    }

    return nodeRequire(specifier);
  };

  new Function('require', 'module', 'exports', '__filename', '__dirname', output)(
    localRequire,
    mod,
    mod.exports,
    absolutePath,
    dirname,
  );

  return mod.exports;
}

function createBossSystem(bossConfigs) {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { StatusEffectSystem } = loadTsModule('src/systems/StatusEffectSystem.ts');
  const { BossSystem } = loadTsModule('src/systems/BossSystem.ts');

  const state = createNewPlayerState();
  const events = new EventBus();
  const statusEffects = new StatusEffectSystem(state, events);
  const bossSystem = new BossSystem(state, events, statusEffects, bossConfigs);

  return { state, events, bossSystem };
}

test('BossSystem emits design boss lifecycle events and kills after granting drops', () => {
  const { state, events, bossSystem } = createBossSystem({
    test_boss: {
      id: 'test_boss',
      name: 'Test Boss',
      planet: 'xuantie',
      stats: { attack: 1, defense: 0, hp: 1 },
      skills: [],
      drops: [{ id: 'starCoins', chance: 1, min: 7, max: 7 }],
      refreshInterval: 180,
      unlockCondition: { level: 1 },
    },
  });

  state.realm.level = 1;
  state.stats.attack = 1000;
  state.stats.defense = 0;
  state.stats.hp = 100;
  state.stats.currentHp = 100;
  state.stats.critRate = 0;
  state.currency.starCoins = 0;

  let started = null;
  let killed = null;

  events.on('boss:started', data => {
    started = data;
  });
  events.on('boss:killed', data => {
    killed = {
      ...data,
      observedStarCoins: state.currency.starCoins,
    };
  });

  assert.equal(bossSystem.challengeBoss('test_boss'), true, 'unlocked boss challenge should start');
  assert.equal(started?.bossId, 'test_boss', 'boss:started should identify the challenged boss');

  const round = bossSystem.executeRound();

  assert.equal(round?.drops.starCoins, 7, 'configured guaranteed drop should roll');
  assert.equal(state.currency.starCoins, 7, 'drop should be granted to player currency');
  assert.equal(killed?.bossId, 'test_boss', 'boss:killed should identify the defeated boss');
  assert.equal(killed?.observedStarCoins, 7, 'boss:killed must fire after drops are granted');
});

test('BossSystem emits design defeat event when the player loses', () => {
  const { state, events, bossSystem } = createBossSystem({
    deadly_boss: {
      id: 'deadly_boss',
      name: 'Deadly Boss',
      planet: 'xuantie',
      stats: { attack: 999999, defense: 0, hp: 999999 },
      skills: [],
      drops: [{ id: 'starCoins', chance: 1, min: 1, max: 1 }],
      refreshInterval: 180,
      unlockCondition: { level: 1 },
    },
  });

  state.realm.level = 1;
  state.stats.attack = 1;
  state.stats.defense = 0;
  state.stats.hp = 10;
  state.stats.currentHp = 10;
  state.stats.critRate = 0;

  let defeated = null;
  events.on('boss:defeated', data => {
    defeated = data;
  });

  assert.equal(bossSystem.challengeBoss('deadly_boss'), true, 'deadly boss challenge should start');
  bossSystem.executeRound();

  assert.equal(defeated?.bossId, 'deadly_boss', 'boss:defeated should identify the boss that defeated the player');
});
