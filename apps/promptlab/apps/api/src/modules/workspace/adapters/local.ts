import { Provider } from '@nestjs/common';
import { WorkspacePortImpl } from '../port.js';

/**
 * Local adapter — in-process compose-root binding.
 *
 * When this module is later extracted to its own deployable, swap
 * `useClass` for `useFactory` returning an HTTP/gRPC client that
 * implements the same WorkspacePort.
 */
export const WORKSPACE_PORT = Symbol('WORKSPACE_PORT');

export const workspaceLocalProvider: Provider = {
  provide: WORKSPACE_PORT,
  useClass: WorkspacePortImpl,
};
