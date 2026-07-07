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

function createEquipmentSystem() {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { AffixSystem } = loadTsModule('src/systems/AffixSystem.ts');
  const { EquipmentSystem } = loadTsModule('src/systems/EquipmentSystem.ts');

  const state = createNewPlayerState();
  const events = new EventBus();
  const affixSystem = new AffixSystem(state, events);
  const equipmentSystem = new EquipmentSystem(state, events, {}, affixSystem);

  return { state, affixSystem, equipmentSystem };
}

test('dropped equipment uses quality as the only affix slot source', () => {
  const { affixSystem, equipmentSystem } = createEquipmentSystem();
  const qualities = ['common', 'fine', 'rare', 'epic', 'legendary', 'mythic', 'primordial', 'ancient', 'infinite'];

  for (const quality of qualities) {
    const equipment = equipmentSystem.generateRandomEquip(quality, 60, 'weapon');
    const expectedSlots = affixSystem.getSlotCountForQuality(quality);

    assert.equal(equipment?.totalAffixSlots, expectedSlots, `${quality} drop should use quality slot count`);
    assert.equal(equipment?.affixes.length, expectedSlots, `${quality} drop should generate exactly its quality slots`);
    assert.equal(equipment?.affixes.some(affix => affix.isNegative), false, `${quality} drop should not generate negative affix flags`);
  }
});

test('positive-only special affixes do not apply hidden negative penalties', () => {
  const { affixSystem } = createEquipmentSystem();
  const specialAffixTypes = [
    'berserkerRage',
    'ironWall',
    'lifeDrain',
    'critMaster',
    'gatherMaster',
    'prodMaster',
    'luckyStar',
    'endlessPower',
  ];

  for (const type of specialAffixTypes) {
    const bonus = affixSystem.calculateAffixBonus({
      id: `test_${type}`,
      templateId: 'test',
      name: type,
      slot: 'weapon',
      quality: 'legendary',
      qualityLevel: 0,
      enhanceLevel: 0,
      totalAffixSlots: 5,
      affixes: [{ type, value: 0.2, isNegative: false }],
      locked: false,
      acquiredAt: Date.now(),
    });

    for (const [key, value] of Object.entries(bonus)) {
      assert.ok(value >= 0, `${type} should not create hidden negative ${key} bonus`);
    }
  }
});
