import type { ExtractionPort } from '@promptlab/ports/extraction.js';
import { ExtractionService } from '../service.js';

/**
 * Local in-process adapter — binds ExtractionService → ExtractionPort.
 *
 * Compose-root imports this when wiring sibling modules (S13 admin reads
 * monthly cost, S11 calls reparse, S9 calls enqueue on raw_email.received).
 *
 * Swap with a remote HTTP/gRPC adapter at the same import path when S10
 * is extracted out of the monolith.
 */
export const localExtractionAdapter = (service: ExtractionService): ExtractionPort => ({
  enqueue: (rawEmailId) => service.enqueue(rawEmailId),
  reparse: (recordId) => service.reparse(recordId),
  getRun: (id) => service.getRun(id),
  monthlyCost: (workspaceId) => service.monthlyCost(workspaceId),
});

export const EXTRACTION_PORT = Symbol.for('ExtractionPort');
