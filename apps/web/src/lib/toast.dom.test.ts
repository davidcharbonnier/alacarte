// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sonner = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  loading: vi.fn(() => 'loading-1'),
  dismiss: vi.fn(),
}));
vi.mock('@alacarte/ui/components/sonner', () => ({ toast: sonner }));

import { REQUEST_TIMEOUT } from './api';
import { notify, TOAST_MS } from './toast';

beforeEach(() => {
  vi.useFakeTimers();
  for (const fn of Object.values(sonner)) fn.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('notify (FEED-01..03)', () => {
  it('shows a success toast for 2 s without an action', () => {
    notify.success('Saved');
    expect(sonner.success).toHaveBeenCalledWith('Saved', {
      id: undefined,
      duration: 2000,
      action: undefined,
    });
  });

  it.each(['error', 'warning'] as const)(
    'shows a %s toast for 3 s with a Dismiss action',
    (kind) => {
      notify[kind]('Oops');
      const [message, options] = sonner[kind].mock.calls[0] as unknown as [
        string,
        { duration: number; action: { label: string } },
      ];
      expect(message).toBe('Oops');
      expect(options.duration).toBe(3000);
      expect(options.action.label).toBe('Dismiss');
    },
  );

  it('passes the loading id on so a result replaces the loading toast', () => {
    const id = notify.loading('Working');
    notify.success('Done', id);
    expect(sonner.success).toHaveBeenCalledWith('Done', expect.objectContaining({ id }));
  });

  it('dismisses a loading toast that is still there after the cap', () => {
    const id = notify.loading('Working');
    vi.advanceTimersByTime(TOAST_MS.loading - 1);
    expect(sonner.dismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(sonner.dismiss).toHaveBeenCalledWith(id);
  });

  it('still has the loading toast when its request times out, so the error replaces it (CACHE-05)', () => {
    expect(TOAST_MS.loading).toBeGreaterThan(REQUEST_TIMEOUT);
    const id = notify.loading('Working');
    vi.advanceTimersByTime(REQUEST_TIMEOUT); // the request aborts here
    expect(sonner.dismiss).not.toHaveBeenCalled();
    notify.error('Timed out', id);
    expect(sonner.error).toHaveBeenCalledWith('Timed out', expect.objectContaining({ id }));
    vi.advanceTimersByTime(TOAST_MS.loading);
    expect(sonner.dismiss).not.toHaveBeenCalled();
  });

  it('does not dismiss the result that replaced the loading toast', () => {
    const id = notify.loading('Working');
    notify.error('Failed', id);
    vi.advanceTimersByTime(TOAST_MS.loading);
    expect(sonner.dismiss).not.toHaveBeenCalled();
  });
});
