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

function readConfig(name) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/config', `${name}.json`), 'utf8'));
}

function createBuilding(type, x, y, storedResources = {}) {
  const now = Date.now();
  const maxHp = type === 'miner' ? 300 : 500;
  return {
    id: `origin:${x}:${y}`,
    type,
    x,
    y,
    level: 1,
    planetId: 'origin',
    hp: maxHp,
    maxHp,
    storedResources,
    lastProducedAt: now - 60_000,
    paused: false,
    autoCollect: false,
  };
}

function createEmptyMap(width, height) {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      x,
      y,
      type: 'empty',
      status: 'revealed',
    })),
  );
}

function createMapWithMines(width, height, mines) {
  const map = createEmptyMap(width, height);
  for (const mine of mines) {
    map[mine.y][mine.x] = {
      x: mine.x,
      y: mine.y,
      type: 'mine',
      status: 'revealed',
      resourceId: mine.resourceId,
      resourceAmount: mine.resourceAmount,
      maxResourceAmount: mine.maxResourceAmount ?? mine.resourceAmount,
      buildingId: mine.buildingId,
      originalType: 'mine',
      originalResourceId: mine.resourceId,
      originalResourceAmount: mine.resourceAmount,
    };
  }
  return map;
}

test('adjacent production buildings consume upstream stored materials before global inventory', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  const events = new EventBus();
  const now = Date.now();

  state.inventory.items = {};
  state._lastAutoProductionAt = now - 60_000;
  state._maps = {
    origin: createMapWithMines(2, 1, [
      { x: 1, y: 0, resourceId: 'iron_ore', resourceAmount: 600, buildingId: 'miner' },
    ]),
  };
  state._buildings = {
    'origin:0:0': createBuilding('smelter', 0, 0),
    'origin:1:0': createBuilding('miner', 1, 0, { iron_ore: 3, copper_ore: 2 }),
  };

  const mapSystem = new MapSystem(state, events, readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();
  mapSystem.update(0);

  const smelter = mapSystem.getBuilding('origin', 0, 0);
  const miner = mapSystem.getBuilding('origin', 1, 0);

  assert.ok(smelter, 'smelter should exist after load');
  assert.ok(miner, 'miner should exist after load');
  assert.equal(smelter.paused, false, 'smelter should not pause when adjacent upstream storage has enough inputs');
  assert.equal(smelter.storedResources.alloy_ingot, 1, 'smelter should produce alloy from adjacent miner storage');
  assert.equal(miner.storedResources.iron_ore, 216, 'iron-vein miner should replenish iron at the high-throughput adjacent rate');
  assert.equal(miner.storedResources.copper_ore, undefined, 'iron-vein miner should not regenerate copper after smelter consumption');
  assert.equal(state.inventory.items.iron_ore, undefined, 'adjacent transfer must not require global iron inventory');
  assert.equal(state.inventory.items.copper_ore, undefined, 'adjacent transfer must not require global copper inventory');
});

test('damaged production buildings generate less output and collect-all moves stored items to inventory', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  const now = Date.now();
  state._lastAutoProductionAt = now - 60_000;
  state._maps = {
    origin: createMapWithMines(7, 7, [
      { x: 0, y: 0, resourceId: 'iron_ore', resourceAmount: 600, buildingId: 'miner' },
      { x: 6, y: 6, resourceId: 'iron_ore', resourceAmount: 600, buildingId: 'miner' },
    ]),
  };
  state._buildings = {
    'origin:0:0': createBuilding('miner', 0, 0),
    'origin:6:6': { ...createBuilding('miner', 6, 6), hp: 75, maxHp: 300 },
  };

  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();
  mapSystem.update(0);

  const healthy = mapSystem.getBuilding('origin', 0, 0);
  const damaged = mapSystem.getBuilding('origin', 6, 6);
  assert.ok(healthy);
  assert.ok(damaged);
  assert.ok(
    (healthy.storedResources.iron_ore ?? 0) > (damaged.storedResources.iron_ore ?? 0),
    'hp below 50% should reduce production output',
  );

  const collected = mapSystem.collectAllResources('origin');
  assert.equal(collected.success, true, 'collect-all should collect building stored resources');
  assert.ok((state.inventory.items.iron_ore?.quantity ?? 0) > 0, 'collected output should enter inventory');
  assert.equal(Object.keys(healthy.storedResources).length, 0, 'collect-all should clear healthy building storage');
  assert.equal(Object.keys(damaged.storedResources).length, 0, 'collect-all should clear damaged building storage');
});

test('low-rate production buildings accumulate progress across minute ticks', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const originalNow = Date.now;
  let fakeNow = 1_800_000_000_000;
  Date.now = () => fakeNow;

  try {
    const state = createNewPlayerState();
    state.inventory.items = {
      essence: { id: 'essence', name: '灵液精华', type: 'resource', quantity: 10, maxStack: 0 },
      dark_moss: { id: 'dark_moss', name: '幽冥苔', type: 'resource', quantity: 10, maxStack: 0 },
    };
    state._lastAutoProductionAt = fakeNow - 60_000;
    state._maps = { origin: createEmptyMap(1, 1) };
    state._buildings = {
      'origin:0:0': createBuilding('extractor', 0, 0),
    };

    const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
    mapSystem.afterLoad();

    mapSystem.update(0);
    const extractor = mapSystem.getBuilding('origin', 0, 0);
    assert.ok(extractor);
    assert.equal(extractor.storedResources.enhancement_stone, undefined, '0.5/min should not round up on the first minute');
    assert.equal(extractor.paused, false, 'low-rate building should stay active while accumulating partial progress');

    fakeNow += 60_000;
    mapSystem.update(0);

    assert.equal(extractor.storedResources.enhancement_stone, 1, 'two 0.5/min ticks should produce one item');
    assert.equal(state.inventory.items.essence.quantity, 6, 'two minutes should consume recipe inputs continuously');
    assert.equal(state.inventory.items.dark_moss.quantity, 6, 'two minutes should consume all required inputs continuously');
  } finally {
    Date.now = originalNow;
  }
});
