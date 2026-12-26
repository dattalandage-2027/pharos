const waitingFailures = new Set(['CrashLoopBackOff', 'ImagePullBackOff', 'ErrImagePull', 'CreateContainerConfigError', 'CreateContainerError', 'RunContainerError']);

function podSecretNames(pod) {
  const names = [
    ...(pod.spec?.imagePullSecrets || []).map(item => item.name),
    ...(pod.spec?.volumes || []).map(item => item.secret?.secretName),
    ...(pod.spec?.containers || []).flatMap(item => [
      ...(item.envFrom || []).map(source => source.secretRef?.name),
      ...(item.env || []).map(env => env.valueFrom?.secretKeyRef?.name)
    ])
  ];
  return [...new Set(names.filter(Boolean))];
}

export function detectIncidents(nodes, pods) {
  const issues = [];
  for (const node of nodes?.items || []) {
    const ready = node.status?.conditions?.find(condition => condition.type === 'Ready');
    if (ready?.status === 'True') continue;
    issues.push({
      key: `Node/${node.metadata?.uid || node.metadata?.name}`,
      kind: 'Node', name: node.metadata?.name,
      reason: ready?.reason || 'ReadyUnknown',
      message: ready?.message || `Ready condition is ${ready?.status || 'missing'}`,
      observedStatus: ready?.status || 'Unknown',
      conditions: (node.status?.conditions || []).filter(condition => ['Ready', 'MemoryPressure', 'DiskPressure', 'PIDPressure', 'NetworkUnavailable'].includes(condition.type)).map(condition => ({ type: condition.type, status: condition.status, reason: condition.reason, message: String(condition.message || '').slice(0, 250) })),
      taints: (node.spec?.taints || []).map(taint => ({ key: taint.key, effect: taint.effect }))
    });
  }
  for (const pod of pods?.items || []) {
    const phase = pod.status?.phase || 'Unknown';
    if (phase === 'Succeeded') continue;
    const containers = pod.status?.containerStatuses || [];
    const waiting = containers.find(container => waitingFailures.has(container.state?.waiting?.reason));
    const unready = containers.find(container => !container.ready);
    const failed = phase === 'Failed' || phase === 'Unknown' || phase === 'Pending' || waiting || (phase === 'Running' && unready);
    if (!failed) continue;
    const container = waiting || unready;
    const reason = waiting?.state?.waiting?.reason || container?.lastState?.terminated?.reason || phase;
    const message = waiting?.state?.waiting?.message || container?.lastState?.terminated?.message || pod.status?.message || '';
    const missingSecret = /secret ["']([^"']+)["'] not found/i.exec(message);
    const finding = missingSecret ? {
      confidence: 'Confirmed',
      cause: `Kubernetes Secret ${missingSecret[1]} is missing from namespace ${pod.metadata?.namespace}. The container cannot start because its configuration refers to that Secret.`,
      nextCheck: `Create the Secret in ${pod.metadata?.namespace} or correct the Secret name in the pod configuration.`,
      evidence: message
    } : null;
    issues.push({
      key: `Pod/${pod.metadata?.uid || `${pod.metadata?.namespace}/${pod.metadata?.name}`}`,
      kind: 'Pod', namespace: pod.metadata?.namespace, name: pod.metadata?.name,
      node: pod.spec?.nodeName || null, reason,
      message, finding,
      phase, container: container?.name || null,
      restartCount: containers.reduce((total, item) => total + (item.restartCount || 0), 0),
      conditions: (pod.status?.conditions || []).map(condition => ({ type: condition.type, status: condition.status, reason: condition.reason, message: String(condition.message || '').slice(0, 250) })),
      containers: containers.map(item => ({ name: item.name, ready: item.ready, waiting: item.state?.waiting?.reason || null, lastTermination: item.lastState?.terminated ? { reason: item.lastState.terminated.reason, exitCode: item.lastState.terminated.exitCode } : null, restartCount: item.restartCount || 0 })),
      configuration: { images: (pod.spec?.containers || []).map(item => item.image), secretNames: podSecretNames(pod), nodeSelector: pod.spec?.nodeSelector || {} }
    });
  }
  return issues;
}

export function detectAlertIncidents(alerts) {
  return (alerts || []).filter(alert => alert.status?.state === 'active' && !['Watchdog', 'InfoInhibitor'].includes(alert.labels?.alertname)).map(alert => {
    const labels = alert.labels || {};
    const identity = alert.fingerprint || JSON.stringify(Object.entries(labels).sort(([a], [b]) => a.localeCompare(b)));
    return {
      key: `Alert/${identity}`, kind: 'Alert', name: labels.alertname || 'Unnamed alert',
      namespace: labels.namespace || null, reason: labels.alertname || 'Firing',
      message: alert.annotations?.summary || 'Alertmanager reports a firing alert.',
      description: alert.annotations?.description || null,
      investigation: alert.annotations?.investigation || null,
      resource: labels.pod || labels.node || labels.jenkins_job || labels.instance || null,
      severity: labels.severity || null, startsAt: alert.startsAt || null
    };
  });
}

export function incidentSignature(issues) {
  return issues.map(issue => `${issue.key}:${issue.reason}`).sort().join('|');
}
