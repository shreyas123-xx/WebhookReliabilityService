const MAX_DELAY_MS = 60 * 60 * 1000;
const HISTORY_LIMIT = 100;

function historyMultiplier(history) {
  const recent = history.slice(-HISTORY_LIMIT);
  if (!recent.length) return 1;

  const successes = recent.filter((attempt) => !attempt.error && attempt.status >= 200 && attempt.status < 300).length;
  const successRate = successes / recent.length;
  const successFactor = successRate >= 0.8 ? 0.75 : successRate >= 0.5 ? 1 : 1.75;

  const timings = recent.map((attempt) => attempt.ms).filter((ms) => Number.isFinite(ms) && ms >= 0);
  const averageMs = timings.length ? timings.reduce((sum, ms) => sum + ms, 0) / timings.length : 0;
  const latencyFactor = Math.min(2, 1 + averageMs / 10_000);

  const errors = recent.filter((attempt) => attempt.error || attempt.status < 200 || attempt.status >= 300);
  const rateLimited = errors.filter((attempt) => attempt.status === 429).length;
  const serverErrors = errors.filter((attempt) => attempt.status >= 500).length;
  const clientErrors = errors.filter((attempt) => attempt.status >= 400 && attempt.status < 500 && attempt.status !== 408 && attempt.status !== 429).length;
  const errorFactor = Math.min(2, 1 + (rateLimited * 0.5 + serverErrors * 0.25 + clientErrors * 0.75 + Math.max(0, errors.length - rateLimited - serverErrors - clientErrors) * 0.25) / recent.length);

  return successFactor * latencyFactor * errorFactor;
}

export function nextDelay(attemptsMade, policy, history = [], random = Math.random) {
  const { type, delayMs } = policy;
  const base = type === 'fixed' ? delayMs : delayMs * 2 ** (attemptsMade - 1);
  const jitter = 0.8 + random() * 0.4;
  return Math.min(Math.round(base * historyMultiplier(history) * jitter), MAX_DELAY_MS);
}
