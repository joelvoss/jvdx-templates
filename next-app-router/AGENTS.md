# AGENTS.md

Use `./Taskfile.sh` for routine tasks (`./Taskfile.sh validate` runs lint,
typecheck, unit, and e2e).

## Invariants & Gotchas

- **API routes**: `withCsrf` and `withLocale` (`src/proxy.ts`) bypass `/api`
  and `/api/*`. Wrap `/api/*` Route Handlers in `createApiHandler`
  (`src/lib/api-handler.ts`) for CSRF, CORS, `allowedMethods`, and GCP trace
  context.
- **Host checks**: Use `getHost` (`src/lib/api-handler.ts`), which reads `Host`
  (preserved by Cloud Run); never trust client-spoofable `x-forwarded-host`.
- **Public assets**: `src/proxy.ts` (`config.matcher`) excludes root `public/`
  files by name; add new ones (e.g. `og-image.png`) there or `withLocale` will
  intercept them.
- **Standalone build**: `Dockerfile` copies pre-built `./standalone`
  (`.dockerignore` ignores everything else); run `./Taskfile.sh build` before
  `./Taskfile.sh start prod` or `start docker`.
- **Logging**: Use `log` (`src/lib/logger.ts`) for structured Cloud Logging
  JSON, and `withTraceContext` for trace correlation outside
  `createApiHandler`.
- **Versions & commits**: Pin exact versions in `package.json` with
  `package-lock.json` in sync; keep Node `26` aligned across `package.json`,
  `Dockerfile`, and `.github/workflows/`; use Conventional Commits for
  `semantic-release` (`.github/workflows/release.yml`).

## Before Production (Delete Once Done)

- [ ] Replace GCP placeholders in `Taskfile.sh` (`setup_env`) and
  `.github/workflows/deploy.yml` (`workload_identity_provider`,
  `service_account`), keeping `dev`/`prod` aligned with `dev-*`/`prod-*` tags.
- [ ] Review Cloud Run flags in `Taskfile.sh` (`CR_*`; `DEPLOY_FLAGS=""` is
  private by default; add `--allow-unauthenticated` only if public).
- [ ] Add required runtime env vars to `REQUIRED_PRODUCTION_ENV_VARS` in
  `src/instrumentation-node.ts` (checked only on production Node startup, not
  `next build`).
- [ ] Replace demo code: `src/app/books/`, `src/db/file-system-db.ts`
  (ephemeral JSON file with artificial delays), and `src/db/github.ts`
  (`src/app/page.tsx`).
- [ ] Replace template metadata: `package.json` (`name`, `author`),
  `public/favicon.ico`, `public/logo.svg`, `src/locales/*.json`,
  `src/app/robots.txt` (`Disallow: /`), and `src/app/layout.tsx` (`title`,
  `description`, `url`, `<CHANGE_ME>` author, plus missing
  `public/og-image.png`).
