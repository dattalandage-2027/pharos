# PHAROS observability install plan

These are pinned Helm overrides for `hipal-main` in `ap-south-1`. Nothing in this
directory contains an API key. Install one component at a time and check its
pods before moving to the next command. The values target Spot nodes because
the original On-Demand nodes were full. Spot interruption can temporarily stop
monitoring. EBS volumes stay in one Availability Zone, so a replacement Spot
node must be available in that zone for a stateful pod to restart.

## 1. Check cluster and install the storage class

```bash
cd /home/hipal/cloudarchitect/pharos
kubectl config current-context
kubectl get nodes -L eks.amazonaws.com/capacityType
kubectl get csidriver ebs.csi.aws.com
kubectl apply -f deploy/storageclass.yaml
kubectl get storageclass pharos-gp3
```

## 2. Add Helm repositories

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add grafana https://grafana.github.io/helm-charts
helm repo add grafana-community https://grafana-community.github.io/helm-charts
helm repo add open-telemetry https://open-telemetry.github.io/opentelemetry-helm-charts
helm repo add opencost-charts https://opencost.github.io/opencost-helm-chart
helm repo add robusta https://robusta-charts.storage.googleapis.com
helm repo update
kubectl create namespace monitoring --dry-run=client -o yaml | kubectl apply -f -
```

If a chart download from GitHub release assets times out, retry the command
later. Do not proceed as though that release installed.

## 3. Install metrics and dashboards

```bash
helm upgrade --install monitoring oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack \
  --version 96.10.0 -n monitoring -f deploy/values/kube-prometheus-stack.yaml \
  --wait --timeout 10m
kubectl -n monitoring get pods,pvc
```

This includes Prometheus Operator, Prometheus, Grafana, Alertmanager and
kube-state-metrics. Node exporter is disabled to avoid a new DaemonSet on the
full On-Demand nodes. Kubelet metrics can still report node and pod use, but
node exporter host metrics and associated dashboards will be incomplete.
The Grafana service stays private. To view it temporarily:

```bash
kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80
```

## 4. Install logs

```bash
helm upgrade --install loki grafana-community/loki \
  --version 22.7.0 -n monitoring -f deploy/values/loki.yaml \
  --wait --timeout 10m
helm upgrade --install alloy grafana/alloy \
  --version 1.17.0 -n monitoring -f deploy/values/alloy.yaml \
  --wait --timeout 10m
kubectl -n monitoring get pods,pvc
```

Alloy uses the Kubernetes API to read pod logs across the cluster; it does not
need a DaemonSet. It does not collect node system logs. Loki uses one 15 GiB
EBS volume and 7-day retention; heavy log traffic may fill that volume first.

## 5. Add traces and endpoint checks

```bash
helm upgrade --install tempo grafana/tempo \
  --version 1.24.4 -n monitoring -f deploy/values/tempo.yaml \
  --wait --timeout 10m
helm upgrade --install otel oci://ghcr.io/open-telemetry/opentelemetry-helm-charts/opentelemetry-collector \
  --version 0.185.0 -n monitoring -f deploy/values/otel-collector.yaml \
  --wait --timeout 10m
helm upgrade --install blackbox oci://ghcr.io/prometheus-community/charts/prometheus-blackbox-exporter \
  --version 12.1.1 -n monitoring -f deploy/values/blackbox.yaml \
  --wait --timeout 10m
kubectl -n monitoring get pods,pvc,servicemonitor
```

App traces require instrumentation: send OTLP to
`pharos-otel-collector.monitoring.svc.cluster.local:4317` (gRPC) or port
`4318` (HTTP). The blackbox targets are the food frontend, the backend
`/health` endpoint, and Argo CD. Jenkins is behind Cloudflare protection,
so a public HTTP probe would give misleading results.

## 6. Add Kubernetes cost estimates

```bash
helm upgrade --install opencost oci://ghcr.io/opencost/charts/opencost \
  --version 2.5.37 -n monitoring -f deploy/values/opencost.yaml \
  --wait --timeout 10m
kubectl -n monitoring get pods,pvc
```

OpenCost estimates Kubernetes workload cost from cluster metrics. AWS Billing,
S3 inventory and total account costs need a separate read-only AWS identity
and integration in PHAROS. The USD 100 target is not an enforced spending cap.

## 7. Add HolmesGPT after syncing the LLM secret

The Holmes values expect a Kubernetes Secret named `pharos-holmes-llm` in
`monitoring` with key `OPENAI_API_KEY`. The ExternalSecret maps that key from
AWS Secrets Manager `AI_KEY` property `OPEN_AI_API_KEY`. First extend the
existing ESO role's policy (the policy file retains its current backend
permission), then apply the namespace-specific store and ExternalSecret:

```bash
aws iam create-policy-version \
  --policy-arn arn:aws:iam::751605535878:policy/hipal-eso-secrets-read \
  --policy-document file://deploy/iam/eso-secrets-read.json \
  --set-as-default
kubectl apply -f deploy/secret-store.yaml
kubectl apply -f deploy/holmes-llm-external-secret.yaml
kubectl -n monitoring wait secretstore/aws-secrets-manager \
  --for=condition=Ready --timeout=2m
kubectl -n monitoring wait externalsecret/pharos-holmes-llm \
  --for=condition=Ready --timeout=2m
```

No key value is written to Git. After the Secret exists, install HolmesGPT:

```bash
kubectl -n monitoring get secret pharos-holmes-llm
helm upgrade --install holmes robusta/holmes \
  --version 0.50.0 -n monitoring -f deploy/values/holmes.yaml \
  --wait --timeout 10m
kubectl -n monitoring get pods
```

PHAROS app code and deployment manifests are now in this repository. Follow
[APP.md](APP.md) to build and deploy them. SonarQube and AWS cost require
additional read-only credentials.
Keep the public `pharos.tempa.space` ingress for the authenticated UI, not for
the raw Prometheus, Loki, Tempo, OpenCost or Holmes APIs.

## Checks and rollback

```bash
kubectl -n monitoring get pods,pvc
kubectl -n monitoring get events --sort-by=.lastTimestamp | tail -30
helm list -n monitoring
```

Three optional Argo CD deployments were scaled to zero to free pod slots:
ApplicationSet controller, Dex and notifications controller. Core Argo CD sync
components remain running. If you later use ApplicationSets, SSO or Argo CD
notifications, restore the corresponding deployment with `kubectl -n argocd
scale deployment NAME --replicas=1`.
