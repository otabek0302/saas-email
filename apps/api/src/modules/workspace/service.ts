import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type { Workspace, WorkspaceMember } from '@prisma/client';
import type { Plan } from '@promptlab/types';
import { EVENT_NAMES } from '@promptlab/events';
import type { PaymentPort } from '@promptlab/ports';
import { PAYMENT_PORT } from '../payment/adapters/local.js';
import { WorkspaceRepository } from './repository.js';
import { resolveUniqueSlug } from './slug.util.js';
import {
  WORKSPACE_EVENTS,
  type WorkspaceCreatedPayload,
  type WorkspaceDeletedPayload,
} from './events.js';

export interface CreateWorkspaceInput {
  name: string;
  ownerUserId: string;
  /** Skip the plan-based quota check. Reserved for the auto-signup hook. */
  bypassQuota?: boolean;
}

export interface WorkspaceLimits {
  plan: Plan;
  current: number;
  max: number;
  canCreate: boolean;
}

/**
 * Per-plan workspace quota. Free users get a single personal workspace
 * (the one auto-created on signup); paid plans unlock more so users can
 * separate work / personal / clients into distinct mailboxes.
 *
 * The plan that gates the quota is read from the user's FIRST workspace
 * subscription — see `getUserPlan()`. Future work: track plan on the
 * user row directly to remove this indirection.
 */
export const WORKSPACE_LIMITS_BY_PLAN: Readonly<Record<Plan, number>> = Object.freeze({
  trial: 1,
  free: 1,
  pro: 5,
  enterprise: 20,
  custom: 999,
});

/**
 * S7 WORKSPACE-SERVICE — workspace CRUD + plan-based quota.
 *
 * Single-user model: each workspace has exactly one owner (the user who
 * created it). No invites, no member management, no role granularity —
 * those endpoints were stripped per the trial-demo scope cut.
 *
 * Auto-creates the user's first workspace on signup (event listener).
 */
@Injectable()
export class WorkspaceService {
  constructor(
    private readonly repo: WorkspaceRepository,
    private readonly events: EventEmitter2,
    @Inject(PAYMENT_PORT) private readonly payment: PaymentPort,
  ) {}

  // ─── Workspace CRUD ──────────────────────────────────────────

  async createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
    // Quota gate. The auto-signup path bypasses this (it's the very first
    // workspace and there's no plan resolved yet) via `bypassQuota=true`.
    if (!input.bypassQuota) {
      const limits = await this.getWorkspaceLimits(input.ownerUserId);
      if (!limits.canCreate) {
        throw new BadRequestException({
          code: 'WORKSPACE_LIMIT_REACHED',
          message: `Plan "${limits.plan}" allows ${limits.max} workspace(s); already at ${limits.current}.`,
          limits,
        });
      }
    }

    const slug = await resolveUniqueSlug(input.name, (s) => this.repo.slugAvailable(s));
    const workspace = await this.repo.create({
      name: input.name,
      slug,
      ownerUserId: input.ownerUserId,
    });
    await this.repo.addMember(workspace.id, input.ownerUserId, 'workspace_owner');

    const payload: WorkspaceCreatedPayload = {
      workspaceId: workspace.id,
      slug: workspace.slug,
      name: workspace.name,
      ownerUserId: workspace.ownerUserId,
      createdAt: workspace.createdAt.toISOString(),
    };
    this.events.emit(WORKSPACE_EVENTS.CREATED, payload);
    return workspace;
  }

  // ─── Plan-based quota ────────────────────────────────────────

  /**
   * Resolve the user's effective plan. The plan lives on each workspace's
   * subscription row, so for users with multiple workspaces we take the
   * highest tier across all their workspaces. Returns 'free' if the user
   * has no workspaces yet (signup race).
   */
  async getUserPlan(userId: string): Promise<Plan> {
    const workspaces = await this.repo.findManyForUser(userId);
    if (workspaces.length === 0) return 'free';
    const subs = await Promise.all(workspaces.map((w) => this.payment.getSubscription(w.id)));
    return resolveHighestPlan(subs.map((s) => s?.plan ?? 'free'));
  }

  async getWorkspaceLimits(userId: string): Promise<WorkspaceLimits> {
    const [workspaces, plan] = await Promise.all([
      this.repo.findManyForUser(userId),
      this.getUserPlan(userId),
    ]);
    const max = WORKSPACE_LIMITS_BY_PLAN[plan];
    const current = workspaces.length;
    return { plan, current, max, canCreate: current < max };
  }

  async getOnboardingState(userId: string): Promise<{
    needsWorkspace: boolean;
    workspaces: Workspace[];
    limits: WorkspaceLimits;
  }> {
    const workspaces = await this.repo.findManyForUser(userId);
    const limits = await this.getWorkspaceLimits(userId);
    return { needsWorkspace: workspaces.length === 0, workspaces, limits };
  }

  async listWorkspacesForUser(userId: string): Promise<Workspace[]> {
    return this.repo.findManyForUser(userId);
  }

  async getWorkspace(id: string): Promise<Workspace> {
    const ws = await this.repo.findById(id);
    if (!ws) throw new NotFoundException('workspace_not_found');
    return ws;
  }

  async updateWorkspace(
    id: string,
    userId: string,
    patch: { name?: string; autoConfirmThreshold?: number },
  ): Promise<Workspace> {
    const ws = await this.repo.findById(id);
    if (!ws) throw new NotFoundException('workspace_not_found');
    if (ws.ownerUserId !== userId) throw new ForbiddenException('forbidden');

    const cleanPatch: { name?: string; autoConfirmThreshold?: number } = {};

    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (trimmed.length === 0 || trimmed.length > 120) {
        throw new BadRequestException('invalid_name');
      }
      cleanPatch.name = trimmed;
    }

    if (patch.autoConfirmThreshold !== undefined) {
      const t = patch.autoConfirmThreshold;
      if (typeof t !== 'number' || Number.isNaN(t) || t < 0 || t > 1) {
        throw new BadRequestException('invalid_auto_confirm_threshold');
      }
      cleanPatch.autoConfirmThreshold = t;
    }

    return this.repo.update(id, cleanPatch);
  }

  async deleteWorkspace(id: string, userId: string): Promise<void> {
    const ws = await this.repo.findById(id);
    if (!ws) throw new NotFoundException('workspace_not_found');
    if (ws.ownerUserId !== userId) throw new ForbiddenException('forbidden');

    await this.repo.softDelete(id);

    const payload: WorkspaceDeletedPayload = {
      workspaceId: id,
      deletedByUserId: userId,
      deletedAt: new Date().toISOString(),
    };
    this.events.emit(WORKSPACE_EVENTS.DELETED, payload);
  }

  // ─── Membership resolution (port-facing) ──────────────────────

  /**
   * Used by the WorkspacePort.checkMembership() implementation. Other
   * modules rely on this to gate per-workspace data access.
   */
  async getMembership(workspaceId: string, userId: string): Promise<WorkspaceMember | null> {
    return this.repo.findMember(workspaceId, userId);
  }

  /**
   * Single-user model: always 1 active seat (the owner). Kept for the
   * WorkspacePort.countActiveSeats() contract; future plans that allow
   * shared workspaces would need real per-workspace member counts.
   */
  async countActiveSeats(workspaceId: string): Promise<number> {
    return this.repo.countActiveMembers(workspaceId);
  }

  // ─── Event listeners ──────────────────────────────────────────

  /**
   * Auto-provision the first workspace ("My Workspace") on signup so the
   * user can connect a mailbox immediately. Quota check is bypassed
   * because (a) this is the user's first workspace and (b) the
   * subscription row hasn't been created yet — `getUserPlan()` would
   * default to 'free' and the bootstrap would refuse itself.
   */
  @OnEvent(EVENT_NAMES.AUTH_USER_SIGNED_UP)
  async onUserSignedUp(payload: { userId: string; email: string }): Promise<void> {
    try {
      await this.createWorkspace({
        name: 'My Workspace',
        ownerUserId: payload.userId,
        bypassQuota: true,
      });
    } catch (err) {
      // Swallow so signup doesn't fail if workspace creation has a race
      // with the user row write. The next sign-in will surface the empty
      // state via /onboarding/state and the user can create one manually.
      // err intentionally not re-thrown.
      void err;
    }
  }
}

const PLAN_RANK: Record<Plan, number> = { trial: 0, free: 0, pro: 1, enterprise: 2, custom: 3 };

function resolveHighestPlan(plans: Plan[]): Plan {
  return plans.reduce((best, p) => (PLAN_RANK[p] > PLAN_RANK[best] ? p : best), 'free' as Plan);
}
