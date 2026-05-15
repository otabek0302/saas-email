/**
 * IdentityPort — S1 IDENTITY-SERVICE contract.
 * Consumed by S6 (trial start on email verify), S7 (membership user lookup),
 * S4 (actor identity), S12 (export attribution), S13 (admin user mgmt).
 */

export interface IdentityUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'active' | 'suspended' | 'deleted';
  emailVerifiedAt: Date | null;
  language: string;
  twoFactorEnabled: boolean;
}

export interface IdentityPort {
  getUser(id: string): Promise<IdentityUser | null>;
  getUserByEmail(email: string): Promise<IdentityUser | null>;
  exists(id: string): Promise<boolean>;
}
