/**
 * S8 CONNECTOR-SERVICE — port re-export.
 *
 * Other modules import from `@promptlab/ports` directly. This file
 * re-exports for the local adapter wiring so compose-root can bind
 * the concrete ConnectorService → ConnectorPort.
 */
export type { ConnectorPort, EmailAccountSummary } from '@promptlab/ports/connector.js';
