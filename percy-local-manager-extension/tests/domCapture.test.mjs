import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const here = path.dirname(fileURLToPath(import.meta.url));
const js = ts.transpileModule(readFileSync(path.join(here, '../src/services/domCapture.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const out = path.join(mkdtempSync(path.join(tmpdir(), 'dom-capture-')), 'domCapture.mjs');
writeFileSync(out, js);
const { readPageState } = await import(pathToFileURL(out).href);

test('manual capture preserves the source doctype in the Percy DOM', () => {
  const keys = ['document', 'window', 'XMLSerializer'];
  const originals = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const html = '<html><head></head><body></body></html>';
  const doctype = {};

  try {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { doctype, documentElement: { outerHTML: html }, title: 'Example' },
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { href: 'https://example.test/' }, innerWidth: 1280, innerHeight: 712 },
    });
    Object.defineProperty(globalThis, 'XMLSerializer', {
      configurable: true,
      value: class {
        serializeToString(node) {
          assert.equal(node, doctype);
          return '<!DOCTYPE html>';
        }
      },
    });

    assert.deepEqual(readPageState(), {
      url: 'https://example.test/',
      dom: `<!DOCTYPE html>${html}`,
      viewportWidth: 1280,
      viewportHeight: 712,
      title: 'Example',
    });

    globalThis.document.doctype = null;
    assert.equal(readPageState().dom, html);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
