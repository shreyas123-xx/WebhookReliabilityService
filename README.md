# Webhook Reliability Service

Webhook Reliability Service is a learning project for building dependable webhook delivery. Producers submit signed, idempotent events. The service stores each event and its pending deliveries in MongoDB, queues delivery jobs with Redis and BullMQ, then sends signed HTTP requests to destination endpoints.

The project includes adaptive retries, delivery history and timing, receipt verification, destination controls, event replay, and a dashboard with per-destination statistics. It is intended for learning and local development, not as a replacement for a managed webhook platform.

## How it works

```text
Producer -> API -> MongoDB (event and pending deliveries in one transaction)
                    -> Dispatcher -> Redis/BullMQ -> Worker -> Destinations
Dashboard <------------------------- API and MongoDB
```

1. The API checks the producer's HMAC signature and idempotency key.
2. MongoDB stores the event and pending delivery records in a transaction.
3. The dispatcher adds pending deliveries to BullMQ.
4. The worker signs each outgoing request, records its result, and retries retryable failures.
5. The dashboard shows event details, delivery attempts, receipt status, and destination statistics.

## Features

- Signed event ingestion with a five-minute timestamp window and idempotency checks.
- Transactional event and delivery creation in MongoDB.
- BullMQ-backed delivery jobs, configurable retries, and destination-aware retry delays with jitter.
- Per-attempt HTTP status, latency, error, and receipt verification history.
- Destination pause and resume controls, configurable backoff, attempts, and concurrency.
- Event replay to sandbox or production destinations.
- Pull fallback for dead deliveries and for pending deliveries of paused destinations.
- Optional payload encryption at rest and redaction in the admin event view.
- A React dashboard for event history, delivery timelines, and destination statistics.

## Quick start

### Requirements

- Docker with the Docker Compose plugin
- Ports `4000` and `5173` available on localhost

Create the local environment file and start the stack:

```bash
cp .env.example .env
docker compose up --build
```

In another terminal, submit the sample signed event:

```bash
docker compose exec api node src/send.js
```

Open [http://localhost:5173](http://localhost:5173) and enter the `ADMIN_KEY` value from `.env` (the sample value is `dev-admin-key`). The seeded `flaky` destination has a 70% failure rate so you can observe retry behavior; the `healthy` destination should accept deliveries normally.

Stop the stack with `docker compose down`. MongoDB and Redis data are stored in named Docker volumes and remain after stopping the services.

## Configuration

Docker Compose reads these values from `.env`. The values in `.env.example` are for local development only.

| Variable | Purpose | Default in Compose |
| --- | --- | --- |
| `ADMIN_KEY` | Admin API and dashboard access | `dev-admin-key` |
| `INGEST_SECRET` | HMAC secret for incoming event signatures | `dev-ingest-secret` |
| `DELIVERY_SECRET` | HMAC secret for outgoing delivery signatures | `dev-delivery-secret` |
| `RECEIPT_SECRET` | HMAC secret used to verify consumer receipts | `dev-receipt-secret` |
| `ADMIN_KEYS` | Optional comma-separated `name:key` pairs for named admin actors | empty |
| `PAYLOAD_KEY` | Optional key material used to encrypt new payloads at rest | empty (encryption off) |
| `REDACT_FIELDS` | Comma-separated JSON field names masked in the admin view | `password,card,token` |
| `RETENTION_DAYS` | MongoDB TTL retention for events and deliveries | `30` |

Keep the secrets private outside local development. If `PAYLOAD_KEY` is enabled, keep it stable while encrypted events remain in MongoDB; changing it prevents those payloads from being decrypted. `REDACT_FIELDS` affects the admin event view only. Consumers still receive the original payload.

## API

### Submit an event

`POST /events` accepts a JSON body up to 256 KB. Send these headers:

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json` |
| `Idempotency-Key` | Unique key for this event submission |
| `x-timestamp` | Current Unix timestamp in seconds |
| `x-signature` | Lowercase hex HMAC-SHA256 of `timestamp.body`, using `INGEST_SECRET` |

The signed body must be the exact raw JSON sent in the request. A successful first submission returns `202` with an `event_id`. Reusing the key with the same body returns the existing event; using it with a different body returns `409`.

The sample sender in `server/src/send.js` creates a valid signature and idempotency key.

### Admin endpoints

All `/api` endpoints require the `x-api-key` header with `ADMIN_KEY` or a key from `ADMIN_KEYS`.

| Method and path | Description |
| --- | --- |
| `GET /api/events` | List up to 50 recent events |
| `GET /api/events/:id` | Get a redacted event and its deliveries |
| `POST /api/events/:id/replay` | Replay to a target; production replay requires `{"target":"production","confirm":"REPLAY"}` |
| `GET /api/destinations` | List destinations, settings, and pull tokens |
| `POST /api/destinations` | Create a destination with a JSON body containing at least `name` and `url` |
| `PATCH /api/destinations/:id` | Update URL, retry settings, concurrency, pause threshold, or paused state |

The dashboard uses these endpoints to inspect events, replay deliveries, and change destination settings.

### Pull fallback

Use a destination's `pullToken` from `GET /api/destinations` as the `x-pull-token` header:

- `GET /pull/:destinationId` returns up to 50 available deliveries.
- `POST /pull/:destinationId/ack/:deliveryId` acknowledges a delivery and marks it `pulled`.

Unpaused destinations expose dead deliveries. Paused destinations also expose pending and queued deliveries.

## Delivery behavior

- Delivery is **at least once**. A worker crash after a consumer accepts a request but before the result is saved can cause a resend. Consumers should deduplicate using `x-event-id`.
- Retry delays use the destination's configured fixed or exponential backoff, adjusted using recent success rate, latency, and HTTP error codes. Jitter helps spread retry traffic. Delays are capped at one hour.
- A destination pauses after `pauseAfter` consecutive failed attempts (default `10`). Resume it in the dashboard; resuming clears its failure streak.
- A successful consumer response may include `x-receipt`, which should be the hex HMAC-SHA256 of the event ID using `RECEIPT_SECRET`. The worker stores the raw receipt and whether it verifies. Receipt verification is recorded for inspection and does not change delivery success.
- Permanent 4xx responses other than `408` and `429` are not retried. Exhausted or permanently rejected deliveries are marked `dead`.
- The concurrency cap is held in worker memory and applies per worker process. Run one worker process if you need the configured destination cap to be effective across all deliveries.

## Development and tests

Run the test suites and build the web app locally:

```bash
cd server
npm install
npm test

cd ../web
npm install
npm test
npm run build
```

The project uses Node.js, Express, MongoDB, Redis, BullMQ, React, and Vite. MongoDB is configured as a replica set in Compose because event and delivery creation uses transactions.

## Limitations

- The Compose secrets are development defaults; replace them before exposing the service beyond a local machine.
- MongoDB and Redis ports are not published by Compose; the API and dashboard bind to localhost.
- Events and deliveries expire according to `RETENTION_DAYS`. Changing this setting on an existing database may require rebuilding the TTL indexes.
- The in-memory consumer deduplication set in the sample consumer is only a demo; production consumers should persist deduplication keys.
- The project does not promise exactly-once delivery or coordinate destination concurrency limits across multiple worker processes.

## Implementation prompt log

### Adaptive destination retry delays

- **Prompt:** Make `nextDelay` adapt to each destination's recent success rate, latency and error codes. Add jitter, load the history in `worker.js`, and write tests.
- **Response:** Updated the retry policy to use recent destination attempt history, success rate, latency, HTTP error codes, and bounded jitter. Added retry policy tests.
- **Purpose:** Make retry timing respond to destination behavior and verify the rules with tests.

### Receipt verification and timeline

- **Prompt:** Implement `verifyReceipt` with HMAC-SHA256 and a timing-safe comparison. Store the raw receipt with each attempt, show its status in the timeline, and write tests.
- **Response:** Implemented timing-safe HMAC-SHA256 receipt checks, persisted the raw receipt and verification result, displayed receipt status in the timeline, and added tests.
- **Purpose:** Validate and retain consumer receipts and make verification results visible.

### Destination delivery statistics

- **Prompt:** Build the `Stats` component to show success rate, attempt count and average latency per destination from the `deliveries` prop.
- **Response:** Built the per-destination stats panel and added aggregation tests.
- **Purpose:** Summarize delivery outcomes and performance for each destination.
