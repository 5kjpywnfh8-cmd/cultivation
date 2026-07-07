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

function createFarmSystem() {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { FarmSystem } = loadTsModule('src/systems/FarmSystem.ts');
  const { SaveSystem } = loadTsModule('src/systems/SaveSystem.ts');

  const state = createNewPlayerState();
  state.planets.lingzhi.unlocked = true;
  state.planets.lingzhi.farmPlots = [{ plotId: 1, seedId: null, plantedAt: 0, harvestAt: 0, level: 1, autoReplant: false }];
  state.currency.starCoins = 10_000_000;

  const events = new EventBus();
  const farmSystem = new FarmSystem(state, events);
  return { state, farmSystem, saveSystem: new SaveSystem(state, events, undefined, farmSystem) };
}

test('farm seed tiers match the designed plot-level unlock ladder', () => {
  const { farmSystem } = createFarmSystem();
  const seedRequirements = Object.fromEntries(
    farmSystem.getSeedConfigs().map(seed => [seed.id, seed.requiredPlotLevel]),
  );

  assert.deepEqual(seedRequirements, {
    spirit_grass_seed: 1,
    centennial_grass_seed: 2,
    millennial_grass_seed: 4,
    rare_spirit_seed: 6,
    epic_spirit_seed: 8,
    legendary_spirit_seed: 10,
  });
});

test('farm plot level gates planting and level 10 yields use 3.5 multiplier', () => {
  const realRandom = Math.random;
  Math.random = () => 0;

  try {
    const { state, farmSystem } = createFarmSystem();
    const plot = state.planets.lingzhi.farmPlots[0];

    assert.equal(farmSystem.plantSeed(1, 'legendary_spirit_seed'), false, 'Lv1 plot cannot plant legendary seeds');

    plot.level = 10;
    assert.equal(farmSystem.plantSeed(1, 'legendary_spirit_seed'), true, 'Lv10 plot can plant legendary seeds');
    plot.autoReplant = false;
    plot.harvestAt = Date.now() - 1;

    const result = farmSystem.harvest(1);

    assert.equal(farmSystem.getPlotYieldMultiplier(10), 3.5, 'Lv10 plot should use 3.5 yield multiplier');
    assert.equal(result?.amount, Math.floor(15 * 3.5), 'minimum legendary harvest should be multiplied by Lv10 yield');
    assert.equal(state.inventory.items.legendary_herb?.quantity, result?.amount, 'harvest should be traceable in inventory');
  } finally {
    Math.random = realRandom;
  }
});

test('offline farm auto harvest is capped by the offline duration limit', () => {
  const realNow = Date.now;
  const now = 1_800_000_000_000;
  Date.now = () => now;

  try {
    const { state, saveSystem } = createFarmSystem();
    const growMs = 57_600 * 1000;
    const plot = state.planets.lingzhi.farmPlots[0];

    state.lastOnlineAt = now - growMs;
    state.offlineConfig.autoHarvest = true;
    state.offlineConfig.offlineMultiplier = 1;
    state.offlineConfig.maxOfflineSeconds = 8 * 60 * 60;
    plot.seedId = 'legendary_spirit_seed';
    plot.plantedAt = now - growMs;
    plot.harvestAt = now;
    plot.level = 10;

    const rewards = saveSystem.calculateOfflineRewards();

    assert.equal(rewards?.offlineMinutes, 480, 'offline calculation should expose the capped 8 hour window');
    assert.deepEqual(
      rewards?.farmHarvests,
      {},
      'a 16 hour seed should not be harvested when the capped offline window is only 8 hours',
    );
  } finally {
    Date.now = realNow;
  }
});
