import { Injectable, Logger } from '@nestjs/common';
import { ImapFlow } from 'imapflow';
import { simpleParser, type ParsedMail } from 'mailparser';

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

  /**
   * Open a fresh ImapFlow connection, EXAMINE the inbox (read-only at the
   * protocol level — defense in depth so even a future bug can't STORE/EXPUNGE),
   * and pass the open client to the caller. Always closes on return.
   */
  private async withClient<T>(
    creds: ImapCredentials,
    fn: (client: ImapFlow) => Promise<T>,
  ): Promise<T> {
    const client = new ImapFlow({
      host: creds.host,
      port: creds.port,
      secure: creds.secure,
      auth: { user: creds.username, pass: creds.password },
      logger: false,
      socketTimeout: 30_000,
      greetingTimeout: 15_000,
    });
    await client.connect();
    try {
      // mailboxOpen with readOnly: true sends EXAMINE under the hood.
      await client.mailboxOpen('INBOX', { readOnly: true });
      return await fn(client);
    } finally {
      try {
        await client.logout();
      } catch {
        client.close();
      }
    }
  }

  async validateConnection(
    creds: ImapCredentials,
  ): Promise<{ ok: true; uidValidity: number } | { ok: false; reason: string }> {
    try {
      const uidValidity = await this.withClient(creds, async (client) => {
        const mb = client.mailbox;
        if (!mb || typeof mb === 'boolean') {
          throw new Error('IMAP mailbox handle missing after EXAMINE');
        }
        return Number(mb.uidValidity ?? 0);
      });
      return { ok: true, uidValidity };
    } catch (err) {
      return { ok: false, reason: (err as Error).message };
    }
  }

  async uidSearchSince(
    creds: ImapCredentials,
    since: Date,
  ): Promise<ReadonlyArray<number>> {
    return this.withClient(creds, async (client) => {
      const uids = await client.search({ since }, { uid: true });
      return Array.isArray(uids) ? uids : [];
    });
  }

  async uidSearchAfter(
    creds: ImapCredentials,
    afterUid: number,
  ): Promise<ReadonlyArray<number>> {
    return this.withClient(creds, async (client) => {
      const uids = await client.search(
        { uid: `${afterUid + 1}:*` },
        { uid: true },
      );
      const arr = Array.isArray(uids) ? uids : [];
      return arr.filter((u: number) => u > afterUid);
    });
  }

  async fetchHeaders(
    creds: ImapCredentials,
    uids: ReadonlyArray<number>,
  ): Promise<ReadonlyArray<ImapMessageHeader>> {
    if (uids.length === 0) return [];
    return this.withClient(creds, async (client) => {
      const headers: ImapMessageHeader[] = [];
      for await (const msg of client.fetch(
        uids.join(','),
        {
          uid: true,
          envelope: true,
          internalDate: true,
        },
        { uid: true },
      )) {
        const env = msg.envelope;
        if (!env) continue;
        headers.push({
          uid: msg.uid,
          messageId: env.messageId ?? String(msg.uid),
          subject: env.subject ?? null,
          from:
            env.from?.[0]?.address ??
            env.sender?.[0]?.address ??
            'unknown@invalid',
          to: (env.to ?? [])
            .map((a) => a.address ?? '')
            .filter((s): s is string => s.length > 0),
          receivedAt:
            msg.internalDate instanceof Date
              ? msg.internalDate
              : msg.internalDate
                ? new Date(msg.internalDate)
                : env.date
                  ? new Date(env.date)
                  : new Date(),
        });
      }
      return headers;
    });
  }

  async fetchBody(
    creds: ImapCredentials,
    uid: number,
  ): Promise<ImapMessageBody> {
    return this.withClient(creds, async (client) => {
      // BODY.PEEK[] avoids implicit \Seen flip.
      const result = await client.fetchOne(
        String(uid),
        { source: true },
        { uid: true },
      );
      if (!result || !result.source) {
        return { uid, bodyText: null, bodyHtml: null, attachments: [] };
      }
      const parsed: ParsedMail = await simpleParser(result.source as Buffer);
      const attachments = (parsed.attachments ?? []).map((a, idx) => ({
        // mailparser doesn't expose IMAP-level part IDs; the index is stable
        // for the lifetime of this fetch and good enough for re-download.
        partId: String(idx + 1),
        filename: a.filename ?? `attachment-${idx + 1}`,
        mime: a.contentType ?? 'application/octet-stream',
        size: a.size ?? (a.content as Buffer | undefined)?.length ?? 0,
      }));
      return {
        uid,
        bodyText: parsed.text ?? null,
        bodyHtml: typeof parsed.html === 'string' ? parsed.html : null,
        attachments,
      };
    });
  }

  async fetchAttachment(
    creds: ImapCredentials,
    uid: number,
    _partId: string,
  ): Promise<{ data: Buffer; size: number }> {
    // ImapFlow doesn't expose per-part download cleanly without re-parsing
    // — for now we re-fetch the message and pull the buffered attachment.
    return this.withClient(creds, async (client) => {
      const result = await client.fetchOne(
        String(uid),
        { source: true },
        { uid: true },
      );
      if (!result || !result.source) {
        return { data: Buffer.alloc(0), size: 0 };
      }
      const parsed = await simpleParser(result.source as Buffer);
      const match = (parsed.attachments ?? []).find(
        (_a, idx) => String(idx + 1) === _partId,
      );
      const data = (match?.content as Buffer | undefined) ?? Buffer.alloc(0);
      return { data, size: data.length };
    });
  }

  async disconnect(): Promise<void> {
    // Stateless: each call uses a fresh connection that closes itself.
    // Process C just needs to drop the credential row to revoke access.
    this.logger.log('ImapAdapter.disconnect — stateless, no socket to close');
  }
}
