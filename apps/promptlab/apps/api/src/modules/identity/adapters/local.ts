import type { IdentityPort } from '@promptlab/ports/identity.js';
import { IdentityService } from '../service.js';

/**
 * Local in-process adapter — binds IdentityService → IdentityPort.
 *
 * Compose-root imports this when wiring sibling modules that depend on
 * the IdentityPort interface (e.g. S4, S6, S7, S12).
 *
 * When S1 is extracted out of the monolith, swap this with a remote
 * HTTP/gRPC adapter at the same import path.
 */
export const localIdentityAdapter = (service: IdentityService): IdentityPort => ({
  getUser: (id) => service.getUser(id),
  getUserByEmail: (email) => service.getUserByEmail(email),
  exists: (id) => service.exists(id),
});

export const IDENTITY_PORT = Symbol.for('IdentityPort');
