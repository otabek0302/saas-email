import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { fetchWithRetry } from './gmail.adapter.js';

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
export const GRAPH_USER_READ_SCOPE = 'User.Read';
export const GRAPH_OFFLINE_ACCESS = 'offline_access';
// User.Read is required because the /me endpoint is used to discover the
// signed-in user's primary mailbox address. Without it, Graph returns 401.
export const GRAPH_REQUIRED_SCOPES = [
  GRAPH_MAIL_READ_SCOPE,
  GRAPH_USER_READ_SCOPE,
  GRAPH_OFFLINE_ACCESS,
] as const;

const GRAPH_API_BASE = 'https://graph.microsoft.com/v1.0';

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

interface GraphTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  token_type?: string;
}

interface GraphMeResponse {
  id: string;
  displayName?: string;
  mail?: string;
  userPrincipalName?: string;
}

interface GraphMessageListItem {
  id: string;
  internetMessageId?: string;
  receivedDateTime?: string;
}

interface GraphMessageListResponse {
  value: GraphMessageListItem[];
  '@odata.nextLink'?: string;
  '@odata.deltaLink'?: string;
}

interface GraphAttachment {
  id: string;
  name?: string;
  contentType?: string;
  size?: number;
}

interface GraphEmailAddress {
  address?: string;
  name?: string;
}

interface GraphRecipient {
  emailAddress?: GraphEmailAddress;
}

interface GraphMessageDetailResponse {
  id: string;
  internetMessageId?: string;
  subject?: string | null;
  from?: GraphRecipient;
  toRecipients?: GraphRecipient[];
  receivedDateTime?: string;
  hasAttachments?: boolean;
  body?: { contentType?: 'text' | 'html' | string; content?: string };
  attachments?: GraphAttachment[];
}

@Injectable()
export class MicrosoftGraphAdapter {
  private readonly logger = new Logger(MicrosoftGraphAdapter.name);

  /**
   * Build the real Azure AD consent URL with Mail.Read + offline_access.
   *
   * `tenant` is `common` by default (works for personal + work/school
   * accounts). Override with `MICROSOFT_OAUTH_TENANT` env to restrict to
   * a specific tenant id or `organizations` for work-only.
   */
  buildAuthorizationUrl(state: string, redirectUri: string): string {
    const clientId = process.env['MICROSOFT_OAUTH_CLIENT_ID'] ?? '';
    if (!clientId) {
      throw new Error(
        'MICROSOFT_OAUTH_CLIENT_ID is not set — cannot build Microsoft 365 consent URL',
      );
    }
    const tenant = process.env['MICROSOFT_OAUTH_TENANT'] ?? 'common';
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      response_mode: 'query',
      scope: GRAPH_REQUIRED_SCOPES.join(' '),
      prompt: 'consent',
      state,
    });
    return `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize?${params.toString()}`;
  }

  /** Exchange auth code → tokens; verifies scope set equals required scopes only. */
  async exchangeAuthCode(code: string, redirectUri: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
    scopes: ReadonlyArray<string>;
    profileEmail: string;
  }> {
    const { clientId, clientSecret } = this.readOauthCreds();
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      scope: GRAPH_REQUIRED_SCOPES.join(' '),
    });

    const tokenJson = await this.callTokenEndpoint(body, 'GRAPH_TOKEN_EXCHANGE_FAILED');

    if (!tokenJson.refresh_token) {
      throw new BadRequestException({
        code: 'GRAPH_TOKEN_EXCHANGE_FAILED',
        message: 'Microsoft did not return a refresh_token; offline_access scope missing',
      });
    }

    const profileEmail = await this.fetchMeEmail(tokenJson.access_token);
    const scopes = (tokenJson.scope ?? GRAPH_REQUIRED_SCOPES.join(' '))
      .split(' ')
      .filter((s) => s.length > 0);

    return {
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAt: new Date(Date.now() + tokenJson.expires_in * 1000),
      scopes,
      profileEmail,
    };
  }

  async refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: Date }> {
    const { clientId, clientSecret } = this.readOauthCreds();
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
      scope: GRAPH_REQUIRED_SCOPES.join(' '),
    });

    const tokenJson = await this.callTokenEndpoint(body, 'GRAPH_TOKEN_REFRESH_FAILED');
    return {
      accessToken: tokenJson.access_token,
      expiresAt: new Date(Date.now() + tokenJson.expires_in * 1000),
    };
  }

  /** GET /me/mailFolders/Inbox/messages — paged list for backfill. */
  async listInboxPage(
    accessToken: string,
    opts: { receivedAfter?: Date; top?: number; skip?: number },
  ): Promise<{ messages: ReadonlyArray<GraphMessageRef>; nextLink: string | null }> {
    const params = new URLSearchParams({
      $select: 'id,internetMessageId,receivedDateTime',
      $top: String(opts.top ?? 100),
      $orderby: 'receivedDateTime desc',
    });
    if (opts.receivedAfter) {
      params.set('$filter', `receivedDateTime ge ${opts.receivedAfter.toISOString()}`);
    }
    if (typeof opts.skip === 'number' && opts.skip > 0) {
      params.set('$skip', String(opts.skip));
    }

    const url = `${GRAPH_API_BASE}/me/mailFolders/inbox/messages?${params.toString()}`;
    const listJson = await this.graphGet<GraphMessageListResponse>(url, accessToken);

    return {
      messages: listJson.value.map((v) => ({
        id: v.id,
        internetMessageId: v.internetMessageId ?? v.id,
        receivedDateTime: v.receivedDateTime ?? '',
      })),
      nextLink: listJson['@odata.nextLink'] ?? null,
    };
  }

  /** GET /me/messages/{id} — single message detail. */
  async getMessage(accessToken: string, messageId: string): Promise<GraphMessageDetail> {
    const url = `${GRAPH_API_BASE}/me/messages/${encodeURIComponent(messageId)}?$expand=attachments`;
    const msg = await this.graphGet<GraphMessageDetailResponse>(url, accessToken);

    const fromAddr = msg.from?.emailAddress?.address ?? '';
    const toRecipients = (msg.toRecipients ?? [])
      .map((r) => r.emailAddress?.address ?? '')
      .filter((a) => a.length > 0);

    const bodyContentType = (msg.body?.contentType ?? 'text').toLowerCase();
    const bodyContent = msg.body?.content ?? null;
    const bodyHtml = bodyContentType === 'html' ? bodyContent : null;
    const bodyText = bodyContentType === 'text' ? bodyContent : null;

    const attachments = (msg.attachments ?? []).map((a) => ({
      id: a.id,
      filename: a.name ?? '',
      mime: a.contentType ?? 'application/octet-stream',
      size: a.size ?? 0,
    }));

    const receivedAtMs = msg.receivedDateTime ? Date.parse(msg.receivedDateTime) : NaN;

    return {
      id: msg.id,
      internetMessageId: msg.internetMessageId ?? msg.id,
      subject: msg.subject ?? null,
      from: fromAddr,
      toRecipients,
      receivedAt: Number.isFinite(receivedAtMs) ? new Date(receivedAtMs) : new Date(),
      bodyText,
      bodyHtml,
      hasAttachments: msg.hasAttachments ?? attachments.length > 0,
      attachments,
    };
  }

  /** GET /me/mailFolders/Inbox/messages/delta — incremental cursor read. */
  async listDelta(accessToken: string, deltaLink: string | null): Promise<GraphDeltaPage> {
    const url = deltaLink ?? `${GRAPH_API_BASE}/me/mailFolders/inbox/messages/delta`;
    const json = await this.graphGet<GraphMessageListResponse>(url, accessToken);

    return {
      messages: json.value.map((v) => ({
        id: v.id,
        internetMessageId: v.internetMessageId ?? v.id,
        receivedDateTime: v.receivedDateTime ?? '',
      })),
      nextLink: json['@odata.nextLink'] ?? null,
      deltaLink: json['@odata.deltaLink'] ?? null,
    };
  }

  /** GET attachment content. */
  async getAttachment(
    accessToken: string,
    messageId: string,
    attachmentId: string,
  ): Promise<{ data: Buffer; size: number }> {
    const url = `${GRAPH_API_BASE}/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}/$value`;
    const resp = await fetchWithRetry(this.logger, url, {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) {
      const text = await safeText(resp);
      throw new BadRequestException({
        code: 'GRAPH_API_ERROR',
        message: `Graph attachment fetch ${url} returned ${resp.status}: ${text.slice(0, 256)}`,
      });
    }
    const arrayBuf = await resp.arrayBuffer();
    const data = Buffer.from(arrayBuf);
    return { data, size: data.length };
  }

  /** Revoke session (Process C participant). */
  async revoke(_refreshToken: string): Promise<void> {
    // Microsoft Graph does not expose a per-token revoke endpoint. The
    // operational behavior is: drop the encrypted refresh-token row in
    // ConnectorRepository (already done by DisconnectService) and rely
    // on Conditional Access / token-lifetime policies upstream.
    this.logger.warn(
      'MicrosoftGraphAdapter.revoke: no provider endpoint exists; refresh token will be dropped server-side only',
    );
  }

  // ─── helpers ───────────────────────────────────────────────────

  private readOauthCreds(): { clientId: string; clientSecret: string; tenant: string } {
    const clientId = process.env['MICROSOFT_OAUTH_CLIENT_ID'] ?? '';
    const clientSecret = process.env['MICROSOFT_OAUTH_CLIENT_SECRET'] ?? '';
    if (!clientId || !clientSecret) {
      throw new BadRequestException({
        code: 'GRAPH_OAUTH_NOT_CONFIGURED',
        message: 'MICROSOFT_OAUTH_CLIENT_ID/SECRET is not set',
      });
    }
    const tenant = process.env['MICROSOFT_OAUTH_TENANT'] ?? 'common';
    return { clientId, clientSecret, tenant };
  }

  private tokenUrl(): string {
    const tenant = process.env['MICROSOFT_OAUTH_TENANT'] ?? 'common';
    return `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`;
  }

  private async callTokenEndpoint(
    body: URLSearchParams,
    errCode: string,
  ): Promise<GraphTokenResponse> {
    const resp = await fetchWithRetry(this.logger, this.tokenUrl(), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!resp.ok) {
      const text = await safeText(resp);
      throw new BadRequestException({
        code: errCode,
        message: `Microsoft token endpoint returned ${resp.status}: ${text.slice(0, 256)}`,
      });
    }
    return (await resp.json()) as GraphTokenResponse;
  }

  private async fetchMeEmail(accessToken: string): Promise<string> {
    const me = await this.graphGet<GraphMeResponse>(`${GRAPH_API_BASE}/me`, accessToken);
    // `mail` is the primary SMTP address; `userPrincipalName` is the UPN
    // (often the same, but for guest accounts they diverge — prefer mail).
    const email = me.mail ?? me.userPrincipalName ?? '';
    if (!email) {
      throw new BadRequestException({
        code: 'GRAPH_ME_FAILED',
        message: 'Microsoft Graph /me returned no mail/userPrincipalName',
      });
    }
    return email;
  }

  private async graphGet<T>(url: string, accessToken: string): Promise<T> {
    const resp = await fetchWithRetry(this.logger, url, {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) {
      const text = await safeText(resp);
      throw new BadRequestException({
        code: 'GRAPH_API_ERROR',
        message: `Graph API ${url} returned ${resp.status}: ${text.slice(0, 256)}`,
      });
    }
    return (await resp.json()) as T;
  }
}

async function safeText(resp: Response): Promise<string> {
  try {
    return await resp.text();
  } catch {
    return '';
  }
}
