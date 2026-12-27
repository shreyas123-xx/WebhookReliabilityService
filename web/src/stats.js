export function summarizeDeliveries(deliveries = []) {
  const byDestination = new Map();
  for (const delivery of deliveries) {
    const destination = delivery.destination;
    if (!destination) continue;
    const id = destination._id || destination.id || destination.name;
    if (!id) continue;
    if (!byDestination.has(id)) {
      byDestination.set(id, { id, name: destination.name || String(id), deliveryCount: 0, successfulCount: 0, attemptCount: 0, latencyTotal: 0, latencyCount: 0 });
    }
    const row = byDestination.get(id);
    row.deliveryCount += 1;
    if (delivery.status === 'succeeded' || delivery.status === 'pulled') row.successfulCount += 1;
    for (const attempt of delivery.attempts || []) {
      row.attemptCount += 1;
      if (Number.isFinite(attempt.ms) && attempt.ms >= 0) {
        row.latencyTotal += attempt.ms;
        row.latencyCount += 1;
      }
    }
  }

  return [...byDestination.values()].map((row) => ({
    id: row.id,
    name: row.name,
    successRate: row.deliveryCount ? row.successfulCount / row.deliveryCount * 100 : 0,
    attemptCount: row.attemptCount,
    averageLatencyMs: row.latencyCount ? row.latencyTotal / row.latencyCount : null,
  }));
}
