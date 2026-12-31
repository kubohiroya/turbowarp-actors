import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import console from 'node:console';
import {fileURLToPath, URL} from 'node:url';

// Optional compatibility check using the sibling package's pinned headless VM.
const requireFromValues = createRequire(new URL('../../../turbowarp-named-values/package.json', import.meta.url));
const {serveEditorRuntime} = await import(requireFromValues.resolve('@kubohiroya/turbowarp-plus-editor-test-runtime'));
const {chromium} = requireFromValues('@playwright/test');
const server = await serveEditorRuntime({script: fileURLToPath(new URL('./vm.page.js', import.meta.url))});
let browser;
try {
  browser = await chromium.launch({headless: true});
  for (const language of ['ja', 'en']) {
    for (const compiled of [true, false]) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(server.url);
      const result = await page.evaluate(args => globalThis.exercise(...args), [language, compiled]);
      console.log(language, {compiled, ...result});
      assert.deepEqual(errors, []);
      assert.deepEqual(result.delivery, {ok: true, value: 1});
      assert.equal(result.sameClone, true);
      assert.deepEqual(result.registeredKey, {found: 'same', present: true, error: ''});
      assert.deepEqual(result.missingKey, {found: '', present: false, error: 'NOT_FOUND'});
      assert.deepEqual(result.received, [[0, ''], [0, ''], [2, 'by key'], [0, '']]);
      assert.deepEqual(result.released, {ok: true, value: false});
      assert.equal(result.rebound, true);
      if (result.restored !== undefined) {
        assert.deepEqual(result.restored, {accepted: 1, payload: 'restored'});
      }
      assert.deepEqual(result.cleared, {ok: true, value: false});
      assert.deepEqual(result.unavailable, {ok: false, code: 'UNAVAILABLE'});
      assert.equal(result.blocked, 'STALE_REF');
      assert.equal(result.reused, false);
      assert.equal(result.leakedPayload, '');
      assert.equal(result.count, 3);
      assert.deepEqual(result.inbox, ['', 'arrived', '']);
      assert.equal(result.changes, 3);
      assert.equal(result.iterations, 3);
      assert.equal(result.last, 'C');
      assert.equal(result.stale, true);
      assert.equal(result.leak, false);
      assert.deepEqual(result.beforeSend, Array(4).fill([0, '']));
      assert.deepEqual(result.afterSend, Array(4).fill([1, 'all']));
      assert.deepEqual(result.menu, {renamed: true, oldName: false, payload: 'by key'});
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
