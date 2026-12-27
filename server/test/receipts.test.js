import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifyReceipt } from '../src/receipts.js';

const receiptFor = (eventId, secret) => createHmac('sha256', secret).update(eventId).digest('hex');

test('verifies a matching HMAC-SHA256 receipt', () => {
  assert.equal(verifyReceipt(receiptFor('event-1', 'receipt-secret'), 'event-1', 'receipt-secret'), true);
});

test('rejects receipts for another event or secret', () => {
  const receipt = receiptFor('event-1', 'receipt-secret');
  assert.equal(verifyReceipt(receipt, 'event-2', 'receipt-secret'), false);
  assert.equal(verifyReceipt(receipt, 'event-1', 'wrong-secret'), false);
});

test('returns null when no receipt was provided', () => {
  assert.equal(verifyReceipt(undefined, 'event-1', 'receipt-secret'), null);
  assert.equal(verifyReceipt(null, 'event-1', 'receipt-secret'), null);
  assert.equal(verifyReceipt('', 'event-1', 'receipt-secret'), null);
});

test('rejects malformed receipts without comparing unequal buffer sizes', () => {
  assert.equal(verifyReceipt('not-hex', 'event-1', 'receipt-secret'), false);
  assert.equal(verifyReceipt('00'.repeat(31), 'event-1', 'receipt-secret'), false);
  assert.equal(verifyReceipt(42, 'event-1', 'receipt-secret'), false);
});
