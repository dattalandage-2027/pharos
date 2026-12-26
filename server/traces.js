export function summarizeTrace(search, detail, log) {
  const batches = detail?.batches || detail?.resourceSpans || [];
  const spans = batches.flatMap(batch => (batch.scopeSpans || batch.instrumentationLibrarySpans || []).flatMap(scope => scope.spans || []));
  const times = spans.flatMap(span => {
    const start = span.startTimeUnixNano, end = span.endTimeUnixNano;
    return /^\d+$/.test(String(start)) && /^\d+$/.test(String(end)) ? [[BigInt(start), BigInt(end)]] : [];
  });
  const durationNs = times.length ? times.reduce((latest, [, end]) => end > latest ? end : latest, 0n) - times.reduce((earliest, [start]) => start < earliest ? start : earliest, times[0][0]) : null;
  const address = spans.flatMap(span => span.attributes || []).find(attribute => ['app.observed_ip', 'client.address', 'net.peer.ip'].includes(attribute.key))?.value?.stringValue;
  return {
    ...search,
    durationMs: durationNs !== null && durationNs >= 0n ? Number(durationNs) / 1e6 : search.durationMs ?? log?.duration_ms ?? null,
    clientIp: address || log?.client_ip || null
  };
}

export function requestLogsByTraceId(streams, traceIds) {
  const wanted = new Set(traceIds);
  const found = new Map();
  for (const stream of streams || []) {
    for (const [, line] of stream.values || []) {
      try {
        const log = JSON.parse(line);
        if (log.event === 'http_request' && wanted.has(log.trace_id) && !found.has(log.trace_id)) found.set(log.trace_id, log);
      } catch { /* Other pod output is not JSON. */ }
    }
  }
  return found;
}
