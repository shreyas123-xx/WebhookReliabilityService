import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeDeliveries } from '../src/stats.js';

test('summarizes success rate, attempts and average latency per destination', () => {
  const rows = summarizeDeliveries([
    { destination: { _id: 'a', name: 'alpha' }, status: 'succeeded', attempts: [{ ms: 100 }, { ms: 300 }] },
    { destination: { _id: 'a', name: 'alpha' }, status: 'dead', attempts: [{ ms: 500, error: 'failed' }] },
    { destination: { _id: 'b', name: 'beta' }, status: 'pulled', attempts: [{ ms: 80 }] },
  ]);

  assert.deepEqual(rows, [
    { id: 'a', name: 'alpha', successRate: 50, attemptCount: 3, averageLatencyMs: 300 },
    { id: 'b', name: 'beta', successRate: 100, attemptCount: 1, averageLatencyMs: 80 },
  ]);
});

test('handles deliveries without attempts or destination details', () => {
  assert.deepEqual(summarizeDeliveries([
    { destination: { _id: 'a', name: 'alpha' }, status: 'queued' },
    { status: 'succeeded', attempts: [{ ms: 10 }] },
  ]), [
    { id: 'a', name: 'alpha', successRate: 0, attemptCount: 0, averageLatencyMs: null },
  ]);
});

test('returns no rows for an empty delivery list', () => {
  assert.deepEqual(summarizeDeliveries([]), []);
});
