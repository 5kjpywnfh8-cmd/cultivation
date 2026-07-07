import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function readConfig(name) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/config', `${name}.json`), 'utf8'));
}

test('production page owns machine equipment forging and gates it behind forging station', () => {
  const enhancePanel = readSource('src/ui/EnhancePanel.vue');
  const productionPanel = readSource('src/ui/ProductionPanel.vue');
  const app = readSource('src/App.vue');

  assert.doesNotMatch(enhancePanel, /class="equipment-forge-section"/, 'EnhancePanel should no longer render the full forge section');
  assert.doesNotMatch(enhancePanel, /equipmentTemplates: Record<string, EquipmentTemplateForForge>/, 'EnhancePanel should not own forge template rendering');
  assert.doesNotMatch(enhancePanel, /craftEquipment/, 'EnhancePanel should not expose equipment craft events');

  assert.match(productionPanel, /equipment-forge-section/, 'ProductionPanel should render an equipment forge section');
  assert.match(productionPanel, /equipmentTemplates: Record<string, EquipmentTemplateForForge>/, 'ProductionPanel should receive equipment templates for forging');
  assert.match(productionPanel, /startForgeEquipment/, 'ProductionPanel should start timed forge equipment jobs');
  assert.match(productionPanel, /toggleForgeAutomation/, 'ProductionPanel should expose forge automation control');
  assert.match(productionPanel, /hasUsableBuildingForDevice\('forge', selectedPlanet\.value\)/, 'machine forging should require a usable forge building');
  assert.match(productionPanel, /@click="handleGoBuild\('forge'\)"/, 'missing forge station should offer a map-build jump');

  assert.match(app, /<ProductionPanel[\s\S]*:equipmentTemplates="equipmentTemplates\.templates"/, 'App.vue should pass equipment templates to ProductionPanel');
  assert.doesNotMatch(app, /<EnhancePanel(?:(?!<ProductionPanel)[\s\S])*:equipmentTemplates="equipmentTemplates\.templates"/, 'App.vue should not pass equipment templates to EnhancePanel');
});

test('equipment crafting uses timed ProductionSystem jobs instead of direct UI craft()', () => {
  const productionSystem = readSource('src/systems/ProductionSystem.ts');
  const productionPanel = readSource('src/ui/ProductionPanel.vue');
  const app = readSource('src/App.vue');

  assert.match(productionSystem, /MANUAL_EQUIPMENT_CRAFT_SECONDS\s*=\s*10/, 'manual equipment crafting should take 10 seconds');
  assert.match(productionSystem, /FORGE_EQUIPMENT_CRAFT_SECONDS\s*=\s*20/, 'machine equipment forging should take 20 seconds');
  assert.match(productionSystem, /startManualEquipmentCraft/, 'ProductionSystem should expose manual equipment craft queueing');
  assert.match(productionSystem, /startForgeEquipmentCraft/, 'ProductionSystem should expose machine equipment forge queueing');
  assert.match(productionSystem, /completeQueuedCraft/, 'timed jobs should complete through EquipmentSystem without direct UI craft');
  assert.doesNotMatch(productionPanel, /equipmentSystem\.craft\(/, 'ProductionPanel should not directly craft equipment instantly');
  assert.doesNotMatch(app, /function handleCraftEquipment\(templateId: string, qualityMode: CraftQualityMode, planetId: PlanetId\)/, 'App should not centralize instant crafting');
  assert.doesNotMatch(app, /equipmentSystem\.craft\(templateId, \{ qualityMode \}\)/, 'App should not call instant craft for UI forging');
});

test('tutorial routes equipment crafting guidance to production forge', () => {
  const tutorialSystem = readSource('src/systems/TutorialSystem.ts');
  const tutorialPanel = readSource('src/ui/TutorialPanel.vue');

  assert.match(tutorialSystem, /title: '打造装备'[\s\S]*target: '\.equipment-forge-section'/, 'crafting tutorial should target the production forge section');
  assert.match(tutorialSystem, /title: '打造装备'[\s\S]*生产页/, 'crafting tutorial copy should route to production');
  assert.doesNotMatch(tutorialSystem, /title: '打造装备'[\s\S]*强化页/, 'crafting tutorial should not route to enhance');
  assert.match(tutorialPanel, /'\.equipment-forge-section': 'production'/, 'tutorial auto-navigation should open production for forge guidance');
  assert.doesNotMatch(tutorialPanel, /'\.craft-section': 'equipment'/, 'tutorial auto-navigation should not point to removed craft-section');
});

test('production forge and handcraft can filter craftable templates and queue 1-10 batches', () => {
  const productionPanel = readSource('src/ui/ProductionPanel.vue');
  const productionSystem = readSource('src/systems/ProductionSystem.ts');

  assert.match(productionPanel, /forgeRealmFilter/, 'forge should expose a realm filter');
  assert.match(productionPanel, /forgeSetFilter/, 'forge should expose a set filter');
  assert.match(productionPanel, /forgeSlotFilter/, 'forge should expose a slot filter');
  assert.match(productionPanel, /handcraftFilter/, 'handcraft should expose a recipe/template filter');
  assert.match(productionPanel, /manualCraftBatchSize/, 'handcraft should expose a batch size input');
  assert.match(productionPanel, /min="1"[\s\S]*max="10"/, 'handcraft batch size should be limited to 1-10 in the UI');
  assert.match(productionPanel, /v-for="template in filteredForgeTemplates"/, 'forge section should render all matching template rows');
  assert.match(productionSystem, /MANUAL_CRAFT_QUEUE_LIMIT\s*=\s*10/, 'manual queue limit should be 10 pending units');
  assert.match(productionSystem, /getManualCraftPendingUnits/, 'ProductionSystem should count manual queue by pending units');
});

test('all equipment requiredBlueprint ids have an obtainable or explicit reserved source', () => {
  const equipment = readConfig('equipment-templates');
  const shop = readConfig('shop-config');
  const drops = readConfig('drop-tables');

  const requiredBlueprints = new Set(
    Object.values(equipment.templates)
      .map(template => template.requiredBlueprint)
      .filter(Boolean),
  );

  const shopBlueprints = new Set();
  for (const category of Object.values(shop.categories)) {
    for (const item of Object.values(category.items ?? {})) {
      for (const itemId of Object.keys(item.giveItems ?? {})) {
        if (itemId.startsWith('blueprint_')) shopBlueprints.add(itemId);
      }
    }
  }

  const dropBlueprints = new Set();
  function walk(value) {
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry);
      return;
    }
    if (!value || typeof value !== 'object') return;
    if (typeof value.id === 'string' && value.id.startsWith('blueprint_')) {
      dropBlueprints.add(value.id);
    }
    for (const child of Object.values(value)) walk(child);
  }
  walk(drops);

  const reservedSources = new Map([
    ['blueprint_tribulation_set', 'tribulation dungeon'],
  ]);

  for (const blueprintId of requiredBlueprints) {
    assert.ok(
      shopBlueprints.has(blueprintId) || dropBlueprints.has(blueprintId) || reservedSources.has(blueprintId),
      `${blueprintId} should have a shop, drop, dao-yun, or explicit dungeon source`,
    );
  }

  for (const blueprintId of ['blueprint_alloy_set', 'blueprint_phantom_set', 'blueprint_tianjing_set', 'blueprint_chaos_set']) {
    assert.ok(shopBlueprints.has(blueprintId), `${blueprintId} should be sold in the shop blueprint category`);
  }
});
