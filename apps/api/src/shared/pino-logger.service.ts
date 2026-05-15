import type { LoggerService, LogLevel } from '@nestjs/common';
import pino, { type Logger as PinoLogger } from 'pino';

/**
 * Nest LoggerService backed by Pino.
 *
 * Plug-in replacement for the default Nest console logger. Used by
 * `app.useLogger(...)` in server.ts so every `new Logger(ctx).log(...)`
 * call across the codebase flows through Pino with structured JSON
 * (or pretty in dev) output and a single `LOG_LEVEL` env knob.
 *
 * LOG_LEVEL env (default `info`): `fatal|error|warn|info|debug|trace`.
 * NODE_ENV=production emits raw JSON for log aggregators; otherwise
 * tries `pino-pretty` if installed and falls back to JSON.
 */
export class PinoNestLogger implements LoggerService {
  private readonly logger: PinoLogger;

  constructor() {
    const level = (process.env['LOG_LEVEL'] ?? 'info').toLowerCase();
    const isProd = process.env['NODE_ENV'] === 'production';
    // In prod we want machine-parseable JSON. In dev pino-pretty is a
    // nice-to-have but optional — fall back silently if not installed.
    let transport: pino.LoggerOptions['transport'];
    if (!isProd) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require.resolve('pino-pretty');
        transport = { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss.l' } };
      } catch {
        transport = undefined;
      }
    }
    this.logger = pino({
      level,
      base: { service: 'promptlab-api' },
      ...(transport ? { transport } : {}),
    });
  }

  /** Map Nest log levels to Pino. `setLogLevels` is honoured implicitly via env. */
  setLogLevels(_levels: LogLevel[]): void {
    // No-op: configuration is env-driven (LOG_LEVEL) for consistency
    // across modules. Nest's per-call gating is unused.
  }

  log(message: unknown, context?: string): void {
    this.logger.info({ context }, this.stringify(message));
  }

  error(message: unknown, stack?: string, context?: string): void {
    this.logger.error({ context, stack }, this.stringify(message));
  }

  warn(message: unknown, context?: string): void {
    this.logger.warn({ context }, this.stringify(message));
  }

  debug(message: unknown, context?: string): void {
    this.logger.debug({ context }, this.stringify(message));
  }

  verbose(message: unknown, context?: string): void {
    this.logger.trace({ context }, this.stringify(message));
  }

  fatal(message: unknown, context?: string): void {
    this.logger.fatal({ context }, this.stringify(message));
  }

  private stringify(message: unknown): string {
    if (typeof message === 'string') return message;
    try {
      return JSON.stringify(message);
    } catch {
      return String(message);
    }
  }
}
