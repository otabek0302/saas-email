import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ApiSuccess, BackfillWindow } from '@promptlab/types';
import type { WorkspacePort } from '@promptlab/ports';
import { EVENT_NAMES } from '@promptlab/events';
import { ConnectorService } from './service.js';
import { verifyAccessToken, jwtConfigFromEnv } from '../identity/jwt.util.js';
import { WORKSPACE_PORT } from '../workspace/adapters/local.js';

/**
 * S8 CONNECTOR-SERVICE — REST handlers.
 *
 * Route prefix `/api` added globally by main.ts.
 *
 * Auth is handled by the global onRequest hook in server.ts (Bearer JWT → x-user-id).
 * A NestJS-level AuthGuard + workspace membership guard is still pending.
 */
@Controller('accounts')
export class AccountsController {
  constructor(
    private readonly connector: ConnectorService,
    @Inject(WORKSPACE_PORT) private readonly workspaces: WorkspacePort,
    private readonly events: EventEmitter2,
  ) {}

  // ─── Gmail (TASK-060) ─────────────────────────────────────────
  @Post('gmail/connect')
  @HttpCode(200)
  @Throttle({ default: { ttl: 5 * 60_000, limit: 10 } })
  async gmailConnect(
    @Req() req: FastifyRequest,
    @Body() body: { workspaceId: string; backfillWindowDays: BackfillWindow; redirectUri: string },
  ) {
    const userId = readUserId(req);
    const result = await this.connector.initiateOAuth({
      provider: 'gmail',
      workspaceId: body.workspaceId,
      userId,
      backfillWindowDays: body.backfillWindowDays,
      redirectUri: body.redirectUri,
    });
    return ok(result);
  }

  @Get('gmail/callback')
  async gmailCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('redirect_uri') redirectUri: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    return this.handleMailboxCallback({
      provider: 'gmail',
      code,
      state,
      redirectUri,
      req,
      reply,
    });
  }

  // ─── Microsoft 365 (TASK-061) ─────────────────────────────────
  @Post('microsoft365/connect')
  @HttpCode(200)
  @Throttle({ default: { ttl: 5 * 60_000, limit: 10 } })
  async msConnect(
    @Req() req: FastifyRequest,
    @Body() body: { workspaceId: string; backfillWindowDays: BackfillWindow; redirectUri: string },
  ) {
    const userId = readUserId(req);
    const result = await this.connector.initiateOAuth({
      provider: 'microsoft365',
      workspaceId: body.workspaceId,
      userId,
      backfillWindowDays: body.backfillWindowDays,
      redirectUri: body.redirectUri,
    });
    return ok(result);
  }

  @Get('microsoft365/callback')
  async msCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('redirect_uri') redirectUri: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    return this.handleMailboxCallback({
      provider: 'microsoft365',
      code,
      state,
      redirectUri,
      req,
      reply,
    });
  }

  /**
   * Shared OAuth-callback handler for Gmail + Microsoft 365.
   *
   * Browser flow: end-user is sitting on a Google/Microsoft consent screen on
   * port 4000 (the API). After we exchange the code, we must bounce them back
   * to the web app on port 3000 — otherwise they're stranded looking at raw
   * JSON. On error we also redirect, surfacing the error code via query param
   * so the UI can show a useful toast.
   */
  private async handleMailboxCallback(input: {
    provider: 'gmail' | 'microsoft365';
    code: string;
    state: string;
    redirectUri: string;
    req: FastifyRequest;
    reply: FastifyReply;
  }) {
    const appUrl = process.env['APP_URL'] || 'http://localhost:3000';
    try {
      const result = await this.connector.handleOAuthCallback({
        provider: input.provider,
        code: input.code,
        state: input.state,
        redirectUri: input.redirectUri,
        ip: input.req.ip ?? '',
        userAgent:
          (input.req.headers['user-agent'] as string | undefined) ?? null,
      });
      const target = `${appUrl}/integrations?connected=${input.provider}&account=${encodeURIComponent(result.accountId)}`;
      return input.reply.redirect(target, 302);
    } catch (err) {
      const code =
        (err as { code?: string; response?: { code?: string } }).code ??
        (err as { response?: { code?: string } }).response?.code ??
        'OAUTH_CALLBACK_FAILED';
      const target = `${appUrl}/integrations?error=${encodeURIComponent(code)}&provider=${input.provider}`;
      return input.reply.redirect(target, 302);
    }
  }

  // ─── IMAP (TASK-062) ──────────────────────────────────────────
  @Post('imap/connect')
  @HttpCode(200)
  @Throttle({ default: { ttl: 5 * 60_000, limit: 10 } })
  async imapConnect(
    @Req() req: FastifyRequest,
    @Body()
    body: {
      workspaceId: string;
      email: string;
      backfillWindowDays: BackfillWindow;
      credentials: {
        host: string;
        port: number;
        secure: boolean;
        username: string;
        password: string;
      };
    },
  ) {
    const userId = readUserId(req);
    const result = await this.connector.connectImap({
      workspaceId: body.workspaceId,
      userId,
      email: body.email,
      credentials: body.credentials,
      backfillWindowDays: body.backfillWindowDays,
      ip: req.ip ?? '',
      userAgent: (req.headers['user-agent'] as string | undefined) ?? null,
    });
    return ok(result);
  }

  // ─── Account list / detail ────────────────────────────────────
  @Get()
  async list(
    @Req() req: FastifyRequest,
    @Headers('x-workspace-id') workspaceIdHeader: string | undefined,
  ) {
    const userId = readUserId(req);
    const workspaceId = (workspaceIdHeader ?? '').trim();
    if (!workspaceId) {
      throw new BadRequestException({
        code: 'WORKSPACE_REQUIRED',
        message: 'X-Workspace-Id header is required',
      });
    }
    await assertWorkspaceMember(this.workspaces, workspaceId, userId);
    const accounts = await this.connector.listForWorkspace(workspaceId);
    return ok(accounts);
  }

  @Get(':id')
  async detail(
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Headers('x-workspace-id') workspaceIdHeader: string | undefined,
  ) {
    const userId = readUserId(req);
    const account = await this.connector.getAccount(id);
    if (!account) {
      return { success: false, data: null, error: { code: 'ACCOUNT_NOT_FOUND', message: 'Account not found' } };
    }
    // The account's workspace MUST match the caller's X-Workspace-Id header,
    // and the caller MUST be a member of that workspace. Otherwise a leaked
    // account id from a sibling tenant could be read across workspaces.
    const workspaceId = (workspaceIdHeader ?? '').trim();
    if (!workspaceId) {
      throw new BadRequestException({
        code: 'WORKSPACE_REQUIRED',
        message: 'X-Workspace-Id header is required',
      });
    }
    if (account.workspaceId !== workspaceId) {
      throw new ForbiddenException({
        code: 'ACCOUNT_WORKSPACE_MISMATCH',
        message: 'Account does not belong to the requested workspace',
      });
    }
    await assertWorkspaceMember(this.workspaces, workspaceId, userId);
    return ok(account);
  }

  // ─── Lifecycle ────────────────────────────────────────────────
  @Post(':id/pause')
  @HttpCode(200)
  async pause(@Param('id') id: string) {
    const account = await this.connector.pause(id);
    return ok(account);
  }

  @Post(':id/resume')
  @HttpCode(200)
  async resume(@Param('id') id: string) {
    const account = await this.connector.resume(id);
    return ok(account);
  }

  @Post(':id/reauth')
  @HttpCode(200)
  async reauth(@Param('id') id: string, @Body() body: { redirectUri: string }, @Req() req: FastifyRequest) {
    const userId = readUserId(req);
    const result = await this.connector.reauth(id, body.redirectUri, userId);
    return ok(result);
  }

  @Delete(':id')
  @HttpCode(200)
  async disconnect(@Param('id') id: string, @Req() req: FastifyRequest) {
    const userId = readUserId(req);
    const result = await this.connector.disconnectAccount(id, userId);
    return ok(result);
  }

  /**
   * Re-fires the SYNC_COMPLETED event for an account so the AI parse worker
   * fans out parse jobs for any raw_emails left in `pending`/`failed` status.
   * Used after fixing a worker-side bug that swallowed a prior fanout.
   */
  @Post(':id/reparse')
  @HttpCode(202)
  async reparse(@Param('id') id: string) {
    const account = await this.connector.getAccount(id);
    if (!account) {
      throw new BadRequestException({ code: 'ACCOUNT_NOT_FOUND', message: 'Account not found' });
    }
    this.events.emit(EVENT_NAMES.ACCOUNT_SYNC_COMPLETED, {
      accountId: account.id,
      workspaceId: account.workspaceId,
      type: 'backfill',
    });
    return ok({ accepted: true, accountId: account.id });
  }
}

// ─── helpers ──────────────────────────────────────────────────────
function ok<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}

// External dependency: shared AuthGuard utility from S1 identity replaces
// these header-based stubs once the guard is exposed.
function readUserId(req: FastifyRequest): string {
  const authHeader = (req.headers['authorization'] as string | undefined) ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const claims = verifyAccessToken(token, jwtConfigFromEnv());
      return claims.sub;
    } catch {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
    }
  }
  if (process.env['NODE_ENV'] !== 'production') {
    const value = (req.headers['x-user-id'] as string | undefined) ?? '';
    if (value) return value;
  }
  throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
}

/**
 * Membership-or-ownership guard.
 *
 * Allows the request through iff:
 *  - the workspace exists AND
 *  - the caller is either a current member OR the workspace owner.
 *
 * The owner-fallback covers freshly-created workspaces where the
 * `workspace_members` row may not have been backfilled yet — without it
 * the workspace creator would lose access to their own data.
 */
async function assertWorkspaceMember(
  workspaces: WorkspacePort,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const ws = await workspaces.getWorkspace(workspaceId);
  if (!ws) {
    throw new ForbiddenException({
      code: 'WORKSPACE_FORBIDDEN',
      message: 'Workspace not accessible',
    });
  }
  if (ws.ownerUserId === userId) return;
  const membership = await workspaces.checkMembership(workspaceId, userId);
  if (!membership.isMember) {
    throw new ForbiddenException({
      code: 'WORKSPACE_FORBIDDEN',
      message: 'Workspace not accessible',
    });
  }
}
