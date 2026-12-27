import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
const { Schema, model } = mongoose;
const TTL = 60 * 60 * 24 * Number(process.env.RETENTION_DAYS || 30);
const opts = { timestamps: true };

export const Destination = model('Destination', new Schema({
  name: { type: String, unique: true, required: true },
  url: { type: String, required: true },
  sandbox: { type: Boolean, default: false },
  maxAttempts: { type: Number, default: 5, min: 1, max: 20 },
  backoff: { type: { type: String, enum: ['fixed', 'exponential'], default: 'exponential' }, delayMs: { type: Number, default: 2000 } },
  paused: { type: Boolean, default: false },
  failureStreak: { type: Number, default: 0 },
  pauseAfter: { type: Number, default: 10, min: 1 },
  pullToken: { type: String, default: () => randomBytes(24).toString('hex') },
  concurrency: { type: Number, default: 5, min: 1 },
}, opts));

const event = new Schema({
  idempotencyKey: { type: String, unique: true, required: true },
  bodyHash: String,
  payload: String, // raw JSON, so replays are byte-identical
}, opts);
event.index({ createdAt: 1 }, { expireAfterSeconds: TTL });
export const Event = model('Event', event);

const delivery = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', index: true },
  destination: { type: Schema.Types.ObjectId, ref: 'Destination' },
  status: { type: String, enum: ['pending', 'queued', 'succeeded', 'dead', 'pulled'], default: 'pending', index: true },
  requestedBy: String,
  replay: { type: Boolean, default: false },
  attempts: [{ _id: false, at: Date, status: Number, ms: Number, error: String, receipt: String, receiptVerified: Boolean }],
}, opts);
delivery.index({ createdAt: 1 }, { expireAfterSeconds: TTL });
export const Delivery = model('Delivery', delivery);

export async function connect() {
  await mongoose.connect(process.env.MONGO_URL);
  await Promise.all([Destination.init(), Event.init(), Delivery.init()]);
}
export { mongoose };
