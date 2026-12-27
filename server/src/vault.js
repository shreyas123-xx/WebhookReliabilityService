import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
const key = () => createHash('sha256').update(process.env.PAYLOAD_KEY).digest();

export function seal(text) {
  if (!process.env.PAYLOAD_KEY) return text;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return 'enc:' + [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join(':');
}
export function unseal(stored) {
  if (!stored.startsWith('enc:')) return stored;
  const [iv, tag, data] = stored.slice(4).split(':').map((s) => Buffer.from(s, 'base64'));
  const d = createDecipheriv('aes-256-gcm', key(), iv, { authTagLength: 16 });
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}
export function redact(text) {
  const fields = (process.env.REDACT_FIELDS || '').split(',');
  return JSON.stringify(JSON.parse(text), (k, v) => (fields.includes(k) ? '[redacted]' : v), 2);
}
