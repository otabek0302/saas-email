/**
 * S9 SYNC-SERVICE — provider-agnostic cursor utility.
 *
 * Each provider has a fundamentally different incremental-sync token:
 *
 *   - Gmail        : `historyId` — monotonic per-mailbox integer (string).
 *   - Microsoft 365: `deltaLink` — opaque URL with embedded delta token.
 *   - IMAP         : `uidNext` — highest UID seen so far on this UIDVALIDITY.
 *
 * Cursors are persisted as TEXT in `sync_jobs.cursor` and
 * `email_accounts.last_sync_cursor`. We serialize a tagged union so the
 * processor can decode without external context.
 *
 * Serialized form: `<provider>:<payload>` where payload is provider-specific.
 *   gmail:HIST=12345
 *   graph:DELTA=<urlsafe-base64-encoded-deltaLink>
 *   imap:UIDVAL=42|UIDNEXT=10000
 *
 * This makes cursors:
 *   - human-debuggable in DB
 *   - safely resumable after a crash (last persisted cursor wins)
 *   - immutable in shape — bump the provider tag if format changes.
 */

export type SyncCursor =
  | { provider: 'gmail'; historyId: string }
  | { provider: 'microsoft365'; deltaLink: string }
  | { provider: 'imap'; uidValidity: number; uidNext: number };

export function encodeCursor(cursor: SyncCursor): string {
  switch (cursor.provider) {
    case 'gmail':
      return `gmail:HIST=${cursor.historyId}`;
    case 'microsoft365':
      return `graph:DELTA=${Buffer.from(cursor.deltaLink, 'utf8').toString('base64url')}`;
    case 'imap':
      return `imap:UIDVAL=${cursor.uidValidity}|UIDNEXT=${cursor.uidNext}`;
  }
}

export function decodeCursor(serialized: string): SyncCursor {
  if (serialized.startsWith('gmail:HIST=')) {
    return { provider: 'gmail', historyId: serialized.slice('gmail:HIST='.length) };
  }
  if (serialized.startsWith('graph:DELTA=')) {
    const encoded = serialized.slice('graph:DELTA='.length);
    return {
      provider: 'microsoft365',
      deltaLink: Buffer.from(encoded, 'base64url').toString('utf8'),
    };
  }
  if (serialized.startsWith('imap:')) {
    const match = serialized.match(/^imap:UIDVAL=(\d+)\|UIDNEXT=(\d+)$/);
    if (!match) {
      throw new Error(`Malformed IMAP cursor: ${serialized}`);
    }
    return {
      provider: 'imap',
      uidValidity: Number(match[1]),
      uidNext: Number(match[2]),
    };
  }
  throw new Error(`Unknown cursor format: ${serialized.slice(0, 32)}`);
}

/** Initial cursor for a fresh backfill (provider-specific zero value). */
export function initialCursor(
  provider: 'gmail' | 'microsoft365' | 'imap',
  uidValidity: number | null = null,
): SyncCursor {
  switch (provider) {
    case 'gmail':
      return { provider: 'gmail', historyId: '0' };
    case 'microsoft365':
      // Graph returns the first deltaLink after the first /delta call.
      // Until then we use empty-string to signal "no cursor yet".
      return { provider: 'microsoft365', deltaLink: '' };
    case 'imap':
      return { provider: 'imap', uidValidity: uidValidity ?? 0, uidNext: 0 };
  }
}
