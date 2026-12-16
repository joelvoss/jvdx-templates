#!/bin/bash

set -e
PATH=./node_modules/.bin:$PATH

# //////////////////////////////////////////////////////////////////////////////
# START tasks

# Build and run the job locally in dev, prod, or a Docker container.
start() {
  setup_env "$@"

  case "$1" in
    prod) export NODE_ENV=production ;;
    dev) export NODE_ENV=development ;;
    docker)
      docker build --tag "${NAME}" .
      docker run --rm \
        -v "${HOME}/.config/gcloud/application_default_credentials.json:/gcp/creds.json:ro" \
        -e "GOOGLE_APPLICATION_CREDENTIALS=/gcp/creds.json" \
        "${NAME}"
      return
      ;;
  esac

  build
  node dist/index.js
}

# Bundle the job and production dependency manifests into dist/.
build() {
  echo "Building..."
  rm -rf dist
  vite build
}

# Format source and test files in place with oxfmt.
format() {
  echo "Running oxfmt..."
  oxfmt --write ./src ./tests "$@"
}

# Lint source and test files with oxlint.
lint() {
  echo "Running oxlint..."
  oxlint ./src ./tests "$@"
}

# Verify TypeScript types without emitting files.
typecheck() {
  echo "Running tsc..."
  tsc --noEmit
}

# Run Vitest once, or in watch mode when passed -w or --watch.
test() {
  if [ "$1" = "-w" ] || [ "$1" = "--watch" ]; then
    echo "Running vitest (watch mode)..."
    shift
    vitest "$@"
  else
    echo "Running vitest..."
    vitest run "$@"
  fi
}

# Run typechecking, linting, and unit tests in sequence.
validate() {
  typecheck
  lint
  test
}

# Remove installed dependencies and build artifacts.
clean() {
  echo "Cleaning build artifacts and dependencies..."
  rm -rf node_modules dist
}

# Build and push the amd64 container image, then deploy the Cloud Run Job.
deploy() {
  setup_env "$@"

  echo "Building Docker container..."
  docker build \
    --platform linux/amd64 \
    --provenance=false \
    --tag "${IMAGE_TAG}" \
    --tag "${IMAGE_TAG%:*}:latest" \
    .
  gcloud --quiet auth configure-docker "${ARTIFACT_REPO_HOST}"
  docker push "${IMAGE_TAG}"
  docker push "${IMAGE_TAG%:*}:latest"

  echo "Deploying to Cloud Run Job..."
  local deploy_args=(
    run jobs deploy "${NAME}"
    --project "${GOOGLE_CLOUD_PROJECT}"
    --region "${REGION}"
    --image "${IMAGE_TAG}"
    --service-account "${SERVICE_ACCOUNT}"
    --tasks "1"
    --parallelism "1"
    --max-retries "3"
    --task-timeout "10m"
    --cpu "1"
    --memory "512Mi"
    --update-env-vars "NODE_ENV=production,GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}"
    --quiet
  )

  # shellcheck disable=SC2086
  gcloud "${deploy_args[@]}" ${DEPLOY_FLAGS}
}

# Trigger the deployed Cloud Run Job and wait for completion.
execute() {
  setup_env "$@"

  echo "Executing Cloud Run Job..."
  gcloud --quiet run jobs execute "${NAME}" \
    --project "${GOOGLE_CLOUD_PROJECT}" \
    --region "${REGION}" \
    --wait
}

# Export package metadata, GCP settings, and image tags for the given env.
setup_env() {
  NAME=$(jq -r ".name" package.json)
  VERSION=$(jq -r ".version" package.json)
  export NAME VERSION
  export REGION="europe-west3"

  case "$1" in
    prod | dev | docker)
      export GOOGLE_CLOUD_PROJECT="<CHANGE_ME>"
      export SERVICE_ACCOUNT="<CHANGE_ME>@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
      export DEPLOY_FLAGS=""
      ;;
    *)
      echo "Unknown environment specified. Possible values: <prod|dev|docker>"
      exit 1
      ;;
  esac

  export ARTIFACT_REPO_HOST="${REGION}-docker.pkg.dev"
  export ARTIFACT_REGISTRY_REPOSITORY="docker"
  export IMAGE_TAG="${ARTIFACT_REPO_HOST}/${GOOGLE_CLOUD_PROJECT}/${ARTIFACT_REGISTRY_REPOSITORY}/${NAME}:${VERSION}"
}

# Print available Taskfile commands and usage examples.
help() {
  local job_name
  job_name=$(jq -r ".name" package.json)

  cat <<EOF
Usage: $0 <command> [options]

Build and operate the ${job_name} job.

Commands:
  start <env>       Build and run locally: dev, prod, or docker
  build             Build the production bundle
  format            Format source and test files with oxfmt
  typecheck         Run the TypeScript compiler without emitting files
  lint              Run oxlint against source and test files
  test [options]    Run tests with Vitest
  validate          Run typecheck, lint, and tests
  clean             Clean temporary files and build artifacts
  deploy <env>      Build, push image, and deploy to Cloud Run Jobs
  execute <env>     Execute the deployed Cloud Run Job on Google Cloud
  setup_env <env>   Set up environment variables for <prod|dev|docker>
  help              Show this help message

Test options:
  -w, --watch       Run Vitest in watch mode

Examples:
  $0 start dev
  $0 build
  $0 validate
  $0 test --watch
  $0 deploy prod
  $0 execute prod
EOF
}

# Alias for help.
usage() {
  help "$@"
}

# END tasks
# //////////////////////////////////////////////////////////////////////////////

"${@:-help}"
