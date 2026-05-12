import { StatusService } from './status.service.js';

/**
 * S11 DATA-SERVICE — minimal spec covering worker-spec §4 invariants.
 *
 * Focus: status transition graph + auto-confirm threshold logic. Heavier
 * Prisma-backed scenarios live in `service.integration.spec.ts` (TASK-091).
 */
describe('StatusService (S11 worker-spec §4)', () => {
  const svc = new StatusService();

  it('forbids noop transitions', () => {
    expect(() => svc.assertTransitionAllowed('confirmed', 'confirmed')).toThrow(/STATUS_NOOP/);
  });

  it('allows needs-review → confirmed and → rejected', () => {
    expect(() => svc.assertTransitionAllowed('needs-review', 'confirmed')).not.toThrow();
    expect(() => svc.assertTransitionAllowed('needs-review', 'rejected')).not.toThrow();
  });

  it('allows confirmed ↔ rejected flips (with audit)', () => {
    expect(() => svc.assertTransitionAllowed('confirmed', 'rejected')).not.toThrow();
    expect(() => svc.assertTransitionAllowed('rejected', 'confirmed')).not.toThrow();
  });

  it('blocks transitions to needs-review (one-way exit)', () => {
    expect(() => svc.assertTransitionAllowed('confirmed', 'needs-review')).toThrow(
      /STATUS_TRANSITION_FORBIDDEN/,
    );
  });

  it('auto-confirms when ALL field confidences ≥ threshold', () => {
    const out = svc.computeInitialStatus({
      confidence: { supplier: 0.95, total: 0.92, currency: 0.91 },
      threshold: 0.9,
    });
    expect(out).toBe('confirmed');
  });

  it('marks needs-review when ANY field confidence < threshold', () => {
    const out = svc.computeInitialStatus({
      confidence: { supplier: 0.95, total: 0.85, currency: 0.99 },
      threshold: 0.9,
    });
    expect(out).toBe('needs-review');
  });

  it('defaults to needs-review for empty confidence map', () => {
    const out = svc.computeInitialStatus({ confidence: {}, threshold: 0.9 });
    expect(out).toBe('needs-review');
  });

  it('overallConfidence returns min', () => {
    expect(svc.overallConfidence({ a: 0.99, b: 0.6, c: 0.8 })).toBe(0.6);
  });

  it('round-trips status enums between domain and Prisma forms', () => {
    expect(svc.toPrisma('needs-review')).toBe('needs_review');
    expect(svc.fromPrisma('needs_review' as never)).toBe('needs-review');
    expect(svc.toPrisma('confirmed')).toBe('confirmed');
    expect(svc.fromPrisma('confirmed' as never)).toBe('confirmed');
  });
});
