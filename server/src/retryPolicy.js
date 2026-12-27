// TODO(piece 1): adapt the delay using `history` (recent attempts for this destination).
export function nextDelay(attemptsMade, policy, history = []) {
  const { type, delayMs } = policy;
  const base = type === 'fixed' ? delayMs : delayMs * 2 ** (attemptsMade - 1);
  return Math.min(base, 60 * 60 * 1000);
}
