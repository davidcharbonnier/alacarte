import { describe, expect, it } from 'vitest';
import { failureKey, HttpError } from './request-error';

const named = (name: string) => Object.assign(new Error('x'), { name });

describe('failureKey (CACHE-06, D-19)', () => {
  it('maps a timeout and an abort to requestTimeout', () => {
    expect(failureKey(named('TimeoutError'), 'own')).toBe('requestTimeout');
    expect(failureKey(named('AbortError'), 'own')).toBe('requestTimeout');
    expect(failureKey({ name: 'TimeoutError' }, 'own')).toBe('requestTimeout'); // a DOMException in another realm
  });

  it('maps a fetch with no response to the network message', () => {
    expect(failureKey(new TypeError('Failed to fetch'), 'own')).toBe(
      'connectionFailedCheckNetwork',
    );
  });

  it('maps a 5xx to serverError and keeps the own key for a 4xx', () => {
    expect(failureKey(new HttpError(500), 'own')).toBe('serverError');
    expect(failureKey({ status: 503 }, 'own')).toBe('serverError');
    expect(failureKey({ error: 'pq: duplicate key', status: 502 }, 'own')).toBe('serverError');
    expect(failureKey(new HttpError(400), 'own')).toBe('own');
    expect(failureKey({ status: 404 }, 'own')).toBe('own');
  });

  it('falls back for anything unknown, never reading the server text', () => {
    expect(failureKey(new Error('call failed: 500'), 'own')).toBe('own');
    expect(failureKey({ error: 'pq: duplicate key' }, 'own')).toBe('own');
    expect(failureKey('<html>Bad gateway</html>', 'own')).toBe('own');
    expect(failureKey(undefined, 'own')).toBe('own');
    expect(failureKey(null, 'own')).toBe('own');
    expect(failureKey(500, 'own')).toBe('own');
  });
});
