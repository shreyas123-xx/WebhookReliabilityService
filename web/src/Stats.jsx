import { summarizeDeliveries } from './stats.js';

export default function Stats({ deliveries = [] }) {
  const rows = summarizeDeliveries(deliveries);
  if (!rows.length) return <section className="stats"><h2>Destination stats</h2><p>No destination stats yet.</p></section>;

  return (
    <section className="stats" aria-label="Destination stats">
      <h2>Destination stats</h2>
      <div className="stats-grid">
        {rows.map((row) => (
          <article className="stats-card" key={row.id}>
            <h3>{row.name}</h3>
            <dl>
              <div><dt>Success rate</dt><dd>{row.successRate.toFixed(1)}%</dd></div>
              <div><dt>Attempts</dt><dd>{row.attemptCount}</dd></div>
              <div><dt>Average latency</dt><dd>{row.averageLatencyMs === null ? '—' : `${row.averageLatencyMs.toFixed(1)} ms`}</dd></div>
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}
