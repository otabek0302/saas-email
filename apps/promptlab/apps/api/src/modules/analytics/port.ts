import { Injectable } from '@nestjs/common';
import type { AnalyticsPort, MrrSnapshot, TrialFunnel } from '@promptlab/ports/analytics.js';
import { AnalyticsService } from './service.js';

/**
 * S5 ANALYTICS-SERVICE — canonical port impl.
 *
 * Cross-module callers reach analytics via DI token `ANALYTICS_PORT`.
 * Currently the only cross-module consumer is S13 admin, but the
 * indirection lets us split analytics into its own process later.
 */
@Injectable()
export class AnalyticsPortImpl implements AnalyticsPort {
  constructor(private readonly service: AnalyticsService) {}

  getMrrSnapshot(): Promise<MrrSnapshot> {
    return this.service.getMrrSnapshot();
  }

  getTrialFunnel(windowDays: number): Promise<TrialFunnel> {
    return this.service.getTrialFunnel(windowDays);
  }
}

export const ANALYTICS_PORT = Symbol('ANALYTICS_PORT');
