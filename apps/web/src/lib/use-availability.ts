import { type Availability, createAvailabilityChecker } from '@alacarte/domain';
import { useEffect, useRef, useState } from 'react';
import { checkDisplayName } from './profile';

/** D-13: debounced availability of `name`; an empty string is idle and sends nothing. */
export function useAvailability(name: string) {
  const [status, setStatus] = useState<Availability>('idle');
  const checker = useRef<ReturnType<typeof createAvailabilityChecker>>(null);

  useEffect(() => {
    const c = createAvailabilityChecker({
      check: checkDisplayName,
      onChange: setStatus,
      schedule: (run, ms) => {
        const id = setTimeout(run, ms);
        return () => clearTimeout(id);
      },
    });
    checker.current = c;
    return c.dispose;
  }, []);

  useEffect(() => {
    checker.current?.input(name);
  }, [name]);

  return { status, retry: () => checker.current?.input(name, true) };
}
