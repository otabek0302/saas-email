import type { ConnectorPort } from '@promptlab/ports/connector.js';
import { ConnectorService } from '../service.js';

/**
 * Local in-process adapter — binds ConnectorService → ConnectorPort.
 *
 * Compose-root imports this when wiring sibling modules that depend on
 * the ConnectorPort interface (e.g. S9 SYNC needs credentials, S11 DATA
 * records provenance, S13 ADMIN surfaces health).
 *
 * When S8 is extracted out of the monolith, swap this with a remote
 * HTTP/gRPC adapter at the same import path.
 */
export const localConnectorAdapter = (service: ConnectorService): ConnectorPort => ({
  getAccount: (id) => service.getAccount(id),
  listForWorkspace: (workspaceId) => service.listForWorkspace(workspaceId),
  markStatus: (id, status) => service.markStatus(id, status),
});

export const CONNECTOR_PORT = Symbol.for('ConnectorPort');
