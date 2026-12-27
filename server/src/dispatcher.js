import { Queue } from 'bullmq';
import { connect, Delivery } from './models.js';
import { QUEUE, connection } from './queue.js';

await connect();
const queue = new Queue(QUEUE, { connection });
async function tick() {
  try {
    const pending = await Delivery.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(100).populate('destination');
    for (const d of pending) {
      // jobId makes a re-run after a crash harmless.
      await queue.add('deliver', { deliveryId: d.id, policy: d.destination.backoff }, {
        jobId: d.id, attempts: d.destination.maxAttempts, backoff: { type: 'custom' },
        removeOnComplete: { count: 1000 }, removeOnFail: { age: 7 * 86400, count: 5000 },
      });
      await Delivery.updateOne({ _id: d._id, status: 'pending' }, { status: 'queued' });
    }
  } catch (e) { console.error(e); }
  setTimeout(tick, 1000);
}
tick();
