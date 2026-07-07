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

test('tutorial bubble stays inside mobile viewport and avoids the actionable control', () => {
  const { calculateTutorialBubbleLayout, rectsOverlap } = loadTsModule('src/ui/tutorialPosition.ts');

  const viewport = { width: 390, height: 844 };
  const targetRect = { left: 0, top: 48, right: 390, bottom: 653, width: 390, height: 605 };
  const actionRect = { left: 115, top: 592, right: 275, bottom: 637, width: 160, height: 45 };
  const bubbleSize = { width: 380, height: 326 };

  const layout = calculateTutorialBubbleLayout({
    targetRect,
    avoidRect: actionRect,
    viewport,
    bubbleSize,
  });

  const bubbleRect = {
    left: layout.left,
    top: layout.top,
    right: layout.left + layout.width,
    bottom: layout.top + bubbleSize.height,
    width: layout.width,
    height: bubbleSize.height,
  };

  assert.ok(bubbleRect.left >= 12, 'bubble must keep the designed viewport padding');
  assert.ok(bubbleRect.right <= viewport.width - 12, 'bubble must not overflow the mobile viewport');
  assert.ok(
    bubbleRect.bottom <= actionRect.top - 12 || bubbleRect.top >= actionRect.bottom + 12,
    'bubble should leave a visible gap around the actionable control',
  );
  assert.equal(rectsOverlap(bubbleRect, actionRect), false, 'bubble must not cover the operation button');
  assert.equal(layout.placement, 'above', 'when the target panel is huge, the bubble should dock near the control instead of centering over it');
});

test('tutorial bubble can still dock below normal desktop targets', () => {
  const { calculateTutorialBubbleLayout, rectsOverlap } = loadTsModule('src/ui/tutorialPosition.ts');

  const viewport = { width: 1440, height: 900 };
  const targetRect = { left: 280, top: 84, right: 400, bottom: 132, width: 120, height: 48 };
  const bubbleSize = { width: 380, height: 220 };

  const layout = calculateTutorialBubbleLayout({
    targetRect,
    viewport,
    bubbleSize,
  });

  const bubbleRect = {
    left: layout.left,
    top: layout.top,
    right: layout.left + layout.width,
    bottom: layout.top + bubbleSize.height,
    width: layout.width,
    height: bubbleSize.height,
  };

  assert.equal(layout.placement, 'below');
  assert.equal(layout.arrowClass, 'arrow-top');
  assert.equal(rectsOverlap(bubbleRect, targetRect), false);
});

test('tutorial progress percent is rendered inside the progress bar without inheriting global text positioning', () => {
  const appSource = fs.readFileSync(path.join(root, 'src/App.vue'), 'utf8');
  const panelSource = fs.readFileSync(path.join(root, 'src/ui/TutorialPanel.vue'), 'utf8');

  assert.match(
    appSource,
    /\.progress-text\s*{[^}]*position:\s*absolute/s,
    'the application has a global centered progress text style that tutorial progress must control locally',
  );

  assert.match(
    panelSource,
    /<div class="progress-bar">[\s\S]*<span class="progress-text">[\s\S]*<\/span>[\s\S]*<\/div>/,
    'tutorial progress percent should be inside the progress bar instead of a separate row item',
  );

  assert.match(
    panelSource,
    /\.tutorial-progress\s+\.progress-bar\s*{[^}]*position:\s*relative/s,
    'the progress bar must be the positioning container for the percent label',
  );

  const progressTextMatch = panelSource.match(/\.tutorial-progress\s+\.progress-text\s*{(?<body>[^}]*)}/s);
  assert.ok(progressTextMatch?.groups?.body, 'TutorialPanel must define scoped progress text styles');

  const body = progressTextMatch.groups.body;
  assert.match(body, /position:\s*absolute/, 'the percent label should be positioned within the progress bar');
  assert.match(body, /inset:\s*0/, 'the percent label should fill the progress bar bounds');
  assert.match(body, /transform:\s*none/, 'the percent label must not inherit global centered transforms');
});
