import { Injectable } from '@nestjs/common';
import type { Prisma, RawEmail } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S9 SYNC-SERVICE — Prisma data access for raw_emails.
 *
 * Owns: raw_emails. NEVER joins to extraction tables — S10 reads via
 * provided rawEmailId only.
 *
 * INVARIANTS:
 *   - body_text_encrypted / body_html_encrypted are PRESENT only when
 *     a workspace extraction rule has `data_types` including 'body'
 *     AND `body_consent_at` is set. Otherwise NULL (data minimization).
 *   - All body fields are KMS-envelope-encrypted before insert
 *     (see kms.adapter.ts in S8).
 *   - retain_until enforces data retention. Background job hard-deletes
 *     rows past retain_until.
 *
 * Idempotency: (account_id, provider_message_id) effectively unique —
 * sync workers must check `findByProviderMessageId` before insert to
 * avoid duplicates on retry.
 */
@Injectable()
export class RawEmailRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<RawEmail | null> {
    return this.prisma.rawEmail.findUnique({ where: { id } });
  }

  findByProviderMessageId(accountId: string, providerMessageId: string): Promise<RawEmail | null> {
    return this.prisma.rawEmail.findFirst({
      where: { accountId, providerMessageId },
    });
  }

  create(data: Prisma.RawEmailUncheckedCreateInput): Promise<RawEmail> {
    return this.prisma.rawEmail.create({ data });
  }

}
