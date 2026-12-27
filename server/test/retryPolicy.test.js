import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDelay } from '../src/retryPolicy.js';

const policy = { type: 'exponential', delayMs: 1000 };
const noJitter = () => 0.5;

test('keeps configured exponential delays when there is no history', () => {
  assert.equal(nextDelay(1, policy, [], noJitter), 1000);
  assert.equal(nextDelay(3, policy, [], noJitter), 4000);
});

test('history success rate and latency adapt the delay', () => {
  const healthy = Array.from({ length: 10 }, () => ({ status: 204, ms: 100 }));
  const unhealthy = Array.from({ length: 10 }, (_, i) => i < 2
    ? { status: 204, ms: 100 }
    : { status: 503, ms: 20_000, error: 'HTTP 503' });

  assert.ok(nextDelay(1, policy, healthy, noJitter) < 1000);
  assert.ok(nextDelay(1, policy, unhealthy, noJitter) > 1000);
});

test('error codes affect retry delay, including rate limits', () => {
  const serverFailure = [{ status: 503, ms: 100, error: 'HTTP 503' }];
  const rateLimited = [{ status: 429, ms: 100, error: 'HTTP 429' }];
  assert.ok(nextDelay(1, policy, rateLimited, noJitter) > nextDelay(1, policy, serverFailure, noJitter));
});

test('adds bounded jitter and caps long delays', () => {
  assert.equal(nextDelay(1, { type: 'fixed', delayMs: 100 }, [], () => 0), 80);
  assert.equal(nextDelay(1, { type: 'fixed', delayMs: 100 }, [], () => 1), 120);
  assert.equal(nextDelay(20, { type: 'exponential', delayMs: 2 ** 20 }, [], noJitter), 60 * 60 * 1000);
});
