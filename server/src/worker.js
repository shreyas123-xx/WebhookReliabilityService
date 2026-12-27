import { Worker, DelayedError, UnrecoverableError } from 'bullmq';
import { connect, Delivery, Destination } from './models.js';
import { QUEUE, connection } from './queue.js';
import { unseal } from './vault.js';
import { sign } from './sign.js';
import { post } from './ssrf.js';
import { nextDelay } from './retryPolicy.js';
import { verifyReceipt } from './receipts.js';

await connect();
const active = new Map(); // per-destination cap; valid for a single worker process
const retryHistory = new Map(); // refreshed when a delivery is picked up

new Worker(QUEUE, async (job, token) => {
  const delivery = await Delivery.findById(job.data.deliveryId).populate('event destination');
  if (!delivery?.event || ['succeeded', 'pulled'].includes(delivery.status)) return;
  const { destination: dest, event } = delivery;
  const recent = await Delivery.find({ destination: dest._id, attempts: { $exists: true, $ne: [] } })
    .select('attempts').sort({ updatedAt: -1 }).limit(20).lean();
  const history = recent.flatMap((item) => item.attempts || [])
    .sort((a, b) => new Date(a.at) - new Date(b.at)).slice(-100);
  retryHistory.set(delivery.id, history);
  if (dest.paused) {
    await job.moveToDelayed(Date.now() + 15000, token);
    throw new DelayedError();
  }
  const running = active.get(dest.id) || 0;
  if (running >= dest.concurrency) {
    await job.moveToDelayed(Date.now() + 1000, token);
    throw new DelayedError();
  }
  active.set(dest.id, running + 1);
  const started = Date.now();
  const attempt = { at: new Date() };
  try {
    const ts = Math.floor(started / 1000);
    const body = unseal(event.payload);
    const res = await post(dest.url, body, {
      'content-type': 'application/json', 'x-event-id': event.id, 'x-timestamp': String(ts),
      'x-signature': sign(process.env.DELIVERY_SECRET, ts, body),
    });
    attempt.status = res.status;
    attempt.receipt = res.headers['x-receipt'] ?? null;
    attempt.receiptVerified = verifyReceipt(attempt.receipt, event.id, process.env.RECEIPT_SECRET);
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    attempt.error = e.message;
  } finally {
    active.set(dest.id, active.get(dest.id) - 1);
  }
  attempt.ms = Date.now() - started;
  const s = attempt.status;
  const permanent = s >= 300 && s < 500 && s !== 408 && s !== 429;
  const last = permanent || job.attemptsMade + 1 >= job.opts.attempts;
  await Delivery.updateOne({ _id: delivery._id }, {
    $push: { attempts: attempt },
    ...(!attempt.error ? { status: 'succeeded' } : last ? { status: 'dead' } : {}),
  });
  history.push(attempt);
  if (!attempt.error || last) retryHistory.delete(delivery.id);
  else retryHistory.set(delivery.id, history.slice(-100));
  // Remediation: pause a destination after repeated failures.
  await Destination.updateOne({ _id: dest._id }, attempt.error ? { $inc: { failureStreak: 1 } } : { failureStreak: 0 });
  if (attempt.error) await Destination.updateOne({ _id: dest._id, failureStreak: { $gte: dest.pauseAfter } }, { paused: true });
  if (attempt.error) throw permanent ? new UnrecoverableError(attempt.error) : new Error(attempt.error);
}, { connection, concurrency: 20, settings: { backoffStrategy: (made, type, err, job) => nextDelay(made, job.data.policy, retryHistory.get(job.data.deliveryId) || []) } });
