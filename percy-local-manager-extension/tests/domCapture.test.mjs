import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const here = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(here, '../src/services/domCapture.ts');
const js = ts.transpileModule(readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText.replace(
  '../../../go-backend/internal/runtime/runnerjs/src/domSerializer.js',
  pathToFileURL(path.resolve(here, '../../go-backend/internal/runtime/runnerjs/src/domSerializer.js')).href,
);
const { captureActiveTabState } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('manual capture runs the shared serializer, mirrors form state, blanks sensitive inputs, and preserves doctype', async () => {
  const keys = ['document', 'window', 'XMLSerializer', 'chrome'];
  const originals = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const doctype = {};
  const makeInput = (type, value, autocomplete = '') => ({
    attrs: { type, autocomplete },
    checked: false,
    value,
    getAttribute(name) { return this.attrs[name] ?? null; },
    setAttribute(name, val) { this.attrs[name] = val; },
    removeAttribute(name) { delete this.attrs[name]; },
  });
  const liveInputs = [
    makeInput('text', 'typed value'),
    makeInput('checkbox', ''),
    makeInput('password', 'secret'),
    makeInput('text', 'card secret', 'cc-number'),
  ];
  liveInputs[1].checked = true;
  const liveTextarea = { value: 'textarea value' };
  const liveOption = { selected: true };
  const documentElement = {
    querySelectorAll(selector) {
      if (selector === 'input') return liveInputs;
      if (selector === 'textarea') return [liveTextarea];
      if (selector === 'option') return [liveOption];
      return [];
    },
    cloneNode() {
      const clonedInputs = liveInputs.map((input) => ({
        ...input,
        attrs: { ...input.attrs },
        setAttribute: input.setAttribute,
        removeAttribute: input.removeAttribute,
      }));
      const clonedTextarea = { textContent: '' };
      const clonedOption = {
        attrs: {},
        setAttribute(name, val) { this.attrs[name] = val; },
        removeAttribute(name) { delete this.attrs[name]; },
      };
      return {
        querySelectorAll(selector) {
          if (selector === 'input') return clonedInputs;
          if (selector === 'textarea') return [clonedTextarea];
          if (selector === 'option') return [clonedOption];
          return [];
        },
        get outerHTML() {
          const inputs = clonedInputs.map((input) => {
            const attrs = Object.entries(input.attrs).map(([key, val]) => `${key}="${val}"`).join(' ');
            return `<input ${attrs}>`;
          }).join('');
          return `<html><body>${inputs}<textarea>${clonedTextarea.textContent}</textarea><option ${clonedOption.attrs.selected === '' ? 'selected=""' : ''}></option></body></html>`;
        },
      };
    },
  };

  try {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { doctype, documentElement, title: 'Example' },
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
    Object.defineProperty(globalThis, 'chrome', {
      configurable: true,
      value: {
        tabs: { query: async () => [{ id: 1 }] },
        scripting: {
          executeScript: async ({ func }) => [{ result: func() }],
        },
      },
    });

    const state = await captureActiveTabState();
    assert.deepEqual(state, {
      url: 'https://example.test/',
      dom: '<!DOCTYPE html><html><body><input type="text" autocomplete="" value="typed value"><input type="checkbox" autocomplete="" checked=""><input type="password" autocomplete=""><input type="text" autocomplete="cc-number"><textarea>textarea value</textarea><option selected=""></option></body></html>',
      viewportWidth: 1280,
      viewportHeight: 712,
      title: 'Example',
    });

    globalThis.document.doctype = null;
    assert.equal((await captureActiveTabState()).dom.startsWith('<html>'), true);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
