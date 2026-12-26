# PHAROSs

Monitoring Helm values and ordered install commands are in [deploy/README.md](deploy/README.md).
PHAROS app deployment steps are in [deploy/APP.md](deploy/APP.md).

The app is deployed to EKS using the manifests in
`/home/hipal/cloudarchitect/k8s-gitops/pharos`. Follow the ordered commands
in [deploy/APP.md](deploy/APP.md). A read-only SonarQube token and project key
are still needed to enable that panel.

PHAROS is the SRE dashboard and AI investigation tool for the `hipal-main` EKS
cluster in `ap-south-1`. Its dark UI shows node and pod health, searchable
logs, Tempo traces, API routes, alerts, CI/CD, Kubernetes costs, and Argus investigations
through HolmesGPT. The optional AWS Pod Identity connection adds account cost,
S3 bucket names, EBS inventory, and cost suggestions.

## Confirmed configuration

| Setting | Value |
| --- | --- |
| Public hostname | `pharos.tempa.space` |
| Application source | This repository |
| Kubernetes GitOps source | `/home/hipal/cloudarchitect/k8s-gitops` |
| Cluster | `hipal-main` (`ap-south-1`) |
| Metrics and logs retention | 7 days |
| Monthly budget target | USD 100 |
| Argo CD | `https://argocd.tempa.space/` |
| SonarQube | `https://sonar.tawaa.in/` |
| Jenkins | `https://jenkins.tawaa.in/` |

## Existing AWS Secrets Manager entries

These entries are in `ap-south-1`. Keep their values out of Git.

| Secret name | JSON property | Intended use |
| --- | --- | --- |
| `AI_KEY` | `OPEN_AI_API_KEY` | Map to HolmesGPT's `OPENAI_API_KEY` environment variable |
| `SLACK_WEBHOOK` | `SLACK_WEBHOOK_URL` | Alert delivery to Slack |
| `PHAROS_JENKINS` | `JENKINS_USERNAME`, `JENKINS_API_TOKEN` | Read-only Jenkins API access |

The entries and nonempty properties have been verified. The HolmesGPT chat API
returned HTTP 200 with the synced OpenAI key. An authenticated read-only
Jenkins API request returned HTTP 200. Alertmanager delivery to Slack was
verified with the `WorkloadPodUnhealthy` test alert. A
read-only SonarQube token and project key are still needed.

## App capabilities in this repository

- Node and pod health, resource trends, searchable logs, request traces, API route traffic,
  live alerts, CI/CD status, Kubernetes cost allocations, and Argus chat.
- Optional AWS billing/S3/EBS inventory and SonarQube quality gate when their
  read-only credentials are connected.
- Food backend structured request logs, Prometheus route metrics, and OTLP spans.

The app and deployment manifests are managed in GitOps. Local changes need a
new PHAROS image and updated manifests before they appear in the cluster.
Spot capacity can run interruptible components; persistent monitoring storage
needs an interruption-aware placement and retention plan.
