#!/bin/bash

set -e
PATH=./node_modules/.bin:$PATH
SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" && pwd)

# //////////////////////////////////////////////////////////////////////////////
# START tasks

# Start the app locally in dev, prod, or Docker mode.
start() {
  setup_env "$@"

  case "$1" in
    prod)
      export NODE_ENV=production
      node dist/index.js
      ;;
    dev)
      export NODE_ENV=development
      nodemon --watch src \
        --ext ts \
        --exec "vite build && node dist/index.js"
      ;;
    docker)
      docker build --tag "${IMAGE_TAG}" .
      docker run -it --rm \
        -v "${HOME}/.config/gcloud/application_default_credentials.json:/gcp/creds.json:ro" \
        -e "GOOGLE_APPLICATION_CREDENTIALS=/gcp/creds.json" \
        -e "OTEL_TRACES_EXPORTER=${OTEL_TRACES_EXPORTER:-none}" \
        -p 3000:3000 \
        "${IMAGE_TAG}"
      ;;
  esac
}

# Build the production bundle and dependency manifests into dist/.
build() {
  echo "Building..."
  rm -rf dist
  vite build
}

# Format source and test files with oxfmt.
format() {
  echo "Running oxfmt..."
  oxfmt --write ./src ./tests "$@"
}

# Lint source and test files with oxlint.
lint() {
  echo "Running oxlint..."
  oxlint ./src ./tests "$@"
}

# Type-check the codebase without emitting files.
typecheck() {
  echo "Running tsc..."
  tsc --noEmit
}

# Run unit tests once or in watch mode.
test() {
  if [ "$1" = "-w" ] || [ "$1" = "--watch" ]; then
    echo "Running vitest (watch mode)..."
    vitest
    return
  fi

  echo "Running vitest..."
  vitest run
}

# Run type-checking, linting, and unit tests.
validate() {
  typecheck
  lint
  test
}

# Remove installed dependencies and build output.
clean() {
  echo "Cleaning build artifacts and dependencies..."
  rm -rf node_modules dist
}

# Validate the OpenTelemetry Collector config using its container image.
validate_otel() {
  echo "Validating OpenTelemetry Collector configuration..."
  setup_env docker

  local image config
  image="us-docker.pkg.dev/cloud-ops-agents-artifacts/google-cloud-opentelemetry-collector/otelcol-google:${OTEL_COLLECTOR_VERSION}"
  config="${SCRIPT_DIR}/config/otel-collector-config.yaml"

  if [ ! -f "${config}" ]; then
    echo "Collector configuration not found: ${config}"
    exit 1
  fi

  if ! docker info >/dev/null 2>&1; then
    echo "Docker daemon is required to validate the OpenTelemetry Collector configuration."
    exit 1
  fi

  docker run --rm \
    --volume "${config}:/etc/otelcol-google/config.yaml:ro" \
    "${image}" \
    validate --config=/etc/otelcol-google/config.yaml

  echo "Validating OpenTelemetry Collector configuration... valid"
}

# Build and push the app and Collector container images.
publish_images() {
  setup_env "$@"

  local common_flags=(--platform linux/amd64 --provenance=false)

  echo "Building application image: ${IMAGE_TAG}"
  docker build "${common_flags[@]}" \
    --tag "${IMAGE_TAG}" \
    --tag "${IMAGE_TAG%:*}:latest" \
    .

  echo "Building OTEL Collector image: ${OTEL_IMAGE_TAG}"
  docker build "${common_flags[@]}" \
    --file Dockerfile.otel-collector \
    --build-arg "OTEL_COLLECTOR_VERSION=${OTEL_COLLECTOR_VERSION}" \
    --tag "${OTEL_IMAGE_TAG}" \
    --tag "${OTEL_IMAGE_TAG%:*}:latest" \
    .

  gcloud --quiet auth configure-docker "${ARTIFACT_REPO_HOST}"
  for tag in "${IMAGE_TAG}" "${OTEL_IMAGE_TAG}"; do
    docker push "${tag}"
    docker push "${tag%:*}:latest"
  done
}

# Deploy the app and Collector sidecar containers to Cloud Run.
deploy() {
  setup_env "$@"

  echo "Deploying ${IMAGE_TAG}..."

  local app_probe='httpGet.path=/,httpGet.port=3000,periodSeconds=30,timeoutSeconds=30'
  local otel_probe='httpGet.path=/,httpGet.port=13133,periodSeconds=30,timeoutSeconds=30'

  local base_args=(
    run deploy "${NAME}"
    --project "${GOOGLE_CLOUD_PROJECT}"
    --region "${REGION}"
    --platform "managed"
    --service-account "${SERVICE_ACCOUNT}"
    --min-instances "0"
    --max-instances "10"
    --concurrency "80"
    --timeout "300s"
    --cpu-throttling # Request-based billing
    --quiet
  )

  local app_container_args=(
    --container "app"
    --image "${IMAGE_TAG}"
    --port "3000"
    --cpu "1"
    --memory "512Mi"
    --update-env-vars "NODE_ENV=production"
    --update-env-vars "OTEL_SERVICE_NAME=${NAME}"
    --update-env-vars "GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}"
    --depends-on collector
    --liveness-probe "${app_probe}"
    --startup-probe "${app_probe}"
  )

  local otel_container_args=(
    --container collector
    --image "${OTEL_IMAGE_TAG}"
    '--args=--config=/etc/otelcol-google/config.yaml'
    --liveness-probe "${otel_probe}"
    --startup-probe "${otel_probe}"
  )

  # shellcheck disable=SC2086
  gcloud \
    "${base_args[@]}" \
    ${DEPLOY_FLAGS} \
    "${app_container_args[@]}" \
    "${otel_container_args[@]}"
}

# Export service metadata, GCP settings, and Artifact Registry image tags.
setup_env() {
  # shellcheck disable=SC2155
  export NAME=$(jq -r ".name" package.json)
  # shellcheck disable=SC2155
  export VERSION=$(jq -r ".version" package.json)
  export REGION="europe-west3"
  export OTEL_COLLECTOR_VERSION="0.166.0"
  export OTEL_COLLECTOR_CONFIG_VERSION="1"

  case "$1" in
    prod | dev | docker)
      export GOOGLE_CLOUD_PROJECT="<CHANGE_ME>"
      export SERVICE_ACCOUNT="<CHANGE_ME>@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
      # e.g. "--allow-unauthenticated" for public services
      export DEPLOY_FLAGS=""
      ;;
    *)
      echo "Unknown environment specified. Possible values: <prod|dev|docker>"
      exit 1
      ;;
  esac

  export ARTIFACT_REPO_HOST="${REGION}-docker.pkg.dev"
  export ARTIFACT_REGISTRY_REPOSITORY="docker"
  local image_repo="${ARTIFACT_REPO_HOST}/${GOOGLE_CLOUD_PROJECT}/${ARTIFACT_REGISTRY_REPOSITORY}/${NAME}"
  export IMAGE_TAG="${image_repo}:${VERSION}"
  export OTEL_IMAGE_TAG="${image_repo}-otel-collector:${OTEL_COLLECTOR_VERSION}-${OTEL_COLLECTOR_CONFIG_VERSION}"
}

# Print available commands, options, and examples.
help() {
  local service_name
  service_name=$(jq -r ".name" package.json)

  cat <<EOF
Usage: $0 <command> [options]

Build and operate the ${service_name} service.

Commands:
  start <env>            Run locally: dev, prod, or docker
  build                  Build the production bundle
  format                 Format source and test files with oxfmt
  typecheck              Run the TypeScript compiler without emitting files
  lint                   Run oxlint against source and test files
  test [options]         Run tests with Vitest
  validate               Run typecheck, lint, and tests
  validate_otel          Validate the baked-in OTEL Collector configuration
  clean                  Clean temporary files and build artifacts
  publish_images <env>   Build and push application and OTEL images
  deploy <env>           Deploy published images to Cloud Run
  help                   Show this help message

Test options:
  -w, --watch            Run Vitest in watch mode

Examples:
  $0 start dev
  $0 build
  $0 validate
  $0 test --watch
  $0 deploy prod
EOF
}

# Alias for help.
usage() {
  help "$@"
}

# END tasks
# //////////////////////////////////////////////////////////////////////////////

"${@:-help}"
