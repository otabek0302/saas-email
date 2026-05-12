import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { WORKSPACE_ROLES, type WorkspaceRole } from '@promptlab/types';
import { WorkspaceService } from './service.js';
import { InviteService } from './invite.service.js';

const createWorkspaceSchema = z.object({ name: z.string().min(1).max(120) });
const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(WORKSPACE_ROLES),
});
const updateMemberSchema = z.object({ role: z.enum(WORKSPACE_ROLES) });

/**
 * Endpoints (TASK-020/021/022). All return the `{ success, data }` envelope.
 *
 * Auth + workspace-membership middleware are TODO(TASK-006/021) — handlers
 * read `x-user-id` header as a stand-in until S1 IDENTITY ships JWT guards.
 */
@Controller()
export class WorkspaceController {
  constructor(
    private readonly service: WorkspaceService,
    private readonly invites: InviteService,
  ) {}

  @Get('workspaces')
  async list(@Headers('x-user-id') userId: string) {
    const data = await this.service.listWorkspacesForUser(userId);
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

  // DELETE /api/workspaces/:id removed with Process-C. Workspace deletion
  // is out-of-spec; if you need to delete a workspace, drop the row from
  // the DB directly.

  @Get('workspaces/:id/members')
  async listMembers(@Param('id') id: string) {
    const data = await this.service.listMembers(id);
    return { success: true, data };
  }

  @Post('workspaces/:id/invites')
  async createInvite(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
    @Body() body: unknown,
  ) {
    const parsed = inviteSchema.parse(body);
    const data = await this.invites.createInvite({
      workspaceId: id,
      invitedByUserId: userId,
      email: parsed.email,
      role: parsed.role as WorkspaceRole,
    });
    return { success: true, data };
  }

  @Post('workspaces/invites/:token/accept')
  async acceptInvite(
    @Param('token') token: string,
    @Headers('x-user-id') userId: string,
  ) {
    const data = await this.invites.acceptInvite({ token, userId });
    return { success: true, data };
  }

  @Patch('workspaces/:id/members/:userId')
  async updateMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Headers('x-user-id') actorUserId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateMemberSchema.parse(body);
    const data = await this.service.updateMemberRole(
      id,
      userId,
      parsed.role as WorkspaceRole,
      actorUserId,
    );
    return { success: true, data };
  }

  @Delete('workspaces/:id/members/:userId')
  async removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Headers('x-user-id') actorUserId: string,
  ) {
    await this.service.removeMember(id, userId, actorUserId);
    return { success: true, data: { workspaceId: id, userId } };
  }
}
