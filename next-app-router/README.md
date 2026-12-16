# next-app-router

A Google Cloud Run service template built with Next.js App Router, React 19,
React Aria Components, and Tailwind CSS v4.

## Requirements

- Node.js 26+
- POSIX shell (`bash`) and `jq` for `Taskfile.sh`
- Playwright Chromium (`npx playwright install --with-deps chromium`) for
  browser unit tests and E2E tests
- Docker for local container runs and image builds
- Google Cloud CLI (`gcloud`)

## Development

Validate the template (lint, typecheck, unit tests, and E2E tests):

```shell
./Taskfile.sh validate
```

Run the development server on `http://localhost:3000`:

```shell
./Taskfile.sh start dev
```

Run individual checks or test suites:

```shell
./Taskfile.sh lint
./Taskfile.sh format
./Taskfile.sh typecheck
./Taskfile.sh test unit
./Taskfile.sh test e2e
```

Build the standalone production bundle into `standalone/` and run it locally in
Docker:

```shell
./Taskfile.sh build
./Taskfile.sh start docker
```

## Deployment

Before deploying, replace the `<CHANGE_ME>` placeholders in `setup_env()` inside
`Taskfile.sh` (`GOOGLE_CLOUD_PROJECT`, `SERVICE_ACCOUNT`, and `DEPLOY_FLAGS` if
needed) and `.github/workflows/deploy.yml` (`workload_identity_provider`,
`service_account`). Services deploy privately by default (`DEPLOY_FLAGS=""`);
set `DEPLOY_FLAGS="--allow-unauthenticated"` in `Taskfile.sh` only if the
service should accept unauthenticated public traffic.

Build, push, and deploy to `<dev|prod>`:

```shell
./Taskfile.sh deploy prod
```

Or push a `dev-*` / `prod-*` tag to trigger automated Cloud Run deployment via
`.github/workflows/deploy.yml`.

## Security & Logging

- **Security Headers**: `next.config.ts` applies hardened HTTP headers including
  `Referrer-Policy: no-referrer`, `X-DNS-Prefetch-Control: off`,
  `X-Frame-Options: DENY`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`,
  and `Cross-Origin-Resource-Policy`. In production (`NODE_ENV=production`),
  `Content-Security-Policy` omits `'unsafe-eval'`, restricts `connect-src` to
  `'self'`, and enables `Strict-Transport-Security`.
- **CSRF & Proxy Headers**: `withCsrf` (`src/lib/csrf-middleware.ts`) and
  `createApiHandler` (`src/lib/api-handler.ts`) validate `Sec-Fetch-Site` and
  `Origin` against `getHost(request)` using the `Host` header directly (Cloud
  Run preserves `Host`, whereas client-supplied `x-forwarded-host` is not
  trusted).
- **Cloud Logging**: `log` (`src/lib/logger.ts`) emits Google Cloud Logging
  JSON (`INFO`, `WARNING`, `ERROR`) with optional context objects, e.g.
  `log.info('message', { key: 'value' })`. Server handlers wrapped with
  `createApiHandler` or `withTraceContext` correlate logs with
  `logging.googleapis.com/trace`, `spanId`, and `trace_sampled` from
  `traceparent` or `x-cloud-trace-context` when `GOOGLE_CLOUD_PROJECT` is set.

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
