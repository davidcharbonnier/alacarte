import { i18n } from './i18n';
import { cause, failureKey, failureMessage, HttpError } from './request-error';

const named = (name: string) => Object.assign(new Error('x'), { name });

describe('failureKey (CACHE-06, D-19)', () => {
  it('maps a timeout and an abort to requestTimeout', () => {
    expect(failureKey(named('TimeoutError'), 'own')).toBe('requestTimeout');
    expect(failureKey(named('AbortError'), 'own')).toBe('requestTimeout');
  });

  it('maps a fetch with no response to the network message', () => {
    expect(failureKey(new TypeError('Network request failed'), 'own')).toBe(
      'connectionFailedCheckNetwork',
    );
  });

  it('maps a 5xx to serverError and keeps the own key for a 4xx', () => {
    expect(failureKey(new HttpError(500), 'own')).toBe('serverError');
    expect(failureKey({ status: 503 }, 'own')).toBe('serverError');
    expect(failureKey(new HttpError(400), 'own')).toBe('own');
    expect(failureKey({ status: 404 }, 'own')).toBe('own');
  });

  it('maps the bare error body a query rejects with to serverError', () => {
    expect(failureKey({ error: 'boom' }, 'own')).toBe('serverError');
    expect(failureKey('Bad Gateway', 'own')).toBe('serverError');
  });

  it('falls back for anything unknown', () => {
    expect(failureKey(new Error('x'), 'own')).toBe('own');
    expect(failureKey(undefined, 'own')).toBe('own');
    expect(failureKey(null, 'own')).toBe('own');
    expect(failureKey('', 'own')).toBe('own');
  });
});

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
