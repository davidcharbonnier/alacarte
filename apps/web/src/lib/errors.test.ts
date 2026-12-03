import { describe, expect, it } from 'vitest';
import { errorKey } from './errors';

describe('errorKey (CACHE-06, D-19)', () => {
  it('maps an abort or a timeout to requestTimeout', () => {
    expect(errorKey(new DOMException('signal timed out', 'TimeoutError'))).toBe('requestTimeout');
    expect(errorKey(new DOMException('aborted', 'AbortError'))).toBe('requestTimeout');
    expect(errorKey(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe(
      'requestTimeout',
    );
  });

  it('maps the TypeError of a fetch with no response to the network message', () => {
    expect(errorKey(new TypeError('Failed to fetch'))).toBe('connectionFailedCheckNetwork');
  });

  it('maps every HTTP error shape to serverError, never reading the server text', () => {
    expect(errorKey({ error: 'pq: duplicate key' })).toBe('serverError'); // API body
    expect(errorKey(new Error('call failed: 500'))).toBe('serverError');
    expect(errorKey('<html>Bad gateway</html>')).toBe('serverError');
    expect(errorKey(500)).toBe('serverError');
    expect(errorKey(undefined)).toBe('serverError');
    expect(errorKey(null)).toBe('serverError');
  });
});
