import type { ExportPort } from '@promptlab/ports/export.js';
import { ExportService } from '../service.js';

/**
 * Local in-process adapter — binds ExportService → ExportPort.
 *
 * Compose-root imports this when wiring sibling modules (S13 admin reads
 * export volume metrics). Swap with a remote HTTP/gRPC adapter at the
 * same import path when S12 is extracted out of the monolith.
 */
export const localExportAdapter = (service: ExportService): ExportPort => ({
  create: (input) => service.create(input),
  get: (id) => service.get(id),
});

export const EXPORT_PORT = Symbol.for('ExportPort');
