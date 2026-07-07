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

test('consumable shop prices scale with realm level and purchase spends the dynamic price', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { ShopSystem } = loadTsModule('src/systems/ShopSystem.ts');

  const state = createNewPlayerState();
  state.realm.level = 20;
  state.realm.realm = '筑基';
  state.realm.tier = 10;
  state.currency.starCoins = 10_000;

  const shopSystem = new ShopSystem(state, new EventBus(), readConfig('shop-config').categories);
  const consumables = shopSystem.getAvailableItems().find(category => category.category === 'consumables');
  const smallPill = consumables?.items.find(item => item.id === 'life_pill_small');

  assert.equal(smallPill?.price.starCoins, 1500);
  assert.equal(shopSystem.buy('life_pill_small'), true);
  assert.equal(state.currency.starCoins, 8500);
  assert.equal(state.inventory.items.life_pill_s?.quantity, 1);
});

test('weather building multipliers affect matching building types at runtime', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { WeatherSystem } = loadTsModule('src/systems/WeatherSystem.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  state.weather.currentWeathers.lingzhi = 'rain';
  state.planets.lingzhi.currentWeather = 'rain';
  state.weather.currentWeathers.bingfeng = 'blizzard';
  state.planets.bingfeng.currentWeather = 'blizzard';

  const weatherSystem = new WeatherSystem(state, new EventBus());
  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);

  assert.equal(weatherSystem.getWeatherBuildingEffects('lingzhi').productionMultipliers.farm_building, 1.2);
  assert.equal(mapSystem.getWeatherProductionMultiplier({ type: 'farm_building', planetId: 'lingzhi' }), 1.2);
  assert.equal(mapSystem.getWeatherProductionMultiplier({ type: 'smelter', planetId: 'bingfeng' }), 0.8);
});
