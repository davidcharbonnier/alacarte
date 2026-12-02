const MIN = 2;
const MAX = 50;

/** PROF-05: wait this long after the last keystroke before asking the API. */
const DELAY_MS = 1000;

export type Availability = 'idle' | 'checking' | 'available' | 'taken' | 'error';

/** PROF-04: trimmed length 2..50 (characters, like the API). Returns the `@alacarte/i18n` message key, or null when valid. */
export function displayNameError(
  name: string,
): 'displayNameRequired' | 'displayNameTooShort' | 'displayNameTooLong' | null {
  const n = Array.from(name.trim()).length;
  if (n === 0) return 'displayNameRequired';
  if (n < MIN) return 'displayNameTooShort';
  return n > MAX ? 'displayNameTooLong' : null;
}

/** D-13/SET-07: account deletion needs the exact display name typed back (trimmed). */
export const confirmsDeletion = (typed: string, name: string) =>
  name.trim() !== '' && typed.trim() === name.trim();

/**
 * PROF-05/06 and D-16: debounced availability check. Typing clears the previous result, results
 * for a value that changed meanwhile are dropped, a failed `check` is `error` (never `taken`).
 * Timers are injected so the package stays free of DOM and Node globals.
 */
export function createAvailabilityChecker(opts: {
  check: (name: string) => Promise<boolean>;
  onChange: (state: Availability) => void;
  /** Runs `run` after `ms`; returns the cancel function (`setTimeout`/`clearTimeout`). */
  schedule: (run: () => void, ms: number) => () => void;
}) {
  const { check, onChange, schedule } = opts;
  let cancel = () => {};
  let seq = 0; // bumped by every input: only the latest request may report

  async function run(name: string, id: number) {
    onChange('checking');
    let state: Availability;
    try {
      state = (await check(name)) ? 'available' : 'taken';
    } catch {
      state = 'error';
    }
    if (id === seq) onChange(state);
  }

  return {
    /** A new value; `now` skips the delay (the prefill, a retry). Values that fail `displayNameError` are never sent. */
    input(value: string, now = false) {
      cancel();
      const id = ++seq;
      const name = value.trim();
      onChange('idle');
      if (displayNameError(name)) return;
      if (now) void run(name, id);
      else cancel = schedule(() => void run(name, id), DELAY_MS);
    },
    dispose() {
      cancel();
      seq++;
    },
  };
}
