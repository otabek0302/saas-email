import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type Type,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import {
  verifyAccessToken,
  jwtConfigFromEnv,
  type AccessTokenClaims,
} from '../identity/jwt.util.js';

/**
 * S13 ADMIN-SERVICE — role-gating guard.
 *
 * Reads the bearer JWT, verifies it, and asserts the carried `role`
 * claim is one of the platform admin roles. Falls back to a dev-only
 * `x-user-role` header outside production so E2E + local dev can pass.
 *
 * Routes are tagged with `@AdminRoles(...)` to narrow allowed roles —
 * e.g. SUPER_ADMIN-only platform settings. When no metadata is present
 * we default to allowing both ADMIN and SUPER_ADMIN.
 */

export type AdminRole = 'ADMIN' | 'SUPER_ADMIN';

export const ADMIN_ROLES_KEY = 'admin:roles';

/**
 * Method/class decorator declaring which platform roles may access the
 * route. Used together with {@link AdminGuard}.
 */
export const AdminRoles = (...roles: AdminRole[]): ReturnType<typeof SetMetadata> =>
  SetMetadata(ADMIN_ROLES_KEY, roles);

export interface AdminAuthContext {
  userId: string;
  role: AdminRole;
  email: string;
}

const ALL_ADMIN_ROLES: ReadonlyArray<AdminRole> = ['ADMIN', 'SUPER_ADMIN'];

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<FastifyRequest>();
    const claims = readClaims(req);
    if (!claims) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Authentication required',
      });
    }

    const allowed = this.resolveAllowedRoles(ctx);
    if (!allowed.includes(claims.role as AdminRole)) {
      throw new ForbiddenException({
        code: 'ADMIN_FORBIDDEN',
        message: 'Insufficient platform role',
      });
    }

    // Attach auth context for handlers to consume.
    (req as FastifyRequest & { adminAuth?: AdminAuthContext }).adminAuth = {
      userId: claims.sub,
      role: claims.role as AdminRole,
      email: claims.email,
    };
    return true;
  }

  private resolveAllowedRoles(ctx: ExecutionContext): ReadonlyArray<AdminRole> {
    const declared = this.reflector.getAllAndOverride<AdminRole[] | undefined>(
      ADMIN_ROLES_KEY,
      [ctx.getHandler() as unknown as Type<unknown>, ctx.getClass()],
    );
    if (declared && declared.length > 0) return declared;
    return ALL_ADMIN_ROLES;
  }
}

/**
 * Best-effort claim extraction. Returns null when no auth context is
 * present so the guard can surface UNAUTHENTICATED instead of leaking
 * a server-side parse error.
 */
function readClaims(req: FastifyRequest): AccessTokenClaims | null {
  const authHeader = (req.headers['authorization'] as string | undefined) ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      return verifyAccessToken(token, jwtConfigFromEnv());
    } catch {
      return null;
    }
  }
  if (process.env['NODE_ENV'] !== 'production') {
    const userId = (req.headers['x-user-id'] as string | undefined) ?? '';
    const role = ((req.headers['x-user-role'] as string | undefined) ?? '') as AdminRole;
    if (userId && (role === 'ADMIN' || role === 'SUPER_ADMIN')) {
      return {
        sub: userId,
        email: (req.headers['x-user-email'] as string | undefined) ?? 'admin@local',
        role,
        email_verified: true,
        // Dev fallback: admins are not gated by trial state, so 'active'
        // is the conservative default that won't trip lockdown logic.
        plan_status: 'active',
        iat: 0,
        exp: Math.floor(Date.now() / 1000) + 3600,
        jti: 'dev',
      };
    }
  }
  return null;
}

/**
 * Helper for handlers that need the resolved auth context. The guard
 * always populates `req.adminAuth` before the handler runs.
 */
export function readAdminAuth(req: FastifyRequest): AdminAuthContext {
  const ctx = (req as FastifyRequest & { adminAuth?: AdminAuthContext }).adminAuth;
  if (!ctx) {
    throw new UnauthorizedException({
      code: 'UNAUTHENTICATED',
      message: 'Authentication required',
    });
  }
  return ctx;
}
