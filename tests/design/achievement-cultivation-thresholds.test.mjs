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

function byId(system, id) {
  const achievement = system.getAchievements().find(item => item.config.id === id);
  assert.ok(achievement, `${id} achievement must exist`);
  return achievement;
}

test('new saves do not complete cultivation realm achievements at qi-refining stage', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const state = createNewPlayerState();
  const achievementSystem = createAchievementSystem(state);

  achievementSystem.update(0);

  for (const id of ['cult_1', 'cult_2', 'cult_3', 'cult_4', 'cult_5']) {
    const achievement = byId(achievementSystem, id);
    assert.equal(achievement.progress, 1, `${id} should read the current qi-refining realm value`);
    assert.equal(achievement.stage, 0, `${id} must not gain a stage on a fresh save`);
    assert.equal(achievement.completed, false, `${id} must not complete on a fresh save`);
  }
});

test('initial cultivation realm achievement advances at designed realm milestones', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const state = createNewPlayerState();
  const achievementSystem = createAchievementSystem(state);

  state.realm.realm = '筑基';
  state.realm.level = 11;
  achievementSystem.update(0);
  assert.equal(byId(achievementSystem, 'cult_1').stage, 1, '初入修途 bronze requires 筑基1阶');

  state.realm.realm = '金丹';
  state.realm.level = 21;
  achievementSystem.update(0);
  assert.equal(byId(achievementSystem, 'cult_1').stage, 2, '初入修途 silver requires 金丹1阶');

  state.realm.realm = '元婴';
  state.realm.level = 31;
  achievementSystem.update(0);
  assert.equal(byId(achievementSystem, 'cult_1').stage, 3, '初入修途 gold requires 元婴1阶');
  assert.equal(byId(achievementSystem, 'cult_1').completed, true);
});

test('max-realm achievement thresholds are higher than the fresh-save realm', () => {
  const maxRealmAchievements = achievementList().filter(item => item.statField === 'maxRealm');

  for (const achievement of maxRealmAchievements) {
    assert.ok(
      achievement.thresholds[0] > 1,
      `${achievement.id} must not use 1 as the first maxRealm threshold because 1 is qi-refining`,
    );
  }
});

test('achievement progress labels do not inherit global centered progress text positioning', () => {
  const appSource = fs.readFileSync(path.join(root, 'src/App.vue'), 'utf8');
  const panelSource = fs.readFileSync(path.join(root, 'src/ui/AchievementPanel.vue'), 'utf8');

  assert.match(
    appSource,
    /\.progress-text\s*{[^}]*position:\s*absolute/s,
    'the application has a global centered progress label style that achievement rows must override',
  );

  const match = panelSource.match(/\.progress-text\s*{(?<body>[^}]*)}/s);
  assert.ok(match?.groups?.body, 'AchievementPanel must define local progress text styles');

  const body = match.groups.body;
  assert.match(body, /position:\s*static/, 'achievement progress labels must stay in normal document flow');
  assert.match(body, /transform:\s*none/, 'achievement progress labels must not inherit centered transforms');
  assert.match(body, /text-shadow:\s*none/, 'achievement progress labels should render as normal UI text');
});
