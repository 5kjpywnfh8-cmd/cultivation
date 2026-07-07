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

const TECH_SKILL_UNLOCKS = {
  basic_sword_art: 'combat_t1',
  gathering_art: 'combat_t1',
  starfire: 'combat_t2a',
  swift_step: 'combat_t2b',
  iron_wall_art: 'combat_t2b',
  ice_arts: 'combat_t3a',
  ice_palm: 'combat_t3b',
  thunder_guide: 'combat_t4a',
  chaos_palm: 'combat_t5a',
  wan_xiang_gui_yi: 'combat_t6',
};

function getNonDaoYunShopSkillItems(shopConfig) {
  return Object.values(shopConfig.categories)
    .filter(category => category.currency !== 'daoYun')
    .flatMap(category => Object.values(category.items ?? {}))
    .filter(item => item.type === 'skill');
}

test('basic shop no longer sells skill books that design assigns to tech tree or drops', () => {
  const shopConfig = readConfig('shop-config');
  const skillItems = getNonDaoYunShopSkillItems(shopConfig);

  assert.deepEqual(
    skillItems.map(item => item.id),
    [],
    'non-DaoYun shop categories must not directly sell skills',
  );
});

test('tech-sourced skills declare combat tech nodes and unlock when researched', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { TechTreeSystem } = loadTsModule('src/systems/TechTreeSystem.ts');
  const { SkillSystem } = loadTsModule('src/systems/SkillSystem.ts');

  const techConfig = readConfig('tech-tree').nodes;
  const skillConfig = readConfig('skill-templates').skills;

  for (const [skillId, techNodeId] of Object.entries(TECH_SKILL_UNLOCKS)) {
    assert.ok(techConfig[techNodeId], `${techNodeId} must exist in tech-tree.json`);
    assert.equal(
      skillConfig[skillId]?.unlockCondition?.techNode,
      techNodeId,
      `${skillId} must be sourced from ${techNodeId}`,
    );
  }

  const state = createNewPlayerState();
  state.techTree.researchStationLevel = 1;
  state.techTree.researchStations.test_station = {
    currentRecipe: null,
    progress: 0,
    storedCrystals: {},
    hp: 100,
    maxHp: 100,
  };
  state.techTree.crystals.cyan = 10;

  const events = new EventBus();
  const techTree = new TechTreeSystem(state, events, techConfig);
  new SkillSystem(state, events, skillConfig);

  assert.equal(techTree.unlockTech('combat_t1'), true, 'combat T1 should research with a station and cyan crystals');
  assert.equal(state.skills.basic_sword_art?.status, 'learned', 'combat T1 should teach 基础剑诀 directly');
  assert.equal(state.skills.gathering_art?.status, 'learned', 'combat T1 should teach 聚灵术 directly');
  assert.equal(state.inventory.items.skill_book_basic_sword_art, undefined, 'tech unlock must not require a shop book');
  assert.equal(state.stats_log.learnedSkillCount, 2, 'tech unlock should count learned skills once');
});
