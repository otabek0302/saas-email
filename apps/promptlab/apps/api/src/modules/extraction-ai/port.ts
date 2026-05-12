/**
 * S10 EXTRACTION-AI-SERVICE — port re-export.
 *
 * Other modules import from `@promptlab/ports` directly. This file
 * re-exports for local adapter wiring so compose-root can bind the
 * concrete ExtractionService → ExtractionPort.
 */
export type {
  ExtractionPort,
  ExtractionRunSnapshot,
} from '@promptlab/ports/extraction.js';
