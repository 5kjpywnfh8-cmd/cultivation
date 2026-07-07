import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const appSource = fs.readFileSync(path.join(root, 'src/App.vue'), 'utf8');
const productionPanelSource = fs.readFileSync(path.join(root, 'src/ui/ProductionPanel.vue'), 'utf8');

test('legacy BuildPanel is removed so map building is the only construction entry', () => {
  assert.equal(fs.existsSync(path.join(root, 'src/ui/BuildPanel.vue')), false, 'BuildPanel.vue must not remain as a dead second building UI');
  assert.doesNotMatch(appSource, /BuildPanel/, 'App must not reference BuildPanel');
});

test('production panel can route missing production buildings to planet map build mode', () => {
  assert.match(productionPanelSource, /goBuild/, 'ProductionPanel must emit goBuild for missing map buildings');
  assert.match(productionPanelSource, /build-on-map/, 'ProductionPanel must expose a visible build-on-map action');
  assert.match(appSource, /function handleGoBuild/, 'App must handle production goBuild events');
  assert.match(appSource, /currentRoute\.value = 'planet'/, 'goBuild handler must route to planet map');
  assert.match(appSource, /:buildMode=\"mapBuildMode\"/, 'MapPanel must receive selected build mode');
  assert.match(appSource, /@exitBuildMode=\"mapBuildMode = null\"/, 'MapPanel build mode must be cancellable');
});
