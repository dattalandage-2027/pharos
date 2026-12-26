import test from 'node:test';
import assert from 'node:assert/strict';
import { equalToken, windowOf } from './index.js';
import { summarizeTrace, requestLogsByTraceId } from './traces.js';
import { renderJenkinsMetrics } from './jenkins-metrics.js';
import { detectIncidents, detectAlertIncidents, incidentSignature } from './auto-rca.js';
import { formatIncidentSlack } from './slack.js';

test('access token requires an exact configured match', () => {
  assert.equal(equalToken('secret-value', 'secret-value'), true);
  assert.equal(equalToken('secret-value', 'secret-valuE'), false);
  assert.equal(equalToken('', 'secret-value'), false);
  assert.equal(equalToken('secret', 'secret-value'), false);
});

test('time range is restricted to known choices', () => {
  assert.equal(windowOf(new URL('https://pharos/api/overview?range=7d')), '7d');
  assert.equal(windowOf(new URL('https://pharos/api/overview?range=90d')), '1h');
});

test('Tempo detail supplies sub-millisecond duration and request log supplies client IP', () => {
  const search = { traceID: 'abc', rootTraceName: 'GET /health' };
  const detail = { batches: [{ scopeSpans: [{ spans: [{ startTimeUnixNano: '1000000000', endTimeUnixNano: '1000532631', attributes: [] }] }] }] };
  const streams = [{ values: [['1', JSON.stringify({ event: 'http_request', trace_id: 'abc', client_ip: '203.0.113.10' })]] }];
  const log = requestLogsByTraceId(streams, ['abc']).get('abc');
  assert.deepEqual(summarizeTrace(search, detail, log), { ...search, durationMs: 0.532631, clientIp: '203.0.113.10' });
});

test('Jenkins failure metric covers the last completed build', () => {
  const body = renderJenkinsMetrics([{ name: 'pharos', lastCompletedBuild: { result: 'FAILURE' } }, { name: 'food-backend', lastCompletedBuild: { result: 'SUCCESS' } }]);
  assert.match(body, /pharos_jenkins_scrape_success 1/);
  assert.match(body, /pharos_jenkins_job_last_build_failed\{jenkins_job="pharos"\} 1/);
  assert.match(body, /pharos_jenkins_job_last_build_failed\{jenkins_job="food-backend"\} 0/);
});

test('automatic RCA detects a NotReady node and CrashLoopBackOff pod', () => {
  const issues = detectIncidents(
    { items: [{ metadata: { uid: 'node-1', name: 'node-1' }, status: { conditions: [{ type: 'Ready', status: 'False', reason: 'KubeletNotReady' }] } }] },
    { items: [{ metadata: { uid: 'pod-1', namespace: 'hipal-main', name: 'api' }, spec: { nodeName: 'node-1' }, status: { phase: 'Running', containerStatuses: [{ name: 'api', ready: false, restartCount: 3, state: { waiting: { reason: 'CrashLoopBackOff' } } }] } }] }
  );
  assert.equal(issues.length, 2);
  assert.equal(issues[0].reason, 'KubeletNotReady');
  assert.equal(issues[1].reason, 'CrashLoopBackOff');
  assert.match(incidentSignature(issues), /Node\/node-1/);
});

test('automatic RCA preserves a missing Secret name without exposing values', () => {
  const issues = detectIncidents({ items: [] }, { items: [{
    metadata: { uid: 'test-pod', namespace: 'hipal-main', name: 'pharos-secret-test' },
    spec: { containers: [{ name: 'backend', image: 'backend:test', envFrom: [{ secretRef: { name: 'pharos-missing-secret-test' } }] }] },
    status: { phase: 'Pending', containerStatuses: [{ name: 'backend', ready: false, state: { waiting: { reason: 'CreateContainerConfigError', message: 'secret "pharos-missing-secret-test" not found' } } }] }
  }] });
  assert.equal(issues[0].reason, 'CreateContainerConfigError');
  assert.deepEqual(issues[0].configuration.secretNames, ['pharos-missing-secret-test']);
  assert.equal(issues[0].configuration.images[0], 'backend:test');
  assert.equal(issues[0].finding?.confidence, 'Confirmed');
  assert.match(issues[0].finding?.cause || '', /pharos-missing-secret-test/);
});

test('automatic RCA includes firing alerts and ignores synthetic heartbeat alerts', () => {
  const issues = detectAlertIncidents([
    { fingerprint: 'abc', status: { state: 'active' }, labels: { alertname: 'JenkinsJobFailed', jenkins_job: 'pharos', severity: 'warning' }, annotations: { summary: 'Build failed', description: 'The last completed build returned FAILURE.' } },
    { status: { state: 'active' }, labels: { alertname: 'Watchdog' } },
    { status: { state: 'suppressed' }, labels: { alertname: 'FoodBackendHighCPU' } }
  ]);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].key, 'Alert/abc');
  assert.equal(issues[0].resource, 'pharos');
});

test('Slack incident message states a proven missing-Secret cause and next action', () => {
  const [issue] = detectIncidents({ items: [] }, { items: [{
    metadata: { uid: 'secret-test', namespace: 'hipal-main', name: 'pharos-secret-test' },
    spec: { containers: [{ name: 'backend', envFrom: [{ secretRef: { name: 'pharos-missing-secret-test' } }] }] },
    status: { phase: 'Pending', containerStatuses: [{ name: 'backend', ready: false, state: { waiting: { reason: 'CreateContainerConfigError', message: 'secret "pharos-missing-secret-test" not found' } } }] }
  }] });
  const message = formatIncidentSlack([issue, { kind: 'Alert', name: 'WorkloadPodUnhealthy', namespace: 'hipal-main', resource: 'pharos-secret-test', reason: 'WorkloadPodUnhealthy' }], null);
  assert.match(message, /Confirmed root cause/);
  assert.match(message, /pharos-missing-secret-test/);
  assert.match(message, /Create the Secret/);
  assert.doesNotMatch(message, /Root cause:\* Not confirmed/);
});
