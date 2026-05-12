/**
 * S12 EXPORT-SERVICE — port re-export.
 *
 * Other modules import from `@promptlab/ports` directly. This file re-exports
 * for local adapter wiring so compose-root can bind ExportService → ExportPort.
 */
export type { ExportPort, ExportSnapshot } from '@promptlab/ports/export.js';
