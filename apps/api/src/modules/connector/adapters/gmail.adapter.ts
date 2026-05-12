import { Injectable, Logger } from '@nestjs/common';

/**
 * Gmail provider wrapper (READ-ONLY).
 *
 * HARD CONTRACT — the underlying OAuth grant uses ONLY this scope:
 *   https://www.googleapis.com/auth/gmail.readonly
 *
 * The interface below intentionally exposes ONLY read methods. There is
 * no `send`, `trash`, `modify`, `delete`, or label-mutation surface. If
 * a future task needs label-write access it must change the scope,
 * update this wrapper, AND pass a separate consent flow.
 */
export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export interface GmailMessageRef {
  id: string;
  threadId: string;
  historyId: string;
  internalDate: string; // unix ms
  labelIds: ReadonlyArray<string>;
}

export interface GmailMessageDetail {
  id: string;
  threadId: string;
  historyId: string;
  subject: string | null;
  from: string;
  to: ReadonlyArray<string>;
  receivedAt: Date;
  bodyText: string | null;
  bodyHtml: string | null;
  attachments: ReadonlyArray<{ filename: string; mime: string; size: number; attachmentId: string }>;
}

export interface GmailHistoryDelta {
  newHistoryId: string;
  addedMessages: ReadonlyArray<{ id: string; threadId: string }>;
}

/**
 * Read-only Gmail wrapper — every method MUST be a GET / users.messages.list
 * call. STORE-equivalent operations (modify labels, trash, delete) are
 * NOT exposed here by design.
 */
@Injectable()
export class GmailAdapter {
  private readonly logger = new Logger(GmailAdapter.name);

  /** Build the consent URL with read-only scope only. */
  buildAuthorizationUrl(_state: string, _redirectUri: string): string {
    // TODO(TASK-060): build proper Google OAuth URL with prompt=consent and access_type=offline.
    return `https://accounts.google.com/o/oauth2/v2/auth?scope=${encodeURIComponent(GMAIL_READONLY_SCOPE)}&stub=true`;
  }

  /** Exchange auth code → tokens; verifies scope contains gmail.readonly only. */
  async exchangeAuthCode(_code: string, _redirectUri: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
    scopes: ReadonlyArray<string>;
    profileEmail: string;
  }> {
    // TODO(TASK-060): POST to /token, verify scope === [GMAIL_READONLY_SCOPE].
    return {
      accessToken: 'stub.gmail.access',
      refreshToken: 'stub.gmail.refresh',
      expiresAt: new Date(Date.now() + 3600 * 1000),
      scopes: [GMAIL_READONLY_SCOPE],
      profileEmail: 'stub@gmail.com',
    };
  }

  /** Refresh access token using stored refresh token. */
  async refreshAccessToken(_refreshToken: string): Promise<{ accessToken: string; expiresAt: Date }> {
    // TODO(TASK-060): real OAuth refresh.
    return { accessToken: 'stub.refreshed.access', expiresAt: new Date(Date.now() + 3600 * 1000) };
  }

  /** GET users.messages.list — newer-than:Nd backfill window. */
  async listMessages(
    _accessToken: string,
    _opts: { query?: string; pageToken?: string; maxResults?: number },
  ): Promise<{ messages: ReadonlyArray<GmailMessageRef>; nextPageToken: string | null; historyId: string }> {
    // TODO(TASK-060): call gmail.users.messages.list. Backoff on 429 (250 quota units/user/sec).
    return { messages: [], nextPageToken: null, historyId: '0' };
  }

  /** GET users.messages.get — full payload + attachment metadata. */
  async getMessage(_accessToken: string, _messageId: string): Promise<GmailMessageDetail> {
    // TODO(TASK-060): fetch with format=full, parse MIME, decode base64url body.
    return {
      id: 'stub-id',
      threadId: 'stub-thread',
      historyId: '0',
      subject: null,
      from: 'stub@example.com',
      to: [],
      receivedAt: new Date(),
      bodyText: null,
      bodyHtml: null,
      attachments: [],
    };
  }

  /** GET users.history.list — incremental delta from a stored historyId. */
  async listHistorySince(_accessToken: string, _startHistoryId: string): Promise<GmailHistoryDelta> {
    // TODO(TASK-060): call users.history.list?historyTypes=messageAdded&startHistoryId=...
    return { newHistoryId: '0', addedMessages: [] };
  }

  /** GET users.messages.attachments.get — read attachment bytes. */
  async getAttachment(
    _accessToken: string,
    _messageId: string,
    _attachmentId: string,
  ): Promise<{ data: Buffer; size: number }> {
    // TODO(TASK-060): real Gmail attachments.get.
    return { data: Buffer.alloc(0), size: 0 };
  }

  /** Revoke OAuth grant on disconnect (Process C participant). */
  async revoke(_refreshToken: string): Promise<void> {
    // TODO(TASK-060): POST https://oauth2.googleapis.com/revoke
    this.logger.log('GmailAdapter.revoke (stub)');
  }
}
