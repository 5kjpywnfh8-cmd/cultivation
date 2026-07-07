import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('map building placement supports drag-to-grid confirmation flow', () => {
  const source = readSource('src/ui/MapPanel.vue');

  assert.match(source, /draggable="true"/, 'building options should be draggable');
  assert.match(source, /@dragstart="handleBuildDragStart/, 'building options should start a build drag');
  assert.match(source, /dataTransfer/, 'drag payload should carry the building type');
  assert.match(source, /@dragover\.prevent="handleCanvasDragOver"/, 'map canvas should accept dragged buildings');
  assert.match(source, /@drop\.prevent="handleCanvasDrop"/, 'map canvas should handle building drops');
  assert.match(source, /pendingBuild\.value = \{ x, y, type: buildingType \}/, 'drop should reuse the confirmation dialog build flow');
  assert.match(source, /showConfirmDialog\.value = true/, 'drop should open the existing confirmation dialog');
});

test('map canvas pointer coordinates account for responsive CSS scaling', () => {
  const source = readSource('src/ui/MapPanel.vue');

  assert.match(source, /function getCanvasCellFromEvent/, 'map pointer handlers should share one coordinate conversion helper');
  assert.match(source, /canvas\.width\s*\/\s*rect\.width/, 'x coordinates should be converted through the rendered canvas scale');
  assert.match(source, /canvas\.height\s*\/\s*rect\.height/, 'y coordinates should be converted through the rendered canvas scale');
  assert.match(source, /function handleClick[\s\S]*getCanvasCellFromEvent\(event\)/, 'click selection should use scaled coordinates');
  assert.match(source, /function handleMouseMove[\s\S]*getCanvasCellFromEvent\(event\)/, 'build hover should use scaled coordinates');
  assert.match(source, /function handleCanvasDragOver[\s\S]*getCanvasCellFromEvent\(event\)/, 'drag-over placement should use scaled coordinates');
  assert.match(source, /function handleRightClick[\s\S]*getCanvasCellFromEvent\(event\)/, 'right-click quick build should use scaled coordinates');
});
