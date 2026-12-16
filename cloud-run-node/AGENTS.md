# AGENTS.md

## Constraints

- **Tasks**: Use `./Taskfile.sh` (`./Taskfile.sh help`). Run
  `./Taskfile.sh format` and `./Taskfile.sh validate` after edits.
- **Health probe & port**: Cloud Run probes in `Taskfile.sh` hit `GET /` on port
  `3000`; keep `src/index.ts` and `Dockerfile` aligned.
- **Logging & tracing**: Use `logger` (`src/lib/logger.ts`), not `console.*`.
  Keep `loggerMiddleware()` before `traceMiddleware()` (isolates per-request
  `AsyncLocalStorage` trace context) and `shutdownTracing()` on
  `SIGTERM`/`SIGINT` (flushes spans on exit).
- **OTEL sidecar**: After editing `config/otel-collector-config.yaml`, run
  `./Taskfile.sh validate_otel` (requires Docker; runs in CI) and bump
  `OTEL_COLLECTOR_CONFIG_VERSION` in `Taskfile.sh` so `deploy` uses a new tag.
- **Dependencies & bundling**: `vite.config.ts` externalizes `package.json`
  `dependencies` for `Dockerfile`'s `npm ci --omit=dev`. Put runtime packages in
  `dependencies`, pin exact versions, and keep `package-lock.json` in sync.
- **Node version**: Keep Node `26` aligned in `package.json`, `Dockerfile`, and
  `.github/workflows/{validate,release}.yml`.
- **Commits**: Use Conventional Commits (`feat:`, `fix:`, `BREAKING CHANGE:`)
  for `semantic-release` (`.github/workflows/release.yml`).

## Before Production

Delete this checklist once addressed:

- [ ] Replace GCP placeholders in `Taskfile.sh` (`setup_env`) and
  `.github/workflows/deploy.yml` (`workload_identity_provider`,
  `service_account`), keeping `dev`/`prod` aligned with `dev-*`/`prod-*` tags.
- [ ] Update `package.json` (`name`, `description`, `author`; `name` sets the
  Cloud Run service, image path, and `OTEL_SERVICE_NAME`) and the
  `'cloud-run-node'` fallback in `src/lib/trace.ts`.
- [ ] Replace the sample `books` route and adapter (`src/routes/books.ts`,
  `src/adapters/firestore.ts`) with domain logic.
- [ ] Review Cloud Run resources/scaling and `DEPLOY_FLAGS` in `Taskfile.sh`
  (private by default; add `--allow-unauthenticated` only if public).
