import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, finalize, tap } from 'rxjs';
import { env } from '../../config/env';
import { HttpMetricsService } from './http-metrics.service';

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  private readonly logger = new Logger(HttpMetricsInterceptor.name);

  constructor(private readonly metricsService: HttpMetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const startedAt = process.hrtime.bigint();
    let recorded = false;

    const record = (statusCode: number): void => {
      if (recorded) return;
      recorded = true;
      const elapsedNanoseconds = process.hrtime.bigint() - startedAt;
      const durationMilliseconds = Number(elapsedNanoseconds) / 1_000_000;
      const route = this.resolveRouteTemplate(request);
      this.metricsService.recordHttpRequest(request.method, route, statusCode, durationMilliseconds);
      // Route template only (never the concrete URL: ids and tokens stay out of logs).
      if (durationMilliseconds >= env.HTTP_DURATION_LOG_MS) {
        this.logger.log({
          event: 'http.request',
          method: request.method,
          route,
          status: statusCode,
          duration_ms: Math.round(durationMilliseconds),
        });
      }
    };

    return next.handle().pipe(
      tap({
        error: (error: unknown) => {
          record(error instanceof HttpException ? error.getStatus() : 500);
        },
      }),
      finalize(() => record(response.statusCode)),
    );
  }

  private resolveRouteTemplate(request: Request): string {
    const routePath = (request.route as { path?: unknown } | undefined)?.path;

    if (typeof routePath === 'string') {
      return `${request.baseUrl}${routePath}` || '/';
    }

    return 'unmatched';
  }
}
