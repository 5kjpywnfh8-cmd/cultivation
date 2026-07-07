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
      if (candidate.endsWith('.json')) return JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (candidate.endsWith('.ts')) return loadTsModule(candidate);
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

function readConfig(name) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/config', `${name}.json`), 'utf8'));
}

function createEventBus() {
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  return new EventBus();
}

function createRealmSystem(state) {
  const { RealmSystem } = loadTsModule('src/systems/RealmSystem.ts');
  return new RealmSystem(state, createEventBus(), readConfig('realm-stats').levels);
}

function createSaveSystem(state) {
  const { SaveSystem } = loadTsModule('src/systems/SaveSystem.ts');
  return new SaveSystem(state, createEventBus());
}

function createState() {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  return createNewPlayerState();
}

test('online cultivation stops star yuan at the current breakthrough requirement', () => {
  const state = createState();
  state.realm.starYuan = 99;
  state.realm.starYuanToNext = 100;

  createRealmSystem(state).update(10);

  assert.equal(state.realm.starYuan, 100, '星元满后不应继续超过当前突破需求');
});

test('offline cultivation reward preview is capped by remaining star yuan room', () => {
  const state = createState();
  state.realm.starYuan = 95;
  state.realm.starYuanToNext = 100;

  const now = new Date('2026-07-07T12:00:00+08:00').getTime();
  state.lastOnlineAt = now - 60 * 60 * 1000;

  const originalNow = Date.now;
  Date.now = () => now;
  try {
    const rewards = createSaveSystem(state).calculateOfflineRewards();

    assert.ok(rewards, 'one offline hour should produce a reward preview');
    assert.equal(rewards.starYuan, 5);
    assert.equal(state.pendingOfflineRewards?.starYuan, 5);
    assert.equal(state.pendingOfflineRewards?.breakdown.realmStarYuan, 5);
  } finally {
    Date.now = originalNow;
  }
});

test('claiming offline cultivation rewards cannot push star yuan beyond the current requirement', () => {
  const state = createState();
  state.realm.starYuan = 98;
  state.realm.starYuanToNext = 100;
  state.pendingOfflineRewards = {
    offlineSeconds: 60,
    resources: {},
    starCoins: 0,
    starYuan: 50,
    farmHarvests: {},
    breakdown: {
      coefficients: {
        autoCombat: 0.2,
        autoCollect: 0.5,
        buildingProduction: 0.5,
        farm: 1,
        starYuan: 0.3,
      },
      rewardScale: 1,
      combatStarCoins: 0,
      gatherResources: {},
      buildingProductionItems: {},
      productionItems: {},
      legacyProductionItems: {},
      farmItems: {},
      realmStarYuan: 50,
      consumedMaterials: {},
    },
    claimed: false,
  };

  assert.equal(createSaveSystem(state).claimOfflineRewards(), true);
  assert.equal(state.realm.starYuan, 100);
});

test('breakthrough from a legacy overfilled state does not carry overflow into the next level', () => {
  const state = createState();
  state.realm.starYuan = 150;
  state.realm.starYuanToNext = 100;

  assert.equal(createRealmSystem(state).breakthrough(), true);
  assert.equal(state.realm.level, 2);
  assert.equal(state.realm.starYuan, 0);
});
