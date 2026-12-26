import React from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, AlertCircle, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Boxes, BrainCircuit, Check, ChevronDown, CircleHelp, Clock3, Cloud, Command, Cpu, Database, ExternalLink, GitBranch, HardDrive, Layers3, LayoutDashboard, ListFilter, LoaderCircle, LockKeyhole, Menu, MessageSquareText, Radio, RefreshCw, Search, Server, ShieldCheck, Terminal, Trash2, TrendingUp, X, Zap } from 'lucide-react';
import './styles.css';

type Source<T = any> = { ok: true; data: T } | { ok: false; error: string };
type Overview = { at: string; range: string; sources: Record<string, Source> };
type Page = 'Overview' | 'Infrastructure' | 'Logs' | 'Traces' | 'API traffic' | 'CI / CD' | 'Cost' | 'Alerts' | 'Argus AI';
const nav: { label: Page; icon: React.ElementType; group: string }[] = [
  { label: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' }, { label: 'Infrastructure', icon: Boxes, group: 'WORKSPACE' },
  { label: 'Logs', icon: Terminal, group: 'OBSERVE' }, { label: 'Traces', icon: GitBranch, group: 'OBSERVE' }, { label: 'API traffic', icon: Activity, group: 'OBSERVE' }, { label: 'Alerts', icon: Bell, group: 'OBSERVE' },
  { label: 'CI / CD', icon: GitBranch, group: 'DELIVERY' }, { label: 'Cost', icon: Cloud, group: 'DELIVERY' }, { label: 'Argus AI', icon: BrainCircuit, group: 'INTELLIGENCE' }
];
const rangeOptions = ['1h', '6h', '24h', '7d'];
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const plain = (v: any) => Number.isFinite(Number(v)) ? Number(v) : 0;
const latest = (source?: Source) => {
  const value = source?.ok && Array.isArray(source.data) ? source.data[0]?.values?.at(-1)?.[1] : undefined;
  return value === undefined ? null : plain(value);
};
const normalize = (value: number | null, unit: string, digits = 1) => value === null ? '—' : `${value.toFixed(digits)}${unit}`;
const traceDuration = (value: unknown) => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const milliseconds = Number(value);
  if (milliseconds > 0 && milliseconds < 0.01) return '<0.01 ms';
  return `${milliseconds.toFixed(milliseconds < 10 ? 2 : milliseconds < 100 ? 1 : 0)} ms`;
};
const buildProgress = (build: any) => build?.building && build.estimatedDuration > 0 ? ` · ~${Math.min(99, Math.round((Date.now() - build.timestamp) / build.estimatedDuration * 100))}% estimated` : '';

async function get<T>(endpoint: string, token: string): Promise<T> {
  const response = await fetch(endpoint, { headers: { authorization: `Bearer ${token}` } });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || `HTTP ${response.status}`);
  return value;
}

function Spark({ source, color = '#b6f575', height = 62 }: { source?: Source; color?: string; height?: number }) {
  const samples: number[] = source?.ok && Array.isArray(source.data) ? (source.data[0]?.values || []).map((item: any) => plain(item[1])) : [];
  if (!samples.length) return <div className="spark empty">No series yet</div>;
  const max = Math.max(...samples), min = Math.min(...samples), span = max - min || 1;
  const points = samples.map((sample, i) => `${(i / Math.max(1, samples.length - 1)) * 100},${height - 7 - ((sample - min) / span) * (height - 18)}`).join(' ');
  return <svg className="spark" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" role="img" aria-label="Metric trend"><defs><linearGradient id={'fill' + color.replace('#', '')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".2"/><stop offset="1" stopColor={color} stopOpacity="0"/></linearGradient></defs><polygon points={`0,${height} ${points} 100,${height}`} fill={`url(#fill${color.replace('#', '')})`}/><polyline points={points} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/></svg>;
}
function Status({ ok, text }: { ok: boolean; text?: string }) { return <span className={`status ${ok ? 'good' : 'bad'}`}><span className="status-dot"/>{text || (ok ? 'Healthy' : 'Needs attention')}</span>; }
function SectionTitle({ eyebrow, title, aside }: { eyebrow: string; title: string; aside?: React.ReactNode }) { return <div className="section-title"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>{aside}</div>; }
function Empty({ title, detail }: { title: string; detail?: string }) { return <div className="empty-state"><CircleHelp size={25}/><strong>{title}</strong>{detail && <span>{detail}</span>}</div>; }
function ErrorBox({ source }: { source?: Source }) { return source && !source.ok ? <div className="source-error"><AlertCircle size={16}/>{source.error}</div> : null; }
function incidentMeaning(reason: string) {
  const meanings: Record<string, string> = {
    CreateContainerConfigError: 'Kubernetes could not prepare this container. Its events may name a missing Secret or ConfigMap.',
    ImagePullBackOff: 'Kubernetes could not download the image. Check the image tag and registry access.',
    ErrImagePull: 'The first image download attempt failed. Check the image tag and registry access.',
    CrashLoopBackOff: 'The container repeatedly starts and exits. Check its last exit reason and previous logs.',
    OOMKilled: 'The container exceeded its memory limit and was terminated.',
    FailedScheduling: 'The scheduler could not place the pod on a node. Check resource requests, selectors, and taints.'
  };
  return meanings[reason] || null;
}
function AutoRcaPanel({ incidents }: { incidents: any }) {
  const issues: any[] = incidents?.issues || [];
  return <section className="panel wide">
    <SectionTitle eyebrow="ARGUS AUTO RCA" title="Alert, pod, and node investigations"/>
    <div className="info-note"><BrainCircuit size={17}/>{incidents?.status === 'analyzing' ? 'Investigating current failures with HolmesGPT…' : incidents?.status === 'watching' ? 'Collecting evidence for the current failure. Automatic analysis will follow.' : incidents?.status === 'error' ? 'Automatic analysis needs attention.' : issues.length ? `${issues.length} active signal${issues.length === 1 ? '' : 's'} detected.` : 'No active alerts or unhealthy pods or nodes detected.'}</div>
    {incidents?.notification?.status === 'sent' && <div className="slack-delivery"><Check size={14}/> Root-cause notice sent to Slack {incidents.notification.sentAt ? new Date(incidents.notification.sentAt).toLocaleString() : ''}</div>}
    {incidents?.notification?.status === 'error' && <div className="source-error"><AlertCircle size={14}/> Slack delivery failed: {incidents.notification.error}</div>}
    {incidents?.notification?.status === 'not_configured' && <div className="source-error"><AlertCircle size={14}/> Slack webhook is not configured in the PHAROS pod.</div>}
    {incidents?.error && <div className="source-error">{incidents.error}</div>}
    {issues.map(issue => <div className="alert-item" key={issue.key}><div className="alert-mark"><AlertCircle size={19}/></div><div><strong>{issue.kind}: {issue.namespace ? `${issue.namespace}/` : ''}{issue.name}{issue.resource ? ` · ${issue.resource}` : ''}</strong><p><b>Observed:</b> {issue.reason}{issue.message && issue.message !== issue.reason ? ` · ${issue.message}` : ''}</p>{issue.finding && <div className="confirmed-finding"><strong>{issue.finding.confidence} root cause</strong><span>{issue.finding.cause}</span><small>Next: {issue.finding.nextCheck}</small></div>}{issue.description && <p><b>Meaning:</b> {issue.description}</p>}{!issue.finding && incidentMeaning(issue.reason) && <p><b>Meaning:</b> {incidentMeaning(issue.reason)}</p>}{issue.investigation && <p><b>Check next:</b> {issue.investigation}</p>}{(issue.events || []).slice(-2).map((event:any,i:number) => <p key={i}><b>Event evidence:</b> {event.reason || 'Event'} · {event.message || event.error}{event.lastSeen ? ` · ${new Date(event.lastSeen).toLocaleString()}` : ''}</p>)}</div><span className="small-tag">{issue.kind}</span></div>)}
    {incidents?.analysis && <div className="ai-answer"><span className="eyebrow">{issues.length ? 'EVIDENCE-BASED ANALYSIS' : 'MOST RECENT ANALYSIS'}</span><pre>{incidents.analysis}</pre>{incidents.analyzedAt && <small>Analyzed {new Date(incidents.analyzedAt).toLocaleString()}</small>}</div>}
  </section>;
}

function App() {
  const [token, setToken] = React.useState(sessionStorage.getItem('pharos-token') || '');
  const [draft, setDraft] = React.useState('');
  const [page, setPage] = React.useState<Page>('Overview');
  const [range, setRange] = React.useState('1h');
  const [overview, setOverview] = React.useState<Overview | null>(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [mobileNav, setMobileNav] = React.useState(false);
  const [logs, setLogs] = React.useState<any[]>([]);
  const [traces, setTraces] = React.useState<any>(null);
  const [resources, setResources] = React.useState<any>(null);
  const [logNamespace, setLogNamespace] = React.useState('hipal-main');
  const [logSearch, setLogSearch] = React.useState('');
  const [routes, setRoutes] = React.useState<any>(null);
  const [costs, setCosts] = React.useState<any>(null);
  const [aws, setAws] = React.useState<any>(null);
  const [sonar, setSonar] = React.useState<any>(null);
  const [incidents, setIncidents] = React.useState<any>(null);
  const [question, setQuestion] = React.useState('');
  const [answer, setAnswer] = React.useState<any>(null);
  const [asking, setAsking] = React.useState(false);
  const [chatError, setChatError] = React.useState('');
  const chatRequest = React.useRef<AbortController | null>(null);

  const refresh = React.useCallback(async () => {
    if (!token) return;
    setLoading(true); setError('');
    try { setOverview(await get<Overview>(`/api/overview?range=${range}`, token)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load data'); if ((e as Error).message === 'Access token required') { sessionStorage.removeItem('pharos-token'); setToken(''); } }
    finally { setLoading(false); }
  }, [token, range]);
  React.useEffect(() => { refresh(); const timer = setInterval(refresh, 30000); return () => clearInterval(timer); }, [refresh]);
  React.useEffect(() => { if (!token) return; if (page === 'Infrastructure') get<any>('/api/resources', token).then(setResources).catch(e => setError(e.message)); if (page === 'Traces') get<any>(`/api/traces?range=${range}`, token).then(v => setTraces(v.data)).catch(e => setError(e.message)); if (page === 'API traffic') get<any>(`/api/routes?range=${range}`, token).then(setRoutes).catch(e => setError(e.message)); if (page === 'Cost') { get<any>(`/api/costs?range=${range}`, token).then(setCosts).catch(e => setError(e.message)); get<any>('/api/aws',token).then(setAws).catch(e => setAws({error:e.message})); } if (page === 'CI / CD') get<any>('/api/sonar', token).then(setSonar).catch(() => {}); }, [page, range, token, overview?.at]);
  React.useEffect(() => { if (!token || page !== 'Logs') return; let active = true; const load = () => get<any>(`/api/logs?range=${range}&namespace=${logNamespace}`, token).then(v => { if(active) setLogs(v.data); }).catch(e => { if(active) setError(e.message); }); load(); const timer = setInterval(load, range === '1h' ? 5000 : 30000); return () => { active = false; clearInterval(timer); }; }, [page, range, token, logNamespace]);
  React.useEffect(() => { if (!token) return; let active = true; const load = () => get<any>('/api/incidents', token).then(value => { if (active) setIncidents(value); }).catch(e => { if (active) setIncidents({ status: 'error', error: e.message }); }); load(); const timer = setInterval(load, 30000); return () => { active = false; clearInterval(timer); }; }, [token]);

  const src = overview?.sources || {};
  const nodes: any[] = src.nodes?.ok ? src.nodes.data.items || [] : [];
  const pods: any[] = src.pods?.ok ? src.pods.data.items || [] : [];
  const claims: any[] = src.volumes?.ok ? src.volumes.data.items || [] : [];
  const activeAlerts: any[] = src.alerts?.ok ? (src.alerts.data || []).filter((a: any) => a.status?.state === 'active') : [];
  const probes: any[] = src.probes?.ok ? src.probes.data || [] : [];
  const problems = pods.filter(p => !['Running', 'Succeeded'].includes(p.status?.phase) || p.status?.containerStatuses?.some((c: any) => !c.ready && p.status?.phase === 'Running'));
  const readyNodes = nodes.filter(n => n.status?.conditions?.some((c: any) => c.type === 'Ready' && c.status === 'True')).length;
  const readyPods = pods.filter(p => p.status?.phase === 'Running' && p.status?.containerStatuses?.every((c: any) => c.ready)).length;
  const allocations = src.costs?.ok ? src.costs.data.data?.[0] || {} : {};
  const costTotal = Object.values(allocations).reduce((sum: number, item: any) => sum + plain(item.totalCost), 0);
  const awsSpend = aws?.sources?.spend?.ok ? (aws.sources.spend.data.ResultsByTime || []).reduce((sum:number,row:any) => sum + plain(row.Total?.UnblendedCost?.Amount), 0) : null;
  const volumes: any[] = aws?.sources?.volumes?.ok ? aws.sources.volumes.data.Volumes || [] : [];
  const buckets: any[] = aws?.sources?.buckets?.ok ? aws.sources.buckets.data.Buckets || [] : [];
  const idleVolumes = volumes.filter(v => !v.Attachments?.length);
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth()+1, 0).getDate();
  const projectedSpend = awsSpend === null ? null : awsSpend / Math.max(1,new Date().getDate()) * daysInMonth;
  const jobs: any[] = src.jobs?.ok ? src.jobs.data.jobs || [] : [];
  const apps: any[] = src.applications?.ok ? src.applications.data.items || [] : [];
  const health = activeAlerts.length + problems.length;
  const resourceValue = (key: string, labels: Record<string,string>) => {
    const source = resources?.sources?.[key];
    if (!source?.ok) return null;
    const series = source.data.find((r:any) => Object.entries(labels).every(([label,value]) => r.metric?.[label] === value));
    return series ? plain(series.value?.[1]) : null;
  };
  const hasClusterData = !!src.nodes?.ok && !!src.pods?.ok;
  const hasAlertData = !!src.alerts?.ok;
  const logRows = logs.flatMap(stream => (stream.values || []).map(([ts, line]: [string, string]) => ({ timestamp: Number(ts), ts: new Date(Number(ts)/1e6).toLocaleTimeString(), pod: stream.stream?.pod || 'unknown', namespace: stream.stream?.namespace || '', line }))).sort((a,b) => b.timestamp - a.timestamp).filter(r => `${r.pod} ${r.line}`.toLowerCase().includes(logSearch.toLowerCase())).slice(0, 150);

  function signIn(e: React.FormEvent) { e.preventDefault(); sessionStorage.setItem('pharos-token', draft); setToken(draft); setDraft(''); }
  function clearChat() {
    chatRequest.current?.abort(); chatRequest.current = null;
    setQuestion(''); setAnswer(null); setChatError(''); setAsking(false);
  }
  async function ask(e: React.FormEvent) {
    e.preventDefault(); if (!question.trim()) return;
    chatRequest.current?.abort();
    const controller = new AbortController(); chatRequest.current = controller;
    setAsking(true); setChatError(''); setAnswer(null);
    try {
      const response = await fetch('/api/ask', { method: 'POST', signal: controller.signal, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ask: question }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (chatRequest.current === controller) setAnswer(data.data);
    } catch (e) {
      if (chatRequest.current === controller && !(e instanceof DOMException && e.name === 'AbortError')) setChatError(e instanceof Error ? e.message : 'Investigation failed');
    } finally {
      if (chatRequest.current === controller) { chatRequest.current = null; setAsking(false); }
    }
  }

  if (!token) return <div className="login"><div className="login-glow"/><div className="login-card"><div className="brand login-brand"><span className="brand-glyph"><Activity size={24}/></span><span>PHAROS<span className="brand-period">.</span></span></div><span className="eyebrow">OPERATIONS INTELLIGENCE</span><h1>See what matters.<br/><em>Know what to do.</em></h1><p>One secure view for your EKS cluster, workloads, delivery pipeline, and AI investigations.</p><form onSubmit={signIn}><label htmlFor="token">Access token</label><div className="token-input"><LockKeyhole size={18}/><input id="token" type="password" required autoFocus value={draft} onChange={e => setDraft(e.target.value)} placeholder="Enter PHAROS token"/></div><button type="submit" className="primary">Open dashboard <ArrowRight size={18}/></button></form><small>hipal-main · ap-south-1 · private observability</small></div></div>;

  return <div className="shell">
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <div className="sidebar-top"><div className="brand"><span className="brand-glyph"><Activity size={22}/></span><span>PHAROS<span className="brand-period">.</span></span></div><button className="mobile-close" onClick={() => setMobileNav(false)}><X size={20}/></button></div>
      <div className="workspace"><span className="cluster-icon"><Layers3 size={17}/></span><div><strong>hipal-main</strong><span>Production · Mumbai</span></div><ChevronDown size={14}/></div>
      <nav>{nav.map((item, i) => <React.Fragment key={item.label}>{(i === 0 || item.group !== nav[i-1].group) && <p className="nav-group">{item.group}</p>}<button className={`nav-item ${page === item.label ? 'selected' : ''}`} onClick={() => { setPage(item.label); setMobileNav(false); setError(''); }}><item.icon size={18}/><span>{item.label}</span>{item.label === 'Alerts' && activeAlerts.length > 0 && <b>{activeAlerts.length}</b>}</button></React.Fragment>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-health"><span className="pulse-dot"/><div><strong>{!hasClusterData ? 'Cluster data unavailable' : health ? `${health} items need attention` : 'Systems operational'}</strong><small>{hasClusterData ? `${readyNodes}/${nodes.length} nodes · ${readyPods}/${pods.length} pods ready` : 'Check Kubernetes API access'}</small></div></div><button className="signout" onClick={() => { sessionStorage.removeItem('pharos-token'); setToken(''); }}><LockKeyhole size={15}/> Lock workspace</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="menu-button" onClick={() => setMobileNav(true)}><Menu size={21}/></button><div className="breadcrumbs"><span>Workspace</span><span className="slash">/</span><strong>{page}</strong></div><div className="top-actions"><span className="live"><span className="pulse-dot"/> LIVE DATA</span><button className="icon-button" title="Refresh" onClick={refresh}><RefreshCw size={17} className={loading ? 'spin' : ''}/></button><span className="avatar">H</span></div></header>
      <div className="content"><div className="page-head"><div><span className="eyebrow">{page === 'Overview' ? 'YOUR COMMAND CENTER' : 'PHAROS / ' + page.toUpperCase()}</span><h1>{page === 'Overview' ? 'Good overview, clear decisions.' : page}</h1><p>{page === 'Overview' ? 'Real-time visibility into what keeps your systems running.' : subtitles[page]}</p></div><div className="page-controls"><div className="range-picker"><Clock3 size={15}/>{rangeOptions.map(r => <button className={range === r ? 'active' : ''} key={r} onClick={() => setRange(r)}>{r}</button>)}</div><button className="refresh-button" onClick={refresh}><RefreshCw size={16} className={loading ? 'spin' : ''}/> Refresh</button></div></div>
      {error && <div className="global-error"><AlertCircle size={18}/>{error}<button onClick={() => setError('')}><X size={16}/></button></div>}
      {page === 'Overview' && <>
        <div className="overview-hero"><div><span className="eyebrow"><span className="pulse-dot"/> CLUSTER STATUS</span><h2>{loading && !overview ? 'Connecting to your cluster…' : !hasClusterData ? 'Cluster data is unavailable.' : health ? 'A few things need your attention.' : 'Your systems are looking good.'}</h2><p>{!hasClusterData ? 'Check the Kubernetes service account and cluster API.' : health ? `${problems.length} workload issues and ${activeAlerts.length} active alerts. Start with the items below.` : 'Your infrastructure and delivery signals are gathered in one place.'}</p></div><div className="hero-ring"><div><strong>{nodes.length ? Math.round(readyNodes/nodes.length*100) : '—'}{nodes.length ? '%' : ''}</strong><span>NODE HEALTH</span></div></div></div>
        <div className="stat-grid">
          <Metric icon={Server} title="Node health" value={hasClusterData ? `${readyNodes}/${nodes.length}` : '—'} detail="Ready nodes" color="lime" source={src.cpu} suffix=""/>
          <Metric icon={Boxes} title="Workloads" value={hasClusterData ? `${readyPods}/${pods.length}` : '—'} detail="Ready pods" color="cyan" source={src.memory}/>
          <Metric icon={Activity} title="API traffic" value={normalize(latest(src.requests), '/s', 2)} detail="Requests per second" color="purple" source={src.requests}/>
          <Metric icon={AlertCircle} title="Active alerts" value={hasAlertData ? String(activeAlerts.length) : '—'} detail={!hasAlertData ? 'Alertmanager unavailable' : activeAlerts.length ? 'Requires a look' : 'No active alerts'} color="orange" source={src.errors}/>
        </div>
        <div className="two-col"><section className="panel"><SectionTitle eyebrow="LIVE INFRASTRUCTURE" title="Node fleet" aside={<button className="text-link" onClick={() => setPage('Infrastructure')}>View all <ArrowRight size={15}/></button>}/><ErrorBox source={src.nodes}/>{nodes.length ? <div className="node-list">{nodes.slice(0,6).map(node => <div className="node-row" key={node.metadata.name}><span className="node-icon"><Server size={17}/></span><div><strong>{node.metadata.name.split('.')[0]}</strong><small>{node.metadata.labels?.['node.kubernetes.io/instance-type'] || 'EC2'} · {node.metadata.labels?.['eks.amazonaws.com/capacityType'] || 'EKS'}</small></div><Status ok={node.status?.conditions?.some((c:any) => c.type === 'Ready' && c.status === 'True')}/></div>)}</div> : <Empty title="Node data unavailable"/>}</section>
          <section className="panel"><SectionTitle eyebrow="PRIORITY SIGNALS" title="Needs attention" aside={<button className="text-link" onClick={() => setPage('Alerts')}>All alerts <ArrowRight size={15}/></button>}/>{!health && (!hasClusterData || !hasAlertData) ? <Empty title="Incident data unavailable" detail="Check Kubernetes and Alertmanager sources."/> : !health ? <div className="all-clear"><div className="all-clear-icon"><Check size={26}/></div><strong>No active incidents</strong><span>Alerts and unhealthy pods will appear here automatically.</span></div> : <div className="issue-list">{activeAlerts.slice(0,3).map((alert,i) => <div className="issue" key={i}><AlertCircle size={18}/><div><strong>{alert.labels?.alertname || 'Alert'}</strong><span>{alert.annotations?.summary || alert.annotations?.description || 'Active alert'}</span></div></div>)}{problems.slice(0,3).map(p => <div className="issue" key={p.metadata.uid}><AlertCircle size={18}/><div><strong>{p.metadata.name}</strong><span>{p.metadata.namespace} · {p.status.phase}</span></div></div>)}</div>}</section></div>
        <div className="two-col"><section className="panel"><SectionTitle eyebrow="PERFORMANCE" title="CPU & memory"/><div className="chart-block"><div><span className="chart-label"><span className="legend lime"/> CPU cores</span><strong>{normalize(latest(src.cpu), '', 2)}</strong></div><Spark source={src.cpu}/></div><div className="chart-block"><div><span className="chart-label"><span className="legend cyan"/> Memory</span><strong>{normalize(latest(src.memory) === null ? null : latest(src.memory)!/1024/1024/1024, ' GiB', 2)}</strong></div><Spark source={src.memory} color="#62dbe3"/></div></section><section className="panel"><SectionTitle eyebrow="DELIVERY PULSE" title="Latest builds" aside={<button className="text-link" onClick={() => setPage('CI / CD')}>Pipeline <ArrowRight size={15}/></button>}/><ErrorBox source={src.jobs}/>{jobs.length ? jobs.slice(0,5).map(j => <div className="build-row" key={j.name}><div className={`build-icon ${j.lastBuild?.result === 'SUCCESS' ? 'success' : 'failed'}`}><GitBranch size={16}/></div><div><strong>{j.name}</strong><small>Build #{j.lastBuild?.number ?? '—'}</small></div><Status ok={j.lastBuild?.result === 'SUCCESS'} text={j.lastBuild?.building ? 'Running' : j.lastBuild?.result || 'No build'}/></div>) : <Empty title="No Jenkins jobs available"/>}</section></div>
        <section className="panel wide"><SectionTitle eyebrow="ENDPOINT CHECKS" title="Public availability"/><ErrorBox source={src.probes}/>{probes.length ? probes.map((probe:any,i:number)=><div className="build-row" key={i}><div className={`build-icon ${plain(probe.value?.[1])===1?'success':'failed'}`}><Radio size={16}/></div><div><strong>{probe.metric?.instance || probe.metric?.target || 'Endpoint'}</strong><small>{probe.metric?.job || 'Blackbox probe'}</small></div><Status ok={plain(probe.value?.[1])===1} text={plain(probe.value?.[1])===1?'Reachable':'Unreachable'}/></div>) : <Empty title="No endpoint probe data" detail="Check the Blackbox Exporter ServiceMonitor and Prometheus target status."/>}</section>
      </>}
      {page === 'Infrastructure' && <><div className="stat-grid"><MiniStat label="NODES READY" value={`${readyNodes}/${nodes.length}`} icon={Server}/><MiniStat label="PODS READY" value={`${readyPods}/${pods.length}`} icon={Boxes}/><MiniStat label="PENDING / FAILED" value={String(problems.length)} icon={AlertCircle}/><MiniStat label="PVC BOUND" value={src.volumes?.ok ? `${claims.filter(c=>c.status.phase==='Bound').length}/${claims.length}` : '—'} icon={HardDrive}/></div><section className="panel wide"><SectionTitle eyebrow="COMPUTE" title="Nodes"/><ErrorBox source={src.nodes}/><div className="table-wrap"><table><thead><tr><th>NODE</th><th>INSTANCE</th><th>CAPACITY</th><th>PODS</th><th>CPU</th><th>MEMORY</th><th>STATUS</th></tr></thead><tbody>{nodes.map(n => <tr key={n.metadata.uid}><td className="mono">{n.metadata.name.split('.')[0]}</td><td>{n.metadata.labels?.['node.kubernetes.io/instance-type'] || '—'}</td><td><span className="small-tag">{n.metadata.labels?.['eks.amazonaws.com/capacityType'] || '—'}</span></td><td>{pods.filter(p => p.spec.nodeName === n.metadata.name).length}</td><td>{normalize(resourceValue('nodeCpu',{node:n.metadata.name}),'%',0)}</td><td>{normalize(resourceValue('nodeMemory',{node:n.metadata.name}),'%',0)}</td><td><Status ok={n.status.conditions?.some((c:any) => c.type === 'Ready' && c.status === 'True')}/></td></tr>)}</tbody></table></div>{!nodes.length && <Empty title="No node data"/>}</section><section className="panel wide"><SectionTitle eyebrow="WORKLOADS" title="Pods"/><ErrorBox source={src.pods}/><div className="table-wrap"><table><thead><tr><th>POD</th><th>NAMESPACE</th><th>NODE</th><th>RESTARTS</th><th>CPU</th><th>MEMORY</th><th>STATUS</th></tr></thead><tbody>{pods.slice().sort((a,b) => Number(problems.includes(b)) - Number(problems.includes(a))).slice(0,80).map(p => <tr key={p.metadata.uid}><td className="mono">{p.metadata.name}</td><td>{p.metadata.namespace}</td><td className="muted">{p.spec.nodeName?.split('.')[0] || 'Unscheduled'}</td><td>{p.status.containerStatuses?.reduce((s:number,c:any)=>s+c.restartCount,0) || 0}</td><td>{normalize(resourceValue('podCpu',{namespace:p.metadata.namespace,pod:p.metadata.name}) === null ? null : resourceValue('podCpu',{namespace:p.metadata.namespace,pod:p.metadata.name})!*1000,'m',0)}</td><td>{normalize(resourceValue('podMemory',{namespace:p.metadata.namespace,pod:p.metadata.name}) === null ? null : resourceValue('podMemory',{namespace:p.metadata.namespace,pod:p.metadata.name})!/1024/1024,' MiB',0)}</td><td><Status ok={!problems.includes(p)} text={p.status.phase}/></td></tr>)}</tbody></table></div></section><section className="panel wide"><SectionTitle eyebrow="PERSISTENT STORAGE" title="Volume claims"/><ErrorBox source={src.volumes}/><div className="table-wrap"><table><thead><tr><th>CLAIM</th><th>NAMESPACE</th><th>STORAGE CLASS</th><th>SIZE</th><th>STATUS</th></tr></thead><tbody>{claims.map(c=><tr key={c.metadata.uid}><td className="mono">{c.metadata.name}</td><td>{c.metadata.namespace}</td><td>{c.spec.storageClassName || '—'}</td><td>{c.status.capacity?.storage || c.spec.resources?.requests?.storage || '—'}</td><td><Status ok={c.status.phase==='Bound'} text={c.status.phase || 'Unknown'}/></td></tr>)}</tbody></table></div>{!claims.length && <Empty title="No claims found"/>}</section></>}
      {page === 'Logs' && <><div className="toolbar"><label className="search"><Search size={17}/><input placeholder="Search messages or pods" value={logSearch} onChange={e=>setLogSearch(e.target.value)}/></label><select value={logNamespace} onChange={e=>setLogNamespace(e.target.value)}>{['hipal-main','monitoring','argocd','cert-manager','kube-system'].map(n=><option key={n}>{n}</option>)}</select><span className="toolbar-note"><Radio size={14}/> Refreshes every {range === '1h' ? '5s' : '30s'}</span></div><section className="panel log-panel"><div className="log-header"><span>LIVE LOG STREAM</span><span>{logRows.length} entries</span></div>{logRows.length ? <div className="log-list">{logRows.map((row,i)=><div className="log-row" key={i}><span className="log-time">{row.ts}</span><span className="log-pod">{row.pod}</span><code>{row.line}</code></div>)}</div> : <Empty title="No logs in this range" detail="Check Loki ingestion or choose another namespace and time range."/>}</section></>}
      {page === 'Traces' && <><section className="panel wide"><SectionTitle eyebrow="DISTRIBUTED TRACING" title="Recent traces"/><div className="table-wrap"><table><thead><tr><th>TRACE ID</th><th>SERVICE</th><th>ROOT SPAN</th><th>DURATION</th><th>OBSERVED IP</th><th>TIME</th></tr></thead><tbody>{(traces?.traces || []).map((trace:any)=><tr key={trace.traceID}><td className="mono">{trace.traceID}</td><td>{trace.rootServiceName || '—'}</td><td className="mono">{trace.rootTraceName || '—'}</td><td>{traceDuration(trace.durationMs)}</td><td className="mono">{trace.clientIp || '—'}</td><td>{trace.startTimeUnixNano ? new Date(Number(trace.startTimeUnixNano)/1e6).toLocaleString() : '—'}</td></tr>)}</tbody></table></div>{!traces?.traces?.length && <Empty title="No traces in this range" detail="Deploy the instrumented food backend and confirm the OTel Collector is receiving spans."/>}</section><div className="info-note"><GitBranch size={17}/> Trace duration comes from the full span. Observed IP is matched from request logs. The current Classic TCP load balancer can show its private address instead of the external client.</div></>}
      {page === 'API traffic' && <><div className="stat-grid"><MiniStat label="REQUESTS / SEC" value={normalize(latest(src.requests), '', 2)} icon={Activity}/><MiniStat label="5XX / SEC" value={normalize(latest(src.errors), '', 3)} icon={AlertCircle}/><MiniStat label="P95 LATENCY" value={normalize(latest(src.latency) === null ? null : latest(src.latency)!*1000, ' ms', 0)} icon={Clock3}/><MiniStat label="ROUTES IN RANGE" value={String(routes?.sources?.rate?.ok ? routes.sources.rate.data.data?.result?.length || 0 : 0)} icon={ListFilter}/></div><section className="panel wide"><SectionTitle eyebrow="REQUEST VOLUME" title="Requests over time"/><Spark source={src.requests} color="#b6f575" height={140}/></section><section className="panel wide"><SectionTitle eyebrow="ROUTE ANALYSIS" title="Endpoint performance"/><div className="table-wrap"><table><thead><tr><th>ROUTE</th><th>METHOD</th><th>REQ/S</th><th>5XX/S</th><th>P95</th></tr></thead><tbody>{(routes?.sources?.rate?.ok ? routes.sources.rate.data.data?.result || [] : []).map((r:any,i:number) => { const labels=r.metric; const match=(kind:string)=>routes.sources[kind]?.ok ? routes.sources[kind].data.data?.result?.find((v:any)=>v.metric.route===labels.route&&v.metric.method===labels.method) : null; return <tr key={i}><td className="mono">{labels.route}</td><td><span className="small-tag">{labels.method}</span></td><td>{number.format(plain(r.value?.[1]))}</td><td>{number.format(plain(match('errors')?.value?.[1]))}</td><td>{Math.round(plain(match('p95')?.value?.[1])*1000)} ms</td></tr>; })}</tbody></table></div>{!routes?.sources?.rate?.data?.data?.result?.length && <Empty title="Route metrics are not available yet" detail={src.backendMetrics?.ok && src.backendMetrics.data?.length ? "No application API requests were observed recently. Health checks are excluded." : "The food backend metrics target is not scraped. Apply the ServiceMonitor and check Prometheus targets."}/>}</section><div className="info-note"><ShieldCheck size={17}/> Observed IPs appear in request logs and traces, never as Prometheus labels. The current load balancer can hide the external client address.</div></>}
      {page === 'CI / CD' && <><div className="stat-grid"><MiniStat label="JOBS PASSED" value={src.jobs?.ok ? String(jobs.filter(j=>j.lastBuild?.result==='SUCCESS'&&!j.lastBuild?.building).length) : '—'} icon={Check}/><MiniStat label="JOBS FAILED" value={src.jobs?.ok ? String(jobs.filter(j=>j.lastBuild?.result==='FAILURE').length) : '—'} icon={AlertCircle}/><MiniStat label="RUNNING NOW" value={src.jobs?.ok ? String(jobs.filter(j=>j.lastBuild?.building).length) : '—'} icon={RefreshCw}/><MiniStat label="ARGO SYNCED" value={src.applications?.ok ? String(apps.filter(a=>a.status?.sync?.status==='Synced').length)+'/'+apps.length : '—'} icon={Layers3}/></div><div className="two-col"><section className="panel"><SectionTitle eyebrow="CONTINUOUS INTEGRATION" title="Jenkins pipelines" aside={<a href="https://jenkins.tawaa.in/" target="_blank" rel="noreferrer" className="text-link">Open Jenkins <ExternalLink size={14}/></a>}/><ErrorBox source={src.jobs}/>{jobs.length ? jobs.map(j=><div className="build-row" key={j.name}><div className={`build-icon ${j.lastBuild?.result==='SUCCESS'?'success':'failed'}`}><GitBranch size={16}/></div><div><strong>{j.name}</strong><small>Build #{j.lastBuild?.number || '—'} · {j.lastBuild?.timestamp ? new Date(j.lastBuild.timestamp).toLocaleString() : 'No runs'}{buildProgress(j.lastBuild)}</small></div><Status ok={j.lastBuild?.result==='SUCCESS'} text={j.lastBuild?.building?'Running':j.lastBuild?.result || 'Unknown'}/></div>) : <Empty title="No pipelines found"/>}</section><section className="panel"><SectionTitle eyebrow="CONTINUOUS DELIVERY" title="Argo CD applications" aside={<a href="https://argocd.tempa.space/" target="_blank" rel="noreferrer" className="text-link">Open Argo <ExternalLink size={14}/></a>}/><ErrorBox source={src.applications}/>{apps.length ? apps.map(a=><div className="build-row" key={a.metadata.uid}><div className={`build-icon ${a.status?.sync?.status==='Synced'?'success':'failed'}`}><Layers3 size={16}/></div><div><strong>{a.metadata.name}</strong><small>{a.status?.health?.status || 'Unknown'} health · {a.spec?.source?.targetRevision || 'HEAD'}</small></div><Status ok={a.status?.sync?.status==='Synced'} text={a.status?.sync?.status || 'Unknown'}/></div>) : <Empty title="No Argo CD apps found"/>}</section></div><section className="panel wide"><SectionTitle eyebrow="CODE QUALITY" title="SonarQube" aside={<a href="https://sonar.tawaa.in/" target="_blank" rel="noreferrer" className="text-link">Open Sonar <ExternalLink size={14}/></a>}/>{sonar?.configured ? <div className="quality"><ShieldCheck size={22}/><strong>Quality gate: {sonar.data?.projectStatus?.status || 'Unknown'}</strong></div> : <Empty title="SonarQube API not connected" detail={sonar?.message || 'Configure SONAR_TOKEN and SONAR_PROJECT_KEY in the API deployment.'}/>}</section></>}
      {page === 'Cost' && <>
        <div className="stat-grid"><MiniStat label="AWS MONTH TO DATE" value={awsSpend === null ? '—' : dollars.format(awsSpend)} icon={Cloud}/><MiniStat label="PROJECTED MONTH" value={projectedSpend === null ? '—' : dollars.format(projectedSpend)} icon={TrendingUp}/><MiniStat label="MONTHLY TARGET" value="$100" icon={ShieldCheck}/><MiniStat label="K8S · SELECTED RANGE" value={src.costs?.ok ? dollars.format(costTotal) : '—'} icon={Layers3}/></div>
        {aws?.error && <div className="source-error">{aws.error}</div>}
        <div className="two-col"><section className="panel"><SectionTitle eyebrow="AWS BILLING" title="Cost by service"/><ErrorBox source={aws?.sources?.services}/>{aws?.sources?.services?.ok ? (aws.sources.services.data.ResultsByTime?.[0]?.Groups || []).sort((a:any,b:any)=>plain(b.Metrics?.UnblendedCost?.Amount)-plain(a.Metrics?.UnblendedCost?.Amount)).slice(0,8).map((g:any)=><div className="cost-service" key={g.Keys?.[0]}><span>{g.Keys?.[0]}</span><strong>{dollars.format(plain(g.Metrics?.UnblendedCost?.Amount))}</strong></div>) : <Empty title="AWS cost data unavailable" detail="Attach the PHAROS read-only Pod Identity role to view billing."/>}</section><section className="panel"><SectionTitle eyebrow="COST SIGNALS" title="Actionable opportunities"/>{idleVolumes.length > 0 && <div className="advice"><HardDrive size={18}/><div><strong>{idleVolumes.length} unattached EBS volume{idleVolumes.length > 1 ? 's' : ''}</strong><span>Review these volumes in EC2 before deleting. Unattached volumes can still incur charges.</span></div></div>}{projectedSpend !== null && projectedSpend > 100 && <div className="advice"><TrendingUp size={18}/><div><strong>Projected to exceed $100 target</strong><span>Current run rate suggests {dollars.format(projectedSpend)} this month. Compare the largest services and workloads below.</span></div></div>}{!idleVolumes.length && (projectedSpend === null || projectedSpend <= 100) && <Empty title="No cost opportunities detected yet" detail="AWS billing and inventory will surface evidence-based suggestions here."/>}</section></div>
        <section className="panel wide"><SectionTitle eyebrow="OPENCOST ALLOCATION" title="Cost by namespace"/><ErrorBox source={costs?.sources?.allocations || src.costs}/><div className="cost-list">{Object.entries(costs?.sources?.allocations?.ok ? costs.sources.allocations.data.data?.[0] || {} : allocations).sort((a:any,b:any)=>plain(b[1].totalCost)-plain(a[1].totalCost)).map(([name,value]:any)=><div className="cost-row" key={name}><div><strong>{name}</strong><span>{dollars.format(plain(value.totalCost))}</span></div><div className="cost-track"><span style={{width:`${costTotal ? Math.max(2,plain(value.totalCost)/costTotal*100) : 0}%`}}/></div></div>)}</div>{!Object.keys(allocations).length && <Empty title="No allocation data yet"/>}</section>
        <div className="two-col"><section className="panel"><SectionTitle eyebrow="STORAGE" title={`S3 buckets · ${buckets.length}`}/><ErrorBox source={aws?.sources?.buckets}/>{buckets.length ? buckets.slice(0,12).map(b=><div className="cost-service" key={b.Name}><span>{b.Name}</span><Database size={15}/></div>) : <Empty title="No bucket inventory available"/>}</section><section className="panel"><SectionTitle eyebrow="BLOCK STORAGE" title={`EBS volumes · ${volumes.length}`}/><ErrorBox source={aws?.sources?.volumes}/>{volumes.length ? volumes.slice(0,12).map(v=><div className="cost-service" key={v.VolumeId}><span>{v.VolumeId} · {v.Size} GiB</span><Status ok={!!v.Attachments?.length} text={v.Attachments?.length ? 'Attached' : 'Unattached'}/></div>) : <Empty title="No volume inventory available"/>}</section></div>
        <div className="info-note"><CircleHelp size={17}/> OpenCost is a Kubernetes estimate; AWS Cost Explorer is the account bill. These figures differ. The $100 target is not an enforced spending cap.</div>
      </>}
      {page === 'Alerts' && <><section className="panel wide"><SectionTitle eyebrow="ALERTMANAGER" title="Active alerts"/><ErrorBox source={src.alerts}/>{activeAlerts.length ? activeAlerts.map((a,i)=><div className="alert-item" key={i}><div className="alert-mark"><AlertCircle size={19}/></div><div><strong>{a.labels?.alertname || 'Unnamed alert'}</strong><p><b>Signal:</b> {a.annotations?.summary || 'An alert rule is firing.'}</p>{a.annotations?.description && <p><b>What it means:</b> {a.annotations.description}</p>}{a.annotations?.investigation && <p><b>Check next:</b> {a.annotations.investigation}</p>}<small>{a.labels?.severity || 'unknown'} · {a.startsAt ? new Date(a.startsAt).toLocaleString() : 'active'} · {a.labels?.pod || a.labels?.node || a.labels?.jenkins_job || a.labels?.namespace || 'cluster'}</small></div><span className="small-tag">{a.labels?.namespace || 'cluster'}</span></div>) : !hasAlertData ? <Empty title="Alert data unavailable" detail="Check Alertmanager service."/> : <div className="all-clear tall"><div className="all-clear-icon"><Check size={28}/></div><strong>No alerts firing</strong><span>Alertmanager will place active incidents here.</span></div>}</section><div className="info-note"><Bell size={17}/> Alerts report measured conditions. Argus investigates the root cause using pod events, status, logs, and metrics. Slack sends the alert summary, meaning, and next check.</div></>}
      {page === 'Argus AI' && <div className="argus-workspace">
        <div className="argus-status-strip" aria-label="Connected signals">
          <span className="eyebrow">CONNECTED SIGNALS</span>
          {([['Kubernetes', src.nodes], ['Prometheus', src.cpu], ['Loki', src.lokiReady], ['Tempo', src.tempoReady]] as const).map(([name, source]) => <span className={`argus-connection ${source?.ok ? 'connected' : source ? 'disconnected' : 'checking'}`} key={name}><span className="argus-connection-dot"/>{name}<small>{source?.ok ? 'Connected' : source ? 'Unavailable' : 'Checking'}</small></span>)}
        </div>
        <section className="panel argus-panel">
          <div className="argus-intro">
            <span className="argus-orb"><BrainCircuit size={24}/></span>
            <div className="argus-intro-copy"><span className="eyebrow">POWERED BY HOLMESGPT</span><h2>Investigate with Argus</h2><p>Ask about an alert, pod, node, or spike. Include a resource name for a precise answer.</p></div>
            <button type="button" className="clear-chat" onClick={clearChat} disabled={!question && !answer && !chatError && !asking}><Trash2 size={15}/> Clear chat</button>
          </div>
          <div className="suggestions">{['Why are any pods unhealthy?', 'What caused the latest CPU spike?', 'Summarize errors in hipal-main'].map(q=><button key={q} onClick={()=>setQuestion(q)}><Zap size={15}/>{q}<ArrowUpRight size={15}/></button>)}</div>
          <form className="ask-form" onSubmit={ask}><textarea value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about a pod, node, alert, spike, or incident…" maxLength={1500}/><div><span>Read-only investigation</span><button className="primary" disabled={asking || !question.trim()}>{asking ? <LoaderCircle size={17} className="spin"/> : <ArrowRight size={17}/>} Investigate</button></div></form>
          {chatError && <div className="global-error">{chatError}</div>}
          {answer && <div className="ai-answer"><span className="eyebrow">ARGUS RESPONSE</span><pre>{typeof answer === 'string' ? answer : answer.analysis || answer.answer || answer.response || JSON.stringify(answer,null,2)}</pre>{Array.isArray(answer.tool_calls) && answer.tool_calls.length > 0 && <div className="evidence"><strong>Evidence tools used</strong>{answer.tool_calls.map((tool:any,i:number)=><span key={i}>{tool.tool_name || tool.name || "Investigation tool"}</span>)}</div>}</div>}
        </section>
      </div>}
      {(page === 'Alerts' || page === 'Argus AI') && <AutoRcaPanel incidents={incidents}/> }
      <footer><span>PHAROS · hipal-main · ap-south-1</span><span>Updated {overview?.at ? new Date(overview.at).toLocaleTimeString() : '—'} · 30s refresh</span></footer></div>
    </main>
  </div>;
}
const subtitles: Record<Page,string> = { Overview:'', Infrastructure:'Nodes, pods, placement, and current workload health.', Logs:'Search live pod output across your cluster.', Traces:'Follow request spans through Tempo.', 'API traffic':'Understand request volume, latency, and failures by route.', 'CI / CD':'Build outcomes, deployment sync, and code quality in one view.', Cost:'See Kubernetes allocation and track your monthly target.', Alerts:'Act on firing alerts and workload issues.', 'Argus AI':'Ask a question and investigate with evidence from your stack.' };
function Metric({icon:Icon,title,value,detail,color,source}:any) { const colors: Record<string,string> = {lime:'#b6f575',cyan:'#62dbe3',purple:'#a592ff',orange:'#f4ad73'}; return <div className={`metric metric-${color}`}><div className="metric-top"><span className="metric-icon"><Icon size={18}/></span><ArrowUpRight size={16} className="metric-arrow"/></div><span className="metric-title">{title}</span><strong>{value}</strong><small>{detail}</small><Spark source={source} color={colors[color] || '#b6f575'} height={43}/></div>; }
function MiniStat({label,value,icon:Icon}:any) { return <div className="mini-stat"><div><span>{label}</span><strong>{value}</strong></div><Icon size={23}/></div>; }
createRoot(document.getElementById('root')!).render(<App/>);
