/**
 * AnalyticsPort — S5 ANALYTICS-SERVICE contract.
 * Read-only aggregates for SUPER_ADMIN dashboard.
 */

export interface MrrSnapshot {
  mrr: number;
  arr: number;
  activeSubscriptions: number;
  churn30d: number;
  asOf: Date;
}

export interface TrialFunnel {
  totalSignups: number;
  trialStarted: number;
  trialExtendedTo7: number;
  trialConverted: number;
  trialExpiredToFree: number;
}

export interface AnalyticsPort {
  getMrrSnapshot(): Promise<MrrSnapshot>;
  getTrialFunnel(windowDays: number): Promise<TrialFunnel>;
}
