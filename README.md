# Webhook Reliability Service

Durable webhook delivery on MongoDB, Express, React, Node and BullMQ. A learning project, not a replacement for Svix, Hookdeck or Convoy.

```
producer -> API -> Mongo (event + pending deliveries, one transaction)
                     -> dispatcher -> Redis/BullMQ -> worker -> consumers
```

## Run
```bash
cp .env.example .env
docker compose up --build
docker compose exec api node src/send.js
```
Open http://localhost:5173 and enter `ADMIN_KEY`. Watch `flaky` retry. Tests: `cd server && npm install && npm test`.

## API
- `POST /events` with headers `Idempotency-Key`, `x-timestamp` (unix seconds), `x-signature` = hex HMAC-SHA256 of `timestamp.body`
- Admin (`x-api-key`): `GET /api/events`, `GET /api/events/:id`, `POST /api/events/:id/replay`, `GET|POST /api/destinations`

## Operations
- A destination pauses after `pauseAfter` consecutive failures (default 10). Resume it in the UI.
- Pull fallback: `GET /pull/:destinationId`, then `POST /pull/:destinationId/ack/:deliveryId`, with header `x-pull-token` (from `GET /api/destinations`).
- `ADMIN_KEYS=alice:key1,bob:key2` records who replayed. `PAYLOAD_KEY` encrypts new payloads at rest; do not change it while encrypted events remain.

## Guarantees
Delivery is **at-least-once**. A crash after a consumer accepts a request but before the result is saved causes a resend, so consumers must dedupe on `x-event-id`. Exactly-once delivery over HTTP is not promised. Exhausted or permanently rejected deliveries get status `dead` (the dead-letter queue).

## Limitations
- The concurrency cap is per worker process; run one worker.
- Events and deliveries expire after `RETENTION_DAYS`; changing it on an existing database means rebuilding the TTL indexes.
- `REDACT_FIELDS` masks the admin view only; consumers get the original payload.
- Demo secrets and unauthenticated Mongo/Redis are for local use only.

## Roadmap
1. Adaptive retry delays (`server/src/retryPolicy.js`)
2. Receipt verification (`server/src/receipts.js`)
3. Destination stats panel (`web/src/Stats.jsx`)
