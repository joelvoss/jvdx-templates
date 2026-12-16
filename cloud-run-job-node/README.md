# cloud-run-job-node

A Cloud Run Job template written in Node.js.

## Requirements

- Node.js 26+
- Docker for local container smoke tests
- Bash and `jq` for `Taskfile.sh`
- Google Cloud CLI (`gcloud`) for Cloud Run deployment and execution

## Development

Validate the template (typecheck, lint, and tests):

```shell
./Taskfile.sh validate
```

Build the production bundle:

```shell
./Taskfile.sh build
```

Run the job locally in development mode:

```shell
./Taskfile.sh start dev
```

Run the built job locally:

```shell
./Taskfile.sh start prod
```

Or run the container locally with Application Default Credentials:

```shell
./Taskfile.sh start docker
```

## Environment Variables

- `CLOUD_RUN_TASK_INDEX`, `CLOUD_RUN_TASK_ATTEMPT`: Set automatically by Cloud
  Run Jobs (default to `0` locally) and attached to every log entry via
  `logger.withContext`.
- `GOOGLE_CLOUD_PROJECT`: Optional GCP project ID passed to Cloud Run Jobs on
  deployment (`--update-env-vars`).
- `GOOGLE_APPLICATION_CREDENTIALS`: Path to a service account or ADC JSON file
  (mounted automatically by `./Taskfile.sh start docker`).

## Deployment

Before deploying, replace the `<CHANGE_ME>` placeholders in `setup_env` inside
`Taskfile.sh` (`GOOGLE_CLOUD_PROJECT`, `SERVICE_ACCOUNT`, and `DEPLOY_FLAGS` if
needed) and in `.github/workflows/deploy.yml` (`workload_identity_provider`,
`service_account`).

Deploy manually with:

```shell
./Taskfile.sh deploy dev
```

Or push a `dev-*` / `prod-*` tag to trigger automated Cloud Run Job deployment
via `.github/workflows/deploy.yml`.

Before deploying, ensure the following are in place:

- `gcloud`, Bash, and `jq` are installed; the intended deployer account is
  authenticated.
- The project exists, has billing enabled, and has these APIs enabled:
  - `run.googleapis.com`
  - `artifactregistry.googleapis.com`
  - `firestore.googleapis.com`
- The `europe-west3/docker` Artifact Registry repository exists.
- The runtime service account exists and has `roles/datastore.user`.
- The deployer has `roles/run.developer`, `roles/iam.serviceAccountUser` on the
  runtime service account, and `roles/artifactregistry.reader` on the image
  repository.
- A Firestore database exists.

Run the deployed job:

```shell
./Taskfile.sh execute dev
```

## Releases

Releases are cut manually via the **Release** GitHub Actions workflow
(`.github/workflows/release.yml`), which runs `semantic-release` against `main`
(configured in `.releaserc.json`).

1. Make sure commits merged into `main` follow
   [Conventional Commits](https://www.conventionalcommits.org/) (`fix:` for a
   patch release, `feat:` for a minor release, `BREAKING CHANGE:` or `!` for a
   major release).
2. Run the workflow on `main` from the GitHub **Actions** tab (**Release → Run
   workflow**) or with the GitHub CLI:

   ```shell
   gh workflow run release.yml --ref main
   ```

The workflow determines the next version from the commit history, updates
`CHANGELOG.md`, `package.json`, and `package-lock.json`, commits the changes
with `[skip ci]`, pushes a version tag, and creates a GitHub Release
(`npmPublish` is `false`, so it does not publish to npm).

## License

[MIT](./LICENSE)
