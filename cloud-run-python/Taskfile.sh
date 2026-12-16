#!/bin/bash

set -euo pipefail

# //////////////////////////////////////////////////////////////////////////////
# START tasks

start() {
  echo "Starting server (Env: ${1:-})..."
  setup_env "$@"
  uv sync
  uv run -m src.main
}

format() {
  echo "Running formatter..."
  uv sync
  uv run -- ruff check src/ tests/ scripts/ --fix
  uv run -- ruff format src/ tests/ scripts/
}

lint() {
  echo "Running linter..."
  uv sync
  uv run -- mypy src/ tests/ scripts/
  uv run -- ruff check src/ tests/ scripts/
  uv run -- ruff format src/ tests/ scripts/ --check
}

test() {
  echo "Running tests..."
  uv run -- pytest ./tests "$@"
}

validate() {
  lint
  test
}

clean() {
  echo "Removing cache files..."
  rm -rf .mypy_cache .pytest_cache .ruff_cache .venv
  find . -type d -name __pycache__ -prune -exec rm -rf {} +
}

update_dependencies() {
  echo "Updating dependencies..."
  ./scripts/update_dependencies.py
}

deploy() {
  setup_env "$@"

  echo "Building Docker container..."
  docker build --platform linux/amd64 --tag "${IMAGE_TAG}" .
  gcloud --quiet auth configure-docker "${ARTIFACT_REPO}"
  docker push "${IMAGE_TAG}"

  echo "Deploying to Cloud Run..."
  gcloud --quiet run deploy "${NAME}" \
    --platform "managed" \
    --project "${GOOGLE_CLOUD_PROJECT}" \
    --region "${REGION}" \
    --image "${IMAGE_TAG}" \
    --port "3000" \
    --service-account "${SERVICE_ACCOUNT}" \
    --max-instances "10" \
    --concurrency "80" \
    --cpu "1" \
    --memory "512Mi" \
    --update-env-vars "GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}" \
    ${DEPLOY_FLAGS}
}

setup_env() {
  export NAME=$(grep -e '^name =' pyproject.toml | cut -d'=' -f2 | tr -d ' "')
  export VERSION=$(grep -e '^version =' pyproject.toml | cut -d'=' -f2 | tr -d ' "')

  case "${1:-}" in
    prod) export PYTHON_ENV="production" ;;
    dev) export PYTHON_ENV="development" ;;
    *)
      echo "Unknown environment specified. Possible values: <prod|dev>"
      exit 1
      ;;
  esac

  export GOOGLE_CLOUD_PROJECT="<CHANGE_ME>"
  export REGION="europe-west3"
  export SERVICE_ACCOUNT="<CHANGE_ME>@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
  # e.g. "--allow-unauthenticated" for public services
  export DEPLOY_FLAGS=""

  export ARTIFACT_REPO="${REGION}-docker.pkg.dev"
  export IMAGE_TAG="${ARTIFACT_REPO}/${GOOGLE_CLOUD_PROJECT}/docker/${NAME}:${VERSION}"
}

help() {
  cat <<EOF
Usage: $0 <command>

Commands:
  start <env>          Start the app locally. Possible values for <env>: <prod|dev>
  format               Format code
  lint                 Lint code
  test                 Run tests
  validate             Validate code
  deploy               Deploy to Cloud Run
  update_dependencies  Update dependency declarations and lock file
  setup_env            Setup environment variables for deployment
  help                 Show help

EOF
}

# END tasks
# //////////////////////////////////////////////////////////////////////////////

${@:-help}
