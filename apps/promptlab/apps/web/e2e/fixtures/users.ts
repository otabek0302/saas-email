/**
 * Test user factories.
 *
 * Immutable builders — each call returns a fresh object. Factory output is
 * intended to be passed to the API seed endpoints declared in
 * `helpers/api.ts`.
 */

import { randomUUID } from 'node:crypto';

export interface BuildUserInput {
  readonly workspaceId: string;
  readonly role?: 'owner' | 'admin' | 'reviewer' | 'viewer';
  readonly emailDomain?: string;
  readonly twoFactorEnabled?: boolean;
}

export interface BuiltUser {
  readonly email: string;
  readonly password: string;
  readonly workspaceId: string;
  readonly role: 'owner' | 'admin' | 'reviewer' | 'viewer';
  readonly twoFactorEnabled: boolean;
}

export function buildUser(input: BuildUserInput): BuiltUser {
  const suffix = randomUUID().slice(0, 8);
  const domain = input.emailDomain ?? 'e2e.promptlab.test';
  return {
    email: `user-${suffix}@${domain}`,
    password: `Pa$$word-${suffix}!`,
    workspaceId: input.workspaceId,
    role: input.role ?? 'owner',
    twoFactorEnabled: input.twoFactorEnabled ?? false,
  };
}

export function buildOwner(workspaceId: string): BuiltUser {
  return buildUser({ workspaceId, role: 'owner', twoFactorEnabled: true });
}

export function buildReviewer(workspaceId: string): BuiltUser {
  return buildUser({ workspaceId, role: 'reviewer' });
}

export function buildAdmin(workspaceId: string): BuiltUser {
  return buildUser({
    workspaceId,
    role: 'admin',
    twoFactorEnabled: true,
  });
}

export function buildViewer(workspaceId: string): BuiltUser {
  return buildUser({ workspaceId, role: 'viewer' });
}
