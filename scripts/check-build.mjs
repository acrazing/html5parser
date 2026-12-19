import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import * as esm from 'html5parser';

const require = createRequire(import.meta.url);
const cjs = require('html5parser');
const pkg = require('html5parser/package.json');
const browser = {};
runInNewContext(readFileSync(new URL('../' + pkg.browser, import.meta.url), 'utf8'), browser);

assert.ok(readFileSync(new URL('../' + pkg.types, import.meta.url), 'utf8').length);
for (const api of [esm, cjs, browser.Html5parser]) {
  assert.deepEqual(Object.keys(api).sort(), Object.keys(esm).sort());
  assert.equal(api.tokenize('<p>')[0].type, api.TokenKind.OpenTag);
  const html = '<!doctype html><svg><rect width=10 /><circle/></svg>';
  const ast = api.parse(html);
  assert.equal(ast[1].type, api.SyntaxKind.Tag);
  assert.equal(api.stringify(ast), html);
  const rect = ast[1].body[0];
  assert.equal(api.getAttribute(rect, 'width'), rect.attributes[0]);
  api.setAttribute(rect, 'width', '20');
  assert.equal(api.getAttribute(rect, 'width').value.value, '20');
  api.removeAttribute(rect, 'width');
  assert.equal(api.getAttribute(rect, 'width'), undefined);
}
