# Deploy the PHAROS app

PHAROS now has a dark UI and API for Kubernetes, Prometheus, Loki, OpenCost,
Alertmanager, Jenkins, Argo CD, HolmesGPT, and optional SonarQube/AWS billing.
No credentials are stored in Git. The API requires an access token.

The Kubernetes manifests live in
`/home/hipal/cloudarchitect/k8s-gitops/pharos`, following the existing
`argocd/certificate.yaml` and `argocd/ingress.yaml` pattern. You apply them;
this repository does not deploy automatically.

## 1. Confirm prerequisites

```bash
kubectl config current-context
kubectl get namespace monitoring
kubectl get clusterissuer letsencrypt-route53-prod
kubectl -n monitoring get secret holmes-holmes-api-auth
```

## 2. Create a private dashboard token

```bash
PHAROS_TOKEN=$(openssl rand -hex 32)
kubectl -n monitoring create secret generic pharos-app-auth \
  --from-literal=access-token="$PHAROS_TOKEN" \
  --dry-run=client -o yaml | kubectl apply -f -
printf '%s\n' "$PHAROS_TOKEN"
```

Save the printed token in a password manager. Do not commit it.

## 3. Build and push to your existing ECR repository

Commit the PHAROS source first so its SHA identifies the image. The commands
below push only the Docker image to ECR, not either Git repository.

```bash
SHA=$(git rev-parse HEAD)
IMAGE="751605535878.dkr.ecr.ap-south-1.amazonaws.com/hipal:pharos-$SHA"
aws ecr get-login-password --region ap-south-1 | docker login \
  --username AWS --password-stdin 751605535878.dkr.ecr.ap-south-1.amazonaws.com
docker build --platform linux/amd64 -t "$IMAGE" .
docker push "$IMAGE"
```

Alternatively, create a Jenkins Pipeline job for the PHAROS `main` branch
using this repository's `Jenkinsfile`. It follows the food app pipelines:
source scan, tests and build, SonarQube quality gate, image scan, and ECR
push. The first run keeps `UPDATE_GITOPS=false`, so you can apply the
manifests yourself. The job uses existing Jenkins credential `aws-ecr-push`
and SonarQube connection `local-sonarqube`. After you have pushed the
GitOps manifests and connected Argo CD to the `pharos` path, you may set
`UPDATE_GITOPS=true`; that stage also requires `gitops-github-push` and
will commit and push the new image tag to `k8s-gitops/main`.

## 4. Set the image tag and apply PHAROS

```bash
cd /home/hipal/cloudarchitect/k8s-gitops
sed -i "s/REPLACE_WITH_SHA/$SHA/" pharos/deployment.yaml
kubectl kustomize pharos > /tmp/pharos-rendered.yaml
kubectl apply -k pharos
kubectl -n monitoring rollout status deployment/pharos --timeout=3m
kubectl -n monitoring get pods,svc,ingress,certificate | grep pharos
```

For future image builds, edit the tag in `pharos/deployment.yaml` to the
new commit SHA, then apply this directory again. PHAROS can start before
the optional Jenkins, SonarQube, Slack, and AWS integrations are connected.

The `food-backend` Service in `k8s-gitops` has a new `app` label for its
ServiceMonitor. Apply `deploy/app/food-backend-monitor.yaml`, sync that
Service, and deploy the newly instrumented food backend image later to
populate API route charts and Tempo traces.

## 5. Optional Jenkins and Slack credentials

The existing ESO IAM policy must permit `PHAROS_JENKINS` and
`SLACK_WEBHOOK`. The updated file retains existing food backend and Holmes
permissions.

```bash
cd /home/hipal/cloudarchitect/pharos
aws iam create-policy-version \
  --policy-arn arn:aws:iam::751605535878:policy/hipal-eso-secrets-read \
  --policy-document file://deploy/iam/eso-secrets-read.json \
  --set-as-default
kubectl apply -f deploy/app/jenkins-external-secret.yaml
kubectl apply -f deploy/app/slack-external-secret.yaml
kubectl -n monitoring wait externalsecret/pharos-jenkins --for=condition=Ready --timeout=2m
kubectl -n monitoring wait externalsecret/pharos-slack --for=condition=Ready --timeout=2m
kubectl -n monitoring rollout restart deployment/pharos
```

IAM allows at most five policy versions. Remove an old nondefault version
first if the command reports that limit.

## 6. Route alerts to Slack

The Prometheus stack values now select AlertmanagerConfig objects labeled
`release: monitoring`. Upgrade the same chart version you installed:

```bash
helm upgrade monitoring oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack \
  --version 96.10.0 -n monitoring -f deploy/values/kube-prometheus-stack.yaml \
  --wait --timeout 10m
kubectl apply -f deploy/app/slack-alerts.yaml
kubectl apply -f deploy/app/food-alerts.yaml
kubectl -n monitoring get alertmanagerconfig,prometheusrule
```

This sends firing and resolved alerts to the existing Slack webhook. The
dashboard itself does not send Slack messages.

## 7. Add Route 53 DNS

In hosted zone `tempa.space`, create an `A` alias record named `pharos`
targeting the same NGINX load balancer as `client.tempa.space` and
`api.tempa.space`. The separate Certificate uses the existing
`letsencrypt-route53-prod` ClusterIssuer, as Argo CD does.

```bash
kubectl -n monitoring get ingress pharos
kubectl -n monitoring get certificate pharos-tempa-space-tls
kubectl -n monitoring describe certificate pharos-tempa-space-tls
```

Open `https://pharos.tempa.space` and enter the token from step 2.

## Optional AWS cost and inventory connection

Use a dedicated EKS Pod Identity role with
`deploy/iam/pharos-pod-identity-trust.json` and the read-only policy
`deploy/iam/pharos-aws-read.json`:

```bash
aws iam create-policy --policy-name pharos-aws-read \
  --policy-document file://deploy/iam/pharos-aws-read.json
aws iam create-role --role-name pharos-aws-reader \
  --assume-role-policy-document file://deploy/iam/pharos-pod-identity-trust.json
aws iam attach-role-policy --role-name pharos-aws-reader \
  --policy-arn arn:aws:iam::751605535878:policy/pharos-aws-read
aws eks create-pod-identity-association --region ap-south-1 \
  --cluster-name hipal-main --namespace monitoring --service-account pharos \
  --role-arn arn:aws:iam::751605535878:role/pharos-aws-reader
kubectl -n monitoring rollout restart deployment/pharos
```

PHAROS caches AWS Cost Explorer for 15 minutes. Cost Explorer API requests may
have charges. The Cost page shows month-to-date spend, service costs, S3 bucket
names, EBS volumes and evidence-based suggestions. It does not know per-bucket
storage or request costs yet. The $100 target is advisory.

## Optional SonarQube connection

Create a `pharos-sonar` Secret in `monitoring` containing `SONAR_TOKEN` and
`SONAR_PROJECT_KEY` using a read-only token, then restart the PHAROS Deployment.
The Deployment references this secret optionally. For long-term GitOps, sync
the token through External Secrets instead of committing it.

## Verify

```bash
kubectl -n monitoring logs deployment/pharos --tail=100
kubectl -n monitoring get servicemonitor food-backend
kubectl -n monitoring get externalsecret pharos-jenkins pharos-slack
kubectl -n monitoring get alertmanagerconfig pharos-slack
```

The UI reports source errors without fake metrics. Argus receives a read-only
snapshot of AWS, OpenCost, node, pod, and traffic data for cost questions once
the AWS role is connected. Route rates help correlate
CPU spikes but cannot prove CPU consumption of an individual request; client
IPs are logged, never used as Prometheus metric labels.
