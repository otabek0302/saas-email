import { Injectable } from '@nestjs/common';
import type { Prisma, User, Session, TwoFactorSettings, PasswordReset } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S1 IDENTITY-SERVICE — Prisma data access.
 *
 * Owns: users, sessions, two_factor_settings, password_resets.
 * NEVER joins to non-S1 tables. Cross-module lookups go through ports.
 */
@Injectable()
export class IdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── users ─────────────────────────────────────────────────────
  findUserById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findUserByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  createUser(data: Prisma.UserCreateInput): Promise<User> {
    return this.prisma.user.create({ data });
  }

  updateUser(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    return this.prisma.user.update({ where: { id }, data });
  }

  markEmailVerified(id: string): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: { emailVerifiedAt: new Date() },
    });
  }

  // ─── sessions ──────────────────────────────────────────────────
  createSession(data: Prisma.SessionUncheckedCreateInput): Promise<Session> {
    return this.prisma.session.create({ data });
  }

  findActiveSession(id: string): Promise<Session | null> {
    return this.prisma.session.findFirst({
      where: { id, revokedAt: null, expiresAt: { gt: new Date() } },
    });
  }

  findSessionByRefreshHash(refreshTokenHash: string): Promise<Session | null> {
    return this.prisma.session.findFirst({ where: { refreshTokenHash } });
  }

  revokeSession(id: string): Promise<Session> {
    return this.prisma.session.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  revokeAllSessionsForUser(userId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ─── 2fa ───────────────────────────────────────────────────────
  findTwoFactorByUserId(userId: string): Promise<TwoFactorSettings | null> {
    return this.prisma.twoFactorSettings.findUnique({ where: { userId } });
  }

  upsertTwoFactor(
    userId: string,
    data: Omit<Prisma.TwoFactorSettingsUncheckedCreateInput, 'userId'>,
  ): Promise<TwoFactorSettings> {
    return this.prisma.twoFactorSettings.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }

  deleteTwoFactor(userId: string): Promise<TwoFactorSettings> {
    return this.prisma.twoFactorSettings.delete({ where: { userId } });
  }

  // ─── password resets ───────────────────────────────────────────
  createPasswordReset(
    data: Prisma.PasswordResetUncheckedCreateInput,
  ): Promise<PasswordReset> {
    return this.prisma.passwordReset.create({ data });
  }

  findPasswordResetByTokenHash(tokenHash: string): Promise<PasswordReset | null> {
    return this.prisma.passwordReset.findUnique({ where: { tokenHash } });
  }

  markPasswordResetUsed(id: string): Promise<PasswordReset> {
    return this.prisma.passwordReset.update({
      where: { id },
      data: { usedAt: new Date() },
    });
  }
}
