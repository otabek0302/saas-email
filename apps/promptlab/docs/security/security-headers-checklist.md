# Security Headers Checklist (TR-NFR-17)

Owner: Security / DevOps lead
Verified on: every release candidate; nightly in CI via OWASP ZAP baseline
Sources of truth: Caddy `infra/compose/production.yml` + Next.js
`middleware.ts` + NestJS global headers in `apps/api/src/bootstrap/headers.ts`

All headers below are verified against `https://app.trypromptlab.com`,
`https://api.trypromptlab.com`, and `https://admin.trypromptlab.com`.

## Required headers

| Header                          | Required value                                                                                                   | Verified on        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------ |
| `Strict-Transport-Security`     | `max-age=63072000; includeSubDomains; preload`                                                                   | all hosts          |
| `Content-Security-Policy`       | See [CSP policy](#content-security-policy) below                                                                 | web + admin        |
| `X-Content-Type-Options`        | `nosniff`                                                                                                        | all hosts          |
| `X-Frame-Options`               | `DENY`                                                                                                           | all hosts          |
| `Referrer-Policy`               | `strict-origin-when-cross-origin`                                                                                | all hosts          |
| `Permissions-Policy`            | `camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com")`                               | all hosts          |
| `Cross-Origin-Opener-Policy`    | `same-origin`                                                                                                    | web + admin        |
| `Cross-Origin-Embedder-Policy`  | `credentialless` (relaxed from `require-corp` so we can embed Stripe + Cloudinary)                               | web + admin        |
| `Cross-Origin-Resource-Policy`  | `same-site`                                                                                                      | all hosts          |
| `Access-Control-Allow-Origin`   | Echo only allowlisted origins; never `*` on API                                                                  | api                |
| `Cache-Control` (auth pages)    | `no-store, no-cache, must-revalidate, private`                                                                   | web auth flows     |

## Content Security Policy

The web app ships a CSP with nonces per request. Caddy is the **wrap** —
the actual policy is generated in `apps/web/middleware.ts` so we can
emit a per-request nonce.

```
default-src 'self';
script-src 'self' 'nonce-<RANDOM>' https://js.stripe.com https://m.stripe.network;
style-src 'self' 'nonce-<RANDOM>' 'unsafe-inline';
img-src 'self' data: blob: https://res.cloudinary.com https://*.gstatic.com;
font-src 'self' data:;
connect-src 'self' https://api.trypromptlab.com https://o*.ingest.sentry.io https://api.stripe.com;
frame-src https://js.stripe.com https://hooks.stripe.com;
form-action 'self' https://checkout.stripe.com;
frame-ancestors 'none';
base-uri 'self';
object-src 'none';
upgrade-insecure-requests;
report-uri https://o*.ingest.sentry.io/api/<project>/security/?sentry_key=<key>;
```

CSP is enforced in production. Staging runs in `Content-Security-Policy-Report-Only`
for 7 days after any change before promotion to enforce.

## Verification matrix

| Method                          | Cadence       | Where                                                                  |
| ------------------------------- | ------------- | ---------------------------------------------------------------------- |
| Manual `curl -I`                | pre-launch    | run `infra/scripts/health-check.sh --headers`                          |
| Mozilla Observatory             | weekly        | https://observatory.mozilla.org/analyze/app.trypromptlab.com           |
| securityheaders.com             | weekly        | target A+ rating                                                       |
| OWASP ZAP baseline              | nightly       | `.github/workflows/security.yml`                                       |
| Playwright E2E                  | every PR      | `apps/web/e2e/flows/*.spec.ts` checks `Strict-Transport-Security`      |

## Acceptance gates

- [ ] All headers above present on every host
- [ ] CSP fires zero violations during full E2E suite on staging
- [ ] Mozilla Observatory grade ≥ A
- [ ] securityheaders.com grade ≥ A
- [ ] No `Server:` or `X-Powered-By:` headers leak
- [ ] `Set-Cookie` flags: `Secure; HttpOnly; SameSite=Lax`
- [ ] CORS allowlist excludes wildcards in production
- [ ] HSTS preload registration submitted (https://hstspreload.org)

## Drift detection

A lightweight cron job (`infra/scripts/health-check.sh --headers --strict`)
hits all four hostnames every 10 minutes and pages on-call if any header is
missing or downgraded. Better Stack tracks the result.
