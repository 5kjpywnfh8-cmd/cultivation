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

function achievementList() {
  return Object.values(readConfig('achievement-config').achievements ?? {}).flatMap(value =>
    Array.isArray(value) ? value : [value],
  );
}

function titleList() {
  return readConfig('title-config').titles ?? [];
}

function createAchievementSystem(state) {
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { AchievementSystem } = loadTsModule('src/systems/AchievementSystem.ts');
  return new AchievementSystem(state, new EventBus(), {
    achievements: achievementList(),
    titles: titleList(),
  });
}

function findPlanetTitle(achievementSystem, planetId) {
  return achievementSystem.getTitles().find(title =>
    title.config.requiredAchievementGroup?.type === 'planet' &&
    title.config.requiredAchievementGroup.planetId === planetId &&
    title.config.legacy !== true,
  );
}

test('planet titles unlock from planet achievement completion and affect resource rates', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { ResourceSystem } = loadTsModule('src/systems/ResourceSystem.ts');

  const state = createNewPlayerState();
  const achievementSystem = createAchievementSystem(state);
  achievementSystem.update(0);

  const titleBefore = findPlanetTitle(achievementSystem, 'xuantie');
  assert.ok(titleBefore, 'xuantie planet title must exist');
  assert.equal(titleBefore.unlocked, false, 'planet title must stay locked before all planet achievements complete');
  assert.equal(achievementSystem.equipTitle(titleBefore.config.id), false, 'locked title cannot be equipped');

  const planetSystem = { getCurrentPlanet: () => 'xuantie' };
  const realmSystem = { getCurrentStats: () => ({ level: state.realm.level }) };
  const resourceSystem = new ResourceSystem(
    state,
    new EventBus(),
    planetSystem,
    realmSystem,
    readConfig('planet-config').planets,
  );

  const baseGatherRate = resourceSystem.getGatherRate('iron_ore');
  state.combat.bossKillCounts.xuantie_behemoth = 1;
  state.stats_log.totalCraftCount = 200;
  achievementSystem.update(0);

  const titleAfter = findPlanetTitle(achievementSystem, 'xuantie');
  assert.equal(titleAfter.unlocked, true, 'planet title unlocks after all xuantie achievements complete');
  assert.equal(achievementSystem.equipTitle(titleAfter.config.id), true, 'unlocked title can be equipped');
  assert.equal(achievementSystem.getTitleBonus().planetGather_xuantie, 0.3, 'equipped title exposes planetGather bonus');

  resourceSystem.setTitleBonusProvider(effectType => achievementSystem.getTitleBonus()[effectType] ?? 0);
  const boostedGatherRate = resourceSystem.getGatherRate('iron_ore');
  assert.ok(boostedGatherRate > baseGatherRate, 'planetGather bonus must affect resource rate calculation');
});

test('saved unlocked titles remain equipable even when old save lacks new achievement completion data', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');

  const state = createNewPlayerState();
  state.unlockedTitles = ['title_1'];

  const achievementSystem = createAchievementSystem(state);
  achievementSystem.afterLoad();

  const savedTitle = achievementSystem.getTitles().find(title => title.config.id === 'title_1');
  assert.equal(savedTitle?.unlocked, true, 'old save unlocked title must not be locked again');
  assert.equal(achievementSystem.equipTitle('title_1'), true, 'old save unlocked title remains equipable');
  assert.equal(achievementSystem.getTitleBonus().planetGather_xuantie, 0.3, 'old save title still grants its designed bonus');
});
