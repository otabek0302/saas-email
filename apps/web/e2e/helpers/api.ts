/**
 * Typed API client used by E2E tests to seed and tear down data.
 *
 * The API exposes an `/api/_e2e/*` namespace (guarded by `E2E_TEST_TOKEN`)
 * that lets tests insert workspaces, mailboxes, raw emails, and extracted
 * records without going through OAuth or LLM calls.
 *
 * All requests use a single bearer token defined by `E2E_TEST_TOKEN` and
 * default to `http://localhost:4000` (overridable via PLAYWRIGHT_API_URL).
 */

import type { APIRequestContext } from '@playwright/test';

const API_BASE_URL =
  process.env.PLAYWRIGHT_API_URL ?? 'http://localhost:4000';
const E2E_TOKEN = process.env.E2E_TEST_TOKEN ?? 'e2e-test-token-dev-only';

export interface TestWorkspace {
  readonly id: string;
  readonly slug: string;
  readonly plan: 'free' | 'pro' | 'enterprise';
  readonly trialStatus: 'trialing' | 'active' | 'expired';
  readonly trialDaysRemaining: number;
  readonly trialExtensionUsed: boolean;
}

export interface TestUser {
  readonly id: string;
  readonly email: string;
  readonly password: string;
  readonly workspaceId: string;
  readonly role: 'owner' | 'admin' | 'reviewer' | 'viewer';
}

export interface SeedExtractedRecordInput {
  readonly workspaceId: string;
  readonly mailboxId?: string;
  readonly status?: 'needs-review' | 'confirmed' | 'rejected';
  readonly fields: Record<string, unknown>;
  readonly confidence?: Record<string, number>;
}

export interface SeedMailboxInput {
  readonly workspaceId: string;
  readonly provider: 'gmail' | 'microsoft' | 'imap';
  readonly emailAddress: string;
  readonly status?: 'active' | 'error' | 'revoked' | 'connecting';
}

/**
 * Lightweight, immutable wrapper over the API. Every method returns a new
 * object — no shared mutable state between tests.
 */
export class E2EApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly baseURL: string = API_BASE_URL,
    private readonly token: string = E2E_TOKEN,
  ) {}

  private headers(): Record<string, string> {
    return {
      'content-type': 'application/json',
      'x-e2e-token': this.token,
    };
  }

  async resetDatabase(): Promise<void> {
    const res = await this.request.post(`${this.baseURL}/api/_e2e/reset`, {
      headers: this.headers(),
    });
    if (!res.ok()) {
      throw new Error(
        `E2E reset failed: ${res.status()} ${await res.text()}`,
      );
    }
  }

  async createWorkspace(input: {
    name: string;
    plan?: 'free' | 'pro' | 'enterprise';
    trialing?: boolean;
  }): Promise<TestWorkspace> {
    const res = await this.request.post(
      `${this.baseURL}/api/_e2e/workspaces`,
      {
        headers: this.headers(),
        data: input,
      },
    );
    if (!res.ok()) {
      throw new Error(`createWorkspace failed: ${await res.text()}`);
    }
    return res.json();
  }

  async createUser(input: {
    workspaceId: string;
    email: string;
    password: string;
    role?: 'owner' | 'admin' | 'reviewer' | 'viewer';
    twoFactorEnabled?: boolean;
  }): Promise<TestUser> {
    const res = await this.request.post(`${this.baseURL}/api/_e2e/users`, {
      headers: this.headers(),
      data: input,
    });
    if (!res.ok()) {
      throw new Error(`createUser failed: ${await res.text()}`);
    }
    return res.json();
  }

  async createMailbox(input: SeedMailboxInput): Promise<{ id: string }> {
    const res = await this.request.post(
      `${this.baseURL}/api/_e2e/mailboxes`,
      {
        headers: this.headers(),
        data: input,
      },
    );
    if (!res.ok()) {
      throw new Error(`createMailbox failed: ${await res.text()}`);
    }
    return res.json();
  }

  async seedExtractedRecord(
    input: SeedExtractedRecordInput,
  ): Promise<{ id: string }> {
    const res = await this.request.post(
      `${this.baseURL}/api/_e2e/extracted-records`,
      {
        headers: this.headers(),
        data: input,
      },
    );
    if (!res.ok()) {
      throw new Error(`seedExtractedRecord failed: ${await res.text()}`);
    }
    return res.json();
  }

  async seedRawEmail(input: {
    workspaceId: string;
    mailboxId: string;
    subject: string;
    body: string;
    from: string;
    receivedAt?: string;
  }): Promise<{ id: string }> {
    const res = await this.request.post(
      `${this.baseURL}/api/_e2e/raw-emails`,
      {
        headers: this.headers(),
        data: input,
      },
    );
    if (!res.ok()) {
      throw new Error(`seedRawEmail failed: ${await res.text()}`);
    }
    return res.json();
  }

  async triggerAiParse(rawEmailId: string): Promise<{ runId: string }> {
    const res = await this.request.post(
      `${this.baseURL}/api/_e2e/ai-parse/${rawEmailId}`,
      { headers: this.headers() },
    );
    if (!res.ok()) {
      throw new Error(`triggerAiParse failed: ${await res.text()}`);
    }
    return res.json();
  }

  async setOAuthMockResponse(input: {
    provider: 'gmail' | 'microsoft';
    outcome: 'success' | 'error' | 'cancel';
    emailAddress?: string;
  }): Promise<void> {
    const res = await this.request.post(
      `${this.baseURL}/api/_e2e/oauth-mock`,
      {
        headers: this.headers(),
        data: input,
      },
    );
    if (!res.ok()) {
      throw new Error(`setOAuthMockResponse failed: ${await res.text()}`);
    }
  }

  async getWorkspace(workspaceId: string): Promise<TestWorkspace> {
    const res = await this.request.get(
      `${this.baseURL}/api/_e2e/workspaces/${workspaceId}`,
      { headers: this.headers() },
    );
    if (!res.ok()) {
      throw new Error(`getWorkspace failed: ${await res.text()}`);
    }
    return res.json();
  }
}
