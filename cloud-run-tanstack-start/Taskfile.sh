#!/bin/sh

set -e
PATH=./node_modules/.bin:$PATH

# //////////////////////////////////////////////////////////////////////////////
# START tasks

# Starts the local development server or builds and runs the Docker container.
start() {
	if [ ! -d "node_modules" ]; then
		echo "Installing dependencies..."
		npm install
	fi

	if [ "$1" = "dev" ]; then
		echo "Starting development server..."
		setup_env dev
		export NODE_ENV="development"
		exec node --input-type=module -e '
			import { createServer } from "vite";
			const vite = await createServer({ server: { middlewareMode: true } });
			try {
				const { startServer } = await vite.ssrLoadModule("./src/express-server");
				await startServer({ development: true, viteServer: vite });
			} catch (error) {
				await vite.close();
				throw error;
			}
		'

	elif [ "$1" = "docker" ]; then
		echo "Starting production server (inside docker)..."
		setup_env dev
		build
		LOCAL_TAG=$(jq -r ".name" package.json)
		LOCAL_ALLOW_DEFAULT_SESSION_SECRET="${ALLOW_DEFAULT_SESSION_SECRET:-}"
		if [ -z "${SESSION_SECRET}" ]; then
			LOCAL_ALLOW_DEFAULT_SESSION_SECRET="true"
		fi
		docker build --tag "${LOCAL_TAG}" .
		docker run -it --rm \
			-v "${HOME}/.config/gcloud/application_default_credentials.json:/gcp/creds.json:ro" \
			-e GOOGLE_APPLICATION_CREDENTIALS="/gcp/creds.json" \
			-e GOOGLE_CLOUD_PROJECT="${GOOGLE_CLOUD_PROJECT}" \
			-e SESSION_SECRET="${SESSION_SECRET:-}" \
			-e ALLOW_DEFAULT_SESSION_SECRET="${LOCAL_ALLOW_DEFAULT_SESSION_SECRET}" \
			-p 3000:3000 \
			"${LOCAL_TAG}"

	else
		echo "Unknown environment specified."
		echo "Possible values: <dev|docker>"
		exit 1
	fi
}

# Builds the production client, SSR, and Express server bundles into dist/.
build() {
	echo "Building for production..."

	rm -rf dist

	NODE_ENV=production vite build
}

# Formats source and test files in place with oxfmt.
format() {
	echo "Running oxfmt..."
	oxfmt --write ./src ./tests "$@"
}

# Lints source and test files with oxlint.
lint() {
	echo "Running oxlint..."
	oxlint ./src ./tests "$@"
}

# Runs the TypeScript compiler in type-checking mode without emitting files.
typecheck() {
	echo "Running tsc..."
	tsc --noEmit
}

# Runs unit, integration, or all Vitest suites in run or watch mode.
test() {
	MODE="run"
	PROJECT=""
	case "$1" in
	unit | integration)
		PROJECT="$1"
		shift
		;;
	esac

	if [ "$1" = "-w" ] || [ "$1" = "--watch" ]; then
		MODE="watch"
		shift
	fi

	case "${PROJECT}" in
	unit) set -- --project unit-node --project unit-browser "$@" ;;
	integration) set -- --project integration "$@" ;;
	esac

	if [ "${MODE}" = "watch" ]; then
		echo "Running vitest in watch mode..."
		vitest "$@"
	else
		echo "Running vitest..."
		vitest run "$@"
	fi
}

# Runs typecheck, lint, and the full test suite.
validate() {
	typecheck
	lint
	test
}

# Removes installed dependencies and build artifacts.
clean() {
	rm -rf node_modules dist
}

# Builds, pushes, and deploys the container image to Google Cloud Run.
deploy() {
	setup_env "$@"

	build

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
		--service-account "${SERVICE_ACCOUNT}" \
		--port "3000" \
		--max-instances "10" \
		--concurrency "80" \
		--cpu "1" \
		--memory "512Mi" \
		--update-env-vars "GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}" \
		${DEPLOY_FLAGS}
}

# Exports GCP deployment and image variables for the requested environment.
setup_env() {
	export NAME=$(jq -r ".name" package.json)
	export VERSION=$(jq -r ".version" package.json | tr "." "-")

	if [ "$1" = "prod" ]; then
		export GOOGLE_CLOUD_PROJECT="<CHANGE_ME>"
		export REGION="europe-west3"
		export SERVICE_ACCOUNT="<CHANGE_ME>@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
		# e.g. "--allow-unauthenticated"
		export DEPLOY_FLAGS=""
	elif [ "$1" = "dev" ] || [ "$1" = "docker" ]; then
		export GOOGLE_CLOUD_PROJECT="<CHANGE_ME>"
		export REGION="europe-west3"
		export SERVICE_ACCOUNT="<CHANGE_ME>@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
		# e.g. "--allow-unauthenticated"
		export DEPLOY_FLAGS=""
	else
		echo "Unknown environment specified. Possible values: <prod|dev|docker>"
		exit 1
	fi

	export ARTIFACT_REPO="${REGION}-docker.pkg.dev"
	export IMAGE_TAG="${ARTIFACT_REPO}/${GOOGLE_CLOUD_PROJECT}/docker/${NAME}:${VERSION}"
}

# Prints available Taskfile commands and usage information.
help() {
	echo "Usage: $0 <command>"
	echo
	echo "Commands:"
	echo "  start dev          Start development server"
	echo "  start docker       Build and run production container locally"
	echo "  build              Build for production"
	echo "  format             Format code"
	echo "  lint               Lint code"
	echo "  typecheck          Run TypeScript type checking"
	echo "  test [unit|integration] [-w|--watch]"
	echo "                     Run tests"
	echo "  validate           Validate code (typecheck + lint + test)"
	echo "  clean              Clean temporary files/directories"
	echo "  deploy <dev|prod>  Deploy to Cloud Run"
	echo "  setup_env <prod|dev|docker>"
	echo "                     Setup environment variables for deployment"
	echo "  help               Show help"
	echo
}

# END tasks
# //////////////////////////////////////////////////////////////////////////////

${@:-help}
