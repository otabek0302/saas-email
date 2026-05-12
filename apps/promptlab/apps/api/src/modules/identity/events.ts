import { EVENT_NAMES } from '@promptlab/events';

/**
 * S1 IDENTITY-SERVICE — event name re-exports + payload types.
 *
 * Event names follow `<domain>.<noun>.<past-tense-verb>` and map 1:1
 * to Kafka topics on first service extraction.
 */
export const IDENTITY_EVENTS = {
  USER_SIGNED_UP: EVENT_NAMES.AUTH_USER_SIGNED_UP,
  EMAIL_VERIFIED: EVENT_NAMES.AUTH_EMAIL_VERIFIED,
  PASSWORD_RESET_REQUESTED: EVENT_NAMES.AUTH_PASSWORD_RESET_REQUESTED,
} as const;

export interface UserSignedUpPayload {
  userId: string;
  email: string;
  language: string;
  signupMethod: 'password' | 'google_oauth';
}

export interface EmailVerifiedPayload {
  userId: string;
  email: string;
  verifiedAt: string;
}

export interface PasswordResetRequestedPayload {
  userId: string;
  email: string;
  ip: string;
  expiresAt: string;
}
