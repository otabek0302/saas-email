import { NextResponse, type NextRequest } from 'next/server';

/**
 * Auth-aware middleware skeleton (TASK-000A).
 *
 * Full JWT integration is delivered by TASK-013 (auth UI). This skeleton
 * proves the routing guard:
 *  - `(public)` routes pass through unauthenticated
 *  - `(app)` routes redirect to `/sign-in` when no session cookie is present
 *  - `(admin)` routes redirect to `/sign-in` unless an admin session cookie is present
 *
 * The session detection is deliberately simple (cookie presence only) so
 * the unauthenticated state renders cleanly — no infinite redirect, no blank
 * screen. TASK-013 replaces the cookie check with full JWT verification.
 */

const SESSION_COOKIE = 'promptlab_refresh';
const ADMIN_COOKIE = 'promptlab_admin';

const PROTECTED_PREFIXES = ['/app'];
const ADMIN_PREFIXES = ['/admin'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isAdmin = ADMIN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isProtected && !isAdmin) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE);
  const adminCookie = request.cookies.get(ADMIN_COOKIE);

  if (isAdmin) {
    if (!sessionCookie || !adminCookie) {
      const signin = new URL('/sign-in', request.url);
      signin.searchParams.set('next', pathname);
      return NextResponse.redirect(signin);
    }
    return NextResponse.next();
  }

  // /app/*: require a session cookie. No infinite redirect — /signin is public.
  if (!sessionCookie) {
    const signin = new URL('/sign-in', request.url);
    signin.searchParams.set('next', pathname);
    return NextResponse.redirect(signin);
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
