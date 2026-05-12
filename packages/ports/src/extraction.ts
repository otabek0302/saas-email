/**
 * ExtractionPort — S10 EXTRACTION-AI-SERVICE contract.
 * Consumed by S11 (uses extracted records), S13 (admin cost view).
 */

export interface ExtractionRunSnapshot {
  id: string;
  workspaceId: string;
  rawEmailId: string;
  provider: 'gemini_flash' | 'openai_gpt4o_mini' | 'claude_haiku_4_5';
  status: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';
  costCents: number;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
}

export interface ExtractionPort {
  enqueue(rawEmailId: string): Promise<{ runId: string }>;
  reparse(recordId: string): Promise<{ runId: string }>;
  getRun(id: string): Promise<ExtractionRunSnapshot | null>;
  monthlyCost(workspaceId: string): Promise<number>;
}
