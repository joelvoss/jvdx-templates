#!/bin/bash

set -e
PATH=./node_modules/.bin:$PATH

export NEXT_TELEMETRY_DISABLED=1

# //////////////////////////////////////////////////////////////////////////////
# START tasks

start() {
	setup_env "$1"

	if [ "$1" = "prod" ]; then
		export NODE_ENV=production
		exec node standalone/server.js

	elif [ "$1" = "dev" ]; then
		export NODE_ENV=development
		next dev

	elif [ "$1" = "docker" ]; then
		docker build --tag "${IMAGE_TAG}" .
		docker run -it --rm \
			-v "${HOME}/.config/gcloud/application_default_credentials.json:/gcp/creds.json:ro" \
			-e GOOGLE_APPLICATION_CREDENTIALS="/gcp/creds.json" \
			-p 3000:3000 \
			"${IMAGE_TAG}"

	else
		echo "Unknown environment specified. Possible values: <prod|dev|docker>"
		exit 1
	fi
}

format() {
	biome check \
    --formatter-enabled=true \
		--assist-enabled=true \
    --linter-enabled=false \
    --write \
    ./src ./tests $*
}

lint() {
	# NOTE: Use --fix to auto-fix linting errors
	biome lint \
		./src ./tests $*
}

typecheck() {
	next typegen && tsc --noEmit
}

test() {
	case $1 in
		"unit")
			if [ "$2" == "-w" ] || [ "$2" == "--watch" ]; then
				echo "Running unit tests in watch mode..."
				vitest ${@:3}
			else
				echo "Running unit tests..."
				vitest run ${@:3}
			fi
			;;
		"e2e")
			echo "Running end-to-end tests..."
			playwright test ${@:2}
			# NOTE: Clean up after e2e tests
			rm -rf test-results dist
			;;
		*)
			echo "Unkown test type: $1"
			echo "Use 'unit' or 'e2e' as argument to run specific tests."
			exit 1
			;;
	esac
}

validate() {
	lint
	typecheck
	test unit
	test e2e
}

clean() {
	rm -rf dist standalone .swc .next node_modules tmp $*
}

build() {
	rm -rf dist standalone

	next build

	cp -r dist/standalone standalone
	cp -r public standalone
	cp -r dist/static standalone/dist

	rm -rf dist
}

deploy() {
	setup_env $*

	build

	# NOTE(joel): Build and push docker container into Artifact Registry
	gcloud -q --verbosity="error" auth configure-docker "${ARTIFACT_REPO}"
	docker build --platform linux/amd64 --tag "${IMAGE_TAG}" .
	docker push "${IMAGE_TAG}"

	# NOTE(joel): Deploy to Cloud Run
	gcloud -q run deploy "${NAME}" \
		--platform="managed" \
		--project="${GOOGLE_CLOUD_PROJECT}" \
		--region="${REGION}" \
		--service-account="${SERVICE_ACCOUNT}" \
		--image="${IMAGE_TAG}" \
		--port="3000" \
		--max-instances="${CR_MAX_INSTANCES}" \
		--concurrency="${CR_CONCURRENCY}" \
		--cpu="${CR_CPU}" \
		--memory="${CR_MEMORY}" \
		--update-env-vars="GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}" \
		${DEPLOY_FLAGS}
}

setup_env() {
	export NAME=$(jq -r ".name" package.json)
	export VERSION=$(jq -r ".version" package.json | tr "." "-")

	case $1 in
		"prod")
			export GOOGLE_CLOUD_PROJECT="<CHANGE_ME>"
			export REGION="europe-west3"
			export AR_REPO="docker"
			export SERVICE_ACCOUNT="<CHANGE_ME>@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
			export CR_MAX_INSTANCES="10"
			export CR_CONCURRENCY="80"
			export CR_CPU="1"
			export CR_MEMORY="512Mi"
			# e.g. "--allow-unauthenticated" for public services
			export DEPLOY_FLAGS=""
			;;
		"dev"|"docker")
			export GOOGLE_CLOUD_PROJECT="<CHANGE_ME>"
			export REGION="europe-west3"
			export AR_REPO="docker"
			export SERVICE_ACCOUNT="<CHANGE_ME>@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
			export CR_MAX_INSTANCES="10"
			export CR_CONCURRENCY="80"
			export CR_CPU="1"
			export CR_MEMORY="512Mi"
			# e.g. "--allow-unauthenticated" for public services
			export DEPLOY_FLAGS=""
			;;
		*)
			echo "Unknown environment specified. Possible values: <prod|dev|docker>"
			exit 1
			;;
	esac

	export ARTIFACT_REPO="${REGION}-docker.pkg.dev"
	export IMAGE_TAG="${ARTIFACT_REPO}/${GOOGLE_CLOUD_PROJECT}/${AR_REPO}/${NAME}:${VERSION}"
}

help() {
	echo "Available tasks:"
	echo " ↪ start prod    Start production server (requires build)"
	echo " ↪ start dev     Start development server"
	echo " ↪ start docker  Build and run Docker image locally"
	echo " ↪ format        Format code (Biome)"
	echo " ↪ lint          Lint code (Biome))"
	echo " ↪ typecheck     Typecheck code (TypeScript)"
	echo " ↪ test          Run tests (Vitest)"
	echo " ↪ validate      Run all validation checks"
	echo " ↪ clean         Clean up temporary files and directories"
	echo " ↪ build         Build production assets (output to 'dist/standalone')"
	echo " ↪ deploy        Deploy to Cloud Run (includes build)"
	echo " ↪ setup_env     Set up environment variables for deployment"
	echo " ↪ help          Show this help message"
	echo
}

# END tasks
# //////////////////////////////////////////////////////////////////////////////

${@:-help}
