import { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { HttpMetricsInterceptor } from './http-metrics.interceptor';

jest.mock('../../config/env', () => ({ env: { HTTP_DURATION_LOG_MS: 0 } }));

describe('HttpMetricsInterceptor duration_ms (M07)', () => {
  it('records the metric and logs a structured line with the route template only', async () => {
    const recordHttpRequest = jest.fn();
    const interceptor = new HttpMetricsInterceptor({ recordHttpRequest } as never);
    const log = jest.spyOn((interceptor as unknown as { logger: { log: () => void } }).logger, 'log').mockImplementation();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', baseUrl: '/api', route: { path: '/me/stories/:id/media' }, url: '/api/me/stories/SECRET-ID/media?token=abc' }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as unknown as ExecutionContext;
    await lastValueFrom(interceptor.intercept(context, { handle: () => of('ok') }));
    expect(recordHttpRequest).toHaveBeenCalledWith('GET', '/api/me/stories/:id/media', 200, expect.any(Number));
    const entry = (log.mock.calls as unknown as Array<[Record<string, unknown>]>)[0][0];
    expect(entry).toMatchObject({ event: 'http.request', route: '/api/me/stories/:id/media', status: 200 });
    expect(typeof entry.duration_ms).toBe('number');
    expect(JSON.stringify(entry)).not.toContain('SECRET-ID');
  });
});
