function label(value) { return String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/"/g, '\\"'); }

export function renderJenkinsMetrics(jobs) {
  const lines = [
    '# HELP pharos_jenkins_scrape_success Whether the Jenkins API request succeeded',
    '# TYPE pharos_jenkins_scrape_success gauge',
    'pharos_jenkins_scrape_success 1',
    '# HELP pharos_jenkins_job_last_build_failed Whether a job\'s last completed build failed',
    '# TYPE pharos_jenkins_job_last_build_failed gauge'
  ];
  for (const job of jobs || []) {
    if (!job?.name || !job.lastCompletedBuild?.result) continue;
    lines.push(`pharos_jenkins_job_last_build_failed{jenkins_job="${label(job.name)}"} ${job.lastCompletedBuild.result === 'FAILURE' ? 1 : 0}`);
  }
  return lines.join('\n') + '\n';
}
