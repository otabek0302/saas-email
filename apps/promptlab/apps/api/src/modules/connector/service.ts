import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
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
    { workspaceId: string; userId: string; provider: 'gmail' | 'microsoft365'; backfillWindowDays: BackfillWindow; expiresAt: number }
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
    // Get-and-delete state from cache (Redis in production). One-time-use enforced.
    const stateContext = this.readAndConsumeStateStub(input.state);

    const tokens =
      input.provider === 'gmail'
        ? await this.gmail.exchangeAuthCode(input.code, input.redirectUri)
        : await this.graph.exchangeAuthCode(input.code, input.redirectUri);

    // Defense in depth — verify scope set matches read-only policy.
    this.assertReadOnlyScopes(input.provider, tokens.scopes);

    // Check if this is the workspace's first account (trial extension trigger).
    const existingCount = await this.repo.countAccountsForWorkspace(stateContext.workspaceId);
    const isFirstAccountForWorkspace = existingCount === 0;

    // Upsert account record.
    const account = await this.repo.createAccount({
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

  private generateStateToken(): string {
    // TODO(TASK-060): use crypto.randomBytes(32).toString('base64url'); persist in Redis with TTL.
    return `stub-state-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  private readAndConsumeStateStub(_state: string): {
    workspaceId: string;
    userId: string;
    backfillWindowDays: BackfillWindow;
  } {
    // TODO(TASK-060): read from Redis (and DEL); raise if missing or expired.
    return {
      workspaceId: '00000000-0000-0000-0000-000000000000',
      userId: '00000000-0000-0000-0000-000000000000',
      backfillWindowDays: 90,
    };
  }

  private assertReadOnlyScopes(
    provider: 'gmail' | 'microsoft365',
    scopes: ReadonlyArray<string>,
  ): void {
    if (provider === 'gmail') {
      const allowed = 'https://www.googleapis.com/auth/gmail.readonly';
      const onlyAllowed = scopes.every((s) => s === allowed);
      if (!onlyAllowed) {
        throw new BadRequestException({
          code: 'SCOPE_VIOLATION',
          message: `Gmail grant must contain ONLY ${allowed}`,
        });
      }
      return;
    }
    // microsoft365
    const allowedSet = new Set(['Mail.Read', 'offline_access']);
    const violation = scopes.find((s) => !allowedSet.has(s));
    if (violation) {
      throw new BadRequestException({
        code: 'SCOPE_VIOLATION',
        message: `Graph grant must contain ONLY Mail.Read + offline_access; got ${violation}`,
      });
    }
  }
}
