// M1 PoC: needs playwright + chromium installed in the runtime folder.
// Run via: node --test (from runtime/playwright/runner after extraction), or
// through the Go integration helper.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runWorkflow } from '../src/run.js';
import { serveFixtures } from './serve.js';

test('click, capture live DOM and write Percy metadata for Go to upload', async () => {
  const artifactDir = await mkdtemp(path.join(tmpdir(), 'wf-'));
  const fixtures = await serveFixtures();

  const code = await runWorkflow({
    buildId: 'build_test',
    artifactDir,
    workflow: {
      version: 1,
      startUrl: `${fixtures.base}/index.html`,
      steps: [
        { id: 's1', type: 'click', target: { css: '#go' } },
        { id: 's2', type: 'snapshot', checkpointId: 'after_click', name: 'After click' },
      ],
    },
  });
  await fixtures.close();

  assert.equal(code, 0);
  const dom = await readFile(path.join(artifactDir, 'dom', 'after_click.html'), 'utf8');
  assert.match(dom, /clicked/); // live state, not the original HTML
  assert.doesNotMatch(dom, /s3cret-do-not-persist/); // sensitive value redacted
  const meta = JSON.parse(await readFile(path.join(artifactDir, 'metadata', 'after_click.json'), 'utf8'));
  assert.equal(meta.buildId, 'build_test');
  assert.equal(meta.workflowVersion, 1);
  assert.equal(meta.name, 'After click');
  assert.equal(meta.url, `${fixtures.base}/index.html`);
});
