import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map();
const readConfig = name => JSON.parse(fs.readFileSync(path.join(root, 'src/config', `${name}.json`), 'utf8'));

const planets = readConfig('planet-config').planets ?? {};
const maps = readConfig('planet-maps').planetMaps ?? {};
const monstersConfig = readConfig('monster-templates');
const monsters = monstersConfig.monsters ?? {};
const bosses = monstersConfig.bosses ?? {};
const quests = readConfig('quest-config').quests ?? {};
const achievements = readConfig('achievement-config').achievements ?? {};
const titles = readConfig('title-config').titles ?? [];
const invasionMonsters = readConfig('invasion-waves').invasionMonsters ?? {};
const tradePools = readConfig('trade-items').pools ?? {};
const tradeSystemSource = fs.readFileSync(path.join(root, 'src/systems/TradeSystem.ts'), 'utf8');
const codexSystemSource = fs.readFileSync(path.join(root, 'src/systems/CodexSystem.ts'), 'utf8');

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

const CURRENT_PLANET_IDS = [
  'origin',
  'xuantie',
  'lingzhi',
  'youming',
  'tianjing',
  'huoshan',
  'bingfeng',
  'hundun',
  'fukong',
  'shenyuan',
];
const RESERVED_PLANET_IDS = ['shenyu', 'xuming'];
const CONFIG_PLANET_IDS = [...CURRENT_PLANET_IDS, ...RESERVED_PLANET_IDS];

const NEWBIE_PROTECTED_PLANETS = new Set(['origin', 'xuantie']);
const REQUIRED_TITLED_PLANETS = CURRENT_PLANET_IDS.filter(id => id !== 'origin');

function allQuestsText() {
  return JSON.stringify(quests);
}

function mentionsPlanetId(text, planetId) {
  return new RegExp(`(^|[^a-z0-9])${planetId}($|[^a-z0-9])`).test(text);
}

function allAchievementItems() {
  return Object.values(achievements).flatMap(value => Array.isArray(value) ? value : [value]);
}

function allTradeItems() {
  return Object.values(tradePools).flat();
}

function questReferencesPlanet(quest, planetId) {
  const text = JSON.stringify(quest);
  return text.includes(`${planetId}_star`) || mentionsPlanetId(text, planetId);
}

test('current official planets have executable closure configs and future planets are reserved', () => {
  assert.deepEqual(Object.keys(planets), CONFIG_PLANET_IDS, 'planet-config keeps current planets plus D-10 reserved future planets in design order');

  for (const planetId of CURRENT_PLANET_IDS) {
    const planet = planets[planetId];
    assert.ok(planet, `${planetId} must exist in planet-config`);
    assert.equal(planet.id, planetId, `${planetId} id must match object key`);
    assert.ok(maps[planetId], `${planetId} must have a planet map`);
    assert.ok(planet.name, `${planetId} requires display name`);
    assert.ok(planet.description, `${planetId} requires description`);
    assert.ok(planet.starSystem, `${planetId} requires starSystem`);
    assert.ok(planet.unlockCondition, `${planetId} requires unlockCondition`);
    assert.equal(typeof planet.gatherMultiplier, 'number', `${planetId} requires numeric gatherMultiplier`);
    assert.ok(Object.keys(planet.resources ?? {}).length > 0, `${planetId} requires resources`);
    assert.ok(Array.isArray(planet.monsters), `${planetId} requires monster list`);
    assert.ok(planet.monsters.length > 0, `${planetId} requires at least one monster`);

    for (const monsterId of planet.monsters) {
      assert.ok(monsters[monsterId], `${planetId} references missing monster ${monsterId}`);
    }

    if (planet.boss) {
      assert.ok(bosses[planet.boss], `${planetId} references missing boss ${planet.boss}`);
    }
  }

  for (const planetId of RESERVED_PLANET_IDS) {
    const planet = planets[planetId];
    assert.ok(planet, `${planetId} reserved planet must remain visible for migration/UI copy`);
    assert.equal(planet.developmentReserved, true, `${planetId} must be marked developmentReserved`);
    assert.match(planet.status ?? '', /reserved|future|unopened/, `${planetId} must expose a reserved/future status`);
    assert.match(planet.reservedReason ?? '', /未开放|开发预留|后续扩展/, `${planetId} must explain it is not current-stage content`);
  }
});

test('current planets have task or exploration entry without impossible enter-first gates', () => {
  const questText = allQuestsText();

  for (const planetId of CURRENT_PLANET_IDS) {
    assert.ok(mentionsPlanetId(questText, planetId), `${planetId} must be referenced by a main or exploration quest`);
  }

  for (const planetId of RESERVED_PLANET_IDS) {
    for (const quest of Object.values(quests)) {
      if (!questReferencesPlanet(quest, planetId)) continue;
      assert.equal(quest.developmentReserved, true, `${quest.id} references reserved ${planetId} and must be marked developmentReserved`);
    }
  }

  const reservedQuestIds = new Set(Object.values(quests)
    .filter(quest => quest.developmentReserved === true)
    .map(quest => quest.id));

  for (const quest of Object.values(quests).filter(entry => entry.developmentReserved !== true)) {
    const requiredQuestId = quest.unlockCondition?.questId;
    assert.equal(
      reservedQuestIds.has(requiredQuestId),
      false,
      `${quest.id} must not require reserved quest ${requiredQuestId}`,
    );
  }

  const exploreQuests = Object.values(quests)
    .filter(quest => quest.developmentReserved !== true)
    .filter(quest => (quest.objectives ?? []).some(objective => objective.type === 'explore'));

  for (const quest of exploreQuests) {
    const target = quest.objectives.find(objective => objective.type === 'explore')?.target;
    assert.notEqual(
      target,
      quest.unlockCondition?.planetId,
      `${quest.id} must not require entering the target planet before unlocking it`,
    );
  }
});

test('planet achievements and titles cover all active non-origin planets', () => {
  const achievementItems = allAchievementItems();

  for (const planetId of REQUIRED_TITLED_PLANETS) {
    assert.ok(
      achievementItems.some(achievement => achievement?.planet === planetId || achievement?.planetId === planetId),
      `${planetId} must have at least one planet-scoped achievement`,
    );

    const title = titles.find(entry => entry.requiredAchievementGroup?.type === 'planet' && entry.requiredAchievementGroup.planetId === planetId && entry.legacy !== true);
    assert.ok(title, `${planetId} must have a non-legacy planet completion title`);
    assert.equal(title.bonus?.[`planetGather_${planetId}`], 0.3, `${planetId} title must grant +30% planet gather bonus`);
  }

  for (const planetId of RESERVED_PLANET_IDS) {
    for (const achievement of achievementItems.filter(item => item?.planet === planetId || item?.planetId === planetId)) {
      assert.equal(achievement.developmentReserved, true, `${achievement.id} targets reserved ${planetId} and must be marked developmentReserved`);
    }

    for (const title of titles.filter(entry => entry.requiredAchievementGroup?.type === 'planet' && entry.requiredAchievementGroup.planetId === planetId)) {
      assert.equal(title.developmentReserved, true, `${title.id} targets reserved ${planetId} and must be marked developmentReserved`);
    }
  }
});

test('trade and codex cover active planet resources and current official planets', () => {
  for (const planetId of CURRENT_PLANET_IDS) {
    assert.match(codexSystemSource, new RegExp(`${planetId}:`), `${planetId} must have a codex display name`);
  }

  const tradedItems = new Set(allTradeItems().map(item => item.giveItem));
  const rarePlanetResources = CURRENT_PLANET_IDS.flatMap(planetId => {
    const planet = planets[planetId];
    return Object.entries(planet.resources ?? {})
      .filter(([, resource]) => resource.type === 'rare')
      .map(([resourceId]) => resourceId);
  });

  for (const resourceId of rarePlanetResources) {
    assert.ok(tradedItems.has(resourceId), `${resourceId} must appear in trade item pools`);
  }

  assert.doesNotMatch(tradeSystemSource, /CORE_PLANETS:\s*string\[\]\s*=\s*\[[^\]]+\]/, 'TradeSystem must not hard-code only early core planets for pavilion branches');
  assert.match(tradeSystemSource, /Object\.entries\(this\.state\.planets\)/, 'TradeSystem pavilion coverage must derive from current planet state');
});

test('invasion coverage matches map defense design', () => {
  for (const planetId of CURRENT_PLANET_IDS) {
    if (NEWBIE_PROTECTED_PLANETS.has(planetId)) {
      assert.equal(invasionMonsters[planetId], undefined, `${planetId} should remain newbie-protected from natural invasions`);
      continue;
    }

    const invasion = invasionMonsters[planetId];
    assert.ok(invasion, `${planetId} must have invasion monster config`);
    assert.ok(invasion.realm, `${planetId} invasion config requires realm`);
    assert.ok(Array.isArray(invasion.monsters), `${planetId} invasion config requires monsters array`);
    assert.ok(invasion.monsters.length >= 3, `${planetId} invasion config should include normal, elite and boss threats`);
  }

  for (const planetId of RESERVED_PLANET_IDS) {
    assert.equal(invasionMonsters[planetId], undefined, `${planetId} is reserved and must not trigger current-stage natural invasions`);
  }
});

test('reserved future planets remain locked even for ascended high-level saves', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { PlanetSystem } = loadTsModule('src/systems/PlanetSystem.ts');

  const state = createNewPlayerState();
  state.realm.level = 999;
  state.stats_log.gameCompleted = true;
  state.quests.quests.exp_7 = {
    questId: 'exp_7',
    status: 'claimed',
    currentProgress: 1,
    targetProgress: 1,
    completedAt: Date.now(),
  };
  state.galaxies.immortal = true;

  const planetSystem = new PlanetSystem(state, new EventBus());

  for (const planetId of RESERVED_PLANET_IDS) {
    state.planets[planetId].unlocked = true;
    assert.equal(planetSystem.checkUnlockCondition(planetId), false, `${planetId} must not satisfy unlock conditions while reserved`);
    assert.equal(planetSystem.switchPlanet(planetId), false, `${planetId} must not be switchable while reserved`);
  }

  assert.deepEqual(
    planetSystem.getUnlockedPlanets().filter(planetId => RESERVED_PLANET_IDS.includes(planetId)),
    [],
    'reserved planets must be excluded from the unlocked planet list even if old saves had them unlocked',
  );
});
