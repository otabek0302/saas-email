import { Injectable, Logger } from '@nestjs/common';

/**
 * Generic IMAP provider wrapper (READ-ONLY).
 *
 * HARD CONTRACT — this wrapper exposes ONLY the IMAP commands required
 * for read-only mailbox access:
 *
 *   - SELECT  / EXAMINE   → open mailbox read-only (EXAMINE preferred)
 *   - SEARCH  / UID_SEARCH → find UIDs matching criteria (SINCE for backfill)
 *   - FETCH   / UID_FETCH  → read headers, body, body structure
 *
 * EXPLICITLY NOT EXPOSED (would mutate the user's mailbox):
 *
 *   - STORE   (flag mutation, including \Seen flips)
 *   - APPEND  (creating new messages)
 *   - DELETE / EXPUNGE
 *   - COPY  / MOVE
 *   - CREATE / RENAME mailbox
 *
 * If a future task ever needs these, it MUST be a separate adapter with
 * its own consent flow. The current S8 contract is strictly read-only.
 *
 * Connection note: we use EXAMINE (not SELECT) so the server marks the
 * mailbox read-only at the protocol level — defense in depth.
 */

export interface ImapCredentials {
  host: string;
  port: number;
  secure: boolean; // true = implicit TLS (port 993), false = STARTTLS
  username: string;
  password: string;
}

export interface ImapUidRange {
  /** First UID returned by UID SEARCH. */
  start: number;
  /** Last UID returned by UID SEARCH. */
  end: number;
}

export interface ImapMessageHeader {
  uid: number;
  messageId: string;
  subject: string | null;
  from: string;
  to: ReadonlyArray<string>;
  receivedAt: Date;
}

export interface ImapMessageBody {
  uid: number;
  bodyText: string | null;
  bodyHtml: string | null;
  attachments: ReadonlyArray<{ partId: string; filename: string; mime: string; size: number }>;
}

@Injectable()
export class ImapAdapter {
  private readonly logger = new Logger(ImapAdapter.name);

  /** Validate connection + credentials. EXAMINE INBOX read-only, no SELECT. */
  async validateConnection(_creds: ImapCredentials): Promise<{ ok: true; uidValidity: number } | { ok: false; reason: string }> {
    // TODO(TASK-062): use a real IMAP client (e.g. ImapFlow) and EXAMINE 'INBOX'.
    // Capture UIDVALIDITY — store with account; if it ever changes, treat all
    // stored UIDs as invalidated and restart from SINCE-date backfill.
    return { ok: true, uidValidity: 1 };
  }

  /** UID SEARCH SINCE <date> — list candidate UIDs for backfill. */
  async uidSearchSince(_creds: ImapCredentials, _since: Date): Promise<ReadonlyArray<number>> {
    // TODO(TASK-062): UID SEARCH SINCE "DD-MMM-YYYY" — never STORE or COPY.
    return [];
  }

  /** UID SEARCH UID <since>:* — incremental delta from last persisted UID. */
  async uidSearchAfter(_creds: ImapCredentials, _afterUid: number): Promise<ReadonlyArray<number>> {
    // TODO(TASK-062): UID SEARCH UID <afterUid+1>:*
    return [];
  }

  /** UID FETCH headers only. */
  async fetchHeaders(_creds: ImapCredentials, _uids: ReadonlyArray<number>): Promise<ReadonlyArray<ImapMessageHeader>> {
    // TODO(TASK-062): UID FETCH ... (BODY.PEEK[HEADER.FIELDS (...)] INTERNALDATE)
    // BODY.PEEK avoids implicit \Seen — critical for read-only contract.
    return [];
  }

  /** UID FETCH body + attachments. */
  async fetchBody(_creds: ImapCredentials, _uid: number): Promise<ImapMessageBody> {
    // TODO(TASK-062): UID FETCH ... (BODY.PEEK[]) and parse with mailparser.
    return { uid: 0, bodyText: null, bodyHtml: null, attachments: [] };
  }

  /** Fetch a specific MIME part (attachment) via BODY.PEEK[part]. */
  async fetchAttachment(
    _creds: ImapCredentials,
    _uid: number,
    _partId: string,
  ): Promise<{ data: Buffer; size: number }> {
    // TODO(TASK-062): UID FETCH ... BODY.PEEK[partId]
    return { data: Buffer.alloc(0), size: 0 };
  }

  /** Close connection cleanly (LOGOUT). Process C participant. */
  async disconnect(): Promise<void> {
    // TODO(TASK-062): LOGOUT + destroy socket.
    this.logger.log('ImapAdapter.disconnect (stub)');
  }
}
