import http from 'node:http';
import { createHmac } from 'node:crypto';
import { verify } from './sign.js';

const seen = new Set();
http.createServer((req, res) => {
  let body = '';
  req.setEncoding('utf8').on('data', (c) => (body += c)).on('end', async () => {
    await new Promise((r) => setTimeout(r, Math.random() * Number(process.env.DELAY_MS || 0)));
    const id = req.headers['x-event-id'];
    if (!verify(process.env.DELIVERY_SECRET, req.headers['x-timestamp'], body, req.headers['x-signature'])) return res.writeHead(401).end();
    if (Math.random() < Number(process.env.FAIL_RATE || 0)) return res.writeHead(503).end();
    console.log(seen.has(id) ? 'duplicate ignored' : 'processed', id);
    seen.add(id);
    res.writeHead(200, { 'x-receipt': createHmac('sha256', process.env.RECEIPT_SECRET).update(id).digest('hex') }).end();
  });
}).listen(5000);
