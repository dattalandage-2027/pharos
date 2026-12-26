const waitingFailures = new Set(['CrashLoopBackOff', 'ImagePullBackOff', 'ErrImagePull', 'CreateContainerConfigError', 'CreateContainerError', 'RunContainerError']);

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
      observedStatus: ready?.status || 'Unknown'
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
    issues.push({
      key: `Pod/${pod.metadata?.uid || `${pod.metadata?.namespace}/${pod.metadata?.name}`}`,
      kind: 'Pod', namespace: pod.metadata?.namespace, name: pod.metadata?.name,
      node: pod.spec?.nodeName || null, reason,
      message: waiting?.state?.waiting?.message || container?.lastState?.terminated?.message || pod.status?.message || '',
      phase, container: container?.name || null,
      restartCount: containers.reduce((total, item) => total + (item.restartCount || 0), 0)
    });
  }
  return issues;
}

export function incidentSignature(issues) {
  return issues.map(issue => `${issue.key}:${issue.reason}`).sort().join('|');
}
