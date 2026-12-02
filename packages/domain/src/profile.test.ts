import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Availability,
  confirmsDeletion,
  createAvailabilityChecker,
  displayNameError,
} from './index';

describe('PROF-04 displayNameError', () => {
  it.each([
    ['', 'displayNameRequired'],
    ['   ', 'displayNameRequired'],
    ['a', 'displayNameTooShort'],
    [' a ', 'displayNameTooShort'],
    ['ab', null],
    [` ${'😀'.repeat(50)} `, null],
    ['x'.repeat(51), 'displayNameTooLong'],
  ])('%j → %s', (name, key) => expect(displayNameError(name)).toBe(key));
});

describe('PROF-05/06 createAvailabilityChecker', () => {
  const states: Availability[] = [];
  let check: ReturnType<typeof vi.fn<(name: string) => Promise<boolean>>>;
  // Manual clock: this package has no timer globals.
  let now = 0;
  let timers: { at: number; run: () => void }[] = [];
  const advance = async (ms: number) => {
    now += ms;
    for (const t of timers.filter((t) => t.at <= now)) t.run();
    timers = timers.filter((t) => t.at > now);
    await Promise.resolve();
    await Promise.resolve();
  };
  const make = () =>
    createAvailabilityChecker({
      check,
      onChange: (s) => states.push(s),
      schedule: (run, ms) => {
        const t = { at: now + ms, run };
        timers.push(t);
        return () => {
          timers = timers.filter((x) => x !== t);
        };
      },
    });
  const last = () => states[states.length - 1];

  beforeEach(() => {
    now = 0;
    timers = [];
    states.length = 0;
    check = vi.fn().mockResolvedValue(true);
  });

  it('checks once, 1 s after the last keystroke, with the trimmed value', async () => {
    const c = make();
    c.input('Jo');
    await advance(900);
    c.input(' Joe ');
    await advance(900);
    expect(check).not.toHaveBeenCalled();
    await advance(100);
    expect(check).toHaveBeenCalledExactlyOnceWith('Joe');
    expect(states).toEqual(['idle', 'idle', 'checking', 'available']);
  });

  it('never checks an invalid value and clears the previous result', async () => {
    const c = make();
    c.input('Joe', true);
    await advance(0);
    expect(last()).toBe('available');
    c.input('J');
    await advance(5000);
    expect(last()).toBe('idle');
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('checks the prefill at once', async () => {
    make().input('Ann B.', true);
    expect(check).toHaveBeenCalledWith('Ann B.');
    await advance(0);
    expect(last()).toBe('available');
  });

  it('reports taken', async () => {
    check.mockResolvedValue(false);
    make().input('Joe', true);
    await advance(0);
    expect(last()).toBe('taken');
  });

  it('D-16: a failed check is error, not taken, and a retry can succeed', async () => {
    check.mockRejectedValueOnce(new Error('offline'));
    const c = make();
    c.input('Joe', true);
    await advance(0);
    expect(last()).toBe('error');
    c.input('Joe', true);
    await advance(0);
    expect(last()).toBe('available');
  });

  it('ignores an older response for the same value', async () => {
    const resolvers: ((v: boolean) => void)[] = [];
    check.mockImplementation(() => new Promise((r) => resolvers.push(r)));
    const c = make();
    c.input('Joe', true);
    c.input('Joe ', true);
    resolvers[1](false);
    await advance(0);
    resolvers[0](true);
    await advance(0);
    expect(last()).toBe('taken');
  });

  it('ignores a response for a value that changed meanwhile', async () => {
    let resolveFirst: (v: boolean) => void = () => {};
    check.mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)));
    const c = make();
    c.input('Joe', true);
    c.input('Joey', true);
    await advance(0);
    expect(last()).toBe('available');
    resolveFirst(false);
    await advance(0);
    expect(last()).toBe('available');
  });

  it('dispose cancels the pending check and drops late results', async () => {
    const c = make();
    c.input('Joe');
    c.dispose();
    await advance(2000);
    expect(check).not.toHaveBeenCalled();
    const n = states.length;
    c.input('Joe', true);
    c.dispose();
    await advance(0);
    expect(states.slice(n)).toEqual(['idle', 'checking']);
  });
});

describe('D-13 confirmsDeletion', () => {
  it('needs the exact name, trimmed', () => {
    expect(confirmsDeletion('Alice B.', 'Alice B.')).toBe(true);
    expect(confirmsDeletion('  Alice B. ', 'Alice B.')).toBe(true);
    expect(confirmsDeletion('alice b.', 'Alice B.')).toBe(false);
    expect(confirmsDeletion('Alice', 'Alice B.')).toBe(false);
    expect(confirmsDeletion('', 'Alice B.')).toBe(false);
  });
  it('never confirms against an empty name', () => {
    expect(confirmsDeletion('', '')).toBe(false);
    expect(confirmsDeletion('  ', '')).toBe(false);
  });
});
