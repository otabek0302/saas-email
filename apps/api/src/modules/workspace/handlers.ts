import { Body, Controller, Delete, Get, Headers, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { WorkspaceService } from './service.js';

const createWorkspaceSchema = z.object({ name: z.string().min(1).max(120) });
const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  autoConfirmThreshold: z.number().min(0).max(1).optional(),
});

/**
 * Workspace endpoints. All return the `{ success, data }` envelope.
 *
 * Surface — single-user model:
 *   GET    /workspaces            list user's workspaces
 *   POST   /workspaces            create a new workspace (gated by plan quota)
 *   GET    /workspaces/limits     plan + current/max count (for UI gating)
 *   GET    /workspaces/:id        single workspace
 *   PATCH  /workspaces/:id        rename / settings
 *   DELETE /workspaces/:id        soft-delete
 *   GET    /onboarding/state      first-signin check
 *
 * No member/invite endpoints — users own their own workspaces only.
 *
 * Auth is handled by the global onRequest hook in server.ts which decodes
 * the Bearer JWT into the x-user-id header. The NestJS-level guard is still
 * pending (no AuthGuard decorator here yet).
 */
@Controller()
export class WorkspaceController {
  constructor(private readonly service: WorkspaceService) {}

  @Get('workspaces')
  async list(@Headers('x-user-id') userId: string) {
    const data = await this.service.listWorkspacesForUser(userId);
    return { success: true, data };
  }

  @Get('workspaces/limits')
  async limits(@Headers('x-user-id') userId: string) {
    const data = await this.service.getWorkspaceLimits(userId);
    return { success: true, data };
  }

  @Get('onboarding/state')
  async onboardingState(@Headers('x-user-id') userId: string) {
    const data = await this.service.getOnboardingState(userId);
    return { success: true, data };
  }

  @Post('workspaces')
  async create(@Headers('x-user-id') userId: string, @Body() body: unknown) {
    const parsed = createWorkspaceSchema.parse(body);
    const data = await this.service.createWorkspace({
      name: parsed.name,
      ownerUserId: userId,
    });
    return { success: true, data };
  }

  @Get('workspaces/:id')
  async get(@Param('id') id: string) {
    const data = await this.service.getWorkspace(id);
    return { success: true, data };
  }

  @Patch('workspaces/:id')
  async update(
    @Headers('x-user-id') userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = updateWorkspaceSchema.parse(body);
    const data = await this.service.updateWorkspace(id, userId, parsed);
    return { success: true, data };
  }

  @Delete('workspaces/:id')
  async delete(@Headers('x-user-id') userId: string, @Param('id') id: string) {
    await this.service.deleteWorkspace(id, userId);
    return { success: true, data: {} };
  }
}
