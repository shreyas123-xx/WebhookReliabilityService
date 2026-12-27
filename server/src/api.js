import express from 'express';
import { connect, mongoose, Destination, Event, Delivery } from './models.js';
import { verify, sha256, safeEqual } from './sign.js';
import { checkUrl } from './ssrf.js';
import { seal, unseal, redact } from './vault.js';

for (const k of ['ADMIN_KEY', 'INGEST_SECRET']) if (!process.env[k]) throw new Error(`${k} is required`);
const app = express();
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

app.post('/events', express.raw({ type: 'application/json', limit: '256kb' }), wrap(async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  const key = req.get('idempotency-key');
  if (!verify(process.env.INGEST_SECRET, req.get('x-timestamp'), raw, req.get('x-signature'))) return res.status(401).json({ error: 'bad signature or timestamp' });
  if (!key) return res.status(400).json({ error: 'Idempotency-Key required' });
  try { JSON.parse(raw); } catch { return res.status(400).json({ error: 'invalid JSON' }); }
  const bodyHash = sha256(raw);
  try {
    let id;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const [event] = await Event.create([{ idempotencyKey: key, bodyHash, payload: seal(raw) }], { session });
        const targets = await Destination.find({ sandbox: false }).session(session);
        await Delivery.insertMany(targets.map((d) => ({ event: event._id, destination: d._id })), { session });
        id = event.id;
      });
    } finally {
      await session.endSession();
    }
    res.status(202).json({ event_id: id });
  } catch (err) {
    if (err.code !== 11000) throw err;
    const prior = await Event.findOne({ idempotencyKey: key });
    if (prior.bodyHash !== bodyHash) return res.status(409).json({ error: 'key reused with a different body' });
    res.json({ event_id: prior.id, duplicate: true });
  }
}));

// Pull fallback: a consumer fetches what push could not deliver.
const puller = async (req) => {
  const d = await Destination.findById(req.params.dest);
  return d && safeEqual(req.get('x-pull-token'), d.pullToken) ? d : null;
};
const pullable = (d) => ({ destination: d._id, status: { $in: d.paused ? ['dead', 'queued', 'pending'] : ['dead'] } });
app.get('/pull/:dest', wrap(async (req, res) => {
  const dest = await puller(req);
  if (!dest) return res.status(401).json({ error: 'unauthorized' });
  const list = await Delivery.find(pullable(dest)).sort({ createdAt: 1 }).limit(50).populate('event');
  res.json(list.filter((x) => x.event).map((x) => ({ delivery_id: x.id, event_id: x.event.id, payload: unseal(x.event.payload) })));
}));
app.post('/pull/:dest/ack/:id', wrap(async (req, res) => {
  const dest = await puller(req);
  if (!dest) return res.status(401).json({ error: 'unauthorized' });
  const r = await Delivery.updateOne({ ...pullable(dest), _id: req.params.id }, { status: 'pulled' });
  res.status(r.modifiedCount ? 200 : 404).json({ acked: r.modifiedCount });
}));

const admin = express.Router();
const users = [`admin:${process.env.ADMIN_KEY}`, ...(process.env.ADMIN_KEYS || '').split(',')]
  .map((pair) => pair.split(':')).filter(([name, key]) => name && key);
admin.use((req, res, next) => {
  const user = users.find(([, key]) => safeEqual(req.get('x-api-key'), key));
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  req.actor = user[0];
  next();
});
admin.use(express.json());
admin.get('/events', wrap(async (req, res) => res.json(await Event.find().select('-payload').sort({ createdAt: -1 }).limit(50))));
admin.get('/events/:id', wrap(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'not found' });
  event.payload = redact(unseal(event.payload));
  res.json({ event, deliveries: await Delivery.find({ event: event._id }).populate('destination').sort({ createdAt: 1 }) });
}));
admin.post('/events/:id/replay', wrap(async (req, res) => {
  const production = req.body?.target === 'production';
  if (production && req.body.confirm !== 'REPLAY') return res.status(400).json({ error: 'confirm must be "REPLAY"' });
  if (!(await Event.exists({ _id: req.params.id }))) return res.status(404).json({ error: 'not found' });
  const targets = await Destination.find({ sandbox: !production });
  await Delivery.insertMany(targets.map((d) => ({ event: req.params.id, destination: d._id, replay: true, requestedBy: req.actor })));
  res.status(202).json({ queued: targets.length });
}));
admin.get('/destinations', wrap(async (req, res) => res.json(await Destination.find())));
admin.post('/destinations', wrap(async (req, res) => {
  try { checkUrl(req.body.url); res.status(201).json(await Destination.create(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));
admin.patch('/destinations/:id', wrap(async (req, res) => {
  const dest = await Destination.findById(req.params.id);
  if (!dest) return res.status(404).json({ error: 'not found' });
  try {
    for (const k of ['url', 'maxAttempts', 'backoff', 'concurrency', 'pauseAfter', 'paused'])
      if (req.body[k] !== undefined) dest.set(k, req.body[k]);
    checkUrl(dest.url);
    if (req.body.paused === false) dest.failureStreak = 0;
    res.json(await dest.save());
  } catch (e) { res.status(400).json({ error: e.message }); }
}));
app.use('/api', admin);
app.use((err, req, res, next) => { console.error(err); res.status(err.name === 'CastError' ? 400 : err.status || 500).json({ error: 'request failed' }); });

await connect();
for (const d of [{ name: 'healthy' }, { name: 'flaky' }, { name: 'sandbox', sandbox: true }])
  await Destination.updateOne({ name: d.name }, { $setOnInsert: { ...d, url: `http://${d.name}:5000/hook` } }, { upsert: true });
app.listen(4000, () => console.log('api on 4000'));
