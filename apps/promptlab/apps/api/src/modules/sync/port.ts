/**
 * S9 SYNC-SERVICE — port re-export.
 *
 * Other modules import from `@promptlab/ports` directly. This file
 * re-exports for the local adapter wiring so compose-root can bind
 * the concrete SyncService → SyncPort.
 */
export type { SyncPort, SyncJobSnapshot, RawEmailRef } from '@promptlab/ports/sync.js';
