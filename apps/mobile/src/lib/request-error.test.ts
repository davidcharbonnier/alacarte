import { createApiClient } from '@alacarte/api-client';
import { statusMiddleware } from '@alacarte/api-client/status';
import { HttpError } from '@alacarte/domain';
import { QueryClient } from '@tanstack/react-query';
import { i18n } from './i18n';
import { cause, failureMessage } from './request-error';

const named = (name: string) => Object.assign(new Error('x'), { name });

describe('failureMessage and cause', () => {
  it('localizes the mapped key, never the server text', () => {
    expect(failureMessage(i18n.t, new HttpError(500), 'couldNotSaveRating')).toBe(
      i18n.t('serverError'),
    );
    expect(failureMessage(i18n.t, new HttpError(400), 'couldNotSaveRating')).toBe(
      i18n.t('couldNotSaveRating'),
    );
  });

  it('cause gives the first known cause or nothing', () => {
    expect(cause(i18n.t, null, new Error('x'), named('TimeoutError'))).toBe(
      i18n.t('requestTimeout'),
    );
    expect(cause(i18n.t, null, undefined)).toBeUndefined();
  });
});

describe('cause of a failed $api query (CACHE-06)', () => {
  // Real openapi-fetch client and query options with the app's status middleware; only the network is faked.
  const failWith = async (status: number) => {
    const { client, $api } = createApiClient('http://api.test');
    client.use(statusMiddleware);
    const fetch = async () => Response.json({ error: 'pq: boom' }, { status });
    return new QueryClient()
      .fetchQuery({
        ...$api.queryOptions('get', '/api/user/me', { fetch }),
        retry: false,
        gcTime: 0,
      })
      .then(
        () => undefined,
        (e: unknown) => e,
      );
  };

  it('a 5xx shows serverError, a 4xx no cause and never the server text', async () => {
    expect(cause(i18n.t, await failWith(503))).toBe(i18n.t('serverError'));
    expect(cause(i18n.t, await failWith(404))).toBeUndefined();
  });
});
