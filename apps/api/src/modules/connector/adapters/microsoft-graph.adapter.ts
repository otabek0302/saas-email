import { Injectable, Logger } from '@nestjs/common';

/**
 * Microsoft 365 / Graph provider wrapper (READ-ONLY).
 *
 * HARD CONTRACT — the underlying OAuth grant uses ONLY these scopes:
 *   - Mail.Read       (read messages + folders)
 *   - offline_access  (refresh tokens)
 *
 * The interface below intentionally exposes ONLY read methods. There is
 * no `send`, `move`, `update`, `flag`, or message-mutation surface.
 *
 * Rate limit: Graph caps at ~10k requests / 10min / app. Worker MUST
 * exponential-backoff on 429 + Retry-After header.
 */
export const GRAPH_MAIL_READ_SCOPE = 'Mail.Read';
export const GRAPH_OFFLINE_ACCESS = 'offline_access';
export const GRAPH_REQUIRED_SCOPES = [GRAPH_MAIL_READ_SCOPE, GRAPH_OFFLINE_ACCESS] as const;

export interface GraphMessageRef {
  id: string;
  internetMessageId: string;
  receivedDateTime: string;
}

export interface GraphMessageDetail {
  id: string;
  internetMessageId: string;
  subject: string | null;
  from: string;
  toRecipients: ReadonlyArray<string>;
  receivedAt: Date;
  bodyText: string | null;
  bodyHtml: string | null;
  hasAttachments: boolean;
  attachments: ReadonlyArray<{ id: string; filename: string; mime: string; size: number }>;
}

export interface GraphDeltaPage {
  messages: ReadonlyArray<GraphMessageRef>;
  nextLink: string | null;
  deltaLink: string | null;
}

@Injectable()
export class MicrosoftGraphAdapter {
  private readonly logger = new Logger(MicrosoftGraphAdapter.name);

  /** Build Azure AD consent URL with Mail.Read + offline_access only. */
  buildAuthorizationUrl(_state: string, _redirectUri: string): string {
    // TODO(TASK-061): build proper /v2.0/authorize URL with prompt=consent and correct scopes.
    return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?scope=${encodeURIComponent(
      GRAPH_REQUIRED_SCOPES.join(' '),
    )}&stub=true`;
  }

  /** Exchange auth code → tokens; verifies scope set equals required scopes only. */
  async exchangeAuthCode(_code: string, _redirectUri: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
    scopes: ReadonlyArray<string>;
    profileEmail: string;
  }> {
    // TODO(TASK-061): POST to /token, parse scope claim, verify set equality with GRAPH_REQUIRED_SCOPES.
    return {
      accessToken: 'stub.graph.access',
      refreshToken: 'stub.graph.refresh',
      expiresAt: new Date(Date.now() + 3600 * 1000),
      scopes: [...GRAPH_REQUIRED_SCOPES],
      profileEmail: 'stub@outlook.com',
    };
  }

  async refreshAccessToken(_refreshToken: string): Promise<{ accessToken: string; expiresAt: Date }> {
    // TODO(TASK-061): refresh via OIDC refresh-token grant.
    return { accessToken: 'stub.graph.refreshed', expiresAt: new Date(Date.now() + 3600 * 1000) };
  }

  /** GET /me/mailFolders/Inbox/messages — paged list for backfill. */
  async listInboxPage(
    _accessToken: string,
    _opts: { receivedAfter?: Date; top?: number; skip?: number },
  ): Promise<{ messages: ReadonlyArray<GraphMessageRef>; nextLink: string | null }> {
    // TODO(TASK-061): real call with $filter=receivedDateTime ge ... and $top=...
    return { messages: [], nextLink: null };
  }

  /** GET /me/messages/{id} — single message detail. */
  async getMessage(_accessToken: string, _messageId: string): Promise<GraphMessageDetail> {
    // TODO(TASK-061): fetch with $select and $expand=attachments where applicable.
    return {
      id: 'stub-id',
      internetMessageId: 'stub@stub',
      subject: null,
      from: 'stub@example.com',
      toRecipients: [],
      receivedAt: new Date(),
      bodyText: null,
      bodyHtml: null,
      hasAttachments: false,
      attachments: [],
    };
  }

  /** GET /me/mailFolders/Inbox/messages/delta — incremental cursor read. */
  async listDelta(_accessToken: string, _deltaLink: string | null): Promise<GraphDeltaPage> {
    // TODO(TASK-061): use delta tokens for incremental sync.
    return { messages: [], nextLink: null, deltaLink: null };
  }

  /** GET attachment content. */
  async getAttachment(
    _accessToken: string,
    _messageId: string,
    _attachmentId: string,
  ): Promise<{ data: Buffer; size: number }> {
    // TODO(TASK-061): fetch via /me/messages/{id}/attachments/{aid}/$value
    return { data: Buffer.alloc(0), size: 0 };
  }

  /** Revoke session (Process C participant). */
  async revoke(_refreshToken: string): Promise<void> {
    // TODO(TASK-061): Graph does not have a revoke endpoint per token; we drop the refresh
    // token from storage and rely on Conditional Access policies. Implement by deleting
    // local credential row.
    this.logger.log('MicrosoftGraphAdapter.revoke (stub)');
  }
}
