# AGENTS.md

Use `./Taskfile.sh` for all tasks and run `./Taskfile.sh validate` to verify.

## Constraints & Invariants

- **CSRF & Security**: `requestMutationGuard` (`src/start.ts`) blocks non-`GET`
  server functions (`403`) unless `Origin` matches and `x-app-csrf` reflects
  `__app_csrf` (`src/lib/cookies.ts`). Keep `requestMutationGuard` and
  `createSecurityHeaders` (`src/express-server.ts`) intact.
- **Logging**: Use `logger` (`src/lib/logger.ts`) for server logs to preserve
  Cloud Logging JSON severity and shared Express/SSR trace context.
- **Locales**: Changing locales in `src/lib/i18n/config.ts` also requires
  updating `optimizeLocalesPlugin` in `vite.config.ts` (else React Aria strips
  client locale strings).
- **Node 26**: Keep `26` aligned across `package.json` (`engines.node`),
  `Dockerfile`, `vite.config.ts` (`target: "node26"`), and
  `.github/workflows/*.yml`.
- **Deps & Releases**: Pin exact versions in `package.json` and sync
  `package-lock.json` (`Dockerfile` runs `npm ci --only=production`). Use
  Conventional Commits for `semantic-release`.

## Before Production

Delete this checklist once addressed:

- [ ] Replace GCP placeholders in `Taskfile.sh` (`setup_env`) and
  `.github/workflows/deploy.yml` (`workload_identity_provider`,
  `service_account`); keep `dev`/`prod` envs and `dev-*`/`prod-*` tags aligned.
- [ ] Set `SESSION_SECRET` (`>= 32` chars, not dev fallback) on Cloud Run; prod
  startup fails fast without it (never set `ALLOW_DEFAULT_SESSION_SECRET=true`).
- [ ] Review Cloud Run flags in `Taskfile.sh` (deploys private unless
  `--allow-unauthenticated` is added to `DEPLOY_FLAGS`).
- [ ] Replace example `books` (`src/features/books/`,
  `src/routes/{-$locale}/books/`, Firestore collections `books`/`book_isbns`).
- [ ] Replace template metadata: `package.json` (`name`, `author`),
  `public/favicon.*`, add `public/og-image.png`, and update `siteUrl`, `author`,
  and translations in `src/routes/__root.tsx` and `src/translations/`.
