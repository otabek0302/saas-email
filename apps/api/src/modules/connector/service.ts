import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomBytes } from 'node:crypto';
import type { ConnectorPort, EmailAccountSummary } from '@promptlab/ports/connector.js';
import type { AccountStatus, BackfillWindow, ConnectorProvider } from '@promptlab/types';
import { ConnectorRepository } from './repository.js';
import { GmailAdapter } from './adapters/gmail.adapter.js';
import { MicrosoftGraphAdapter } from './adapters/microsoft-graph.adapter.js';
import { ImapAdapter, type ImapCredentials } from './adapters/imap.adapter.js';
import { KmsAdapter } from './kms.adapter.js';
import { CONNECTOR_EVENTS, type AccountConnectedPayload } from './events.js';

/**
 * S8 CONNECTOR-SERVICE — concrete implementation of ConnectorPort.
 *
 * Bound in compose-root via adapters/local.ts.
 *
 * Responsibilities:
 *   - OAuth flow orchestration (Gmail readonly + Graph Mail.Read+offline_access)
 *   - IMAP credential validation + persistence
 *   - Per-account status lifecycle (connecting → active → paused/error/revoked → deleted)
 *   - Envelope-encrypted credential storage (KMS DEK + master CMK)
 *   - Process C disconnect chain (delegated to DisconnectService)
 *   - First-connect trigger for trial extension (event emit)
 *
 * Read-only contract enforced at the ADAPTER level — see adapters/*.
 */
@Injectable()
export class ConnectorService implements ConnectorPort {
  private readonly logger = new Logger(ConnectorService.name);

  /**
   * In-process state cache for OAuth state tokens.
   * External dependency: Redis with 10-min TTL replaces this Map in production.
   * The Map is safe in single-process mode and the test env.
   */
  private readonly stateCache = new Map<
    string,
    {
      workspaceId: string;
      userId: string;
      provider: 'gmail' | 'microsoft365';
      backfillWindowDays: BackfillWindow;
      redirectUri: string;
      expiresAt: number;
    }
  >();

  constructor(
    private readonly repo: ConnectorRepository,
    private readonly gmail: GmailAdapter,
    private readonly graph: MicrosoftGraphAdapter,
    private readonly imap: ImapAdapter,
    private readonly kms: KmsAdapter,
    private readonly events: EventEmitter2,
  ) {}

  // ─── ConnectorPort surface (consumed by other modules) ─────────
  async getAccount(id: string): Promise<EmailAccountSummary | null> {
    const account = await this.repo.findAccountById(id);
    return account ? this.toSummary(account) : null;
  }

  async listForWorkspace(workspaceId: string): Promise<ReadonlyArray<EmailAccountSummary>> {
    const accounts = await this.repo.listAccountsForWorkspace(workspaceId);
    return accounts.map((a) => this.toSummary(a));
  }

  async markStatus(id: string, status: AccountStatus): Promise<void> {
    await this.repo.setAccountStatus(id, status);
  }

  // ─── OAuth flows (Gmail / Graph) — TASK-060 / TASK-061 ─────────

  /** Initiate OAuth: stash workspaceId+userId in state (10-min TTL in Redis). */
  async initiateOAuth(input: {
    provider: 'gmail' | 'microsoft365';
    workspaceId: string;
    userId: string;
    backfillWindowDays: BackfillWindow;
    redirectUri: string;
  }): Promise<{ authorizationUrl: string; state: string }> {
    const state = this.generateStateToken();

    // External dependency: Redis with 10-min TTL replaces this Map in
    // production for cross-process state. Map is correct for single-process
    // + test env. State entries are one-time use (deleted on callback).
    this.stateCache.set(state, {
      workspaceId: input.workspaceId,
      userId: input.userId,
      provider: input.provider,
      backfillWindowDays: input.backfillWindowDays,
      redirectUri: input.redirectUri,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    this.logger.debug(`OAuth state created for workspace=${input.workspaceId}`);

    const authorizationUrl =
      input.provider === 'gmail'
        ? this.gmail.buildAuthorizationUrl(state, input.redirectUri)
        : this.graph.buildAuthorizationUrl(state, input.redirectUri);

    return { authorizationUrl, state };
  }

  /** Handle OAuth callback: exchange code, encrypt, persist, emit. */
  async handleOAuthCallback(input: {
    provider: 'gmail' | 'microsoft365';
    code: string;
    state: string;
    redirectUri: string;
    ip: string;
    userAgent: string | null;
  }): Promise<{ accountId: string; isFirstAccountForWorkspace: boolean }> {
    // Get-and-delete state from cache. One-time-use enforced.
    const stateContext = this.readAndConsumeState(input.state);

    // Defense in depth: callback URL must match the provider the state was
    // issued for. Prevents cross-provider state replay (`stateContext.provider`
    // is bound at start, `input.provider` is the route the callback hit).
    if (stateContext.provider !== input.provider) {
      throw new UnauthorizedException({
        code: 'OAUTH_STATE_PROVIDER_MISMATCH',
        message: 'State token was issued for a different provider',
      });
    }

    // Google does NOT echo redirect_uri back on the callback URL. We MUST use
    // the redirect_uri that was sent in the original authorization request
    // (stashed in stateCache) for the token-exchange POST — otherwise Google
    // rejects with policy violation.
    const redirectUriForExchange = stateContext.redirectUri || input.redirectUri;

    const tokens =
      input.provider === 'gmail'
        ? await this.gmail.exchangeAuthCode(input.code, redirectUriForExchange)
        : await this.graph.exchangeAuthCode(input.code, redirectUriForExchange);

    // Defense in depth — verify scope set matches read-only policy.
    this.assertReadOnlyScopes(input.provider, tokens.scopes);

    // Check if this is the workspace's first account (trial extension trigger).
    const existingCount = await this.repo.countAccountsForWorkspace(stateContext.workspaceId);
    const isFirstAccountForWorkspace = existingCount === 0;

    // Upsert by (workspace, provider, email). Re-connecting the same mailbox
    // (e.g. after a soft-delete or earlier stub run) reuses the existing row
    // and flips it back to 'active' rather than failing on the unique key.
    const existing = await this.repo.findAccountByProviderEmail(
      stateContext.workspaceId,
      input.provider,
      tokens.profileEmail,
    );
    const account = existing
      ? await this.repo.updateAccount(existing.id, {
          status: 'active',
          backfillWindowDays: stateContext.backfillWindowDays,
        })
      : await this.repo.createAccount({
          workspaceId: stateContext.workspaceId,
          provider: input.provider,
          email: tokens.profileEmail,
          backfillWindowDays: stateContext.backfillWindowDays,
          status: 'active',
        });

    // Envelope-encrypt refresh token and persist.
    const envelope = await this.kms.encrypt(Buffer.from(tokens.refreshToken, 'utf8'));
    await this.repo.upsertCredential(account.id, {
      credentialType: 'oauth_refresh',
      dataEncrypted: this.kms.serialize(envelope),
      kmsKeyId: envelope.kmsKeyId,
    });

    // Immutable consent record.
    await this.repo.recordConsent({
      accountId: account.id,
      scopes: [...tokens.scopes],
      ip: input.ip,
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
    });

    // Emit ACCOUNT_CONNECTED → S6 PAYMENT extends trial 3→7 when isFirst=true;
    // S9 SYNC enqueues backfill job; S4 AUDIT logs compliance trail.
    const connectedPayload: AccountConnectedPayload = {
      accountId: account.id,
      workspaceId: stateContext.workspaceId,
      provider: input.provider,
      email: tokens.profileEmail,
      connectedByUserId: stateContext.userId,
      backfillWindowDays: stateContext.backfillWindowDays as 30 | 90 | 180,
      connectedAt: new Date().toISOString(),
      isFirstAccountForWorkspace,
    };
    this.events.emit(CONNECTOR_EVENTS.ACCOUNT_CONNECTED, connectedPayload);

    return { accountId: account.id, isFirstAccountForWorkspace };
  }

  // ─── IMAP flow — TASK-062 ──────────────────────────────────────

  async connectImap(input: {
    workspaceId: string;
    userId: string;
    email: string;
    credentials: ImapCredentials;
    backfillWindowDays: BackfillWindow;
    ip: string;
    userAgent: string | null;
  }): Promise<{ accountId: string; isFirstAccountForWorkspace: boolean }> {
    const validation = await this.imap.validateConnection(input.credentials);
    if (!validation.ok) {
      throw new BadRequestException({ code: 'IMAP_CONNECTION_FAILED', message: validation.reason });
    }

    const existingCount = await this.repo.countAccountsForWorkspace(input.workspaceId);
    const isFirstAccountForWorkspace = existingCount === 0;

    const account = await this.repo.createAccount({
      workspaceId: input.workspaceId,
      provider: 'imap',
      email: input.email,
      backfillWindowDays: input.backfillWindowDays,
      status: 'active',
    });

    // Encrypt IMAP password (plus host/port for portability) as one envelope.
    const secretJson = JSON.stringify(input.credentials);
    const envelope = await this.kms.encrypt(Buffer.from(secretJson, 'utf8'));
    await this.repo.upsertCredential(account.id, {
      credentialType: 'imap_password',
      dataEncrypted: this.kms.serialize(envelope),
      kmsKeyId: envelope.kmsKeyId,
    });

    await this.repo.recordConsent({
      accountId: account.id,
      scopes: ['imap.fetch', 'imap.uid_search'],
      ip: input.ip,
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
    });

    // Emit ACCOUNT_CONNECTED → trial extension + backfill enqueue.
    const connectedPayload: AccountConnectedPayload = {
      accountId: account.id,
      workspaceId: input.workspaceId,
      provider: 'imap',
      email: input.email,
      connectedByUserId: input.userId,
      backfillWindowDays: input.backfillWindowDays as 30 | 90 | 180,
      connectedAt: new Date().toISOString(),
      isFirstAccountForWorkspace,
    };
    this.events.emit(CONNECTOR_EVENTS.ACCOUNT_CONNECTED, connectedPayload);

    return { accountId: account.id, isFirstAccountForWorkspace };
  }

  // ─── lifecycle ─────────────────────────────────────────────────

  async pause(accountId: string): Promise<EmailAccountSummary> {
    const updated = await this.repo.setAccountStatus(accountId, 'paused');
    // External dependency: S9 SYNC subscribes to status changes via
    // dedicated repository listeners or polling; no event emit needed here.
    return this.toSummary(updated);
  }

  async resume(accountId: string): Promise<EmailAccountSummary> {
    const account = await this.repo.findAccountById(accountId);
    if (!account) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Account not found' });
    }
    if (account.status !== 'paused' && account.status !== 'error') {
      throw new BadRequestException({
        code: 'INVALID_STATE',
        message: `Cannot resume from status ${account.status}`,
      });
    }
    const updated = await this.repo.setAccountStatus(accountId, 'active');
    // External dependency: S9 SYNC re-attaches workers via its own
    // status-change subscription.
    return this.toSummary(updated);
  }

  async disconnectAccount(
    accountId: string,
    disconnectedByUserId: string,
  ): Promise<{ accountId: string; provider: ConnectorProvider; email: string }> {
    const account = await this.repo.findAccountById(accountId);
    if (!account) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Account not found' });
    }
    if (account.status === 'deleted') {
      throw new BadRequestException({
        code: 'ALREADY_DISCONNECTED',
        message: 'Account is already disconnected',
      });
    }

    if (account.provider !== 'imap') {
      try {
        const credential = await this.repo.findCredential(accountId);
        if (credential?.dataEncrypted) {
          const envelope = this.kms.deserialize(credential.dataEncrypted as Buffer);
          const refreshToken = (await this.kms.decrypt(envelope)).toString('utf8');
          if (account.provider === 'gmail') {
            await this.gmail.revoke(refreshToken);
          } else {
            await this.graph.revoke(refreshToken);
          }
        }
      } catch (err) {
        this.logger.warn(
          `Provider revoke failed for account=${accountId}: ${(err as Error).message}. Continuing soft-delete.`,
        );
      }
    }

    try {
      await this.repo.deleteCredential(accountId);
    } catch {
      // already gone — ignore
    }
    await this.repo.setAccountStatus(accountId, 'deleted');

    this.events.emit(CONNECTOR_EVENTS.ACCOUNT_DISCONNECTED, {
      accountId,
      workspaceId: account.workspaceId,
      provider: account.provider,
      email: account.email,
      reason: 'user_disconnect',
      disconnectedByUserId,
      disconnectedAt: new Date().toISOString(),
    });

    return { accountId, provider: account.provider, email: account.email };
  }

  /**
   * Decrypt stored credentials and return a fresh access token for the
   * given account. Used by S9 SYNC processors before each provider call.
   *
   * For OAuth (gmail / microsoft365): decrypts the stored refresh token
   * via KMS and calls the adapter's `refreshAccessToken` to mint a new
   * access token.
   * For IMAP: returns the raw credentials object so the caller can pass
   * it back to ImapAdapter.
   *
   * Throws NotFoundException if the account or credential row is missing.
   */
  async getDecryptedTokens(accountId: string): Promise<
    | { provider: 'gmail' | 'microsoft365'; accessToken: string; expiresAt: Date; refreshToken: string }
    | { provider: 'imap'; credentials: ImapCredentials }
  > {
    const account = await this.repo.findAccountById(accountId);
    if (!account) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Account not found' });
    }
    const credential = await this.repo.findCredential(accountId);
    if (!credential) {
      throw new NotFoundException({
        code: 'CREDENTIAL_NOT_FOUND',
        message: 'No stored credential for account',
      });
    }

    const envelope = this.kms.deserialize(credential.dataEncrypted);
    const plaintext = (await this.kms.decrypt(envelope)).toString('utf8');

    if (account.provider === 'imap') {
      const parsed = JSON.parse(plaintext) as ImapCredentials;
      return { provider: 'imap', credentials: parsed };
    }

    const refreshToken = plaintext;
    const refreshed =
      account.provider === 'gmail'
        ? await this.gmail.refreshAccessToken(refreshToken)
        : await this.graph.refreshAccessToken(refreshToken);

    return {
      provider: account.provider,
      accessToken: refreshed.accessToken,
      expiresAt: refreshed.expiresAt,
      refreshToken,
    };
  }

  /** Re-OAuth path for refresh-token expiry / revoked grant. */
  async reauth(accountId: string, redirectUri: string): Promise<{ authorizationUrl: string; state: string }> {
    const account = await this.repo.findAccountById(accountId);
    if (!account) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Account not found' });
    }
    if (account.provider === 'imap') {
      throw new BadRequestException({ code: 'REAUTH_NOT_APPLICABLE', message: 'Use IMAP password update instead' });
    }
    return this.initiateOAuth({
      provider: account.provider,
      workspaceId: account.workspaceId,
      userId: 'unknown', // TODO(TASK-060): pull from auth context
      backfillWindowDays: account.backfillWindowDays as BackfillWindow,
      redirectUri,
    });
  }

  // ─── helpers ───────────────────────────────────────────────────

  private toSummary(account: {
    id: string;
    workspaceId: string;
    provider: ConnectorProvider;
    email: string;
    status: AccountStatus;
    lastSyncAt: Date | null;
    lastSyncCursor: string | null;
  }): EmailAccountSummary {
    return {
      id: account.id,
      workspaceId: account.workspaceId,
      provider: account.provider,
      email: account.email,
      status: account.status,
      lastSyncAt: account.lastSyncAt,
      lastSyncCursor: account.lastSyncCursor,
    };
  }

  /**
   * 256-bit cryptographically secure state token. base64url-encoded so it
   * survives the OAuth round-trip via Google's `state` query parameter.
   * Previously used `Math.random()` which is forgeable; now uses
   * `crypto.randomBytes(32)`.
   */
  private generateStateToken(): string {
    return randomBytes(32).toString('base64url');
  }

  /**
   * Consume a state token issued by `generateStateToken`. Atomic
   * get-and-delete via the in-memory `stateCache` Map (cross-process
   * Redis caching is TODO — single-replica API is fine for now).
   *
   * Throws `OAUTH_STATE_INVALID` (401) if the state is unknown, already
   * consumed, or past its 10-minute TTL.
   */
  private readAndConsumeState(state: string): {
    workspaceId: string;
    userId: string;
    provider: 'gmail' | 'microsoft365';
    backfillWindowDays: BackfillWindow;
    redirectUri: string;
  } {
    if (!state || typeof state !== 'string') {
      throw new UnauthorizedException({
        code: 'OAUTH_STATE_INVALID',
        message: 'OAuth state token missing or malformed',
      });
    }
    const entry = this.stateCache.get(state);
    // Atomic consume: delete BEFORE the success check so retries can't
    // reuse the same state if the caller is slow to read the result.
    this.stateCache.delete(state);
    if (!entry) {
      throw new UnauthorizedException({
        code: 'OAUTH_STATE_INVALID',
        message: 'OAuth state token unknown or already consumed',
      });
    }
    if (entry.expiresAt <= Date.now()) {
      throw new UnauthorizedException({
        code: 'OAUTH_STATE_EXPIRED',
        message: 'OAuth state token expired (10-minute TTL)',
      });
    }
    return {
      workspaceId: entry.workspaceId,
      userId: entry.userId,
      provider: entry.provider,
      backfillWindowDays: entry.backfillWindowDays,
      redirectUri: entry.redirectUri,
    };
  }

  /**
   * Verify the granted scope set is read-only — i.e. CONTAINS the required
   * read-only scopes AND does NOT contain any mutating scopes. We can't
   * require strict set equality because both providers attach extras the
   * client never asked for:
   *
   *   - Google always appends `openid` when the `userinfo` endpoint is
   *     touched, and may add `email`/`profile` when `include_granted_scopes`
   *     is on (which our auth URL sets).
   *   - Microsoft prepends `User.Read` to every Graph grant by default and
   *     issues OIDC scopes (`openid`, `profile`, `email`) regardless of
   *     what the client requested.
   *
   * Policy is therefore: required scope MUST be present, AND no scope
   * may match the explicit mutating-write deny-list.
   */
  private assertReadOnlyScopes(
    provider: 'gmail' | 'microsoft365',
    scopes: ReadonlyArray<string>,
  ): void {
    if (provider === 'gmail') {
      const required = 'https://www.googleapis.com/auth/gmail.readonly';
      if (!scopes.includes(required)) {
        throw new BadRequestException({
          code: 'SCOPE_VIOLATION',
          message: `Gmail grant must include ${required}`,
        });
      }
      // Reject any Gmail write/admin scope.
      const writeScopes = scopes.filter((s) =>
        s.startsWith('https://www.googleapis.com/auth/gmail.') && s !== required,
      );
      if (writeScopes.length > 0) {
        throw new BadRequestException({
          code: 'SCOPE_VIOLATION',
          message: `Gmail grant contains non-readonly scope(s): ${writeScopes.join(', ')}`,
        });
      }
      return;
    }
    // microsoft365 — must contain Mail.Read; deny any Mail.* write scope.
    if (!scopes.includes('Mail.Read')) {
      throw new BadRequestException({
        code: 'SCOPE_VIOLATION',
        message: 'Graph grant must include Mail.Read',
      });
    }
    const mailWriteScopes = scopes.filter((s) => {
      const lower = s.toLowerCase();
      return (
        lower === 'mail.readwrite' ||
        lower === 'mail.send' ||
        lower.startsWith('mail.readwrite.') ||
        lower.startsWith('mail.send.')
      );
    });
    if (mailWriteScopes.length > 0) {
      throw new BadRequestException({
        code: 'SCOPE_VIOLATION',
        message: `Graph grant contains write scope(s): ${mailWriteScopes.join(', ')}`,
      });
    }
  }
}
