# cloud-run-python

A FastAPI Cloud Run service template managed with `uv`.

## Requirements

- Python 3.13+
- [`uv`](https://docs.astral.sh/uv/)
- Docker for local container smoke tests

## Development

Validate the template:

```shell
./Taskfile.sh validate
```

Run the service locally in development mode:

```shell
./Taskfile.sh start dev
```

Run the service in production mode locally:

```shell
./Taskfile.sh start prod
```

Run the Docker image build:

```shell
docker build .
```

Update Python dependencies (alongside monthly Dependabot PRs configured in
`.github/dependabot.yml`):

```shell
./Taskfile.sh update_dependencies
```

## Environment Variables

Configured via `Settings` in `src/settings.py`:

- `PYTHON_ENV`: `"development"` or `"production"` (defaults to `"development"`).
- `GOOGLE_CLOUD_PROJECT` (with `PROJECT` fallback): GCP project ID used for
  Cloud Logging trace correlation and Cloud Run deployment.
- `HOST`: Bind address (defaults to `"0.0.0.0"`).
- `PORT`: HTTP port listened on by Uvicorn (defaults to `3000`; `Dockerfile`
  sets `ENV PORT=3000`).
- `WORKERS`: Number of Uvicorn worker processes (defaults to `1`).
- `CORS_ORIGINS`: JSON list of allowed CORS origins (defaults to `["*"]`,
  without credentials).

## Deployment

Set the `<CHANGE_ME>` placeholder values in `Taskfile.sh` (`setup_env`:
`GOOGLE_CLOUD_PROJECT`, `SERVICE_ACCOUNT`, and `DEPLOY_FLAGS` if needed) and
`.github/workflows/deploy.yml`, then deploy manually with:

```shell
./Taskfile.sh deploy prod
```

Services deploy private by default (`DEPLOY_FLAGS=""`) on port `3000` with
`--update-env-vars "GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT}"`. Set
`DEPLOY_FLAGS="--allow-unauthenticated"` in `Taskfile.sh` (`setup_env`) for
publicly accessible services.

Or push a `dev-*` / `prod-*` tag to trigger automated Cloud Run deployment via
`.github/workflows/deploy.yml`, which runs `./Taskfile.sh deploy <dev|prod>`
directly (CI validation runs separately in `.github/workflows/validate.yml`).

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
`CHANGELOG.md`, `pyproject.toml`, and `uv.lock` via `uv version --no-sync`,
commits the changes with `[skip ci]`, pushes a version tag, and creates a
GitHub Release.

## License

[MIT](./LICENSE)
