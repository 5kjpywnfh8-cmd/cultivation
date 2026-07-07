import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const source = fs.readFileSync(path.join(process.cwd(), 'src/systems/TechTreeSystem.ts'), 'utf8');

test('research bench crystal production is timed queue, not instant inventory grant', () => {
  assert.match(source, /processResearchStations\(/, 'TechTreeSystem.update must advance research station production');
  assert.match(source, /currentRecipe/, 'research station currentRecipe must drive production state');
  assert.match(source, /station\.progress/, 'research station progress must be persisted and advanced');
  assert.match(source, /tech:crystalStarted/, 'starting production must emit a start event');
  assert.match(source, /tech:crystalProduced/, 'finishing production must emit a completion event');
  assert.doesNotMatch(
    source,
    /produceCrystal[\s\S]*?this\.state\.techTree\.crystals\[type\]\s*\+=\s*1[\s\S]*?return true;/,
    'produceCrystal must not directly add crystal inventory before craft time elapses',
  );
});

test('research bench queue supports idle station selection and busy station rejection', () => {
  assert.match(source, /getIdleResearchStation\(/, 'starting production must select an idle research station');
  assert.match(source, /station\.currentRecipe === null/, 'idle station selection must reject busy stations');
  assert.match(source, /if \(!station\) return false;/, 'starting production must fail when all stations are busy');
});
