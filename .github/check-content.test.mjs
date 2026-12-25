import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('check-content.mjs', import.meta.url));

function check(files) {
  const folder = mkdtempSync(join(tmpdir(), 'content-'));
  try {
    for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
    const run = spawnSync(process.execPath, [script, folder], { encoding: 'utf8' });
    return { code: run.status, errors: run.stderr };
  } finally { rmSync(folder, { recursive: true }); }
}

test('accepts links to files that exist, web addresses and valid scripts', () => {
  const run = check({
    'README.md': '[page](page.html#top) [web](https://example.com/missing) [here](#here)',
    'page.html': '<a href="README.md">x</a><script src="https://example.com/a.js"></script><script>const a = 1;</script>',
  });
  assert.deepEqual(run, { code: 0, errors: '' });
});

test('refuses a link to a missing file', () => {
  const run = check({ 'README.md': '![logo](logo.png)' });
  assert.equal(run.code, 1);
  assert.match(run.errors, /logo\.png leads to no file/);
});

test('does not read the code of a script as links', () => {
  const run = check({ 'page.html': '<script>h.a[0](event); el.innerHTML = `<a href="${url}">x</a>`;</script>' });
  assert.deepEqual(run, { code: 0, errors: '' });
});

test('refuses a page that links to a missing file', () => {
  const run = check({ 'page.html': '<script>1;</script><img src="gone.png"><script src="gone.js"></script>' });
  assert.match(run.errors, /gone\.png leads to no file/);
  assert.match(run.errors, /gone\.js leads to no file/);
});

test('refuses a page with a broken script', () => {
  const run = check({ 'page.html': '<script>const a = ;</script>' });
  assert.equal(run.code, 1);
  assert.match(run.errors, /page\.html: a script is not valid/);
});

test('refuses a folder without content, so a wrong path is not green', () => {
  assert.equal(check({}).code, 1);
});
