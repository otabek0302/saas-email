import type { DataPort } from '@promptlab/ports/data.js';
import { DataService } from '../service.js';

/**
 * Local in-process adapter — binds DataService → DataPort.
 *
 * Compose-root imports this when wiring sibling modules (S10 writes
 * extracted records, S12 streams records for export, S13 reads counts).
 *
 * Swap with a remote HTTP/gRPC adapter at the same import path when S11
 * is extracted out of the monolith.
 */
export const localDataAdapter = (service: DataService): DataPort => ({
  writeExtractedRecord: (input) => service.writeExtractedRecord(input),
  getRecord: (id) => service.getRecord(id),
  streamForExport: (filter) => service.streamForExport(filter),
  countByStatus: (workspaceId) => service.countByStatus(workspaceId),
});

export const DATA_PORT = Symbol.for('DataPort');
