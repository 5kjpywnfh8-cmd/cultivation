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
      resolveJsonModule: true,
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

function createStateWithFarm() {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const state = createNewPlayerState();
  const map = Array.from({ length: 4 }, (_, y) =>
    Array.from({ length: 4 }, (_, x) => ({
      x,
      y,
      type: 'empty',
      status: 'revealed',
    })),
  );
  map[0][0] = {
    x: 0,
    y: 0,
    type: 'farm',
    status: 'revealed',
    wildResourceId: 'wood_crystal',
    wildHarvestsRemaining: 2,
  };
  state._maps = {
    origin: map,
  };
  state._playerPositions = { origin: { x: 0, y: 0 } };
  state._totalBuildsCompleted = 0;
  return state;
}

function createMapSystem(state, events) {
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');
  return new MapSystem(state, events, readConfig('planet-maps').planetMaps);
}

function addItem(state, id, quantity) {
  state.inventory.items[id] = { id, name: id, type: 'resource', quantity, maxStack: 0 };
}

test('wild farm tiles provide two manual harvests and can drop seeds into the drop log', () => {
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const state = createStateWithFarm();
  const events = new EventBus();
  const drops = [];
  events.on('map:seedDropped', payload => drops.push(payload));

  const mapSystem = createMapSystem(state, events);
  mapSystem.afterLoad();

  const first = mapSystem.collectResource('origin', 0, 0);
  assert.equal(first.success, true, 'wild farm resource should be collectable');
  assert.equal(first.rewards?.wood_crystal, 8, 'first wild wood crystal harvest should use the configured fixed amount');
  assert.equal(first.rewards?.wood_crystal_vine_seed, 1, 'deterministic wild harvest should award its matching seed in this fixture');
  assert.equal(state.inventory.items.wood_crystal_vine_seed?.quantity, 1, 'seed reward should enter inventory');
  assert.equal(drops.length, 1, 'seed drop should be logged through a map event');

  const tile = mapSystem.getMap('origin')[0][0];
  assert.equal(tile.wildHarvestsRemaining, 1, 'wild farm harvest count should decrease');
  assert.equal(tile.resourceAmount, undefined, 'farm tiles should not expose mine-like reserves');
  assert.equal(tile.maxResourceAmount, undefined, 'farm tiles should not expose max reserve totals');

  tile.cooldownEndsAt = Date.now() - 1;
  const second = mapSystem.collectResource('origin', 0, 0);
  assert.equal(second.success, true);
  assert.equal(tile.wildHarvestsRemaining, 0, 'wild farm should be exhausted after two manual harvests');
});

test('building a farm facility can overwrite unharvested wild resources with an explicit warning', () => {
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const state = createStateWithFarm();
  addItem(state, 'wood_crystal', 20);
  addItem(state, 'spirit_liquid', 20);

  const mapSystem = createMapSystem(state, new EventBus());
  mapSystem.afterLoad();

  const result = mapSystem.buildStructure('origin', 0, 0, 'farm_building');
  assert.equal(result.success, true, 'farm facility should be buildable on farm land');
  assert.match(result.message, /wild resource overwritten/i, 'build result should warn that wild resources were overwritten');

  const tile = mapSystem.getMap('origin')[0][0];
  assert.equal(tile.wildResourceId, undefined, 'wild resource identity should be cleared after overwrite');
  assert.equal(tile.wildHarvestsRemaining, 0, 'wild harvest charges should be cleared after overwrite');
});

test('farm facilities require a selected crop and consume one seed before producing', () => {
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const state = createStateWithFarm();
  const now = Date.now();
  addItem(state, 'wood_crystal', 20);
  addItem(state, 'spirit_liquid', 20);
  addItem(state, 'wood_crystal_vine_seed', 1);

  state._lastAutoProductionAt = now - 60_000;
  const mapSystem = createMapSystem(state, new EventBus());
  mapSystem.afterLoad();
  mapSystem.buildStructure('origin', 0, 0, 'farm_building');
  const building = mapSystem.getBuilding('origin', 0, 0);
  assert.ok(building);

  assert.deepEqual(mapSystem.getBuildingProductionPerMin(building), {}, 'unseeded farm facility should not produce');

  const planted = mapSystem.setFarmCrop('origin', 0, 0, 'wood_crystal_vine');
  assert.equal(planted.success, true, 'valid crop should be plantable');
  assert.equal(state.inventory.items.wood_crystal_vine_seed?.quantity, 0, 'planting should consume one seed');
  assert.deepEqual(mapSystem.getBuildingProductionPerMin(building), { wood_crystal: 30 }, 'wood crystal vine should produce wood crystal');

  mapSystem.update(0);
  assert.equal(building.storedResources.wood_crystal, 30, 'one minute of seeded farm output should be stored');
  assert.ok((building.nutrition ?? 100) < 100, 'active farm production should consume nutrition');
});

test('missing seeds block crop changes and fertilizer restores nutrition output', () => {
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const state = createStateWithFarm();
  addItem(state, 'wood_crystal', 20);
  addItem(state, 'spirit_liquid', 20);
  addItem(state, 'wood_crystal_vine_seed', 1);
  addItem(state, 'basic_fertilizer', 1);

  const mapSystem = createMapSystem(state, new EventBus());
  mapSystem.afterLoad();
  mapSystem.buildStructure('origin', 0, 0, 'farm_building');
  mapSystem.setFarmCrop('origin', 0, 0, 'wood_crystal_vine');
  const building = mapSystem.getBuilding('origin', 0, 0);
  assert.ok(building);

  building.nutrition = 0;
  assert.deepEqual(mapSystem.getBuildingProductionPerMin(building), { wood_crystal: 9 }, 'zero nutrition should keep a 30% output floor');

  const missing = mapSystem.setFarmCrop('origin', 0, 0, 'wood_crystal_vine');
  assert.equal(missing.success, false, 'replanting should require another seed');
  assert.match(missing.message, /seed/i, 'missing seed reason should be explicit');

  const fertilized = mapSystem.applyFertilizer('origin', 0, 0, 'basic_fertilizer');
  assert.equal(fertilized.success, true, 'fertilizer should be usable on planted farms');
  assert.equal(building.nutrition, 25, 'basic fertilizer should restore 25 nutrition');
  assert.deepEqual(mapSystem.getBuildingProductionPerMin(building), { wood_crystal: 14 }, 'fertilized nutrition should improve output');
});

test('farm crop seeds have shop, monster, or manual harvest sources', () => {
  const crops = readConfig('farm-crops').crops;
  const shop = readConfig('shop-config');
  const monsters = readConfig('monster-templates');

  const shopSeeds = new Set();
  for (const category of Object.values(shop.categories)) {
    for (const item of Object.values(category.items)) {
      for (const giveId of Object.keys(item.giveItems ?? {})) {
        if (giveId.endsWith('_seed')) shopSeeds.add(giveId);
      }
    }
  }

  const monsterSeeds = new Set();
  const walkDrops = value => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry?.id?.endsWith?.('_seed')) monsterSeeds.add(entry.id);
        walkDrops(entry);
      }
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      if (key.endsWith('_seed')) monsterSeeds.add(key);
      walkDrops(child);
    }
  };
  walkDrops(monsters);

  const manualSeeds = new Set();
  for (const crop of Object.values(crops)) {
    for (const seedId of crop.manualDropFrom ?? []) manualSeeds.add(seedId);
  }

  for (const crop of Object.values(crops)) {
    assert.ok(crop.seedId, `${crop.id} should declare a seed`);
    assert.ok(
      shopSeeds.has(crop.seedId) || monsterSeeds.has(crop.seedId) || manualSeeds.has(crop.seedId),
      `${crop.seedId} should have at least one acquisition source`,
    );
  }
});
