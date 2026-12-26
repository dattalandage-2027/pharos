import test from 'node:test';
import assert from 'node:assert/strict';
import { equalToken, windowOf } from './index.js';

test('access token requires an exact configured match', () => {
  assert.equal(equalToken('secret-value', 'secret-value'), true);
  assert.equal(equalToken('secret-value', 'secret-valuE'), false);
  assert.equal(equalToken('', 'secret-value'), false);
  assert.equal(equalToken('secret', 'secret-value'), false);
});

test('time range is restricted to known choices', () => {
  assert.equal(windowOf(new URL('https://pharos/api/overview?range=7d')), '7d');
  assert.equal(windowOf(new URL('https://pharos/api/overview?range=90d')), '1h');
});
