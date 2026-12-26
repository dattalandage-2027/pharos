#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -d node_modules ]]; then
  echo "Run 'npm ci' in the pharos directory first."
  exit 1
fi

context=$(kubectl config current-context)
if [[ "$context" != */hipal-main ]]; then
  echo "Current Kubernetes context is '$context', expected hipal-main."
  exit 1
fi

export PHAROS_ACCESS_TOKEN="${PHAROS_ACCESS_TOKEN:-$(openssl rand -hex 24)}"
export KUBERNETES_API_URL=http://127.0.0.1:18001
export PROMETHEUS_URL=http://127.0.0.1:19090
export LOKI_URL=http://127.0.0.1:13100
export TEMPO_URL=http://127.0.0.1:13200
export ALERTMANAGER_URL=http://127.0.0.1:19093
export OPENCOST_URL=http://127.0.0.1:19003
export HOLMES_URL=http://127.0.0.1:18080

if [[ -z "${HOLMES_API_KEY:-}" ]]; then
  export HOLMES_API_KEY="$(kubectl -n monitoring get secret holmes-holmes-api-auth -o jsonpath='{.data.apiKey}' | base64 --decode)"
fi

if [[ -z "${JENKINS_API_TOKEN:-}" ]] && command -v aws >/dev/null; then
  jenkins_json=$(aws secretsmanager get-secret-value \
    --region ap-south-1 --secret-id PHAROS_JENKINS \
    --query SecretString --output text 2>/dev/null || true)
  if [[ -n "$jenkins_json" ]]; then
    export JENKINS_USERNAME="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["JENKINS_USERNAME"])' <<< "$jenkins_json")"
    export JENKINS_API_TOKEN="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["JENKINS_API_TOKEN"])' <<< "$jenkins_json")"
  fi
  unset jenkins_json
fi

# The default AWS profile lets the Cost page use your local AWS CLI login.
export AWS_PROFILE="${AWS_PROFILE:-default}"

log_dir="${TMPDIR:-/tmp}/pharos-local"
mkdir -p "$log_dir"
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup EXIT

start() {
  local name="$1"
  shift
  "$@" >"$log_dir/$name.log" 2>&1 &
  pids+=("$!")
}

start kube-api kubectl proxy --address=127.0.0.1 --port=18001
start prometheus kubectl -n monitoring port-forward --address 127.0.0.1 svc/monitoring-kube-prometheus-prometheus 19090:9090
start loki kubectl -n monitoring port-forward --address 127.0.0.1 svc/loki 13100:3100
start tempo kubectl -n monitoring port-forward --address 127.0.0.1 svc/tempo 13200:3200
start alertmanager kubectl -n monitoring port-forward --address 127.0.0.1 svc/monitoring-kube-prometheus-alertmanager 19093:9093
start opencost kubectl -n monitoring port-forward --address 127.0.0.1 svc/opencost 19003:9003
start holmes kubectl -n monitoring port-forward --address 127.0.0.1 svc/holmes-holmes 18080:80

for port in 18001 19090 13100 13200 19093 19003 18080; do
  ready=0
  for _ in {1..30}; do
    if (echo >/dev/tcp/127.0.0.1/"$port") 2>/dev/null; then ready=1; break; fi
    sleep 0.5
  done
  if [[ "$ready" -ne 1 ]]; then
    echo "Local port $port did not start. Check $log_dir/*.log"
    exit 1
  fi
done

start api npm run api
sleep 1
if ! kill -0 "${pids[-1]}" 2>/dev/null; then
  echo "PHAROS API did not start. Check $log_dir/api.log"
  exit 1
fi

echo
echo "Open http://127.0.0.1:5173"
echo "PHAROS login token: $PHAROS_ACCESS_TOKEN"
echo "Press Ctrl+C to stop the local UI and all port forwards."
echo "Logs: $log_dir"
echo
npm run dev -- --host 127.0.0.1 --strictPort
