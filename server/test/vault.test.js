import test from 'node:test';
import assert from 'node:assert';
import { seal, unseal, redact } from '../src/vault.js';

test('encrypts, decrypts and redacts', () => {
  process.env.PAYLOAD_KEY = 'k';
  process.env.REDACT_FIELDS = 'card';
  assert.notStrictEqual(seal('hi'), 'hi');
  assert.strictEqual(unseal(seal('hi')), 'hi');
  assert.ok(!redact('{"card":"4111"}').includes('4111'));
});
