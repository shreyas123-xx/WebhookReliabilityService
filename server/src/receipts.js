import { createHmac, timingSafeEqual } from 'node:crypto';

// Return true or false. null means "not checked".
export function verifyReceipt(receipt, eventId, secret) {
  if (receipt === null || receipt === undefined || receipt === '') return null;
  if (typeof receipt !== 'string' || typeof eventId !== 'string' || typeof secret !== 'string') return false;
  if (!/^[\da-f]{64}$/i.test(receipt)) return false;

  const expected = createHmac('sha256', secret).update(eventId).digest();
  const supplied = Buffer.from(receipt, 'hex');
  return timingSafeEqual(supplied, expected);
}
