import { useEffect, useState } from 'react';

export default function Destinations({ api }) {
  const [list, setList] = useState([]);
  const [note, setNote] = useState('');
  const load = () => api('/destinations').then(setList).catch((e) => setNote(e.message));
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  const patch = (id, body) => api(`/destinations/${id}`, body, 'PATCH').then(() => { setNote('Saved.'); load(); }).catch((e) => setNote(e.message));

  function save(e, id) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    patch(id, { url: f.url, maxAttempts: +f.maxAttempts, concurrency: +f.concurrency, backoff: { type: f.type, delayMs: +f.delayMs } });
  }
  return (
    <details>
      <summary>Destinations</summary>
      <p role="status">{note || 'Retry changes apply to new deliveries.'}</p>
      {list.map((d) => <form key={d._id} onSubmit={(e) => save(e, d._id)}>
        <strong>{d.name}{d.paused ? ' (paused)' : ''}</strong>
        <label>URL <input name="url" defaultValue={d.url} /></label>
        <label>Max attempts <input name="maxAttempts" type="number" min="1" max="20" defaultValue={d.maxAttempts} /></label>
        <label>Backoff <select name="type" defaultValue={d.backoff.type}><option>fixed</option><option>exponential</option></select></label>
        <label>Delay (ms) <input name="delayMs" type="number" min="100" defaultValue={d.backoff.delayMs} /></label>
        <label>Concurrency <input name="concurrency" type="number" min="1" defaultValue={d.concurrency} /></label>
        <button>Save</button>
        <button type="button" onClick={() => patch(d._id, { paused: !d.paused })}>{d.paused ? 'Resume' : 'Pause'}</button>
      </form>)}
    </details>
  );
}
