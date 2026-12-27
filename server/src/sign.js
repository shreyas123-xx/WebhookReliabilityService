import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const sign = (secret, timestamp, body) => createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
export const safeEqual = (a = '', b = '') => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
export function verify(secret, timestamp, body, signature, windowSec = 300) {
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= windowSec)) return false;
  return safeEqual(sign(secret, timestamp, body), signature);
}
