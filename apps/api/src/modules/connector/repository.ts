import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  EmailAccount,
  ConnectorCredential,
  ProviderConsent,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S8 CONNECTOR-SERVICE — Prisma data access.
 *
 * Owns: email_accounts, connector_credentials, provider_consents.
 * NEVER joins to non-S8 tables. Cross-module lookups (workspace, user)
 * happen through ports.
 *
 * INVARIANT: provider_consents rows are INSERT-only (never updated/deleted).
 */
@Injectable()
export class ConnectorRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── email_accounts ───────────────────────────────────────────
  findAccountById(id: string): Promise<EmailAccount | null> {
    return this.prisma.emailAccount.findUnique({ where: { id } });
  }

  findAccountByProviderEmail(
    workspaceId: string,
    provider: 'gmail' | 'microsoft365' | 'imap',
    email: string,
  ): Promise<EmailAccount | null> {
    return this.prisma.emailAccount.findUnique({
      where: { workspaceId_provider_email: { workspaceId, provider, email } },
    });
  }

  listAccountsForWorkspace(workspaceId: string): Promise<EmailAccount[]> {
    return this.prisma.emailAccount.findMany({
      where: { workspaceId, status: { not: 'deleted' } },
      orderBy: { createdAt: 'desc' },
    });
  }

  countAccountsForWorkspace(workspaceId: string): Promise<number> {
    return this.prisma.emailAccount.count({
      where: { workspaceId, status: { not: 'deleted' } },
    });
  }

  createAccount(data: Prisma.EmailAccountUncheckedCreateInput): Promise<EmailAccount> {
    return this.prisma.emailAccount.create({ data });
  }

  updateAccount(
    id: string,
    data: Prisma.EmailAccountUncheckedUpdateInput,
  ): Promise<EmailAccount> {
    return this.prisma.emailAccount.update({ where: { id }, data });
  }

  setAccountStatus(
    id: string,
    status:
      | 'connecting'
      | 'active'
      | 'paused'
      | 'error'
      | 'revoked'
      | 'deleted',
  ): Promise<EmailAccount> {
    return this.prisma.emailAccount.update({
      where: { id },
      data: { status },
    });
  }

  // ─── connector_credentials ────────────────────────────────────
  findCredential(accountId: string): Promise<ConnectorCredential | null> {
    return this.prisma.connectorCredential.findUnique({ where: { accountId } });
  }

  upsertCredential(
    accountId: string,
    data: Omit<Prisma.ConnectorCredentialUncheckedCreateInput, 'accountId'>,
  ): Promise<ConnectorCredential> {
    return this.prisma.connectorCredential.upsert({
      where: { accountId },
      create: { accountId, ...data },
      update: data,
    });
  }

  deleteCredential(accountId: string): Promise<ConnectorCredential> {
    return this.prisma.connectorCredential.delete({ where: { accountId } });
  }

  // ─── provider_consents (INSERT-only) ──────────────────────────
  recordConsent(
    data: Prisma.ProviderConsentUncheckedCreateInput,
  ): Promise<ProviderConsent> {
    return this.prisma.providerConsent.create({ data });
  }

  listConsents(accountId: string): Promise<ProviderConsent[]> {
    return this.prisma.providerConsent.findMany({
      where: { accountId },
      orderBy: { grantedAt: 'desc' },
    });
  }
}
