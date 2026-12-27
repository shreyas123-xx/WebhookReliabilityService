# Webhook Reliability Service

Webhook Reliability Service is a learning project for building dependable webhook delivery. It accepts signed, idempotent events, stores events and their pending deliveries in MongoDB, and dispatches work through Redis and BullMQ to destination endpoints.

The worker signs outgoing requests, retries failures with destination-aware backoff, and records each attempt's response, latency, and receipt verification result. The React dashboard shows delivery history and destination stats, supports replaying events, and provides a pull fallback for paused or failing destinations. The project uses Node.js, Express, MongoDB, Redis, BullMQ, and React.

This repository is intended for learning and local development; it is not a replacement for a managed webhook platform.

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
No planned items.

## COdeZero dvelopment log

### Adaptive destination retry delays

- **Prompt:** “Make `nextDelay` adapt to each destination's recent success rate, latency and error codes. Add jitter, load the history in `worker.js`, and write tests. do this and document”
- **Response:** Updated the retry policy to use recent delivery attempt history loaded by the worker, account for success rate, latency, and HTTP error codes, and add bounded jitter. Added retry policy tests and recorded this work here.
- **Purpose:** Make retry timing reflect each destination’s recent behavior and verify the delay rules with tests.

### Receipt verification and timeline

- **Prompt:** “Implement `verifyReceipt` with HMAC-SHA256 and a timing-safe comparison. Store the raw receipt with each attempt, show its status in the timeline, and write tests. do the same”
- **Response:** Implemented timing-safe HMAC-SHA256 receipt checks, persisted the raw receipt and verification result on each attempt, displayed receipt status in the delivery timeline, and added tests.
- **Purpose:** Validate consumer receipts for the correct event, retain them for inspection, and make verification outcomes visible.

### Destination delivery statistics

- **Prompt:** “Build the `Stats` component to show success rate, attempt count and average latency per destination from the `deliveries` prop. last one”
- **Response:** Built a per-destination stats panel with delivery success rate, total attempts, and average attempt latency. Added unit tests for aggregation and documented the result here.
- **Purpose:** Give the operator a quick summary of delivery outcomes and performance for each destination.
