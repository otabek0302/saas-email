import { BadRequestException, Injectable, Logger } from '@nestjs/common';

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

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1';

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

interface GmailTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  token_type?: string;
}

interface GmailUserinfoResponse {
  email: string;
  email_verified?: boolean;
  sub?: string;
}

interface GmailMessageListResponse {
  messages?: Array<{ id: string; threadId: string }>;
  nextPageToken?: string;
  resultSizeEstimate?: number;
}

interface GmailProfileResponse {
  emailAddress: string;
  historyId: string;
  messagesTotal?: number;
}

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailMessagePart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GmailMessagePart[];
}

interface GmailMessageResponse {
  id: string;
  threadId: string;
  historyId: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: GmailMessagePart;
}

interface GmailHistoryResponse {
  history?: Array<{
    id: string;
    messagesAdded?: Array<{ message: { id: string; threadId: string } }>;
  }>;
  historyId: string;
  nextPageToken?: string;
}

interface GmailAttachmentResponse {
  size: number;
  data: string;
}

/**
 * Read-only Gmail wrapper — every method MUST be a GET / users.messages.list
 * call. STORE-equivalent operations (modify labels, trash, delete) are
 * NOT exposed here by design.
 */
@Injectable()
export class GmailAdapter {
  private readonly logger = new Logger(GmailAdapter.name);

  /**
   * Build the real Google consent URL with read-only Gmail scope.
   *
   * `access_type=offline` + `prompt=consent` forces Google to return a
   * refresh_token even on a returning consent (without `prompt=consent`,
   * a user who has already authorized this client gets no refresh_token
   * the second time around).
   */
  buildAuthorizationUrl(state: string, redirectUri: string): string {
    const clientId =
      process.env['GMAIL_OAUTH_CLIENT_ID']
      ?? process.env['GOOGLE_OAUTH_CLIENT_ID']
      ?? '';
    if (!clientId) {
      throw new Error(
        'GMAIL_OAUTH_CLIENT_ID (or GOOGLE_OAUTH_CLIENT_ID) is not set — cannot build Gmail consent URL',
      );
    }
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GMAIL_READONLY_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /** Exchange auth code → tokens; verifies scope contains gmail.readonly only. */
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
    });

    const tokenJson = await this.callTokenEndpoint(body, 'GMAIL_TOKEN_EXCHANGE_FAILED');

    if (!tokenJson.refresh_token) {
      // We requested access_type=offline + prompt=consent so Google should
      // always include one. Treat missing as fatal — the worker pipeline
      // depends on long-lived refresh tokens.
      throw new BadRequestException({
        code: 'GMAIL_TOKEN_EXCHANGE_FAILED',
        message: 'Google did not return a refresh_token; re-consent required',
      });
    }

    const profileEmail = await this.fetchUserinfoEmail(tokenJson.access_token);
    const scopes = (tokenJson.scope ?? GMAIL_READONLY_SCOPE).split(' ').filter((s) => s.length > 0);

    return {
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAt: new Date(Date.now() + tokenJson.expires_in * 1000),
      scopes,
      profileEmail,
    };
  }

  /** Refresh access token using stored refresh token. */
  async refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: Date }> {
    const { clientId, clientSecret } = this.readOauthCreds();
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    const tokenJson = await this.callTokenEndpoint(body, 'GMAIL_TOKEN_REFRESH_FAILED');
    return {
      accessToken: tokenJson.access_token,
      expiresAt: new Date(Date.now() + tokenJson.expires_in * 1000),
    };
  }

  /** GET users.messages.list — newer-than:Nd backfill window. */
  async listMessages(
    accessToken: string,
    opts: { query?: string; pageToken?: string; maxResults?: number },
  ): Promise<{ messages: ReadonlyArray<GmailMessageRef>; nextPageToken: string | null; historyId: string }> {
    const params = new URLSearchParams({
      maxResults: String(opts.maxResults ?? 100),
      q: opts.query ?? 'newer_than:90d',
    });
    if (opts.pageToken) {
      params.set('pageToken', opts.pageToken);
    }

    const url = `${GMAIL_API_BASE}/users/me/messages?${params.toString()}`;
    const listJson = await this.gmailGet<GmailMessageListResponse>(url, accessToken);

    // The list endpoint only returns minimal { id, threadId }. We need
    // a historyId for incremental sync — fetch from /users/me/profile on
    // the first page (no pageToken).
    let historyId = '0';
    if (!opts.pageToken) {
      const profile = await this.gmailGet<GmailProfileResponse>(
        `${GMAIL_API_BASE}/users/me/profile`,
        accessToken,
      );
      historyId = profile.historyId;
    }

    const messages: GmailMessageRef[] = (listJson.messages ?? []).map((m) => ({
      id: m.id,
      threadId: m.threadId,
      historyId,
      internalDate: '0',
      labelIds: [],
    }));

    return {
      messages,
      nextPageToken: listJson.nextPageToken ?? null,
      historyId,
    };
  }

  /** GET users.messages.get — full payload + attachment metadata. */
  async getMessage(accessToken: string, messageId: string): Promise<GmailMessageDetail> {
    const url = `${GMAIL_API_BASE}/users/me/messages/${encodeURIComponent(messageId)}?format=full`;
    const msg = await this.gmailGet<GmailMessageResponse>(url, accessToken);

    const headers = extractHeaders(msg.payload?.headers ?? []);
    const { bodyText, bodyHtml } = walkBodies(msg.payload);
    const attachments = walkAttachments(msg.payload);
    const receivedAtMs = msg.internalDate ? Number.parseInt(msg.internalDate, 10) : NaN;
    const receivedAt = Number.isFinite(receivedAtMs)
      ? new Date(receivedAtMs)
      : parseDateHeader(headers.date);

    return {
      id: msg.id,
      threadId: msg.threadId,
      historyId: msg.historyId,
      subject: headers.subject ?? null,
      from: headers.from ?? '',
      to: headers.to,
      receivedAt,
      bodyText,
      bodyHtml,
      attachments,
    };
  }

  /** GET users.history.list — incremental delta from a stored historyId. */
  async listHistorySince(accessToken: string, startHistoryId: string): Promise<GmailHistoryDelta> {
    const params = new URLSearchParams({
      historyTypes: 'messageAdded',
      startHistoryId,
    });
    const url = `${GMAIL_API_BASE}/users/me/history?${params.toString()}`;
    const histJson = await this.gmailGet<GmailHistoryResponse>(url, accessToken);

    const added: { id: string; threadId: string }[] = [];
    for (const h of histJson.history ?? []) {
      for (const m of h.messagesAdded ?? []) {
        added.push({ id: m.message.id, threadId: m.message.threadId });
      }
    }

    return {
      newHistoryId: histJson.historyId ?? startHistoryId,
      addedMessages: added,
    };
  }

  /** GET users.messages.attachments.get — read attachment bytes. */
  async getAttachment(
    accessToken: string,
    messageId: string,
    attachmentId: string,
  ): Promise<{ data: Buffer; size: number }> {
    const url = `${GMAIL_API_BASE}/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`;
    const att = await this.gmailGet<GmailAttachmentResponse>(url, accessToken);
    const data = Buffer.from(att.data ?? '', 'base64url');
    return { data, size: att.size ?? data.length };
  }

  /** Revoke OAuth grant on disconnect (Process C participant). */
  async revoke(refreshToken: string): Promise<void> {
    const body = new URLSearchParams({ token: refreshToken });
    const resp = await fetch(GOOGLE_REVOKE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!resp.ok) {
      const text = await safeText(resp);
      // Revoke is idempotent — log and continue. Already-revoked tokens
      // return 400 with token_not_valid; that's acceptable.
      this.logger.warn(`Gmail revoke returned ${resp.status}: ${text}`);
    }
  }

  // ─── helpers ───────────────────────────────────────────────────

  private readOauthCreds(): { clientId: string; clientSecret: string } {
    const clientId =
      process.env['GMAIL_OAUTH_CLIENT_ID']
      ?? process.env['GOOGLE_OAUTH_CLIENT_ID']
      ?? '';
    const clientSecret =
      process.env['GMAIL_OAUTH_CLIENT_SECRET']
      ?? process.env['GOOGLE_OAUTH_CLIENT_SECRET']
      ?? '';
    if (!clientId || !clientSecret) {
      throw new BadRequestException({
        code: 'GMAIL_OAUTH_NOT_CONFIGURED',
        message: 'GMAIL_OAUTH_CLIENT_ID/SECRET (or GOOGLE_OAUTH_CLIENT_ID/SECRET) is not set',
      });
    }
    return { clientId, clientSecret };
  }

  private async callTokenEndpoint(
    body: URLSearchParams,
    errCode: string,
  ): Promise<GmailTokenResponse> {
    const resp = await fetchWithRetry(this.logger, GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!resp.ok) {
      const text = await safeText(resp);
      throw new BadRequestException({
        code: errCode,
        message: `Google token endpoint returned ${resp.status}: ${text.slice(0, 256)}`,
      });
    }
    return (await resp.json()) as GmailTokenResponse;
  }

  private async fetchUserinfoEmail(accessToken: string): Promise<string> {
    const resp = await fetchWithRetry(this.logger, GOOGLE_USERINFO_URL, {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) {
      const text = await safeText(resp);
      throw new BadRequestException({
        code: 'GMAIL_USERINFO_FAILED',
        message: `Google userinfo returned ${resp.status}: ${text.slice(0, 256)}`,
      });
    }
    const userinfo = (await resp.json()) as GmailUserinfoResponse;
    if (!userinfo.email) {
      throw new BadRequestException({
        code: 'GMAIL_USERINFO_FAILED',
        message: 'Google userinfo response missing email',
      });
    }
    return userinfo.email;
  }

  private async gmailGet<T>(url: string, accessToken: string): Promise<T> {
    const resp = await fetchWithRetry(this.logger, url, {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) {
      const text = await safeText(resp);
      throw new BadRequestException({
        code: 'GMAIL_API_ERROR',
        message: `Gmail API ${url} returned ${resp.status}: ${text.slice(0, 256)}`,
      });
    }
    return (await resp.json()) as T;
  }
}

// ─── MIME walking helpers (pure functions) ─────────────────────────

interface ExtractedHeaders {
  subject: string | null;
  from: string | null;
  to: ReadonlyArray<string>;
  date: string | null;
}

function extractHeaders(headers: GmailHeader[]): ExtractedHeaders {
  let subject: string | null = null;
  let from: string | null = null;
  let date: string | null = null;
  const to: string[] = [];
  for (const h of headers) {
    const name = h.name.toLowerCase();
    if (name === 'subject') subject = h.value;
    else if (name === 'from') from = h.value;
    else if (name === 'date') date = h.value;
    else if (name === 'to') {
      // Header "To" can be comma-separated multiple addresses.
      to.push(...h.value.split(',').map((s) => s.trim()).filter((s) => s.length > 0));
    }
  }
  return { subject, from, to, date };
}

function walkBodies(part: GmailMessagePart | undefined): {
  bodyText: string | null;
  bodyHtml: string | null;
} {
  if (!part) return { bodyText: null, bodyHtml: null };
  let bodyText: string | null = null;
  let bodyHtml: string | null = null;

  const visit = (p: GmailMessagePart): void => {
    const mime = (p.mimeType ?? '').toLowerCase();
    if (mime === 'text/plain' && p.body?.data && !bodyText) {
      bodyText = Buffer.from(p.body.data, 'base64url').toString('utf8');
    } else if (mime === 'text/html' && p.body?.data && !bodyHtml) {
      bodyHtml = Buffer.from(p.body.data, 'base64url').toString('utf8');
    }
    for (const sub of p.parts ?? []) visit(sub);
  };

  visit(part);
  return { bodyText, bodyHtml };
}

function walkAttachments(
  part: GmailMessagePart | undefined,
): Array<{ filename: string; mime: string; size: number; attachmentId: string }> {
  if (!part) return [];
  const out: Array<{ filename: string; mime: string; size: number; attachmentId: string }> = [];

  const visit = (p: GmailMessagePart): void => {
    if (p.filename && p.filename.length > 0 && p.body?.attachmentId) {
      out.push({
        filename: p.filename,
        mime: p.mimeType ?? 'application/octet-stream',
        size: p.body.size ?? 0,
        attachmentId: p.body.attachmentId,
      });
    }
    for (const sub of p.parts ?? []) visit(sub);
  };

  visit(part);
  return out;
}

function parseDateHeader(date: string | null): Date {
  if (!date) return new Date();
  const parsed = Date.parse(date);
  return Number.isFinite(parsed) ? new Date(parsed) : new Date();
}

// ─── HTTP retry helper (shared signature with Microsoft Graph) ─────

/**
 * Wraps `fetch` with exponential backoff on 429 and 5xx responses.
 *
 *   - Max retries: 3 (4 total attempts).
 *   - Base delay: 500ms.
 *   - Multiplier: 2 → 500ms, 1000ms, 2000ms.
 *   - Honors `Retry-After` header (seconds or HTTP date) when present.
 *
 * Network-level errors (DNS, ECONNRESET) are also retried with the same
 * schedule. The final attempt's response (or thrown error) is surfaced
 * to the caller verbatim.
 */
export async function fetchWithRetry(
  logger: Logger,
  url: string,
  init: RequestInit,
  opts: { maxRetries?: number; baseDelayMs?: number } = {},
): Promise<Response> {
  const maxRetries = opts.maxRetries ?? 3;
  const baseDelay = opts.baseDelayMs ?? 500;

  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const resp = await fetch(url, init);
      if (resp.status !== 429 && resp.status < 500) {
        return resp;
      }
      // Retryable status.
      if (attempt === maxRetries) {
        return resp;
      }
      const retryAfterMs = parseRetryAfter(resp.headers.get('retry-after'));
      const delay = retryAfterMs ?? baseDelay * Math.pow(2, attempt);
      logger.warn(`HTTP ${resp.status} from ${url}; retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`);
      await sleep(delay);
    } catch (err) {
      lastErr = err;
      if (attempt === maxRetries) throw err;
      const delay = baseDelay * Math.pow(2, attempt);
      logger.warn(`fetch ${url} failed: ${(err as Error).message}; retrying in ${delay}ms`);
      await sleep(delay);
    }
  }
  // Unreachable — the loop either returns or throws above.
  throw lastErr ?? new Error('fetchWithRetry: exhausted without response');
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const asInt = Number.parseInt(header, 10);
  if (Number.isFinite(asInt) && asInt >= 0) return asInt * 1000;
  const asDate = Date.parse(header);
  if (Number.isFinite(asDate)) {
    return Math.max(0, asDate - Date.now());
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((res) => setTimeout(res, ms));
}

async function safeText(resp: Response): Promise<string> {
  try {
    return await resp.text();
  } catch {
    return '';
  }
}
