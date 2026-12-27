import test from 'node:test';
import assert from 'node:assert';
import { sign, verify } from '../src/sign.js';
import { checkUrl } from '../src/ssrf.js';

test('signature and timestamp window', () => {
  const now = Math.floor(Date.now() / 1000);
  assert.ok(verify('s', now, 'b', sign('s', now, 'b')));
  assert.ok(!verify('s', now - 999, 'b', sign('s', now - 999, 'b')));
});
test('blocks private destinations', () => assert.throws(() => checkUrl('http://169.254.169.254/')));
