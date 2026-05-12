import { Injectable } from '@nestjs/common';
import type { AnalyticsPort, MrrSnapshot, TrialFunnel } from '@promptlab/ports/analytics.js';
import { AnalyticsService } from '../service.js';

/**
 * S5 ANALYTICS-SERVICE — local in-process adapter.
 *
 * Mirror of AnalyticsPortImpl. Exists so a future
 * Kafka-/RPC-backed adapter can sit in this folder without
 * changing the service.
 */
@Injectable()
export class LocalAnalyticsAdapter implements AnalyticsPort {
  constructor(private readonly service: AnalyticsService) {}

  getMrrSnapshot(): Promise<MrrSnapshot> {
    return this.service.getMrrSnapshot();
  }

  getTrialFunnel(windowDays: number): Promise<TrialFunnel> {
    return this.service.getTrialFunnel(windowDays);
  }
}
