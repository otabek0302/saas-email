/**
 * S11 DATA-SERVICE — port re-export.
 *
 * Other modules import from `@promptlab/ports` directly. This file
 * re-exports for local adapter wiring so compose-root can bind
 * the concrete DataService → DataPort.
 */
export type { DataPort, DataPortFilter, ExtractedRecordRef } from '@promptlab/ports/data.js';
