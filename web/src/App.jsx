import { useEffect, useState } from 'react';
import Destinations from './Destinations.jsx';
import Stats from './Stats.jsx';

export default function App() {
  const [key, setKey] = useState('');
  const [events, setEvents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [message, setMessage] = useState('Enter your admin key.');

  async function api(path, body, method = body ? 'POST' : 'GET') {
    const res = await fetch(`/api${path}`, { method, headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }
  useEffect(() => {
    if (!key) return;
    let live = true;
    const load = async () => {
      try {
        const list = await api('/events');
        const one = selected && await api(`/events/${selected}`);
        if (!live) return;
        setEvents(list); setDetail(one); setMessage(list.length ? '' : 'No events yet. Send one with src/send.js.');
      } catch (e) { if (live) setMessage(e.message); }
    };
    load();
    const timer = setInterval(load, 2000);
    return () => { live = false; clearInterval(timer); };
  }, [key, selected]);

  async function replay(target) {
    const confirm = target === 'production' ? window.prompt('Type REPLAY to send to production') : undefined;
    if (target === 'production' && !confirm) return;
    try { const r = await api(`/events/${selected}/replay`, { target, confirm }); setMessage(`Replay queued for ${r.queued} destination(s).`); }
    catch (e) { setMessage(e.message); }
  }

  return (
    <main>
      <h1>Webhook deliveries</h1>
      <input type="password" placeholder="Admin key" value={key} onChange={(e) => setKey(e.target.value)} />
      <p role="status">{message}</p>
      {events.length > 0 && <Destinations key={key} api={api} />}
      <div className="cols">
        <ul>{events.map((e) => <li key={e._id}><button aria-pressed={e._id === selected} onClick={() => setSelected(e._id)}>{new Date(e.createdAt).toLocaleString()}<br /><small>{e._id}</small></button></li>)}</ul>
        {detail && <section>
          <button onClick={() => replay('sandbox')}>Replay to sandbox</button> <button onClick={() => replay('production')}>Replay to production</button>
          <p>Ingested {new Date(detail.event.createdAt).toLocaleString()}</p>
          <pre>{detail.event.payload}</pre>
          <Stats deliveries={detail.deliveries} />
          {detail.deliveries.map((d) => <article key={d._id} className={d.status}>
            <h2>{d.destination?.name}: {d.status}{d.replay ? ` (replay by ${d.requestedBy}, ${new Date(d.createdAt).toLocaleString()})` : ''}</h2>
            <ol>{d.attempts.map((a, i) => <li key={i}>{new Date(a.at).toLocaleTimeString()}, {a.status || 'no response'}, {a.ms} ms {a.error} — receipt: {a.receiptVerified === true ? 'verified' : a.receiptVerified === false ? 'invalid' : 'not checked'}</li>)}</ol>
          </article>)}
        </section>}
      </div>
    </main>
  );
}
