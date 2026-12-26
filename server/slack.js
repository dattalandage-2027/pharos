export function formatIncidentSlack(issues, analysis) {
  const podResources = new Set((issues || []).filter(issue => issue.kind === 'Pod').map(issue => `${issue.namespace}/${issue.name}`));
  const distinct = (issues || []).filter(issue => !(issue.kind === 'Alert' && issue.resource && podResources.has(`${issue.namespace}/${issue.resource}`)));
  const selected = distinct.slice(0, 5);
  const lines = ['*PHAROS incident · automatic investigation*'];
  for (const issue of selected) {
    const resource = [issue.namespace, issue.name].filter(Boolean).join('/');
    lines.push(`*${issue.kind}:* ${resource}`, `*Observed:* ${issue.reason}${issue.message ? ` · ${issue.message}` : ''}`);
    if (issue.finding?.confidence === 'Confirmed') {
      lines.push(`*Confirmed root cause:* ${issue.finding.cause}`, `*Evidence:* ${issue.finding.evidence}`, `*Next:* ${issue.finding.nextCheck}`);
    } else {
      lines.push('*Root cause:* Not confirmed from the available evidence.');
    }
  }
  if (distinct.length > selected.length) lines.push(`And ${distinct.length - selected.length} more active signals in PHAROS.`);
  if (analysis && !selected.every(issue => issue.finding?.confidence === 'Confirmed')) lines.push(`*Argus assessment:* ${String(analysis).slice(0, 1200)}`);
  return lines.join('\n');
}

export async function postSlack(webhook, message) {
  const url = new URL(webhook);
  if (url.protocol !== 'https:') throw new Error('Slack webhook URL must use HTTPS');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: message }),
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok || (await response.text()).trim() !== 'ok') throw new Error(`Slack webhook returned HTTP ${response.status}`);
}
