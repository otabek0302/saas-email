import { NextResponse, type NextRequest } from 'next/server';

/**
 * Auth-aware middleware.
 *
 * Routes the guard:
 *  - `(public)` routes pass through unauthenticated
 *  - `(dashboard)` / `(profile)` routes redirect to `/sign-in` when no session cookie is present
 *  - `(dashboard)` / `(profile)` routes redirect to `/verify-email?email=<email>&pending=1`
 *    when the user is signed-in but the JWT carries `email_verified: false`
 *  - `(dashboard)` routes redirect to `/trial-expired` when the JWT carries
 *    `plan_status: 'expired'` (or the legacy `trial_status: 'expired'`).
 *    `/trial-expired`, `/billing`, `/pricing`, `/profile/*`, `/sign-out`
 *    are allow-listed so the user can still take action.
 *
 * JWT signature verification is intentionally NOT performed here — that is the
 * responsibility of the NestJS auth guard on every API route. Middleware only
 * reads the payload claims for routing decisions. A forged JWT that bypasses
 * middleware still cannot reach protected API data.
 */

const SESSION_COOKIE = 'promptlab_access_token';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/profile',
  '/inbox',
  '/integrations',
  '/billing',
  '/exports',
  '/settings',
  '/onboarding',
];
const ADMIN_PREFIXES = ['/admin'];
const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

/**
 * Routes that are gated when the workspace's trial has expired. The user
 * cannot use the parser features until they upgrade or stay on Free.
 *
 * Matched as prefixes (so /inbox, /inbox/123, /settings/notifications all
 * match). `/settings/profile` and `/settings/security` are explicit
 * exceptions — they let an expired-trial user still rotate their password
 * or close their account.
 */
const LOCKDOWN_PREFIXES = [
  '/inbox',
  '/data',
  '/exports',
  '/rules',
  '/integrations',
  '/settings',
] as const;

const LOCKDOWN_SETTINGS_EXCEPTIONS = [
  '/settings/profile',
  '/settings/security',
] as const;

/**
 * Routes that an expired-trial user MUST still be able to reach. Match by
 * prefix to cover nested routes (e.g. `/billing/return`).
 */
const LOCKDOWN_ALLOWLIST = [
  '/trial-expired',
  '/pricing',
  '/billing',
  '/profile',
  '/sign-out',
] as const;

/**
 * Decode a JWT payload without verifying the signature.
 * Returns null if the token is malformed or the payload cannot be parsed.
 */
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payloadB64 = parts[1];
    if (!payloadB64) return null;
    // atob is available in Edge Runtime (Next.js middleware target).
    const padded = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = atob(padded);
    return JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Detect trial-expired state from the JWT claims with two fallbacks:
 *
 *   1. `plan_status === 'expired'` (canonical claim, set by API)
 *   2. Legacy `trial_status === 'expired'` (older API versions)
 *   3. Derived: `plan === 'trial' && trial_ends_at < now`
 *      (defensive — covers tokens issued just before the API sweep ran)
 */
function isTrialExpired(claims: Record<string, unknown>): boolean {
  if (claims['plan_status'] === 'expired') return true;
  if (claims['trial_status'] === 'expired') return true;
  const plan = claims['plan'];
  const trialEndsAt = claims['trial_ends_at'];
  if (plan === 'trial' && typeof trialEndsAt === 'string') {
    const parsed = Date.parse(trialEndsAt);
    if (!Number.isNaN(parsed) && parsed < Date.now()) {
      return true;
    }
  }
  return false;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some((p) => matchesPrefix(pathname, p));
  const isAdmin = ADMIN_PREFIXES.some((p) => matchesPrefix(pathname, p));

  // `/trial-expired` lives inside the (dashboard) route group on disk but
  // the App Router collapses that — pathname comes in as `/trial-expired`.
  // We need to treat it as a "needs JWT" route so the page can read
  // useSession()-derived state, but NOT route into the trial-expired gate
  // recursively. We mark it protected here and allow-list it below.
  const isTrialExpiredRoute = matchesPrefix(pathname, '/trial-expired');
  const isLockdownAllowed = LOCKDOWN_ALLOWLIST.some((p) =>
    matchesPrefix(pathname, p),
  );

  if (!isProtected && !isAdmin && !isTrialExpiredRoute && !isLockdownAllowed) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE);

  // No session cookie at all — redirect to sign-in (only for actually
  // protected routes; public allow-listed paths fall through unchanged).
  if (!sessionCookie) {
    if (!isProtected && !isAdmin && !isTrialExpiredRoute) {
      return NextResponse.next();
    }
    const signin = new URL('/sign-in', request.url);
    signin.searchParams.set('next', pathname);
    return NextResponse.redirect(signin);
  }

  // Decode the JWT to check email_verified + plan_status claims.
  const claims = decodeJwtPayload(sessionCookie.value);

  // Malformed token — treat as unauthenticated for protected routes only.
  if (!claims) {
    if (!isProtected && !isAdmin && !isTrialExpiredRoute) {
      return NextResponse.next();
    }
    const signin = new URL('/sign-in', request.url);
    signin.searchParams.set('next', pathname);
    return NextResponse.redirect(signin);
  }

  // Signed-in but email not verified — redirect to /verify-email gate.
  // Allow /verify-email itself to pass through (it is not in PROTECTED_PREFIXES
  // so it never reaches this branch, but guard defensively anyway).
  if (claims['email_verified'] === false) {
    const verifyUrl = new URL('/verify-email', request.url);
    if (typeof claims['email'] === 'string') {
      verifyUrl.searchParams.set('email', claims['email']);
    }
    verifyUrl.searchParams.set('pending', '1');
    return NextResponse.redirect(verifyUrl);
  }

  // /admin/* requires ADMIN or SUPER_ADMIN role.
  if (isAdmin) {
    const role = typeof claims['role'] === 'string' ? claims['role'] : '';
    if (!ADMIN_ROLES.has(role)) {
      const dashboard = new URL('/dashboard', request.url);
      return NextResponse.redirect(dashboard);
    }
  }

  // ─── Trial-expired lockdown ────────────────────────────────────
  // Block /inbox, /data, /exports, /rules, /integrations, /settings/*
  // (except /settings/profile, /settings/security) when the JWT shows
  // the trial has expired. The /trial-expired route, billing, pricing,
  // profile, and sign-out are always reachable.
  if (isTrialExpired(claims)) {
    const inSettingsException = LOCKDOWN_SETTINGS_EXCEPTIONS.some((p) =>
      matchesPrefix(pathname, p),
    );
    const inLockdown =
      !inSettingsException &&
      !isLockdownAllowed &&
      LOCKDOWN_PREFIXES.some((p) => matchesPrefix(pathname, p));

    if (inLockdown) {
      const expiredUrl = new URL('/trial-expired', request.url);
      return NextResponse.redirect(expiredUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api routes (handled by NestJS via Caddy)
     * - _next/static, _next/image (Next.js assets)
     * - favicon, robots, sitemap (public files)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
