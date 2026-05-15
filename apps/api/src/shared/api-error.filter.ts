import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * Global error envelope filter.
 *
 * Wraps every thrown exception in the canonical envelope:
 *   { success: false, error: { code, message, details? } }
 *
 * Sources of `code` / `message` (in priority order):
 *   1. `HttpException` thrown with `new HttpException({ code, message, details? }, status)`
 *      or any subclass (`BadRequestException`, `ConflictException`, ...) whose response
 *      body is `{ code, message, ... }`. This is what the codebase already does.
 *   2. `HttpException` thrown with a plain string — code becomes the snake-cased exception
 *      name (`UNAUTHORIZED`, `BAD_REQUEST`, ...), message is the string.
 *   3. Any other thrown value — generic `INTERNAL_SERVER_ERROR` / 500.
 *
 * Without this filter, `BadRequestException({ code: 'EMAIL_TAKEN', ... })` serializes as
 * `{ code: 'EMAIL_TAKEN', message: '...' }` (flat, no envelope), which breaks any client
 * that expects `payload.error.code`.
 */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const req = ctx.getRequest<FastifyRequest>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = "INTERNAL_SERVER_ERROR";
    let message = "An unexpected error occurred";
    let details: Array<{ field: string; issue: string }> | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();

      if (typeof response === "string") {
        message = response;
        code = httpStatusToCode(status);
      } else if (response && typeof response === "object") {
        const r = response as {
          code?: string;
          message?: string | string[];
          details?: Array<{ field: string; issue: string }>;
          error?: string;
        };
        code = r.code ?? httpStatusToCode(status);
        if (Array.isArray(r.message)) {
          message = r.message.join("; ");
        } else if (typeof r.message === "string") {
          message = r.message;
        } else {
          message = httpStatusToMessage(status);
        }
        if (r.details) details = r.details;
      }
    } else if (exception instanceof Error) {
      message = exception.message || message;
      this.logger.error(
        `Unhandled exception on ${req.method} ${req.url}: ${exception.stack ?? exception.message}`,
      );
    } else {
      this.logger.error(
        `Unknown thrown value on ${req.method} ${req.url}: ${String(exception)}`,
      );
    }

    void reply.status(status).send({
      success: false,
      error: { code, message, ...(details ? { details } : {}) },
    });
  }
}

function httpStatusToCode(status: number): string {
  const name = HttpStatus[status];
  return typeof name === "string" ? name : `HTTP_${status}`;
}

function httpStatusToMessage(status: number): string {
  switch (status) {
    case 400:
      return "Bad request";
    case 401:
      return "Unauthenticated";
    case 403:
      return "Forbidden";
    case 404:
      return "Not found";
    case 409:
      return "Conflict";
    case 422:
      return "Unprocessable entity";
    case 429:
      return "Too many requests";
    default:
      return "Request failed";
  }
}
