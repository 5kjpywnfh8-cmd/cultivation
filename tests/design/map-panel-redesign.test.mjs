import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('planet map panel uses a console layout with map stage and inspector rail', () => {
  const source = readSource('src/ui/MapPanel.vue');

  assert.match(source, /class="[^"]*\bplanet-console\b[^"]*"/, 'planet map should use a top-level console shell');
  assert.match(source, /class="[^"]*\bplanet-toolbar\b[^"]*"/, 'planet selector and collect action should sit in a toolbar');
  assert.match(source, /class="[^"]*\bmap-stage\b[^"]*"/, 'canvas should be framed by a dedicated map stage');
  assert.match(source, /class="[^"]*\bmap-stage-header\b[^"]*"/, 'map stage needs a compact status header');
  assert.match(source, /class="[^"]*\bmap-stage-meta\b[^"]*"/, 'map stage should show scan/vision/build status data');
  assert.match(source, /class="[^"]*\bplanet-inspector\b[^"]*"/, 'resource and tile details should sit in an inspector rail');
  assert.match(source, /class="[^"]*\binspector-section\b[^"]*"/, 'inspector content should be grouped into scan-friendly sections');
  assert.match(source, /class="[^"]*\breserve-meter\b[^"]*"/, 'planet mineral reserves should include a progress meter');
  assert.match(source, /class="[^"]*\btile-stat-grid\b[^"]*"/, 'selected tile facts should render as dense stat rows');
  assert.match(source, /class="[^"]*\bmap-legend\b[^"]*\bplanet-console-legend\b[^"]*"/, 'legend should remain visible in the console layout');
});

test('planet map redesign keeps required resource and building details visible', () => {
  const source = readSource('src/ui/MapPanel.vue');

  assert.match(source, /矿物总储量/, 'planet mineral reserve totals must remain labeled');
  assert.match(source, /资源:\s*\{\{\s*getItemName\(selectedTileInfo\.tile\.resourceId\)/, 'tile resource name must stay visible');
  assert.match(source, /储量:\s*\{\{\s*selectedTileInfo\.tile\.resourceAmount/, 'tile reserve amount must stay visible');
  assert.match(source, /冷却:\s*\{\{\s*formatCooldown/, 'tile cooldown must stay visible');
  assert.match(source, /暂存/, 'building storage section must remain visible');
  assert.match(source, /容量/, 'building storage capacity must remain visible');
  assert.match(source, /最终效率/, 'building final efficiency must remain visible');
  assert.match(source, /@media \(max-width: 900px\)[\s\S]*\.planet-console-body/, 'mobile layout should collapse the console body');
});
