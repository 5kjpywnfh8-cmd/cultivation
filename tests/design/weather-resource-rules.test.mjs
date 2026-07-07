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

test('lingzhi weather table matches 60 normal / 20 rain / 20 thunderstorm design', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { WeatherSystem } = loadTsModule('src/systems/WeatherSystem.ts');

  const weatherSystem = new WeatherSystem(createNewPlayerState(), new EventBus());
  const info = Object.fromEntries(weatherSystem.getWeatherChanceInfo('lingzhi').map(entry => [entry.type, entry.chance]));

  assert.equal(info.normal, 0.6, 'lingzhi should have 60% normal weather');
  assert.equal(info.rain, 0.2, 'lingzhi should have 20% rain');
  assert.equal(info.thunderstorm, 0.2, 'lingzhi should have 20% thunderstorm');
});

test('hundun dual weather keeps generic gather multiplier separate from dao fragment bonus', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { WeatherSystem } = loadTsModule('src/systems/WeatherSystem.ts');

  const state = createNewPlayerState();
  state.planets.hundun.unlocked = true;
  state.weather.currentWeathers.hundun = 'spatialRift';
  state.weather.secondaryWeathers.hundun = 'thunderstorm';
  state.planets.hundun.currentWeather = 'spatialRift';
  state.planets.hundun.secondaryWeather = 'thunderstorm';

  const weatherSystem = new WeatherSystem(state, new EventBus());

  assert.equal(weatherSystem.hasDualWeather('hundun'), true, 'hundun should recognize spatial rift + thunderstorm as dual weather');
  assert.equal(weatherSystem.getWeatherGatherMultiplier('hundun'), 3, 'generic gather multiplier should only multiply weather effects 2.0 * 1.5');
  assert.equal(weatherSystem.getDaoYunMultiplier('hundun'), 2, 'dao fragment bonus should be exposed separately');
});

test('offline auto collect excludes resources that require special weather', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { PlanetSystem } = loadTsModule('src/systems/PlanetSystem.ts');
  const { RealmSystem } = loadTsModule('src/systems/RealmSystem.ts');
  const { ResourceSystem } = loadTsModule('src/systems/ResourceSystem.ts');

  const state = createNewPlayerState();
  state.planets.hundun.unlocked = true;
  state.planets.hundun.autoCollect = true;
  state.offlineConfig.autoCollectPlanets = ['hundun'];
  state.weather.currentWeathers.hundun = 'spatialRift';
  state.planets.hundun.currentWeather = 'spatialRift';

  const events = new EventBus();
  const resourceSystem = new ResourceSystem(
    state,
    events,
    new PlanetSystem(state, events),
    new RealmSystem(state, events, readConfig('realm-stats').levels),
    readConfig('planet-config').planets,
  );

  const earnings = resourceSystem.calculateOfflineEarnings(3600, 1);

  assert.equal(earnings.dao_fragment, undefined, 'offline earnings must not include special-weather dao fragments');
  assert.ok((earnings.chaos_stone ?? 0) > 0, 'offline earnings should still include non-weather hundun resources');
});
