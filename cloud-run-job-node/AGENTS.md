# AGENTS.md

- **Tasks**: Use `./Taskfile.sh` (`./Taskfile.sh help`). Run `format` and
  `validate` after edits (`validate` skips `format`).
- **Entrypoint & cleanup**: Keep job logic in `main()` (throw on error) and
  process wiring (signals, exit code, task context) in `run()`. Terminate
  clients (e.g. `Firestore.close()`) in `main()`'s `finally` and `run()`'s
  `SIGTERM`/`SIGINT` handler so tasks do not hang.
- **Logging**: Use `logger` (`~/lib/logger`), not `console.*`, to preserve
  Cloud Logging JSON `severity` and `AsyncLocalStorage` task context.
- **Dependencies**: Pin exact versions in `package.json` and sync
  `package-lock.json`. Runtime packages must be in `dependencies`
  (`vite.config.ts` externalizes them into `dist/package.json` for
  `Dockerfile`'s `npm ci --omit=dev`).
- **Container**: `.dockerignore` is an allowlist matching `Dockerfile` `COPY`s;
  add new build-time files to both. Runtime is distroless nonroot (no shell)
  with `CMD [ "index.js" ]`; keep `package.json` `module` at `./dist/index.js`.
- **Node & releases**: Keep Node `26` aligned across `package.json`,
  `Dockerfile`, and `.github/workflows/{validate,release}.yml`. Use Conventional
  Commits (`release.yml` runs `semantic-release` on `main`, setting
  `package.json` `version` for image tags).

## Before Production (delete once done)

- [ ] Replace GCP placeholders in `Taskfile.sh` (`setup_env`; split `dev`/`prod`
  if projects differ) and `.github/workflows/deploy.yml` (`<PROJECT_NUMBER>`,
  `<POOL>`, `<PROVIDER>`, `<CHANGE_ME>`, `<PROJECT_ID>`); keep env names aligned
  with `deploy.yml` tag triggers.
- [ ] Replace `package.json` metadata (`name` becomes the Cloud Run Job and
  Docker image name in `Taskfile.sh`; keep it unscoped) and the example `books`
  code (`src/adapters/firestore.ts`, `src/index.ts`).
- [ ] Review Cloud Run Job flags and configure required env vars/secrets in
  `Taskfile.sh`.
