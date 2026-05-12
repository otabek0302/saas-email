/**
 * S1 IDENTITY-SERVICE — port re-export.
 *
 * Other modules import from `@promptlab/ports` directly. This file
 * re-exports for the local adapter wiring so compose-root can bind
 * the concrete IdentityService → IdentityPort.
 */
export type { IdentityPort, IdentityUser } from '@promptlab/ports/identity.js';
