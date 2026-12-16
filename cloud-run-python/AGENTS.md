# AGENTS.md

Use `./Taskfile.sh` for routine tasks (`./Taskfile.sh validate` runs `mypy`,
`ruff`, and `pytest`).

## Constraints & Pitfalls

- **Logging**: `src/main.py` sets `disable_existing_loggers: True` with no root
  logger; log via `logging.getLogger("app")` (or `"app.*"`), not `__name__`, so
  records emit as Cloud Logging JSON on stdout.
- **Docker & Lockfile**: `.dockerignore` is an allowlist (`pyproject.toml`,
  `uv.lock`, `.python-version`, `src/**`); add any new runtime files outside
  `src/` to both `.dockerignore` and `Dockerfile`. `Dockerfile` runs
  `uv sync --frozen`, so keep `uv.lock` synced with `pyproject.toml`.
- **Python Version**: Keep `3.13` aligned across `.python-version`,
  `pyproject.toml` (`requires-python`, `tool.ruff.target-version`), and
  `Dockerfile` (`python:3.13-slim-trixie`, `distroless/python3-debian13`, and
  hardcoded `PYTHONPATH`); GitHub Actions reads `.python-version`.
- **Deploy & Releases**: `.github/workflows/deploy.yml` deploys `dev-*` /
  `prod-*` tags directly without running `validate`. Commits to `main` must use
  Conventional Commits for `.github/workflows/release.yml` (`semantic-release`).

## Before Going to Production

Delete this checklist once addressed:

- [ ] Replace GCP placeholders in `Taskfile.sh` (`setup_env`:
  `GOOGLE_CLOUD_PROJECT`, `SERVICE_ACCOUNT`; split `dev`/`prod` if separate)
  and `.github/workflows/deploy.yml` (`workload_identity_provider`,
  `service_account`), keeping `dev`/`prod` aligned.
- [ ] Replace template metadata: `name`/`description` in `pyproject.toml`
  (`Taskfile.sh` parses `^name =` for the Cloud Run service and image name) and
  `NAME` in `src/settings.py`.
- [ ] Replace the sample `books` route and adapter (`src/routes/books.py`,
  `src/adapters/firestore.py`) with domain logic.
- [ ] Review `DEPLOY_FLAGS` in `Taskfile.sh` (`""` / private by default) and
  `CORS_ORIGINS` in `src/settings.py` (`["*"]` by default).
