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

function planetSpec(planet) {
  return {
    id: planet.id,
    name: planet.name,
    terrainId: planet.terrain.id,
    resourceId: planet.resources.id,
    monsterIds: planet.monsters.map(monster => monster.id),
    seed: planet.seed,
    quality: planet.quality,
    hasBoss: planet.hasBoss,
    width: planet.width,
    height: planet.height,
  };
}

test('random planet seed and generated identity survive save reload', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');
  const { RandomPlanetSystem } = loadTsModule('src/systems/RandomPlanetSystem.ts');

  const state = createNewPlayerState();
  const events = new EventBus();
  const mapSystem = new MapSystem(state, events, readConfig('planet-maps').planetMaps);
  const randomPlanets = new RandomPlanetSystem(state, events, mapSystem);

  const result = randomPlanets.explore();
  assert.equal(result.success, true, 'active exploration should discover one random planet');
  const before = planetSpec(result.planet);

  randomPlanets.beforeSave();

  const reloadedEvents = new EventBus();
  const reloadedMap = new MapSystem(state, reloadedEvents, readConfig('planet-maps').planetMaps);
  const reloadedRandomPlanets = new RandomPlanetSystem(state, reloadedEvents, reloadedMap);
  reloadedRandomPlanets.afterLoad();
  const restored = reloadedRandomPlanets.getDiscoveredPlanets()[0];

  assert.deepEqual(planetSpec(restored), before, 'saved random planet must restore from its seed snapshot');
});

test('the 50th successful trade triggers pity reward and resets pity counter', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { TradeSystem } = loadTsModule('src/systems/TradeSystem.ts');

  const state = createNewPlayerState();
  const events = new EventBus();
  const now = Date.now();
  let pityReward = null;

  events.on('trade:pityReward', data => {
    pityReward = data;
  });

  state.currency.starCoins = 100;
  state._trade = {
    npcs: [{
      id: 'npc_test',
      name: 'Test Trader',
      type: 'starMerchant',
      planetId: 'origin',
      discoveredAt: now,
      expiresAt: now + 60_000,
      refreshCount: 0,
      inventory: [{
        id: 'test_trade_item',
        name: 'Test Trade Item',
        type: 'resource',
        giveItem: 'iron_ore',
        giveAmount: 1,
        wantItem: 'starCoins',
        wantAmount: 1,
        rarity: 'common',
      }],
    }],
    tradeHistory: [],
    pityCounter: 49,
    pityTriggerCount: 0,
    collectedItems: [],
    collectionTitles: [],
    tradeDiscount: 0,
    rareChanceBonus: 0,
    sellHistory: [],
    exchangeHistory: [],
    dailyStarCoinExchangeCount: 0,
    lastExchangeResetDate: '',
  };

  const tradeSystem = new TradeSystem(state, events);
  tradeSystem.afterLoad();

  const result = tradeSystem.executeTrade('npc_test', 'test_trade_item');

  assert.equal(result.success, true, 'the trade itself should succeed');
  assert.equal(tradeSystem.getPityInfo().current, 0, 'pity counter should reset after the 50th trade');
  assert.equal(tradeSystem.getPityInfo().triggerCount, 1, 'pity trigger count should increase');
  assert.ok(pityReward, 'pity reward event should be emitted on the 50th trade');
  assert.ok(state.inventory.items[pityReward.itemId]?.quantity >= pityReward.amount, 'pity reward should be traceable in inventory');
});

test('non-repeatable active events cannot be triggered again after expiring', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { EventSystem } = loadTsModule('src/systems/EventSystem.ts');

  const realNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;

  try {
    const state = createNewPlayerState();
    state.inventory.items.wormhole_key = {
      id: 'wormhole_key',
      name: 'Wormhole Key',
      type: 'consumable',
      quantity: 2,
      maxStack: 99,
    };

    const eventSystem = new EventSystem(state, new EventBus());
    const first = eventSystem.triggerActiveEvent('wormhole');
    assert.equal(first.success, true, 'first wormhole key use should trigger the event');
    assert.equal(state.inventory.items.wormhole_key.quantity, 1, 'first trigger consumes exactly one key');

    now += 7_200_001;
    eventSystem.update(0);

    const second = eventSystem.triggerActiveEvent('wormhole');
    assert.equal(second.success, false, 'expired non-repeatable event must not trigger again');
    assert.equal(state.inventory.items.wormhole_key.quantity, 1, 'failed repeat trigger must not consume the second key');
  } finally {
    Date.now = realNow;
  }
});
