import { randomUUID } from 'node:crypto';
import { sign } from './sign.js';
const body = JSON.stringify({ type: 'order.created', orderId: randomUUID() });
const ts = Math.floor(Date.now() / 1000);
const res = await fetch('http://localhost:4000/events', {
  method: 'POST', body,
  headers: { 'content-type': 'application/json', 'idempotency-key': randomUUID(), 'x-timestamp': String(ts), 'x-signature': sign(process.env.INGEST_SECRET, ts, body) },
});
console.log(res.status, await res.text());
