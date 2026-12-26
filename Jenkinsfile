pipeline {
  agent { label 'docker-ci' }

  triggers { githubPush() }

  parameters {
    booleanParam(name: 'UPDATE_GITOPS', defaultValue: false, description: 'After the first manual deployment, update the PHAROS image in k8s-gitops/main automatically')
  }

  options {
    timestamps()
    timeout(time: 30, unit: 'MINUTES')
    disableConcurrentBuilds()
    skipDefaultCheckout(true)
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    IMAGE_NAME = 'pharos'
    ECR_REGISTRY = '751605535878.dkr.ecr.ap-south-1.amazonaws.com'
    GITOPS_REPO = 'https://github.com/dattalandage-2027/k8s-gitops.git'
  }

  stages {
    stage('Checkout') {
      steps {
        sh '''
          docker run --rm --user root \
            --volume "$WORKSPACE:/workspace" \
            alpine:3.22 \
            sh -c 'rm -rf /workspace/node_modules /workspace/dist'
        '''
        deleteDir()
        checkout scm
        script {
          def checkedOutCommit = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
          def mainCommit = sh(script: 'git rev-parse --verify refs/remotes/origin/main', returnStdout: true).trim()
          if (checkedOutCommit != mainCommit) {
            error('This CI job accepts only the latest commit from the main branch.')
          }
          env.IMAGE_TAG = sh(script: 'git rev-parse --short=12 HEAD', returnStdout: true).trim()
          env.IMAGE_REF = "${env.IMAGE_NAME}:${env.IMAGE_TAG}"
          env.ECR_IMAGE = "${env.ECR_REGISTRY}/hipal:pharos-${checkedOutCommit}"
          currentBuild.description = env.IMAGE_REF
        }
      }
    }

    stage('Validate Application') {
      steps {
        sh '''
          docker run --rm \
            --user "$(id -u):$(id -g)" \
            --env HOME=/tmp \
            --volume "$WORKSPACE:/workspace" \
            --workdir /workspace \
            node:22-alpine \
            sh -ec 'npm ci --no-audit --no-fund && npm test && npx tsc --noEmit && npm run build'
        '''
      }
    }

    stage('Docker Build') {
      steps {
        sh 'docker build --platform linux/amd64 --file Dockerfile --tag "$IMAGE_REF" .'
      }
    }

    stage('Push to ECR') {
      steps {
        withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: 'aws-ecr-push']]) {
          sh '''
            set -eu
            trap 'docker logout "$ECR_REGISTRY" >/dev/null 2>&1 || true' EXIT
            aws ecr get-login-password --region ap-south-1 | \
              docker login --username AWS --password-stdin "$ECR_REGISTRY"
            docker tag "$IMAGE_REF" "$ECR_IMAGE"
            docker push "$ECR_IMAGE"
            echo "Pushed $ECR_IMAGE"
          '''
        }
      }
    }

    stage('Update GitOps Image') {
      when { expression { params.UPDATE_GITOPS } }
      steps {
        withCredentials([string(credentialsId: 'gitops-github-push', variable: 'GITOPS_GITHUB_TOKEN')]) {
          sh '''
            set +x
            set -eu
            GITOPS_TMP="$(mktemp -d)"
            trap 'rm -rf "$GITOPS_TMP"' EXIT

            cat > "$GITOPS_TMP/askpass" <<'EOF'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\\n' 'x-access-token' ;;
  *Password*) printf '%s\\n' "$GITOPS_GITHUB_TOKEN" ;;
esac
EOF
            chmod 700 "$GITOPS_TMP/askpass"
            export GIT_ASKPASS="$GITOPS_TMP/askpass" GIT_TERMINAL_PROMPT=0

            git clone --quiet --branch main --single-branch "$GITOPS_REPO" "$GITOPS_TMP/repo"
            git -C "$GITOPS_TMP/repo" config user.name 'Jenkins CI'
            git -C "$GITOPS_TMP/repo" config user.email 'jenkins-ci@users.noreply.github.com'

            updated=0
            for attempt in 1 2 3; do
              git -C "$GITOPS_TMP/repo" fetch --quiet origin main
              git -C "$GITOPS_TMP/repo" checkout -q -B main origin/main
              manifest="$GITOPS_TMP/repo/pharos/deployment.yaml"
              test -f "$manifest" || { echo 'PHAROS manifest is not on GitOps main yet.'; exit 1; }
              grep -Fq "image: ${ECR_REGISTRY}/hipal:pharos-" "$manifest" || {
                echo 'PHAROS image line missing from GitOps manifest.'
                exit 1
              }
              sed -i "s|image: ${ECR_REGISTRY}/hipal:pharos-[^ ]*|image: ${ECR_IMAGE}|" "$manifest"
              grep -Fq "image: ${ECR_IMAGE}" "$manifest"

              if git -C "$GITOPS_TMP/repo" diff --quiet -- pharos/deployment.yaml; then
                echo 'GitOps already points to this PHAROS image.'
                updated=1
                break
              fi

              git -C "$GITOPS_TMP/repo" add pharos/deployment.yaml
              git -C "$GITOPS_TMP/repo" commit -q -m "Deploy PHAROS ${IMAGE_TAG}"
              if git -C "$GITOPS_TMP/repo" push --quiet origin HEAD:main; then
                echo "GitOps updated to ${ECR_IMAGE}"
                updated=1
                break
              fi
              echo "GitOps push conflicted; retrying (${attempt}/3)."
            done
            test "$updated" -eq 1
          '''
        }
      }
    }

    stage('Docker Retention') {
      steps {
        sh '''
          old_images="$(
            docker image ls --filter "reference=${IMAGE_NAME}:*" \
              --format '{{.Repository}}:{{.Tag}}' | \
            awk -v current="$IMAGE_REF" '$0 != current { count++; if (count > 4) print }'
          )"
          if [ -n "$old_images" ]; then
            printf '%s\n' "$old_images" | xargs -r docker image rm || true
          fi
          docker image prune --force --filter 'until=168h'
          docker builder prune --force --filter 'until=168h'
        '''
      }
    }
  }

  post {
    success { echo "CI completed successfully. ECR image: ${env.ECR_IMAGE}" }
  }
}
