import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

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

function createSystems() {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { AffixSystem } = loadTsModule('src/systems/AffixSystem.ts');
  const { EquipmentSystem } = loadTsModule('src/systems/EquipmentSystem.ts');
  const { RealmSystem } = loadTsModule('src/systems/RealmSystem.ts');
  const realmStats = JSON.parse(fs.readFileSync(path.join(root, 'src/config/realm-stats.json'), 'utf8'));

  const state = createNewPlayerState();
  const events = new EventBus();
  const affixSystem = new AffixSystem(state, events);
  const equipmentSystem = new EquipmentSystem(state, events, {}, affixSystem);
  const realmSystem = new RealmSystem(state, events, realmStats.levels);
  realmSystem.recalculateFinalStats = () => equipmentSystem.recalculatePlayerStats();

  return { state, equipmentSystem, realmSystem };
}

test('home realm stats keep equipped equipment contribution after breakthrough refreshes base stats', () => {
  const { state, equipmentSystem, realmSystem } = createSystems();
  const weapon = equipmentSystem.generateRandomEquip('common', 1, 'weapon');

  assert.ok(weapon, 'test setup should generate a weapon');
  assert.equal(equipmentSystem.equip(weapon.id), true);
  assert.ok(equipmentSystem.getEquippedStatContribution().attack > 0, 'equipped weapon should contribute attack');

  state.realm.starYuan = state.realm.starYuanToNext;
  assert.equal(realmSystem.breakthrough(), true);

  assert.ok(
    state.stats.attack > state.baseStats.attack,
    'final attack shown by the home stats panel should include equipment after realm breakthrough recalculates base stats',
  );
});

test('home realm panel is a complete character overview with loadout and source breakdown', () => {
  const panel = readSource('src/ui/RealmPanel.vue');
  const app = readSource('src/App.vue');

  for (const className of [
    'character-overview',
    'cultivation-summary',
    'equipped-loadout',
    'attribute-overview',
    'stat-source-breakdown',
  ]) {
    assert.match(panel, new RegExp(className), `realm panel should include ${className}`);
  }

  assert.doesNotMatch(panel, /class="set-effects/, 'home overview should not render a standalone set effects block');
  assert.doesNotMatch(panel, /<h3>套装效果<\/h3>/, 'active set effects details belong on the equipment page, not home overview');

  assert.match(panel, /state\.equippedGear/, 'home overview should read equipped slot ids from player state');
  assert.match(panel, /state\.allEquipment/, 'home overview should resolve equipped item data from player state');
  assert.match(panel, /getEquipmentStats/, 'home overview should use EquipmentSystem for single-item stat display');
  assert.match(panel, /getEquipmentPower/, 'home overview should use EquipmentSystem for item power display');
  assert.match(app, /:activeSetBonuses="setBonusSystem\.getActiveBonuses\(\)"/, 'home overview should receive active set effects from SetBonusSystem');

  for (const label of ['武器', '头盔', '铠甲', '护腕', '靴子', '法宝']) {
    assert.match(panel, new RegExp(label), `realm panel should expose equipment slot ${label}`);
  }

  for (const label of [
    '攻击',
    '防御',
    '生命',
    '当前生命',
    '暴击率',
    '暴击伤害',
    '穿透',
    '闪避率',
    '生命回复',
    '减伤率',
    '技能冷却',
    '技能伤害',
    '星元获取',
    '采集速度',
    '生产速度',
    '掉率提升',
    '强化成功',
  ]) {
    assert.match(panel, new RegExp(label), `realm panel should display attribute ${label}`);
  }
});

test('home realm panel displays equipment contribution beside final combat stats', () => {
  const panel = readSource('src/ui/RealmPanel.vue');
  const app = readSource('src/App.vue');

  assert.match(panel, /equipmentContribution/, 'home stats panel should read equipment contribution from EquipmentSystem');
  assert.match(panel, /getEquippedStatContribution/, 'home stats panel should use the system-owned equipment stat source');
  assert.match(panel, /装备 \+/, 'home stats panel should label equipment as a stat source');
  assert.match(panel, /套装 \+/, 'home stats panel should keep set bonuses as a compact stat source');
  assert.match(panel, /setBonusTotals/, 'home stats panel should still aggregate active set bonuses into attribute sources');
  assert.match(app, /realmSystem\.recalculateFinalStats\s*=\s*\(\)\s*=>\s*equipmentSystem\.recalculatePlayerStats\(\)/, 'realm stat refresh should reapply equipment-derived final stats');
});
