import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPracticeFormUrl, testFormId } from '../lib.mjs';

test('repeated practice attempts apply to the exact authorized Google form only', () => {
  const base = `https://docs.google.com/forms/d/e/${testFormId}/viewform`;
  for (const suffix of ['', '?usp=header', '?usp=publish-editor', '?entry.123=example']) {
    assert.equal(isPracticeFormUrl(base + suffix), true);
  }
  const closed = base.replace('/viewform', '/closedform');
  assert.equal(isPracticeFormUrl(closed), false);
  assert.equal(isPracticeFormUrl(closed, { allowClosed: true }), true);
  assert.equal(isPracticeFormUrl(closed.replace(testFormId, 'ANOTHER_FORM'), { allowClosed: true }), false);
  for (const value of [
    base.replace(testFormId, 'ANOTHER_FORM'),
    base.replace('docs.google.com', 'docs.google.com.example.com'),
    base.replace('https:', 'http:'),
    base.replace('/viewform', '/edit'),
    base + '/extra',
    base.replace('docs.google.com', 'docs.google.com:444'),
    base.replace('docs.google.com', 'user@docs.google.com'),
    'invalid',
  ]) assert.equal(isPracticeFormUrl(value), false);
});
