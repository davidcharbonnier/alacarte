import type * as React from 'react';

import { Chip } from './chip';

/** A filter pill: `label`, or `label: value` once a value is chosen (then it is pressed). */
function FilterChip({
  label,
  value,
  pressed = value !== undefined,
  ...props
}: Omit<React.ComponentProps<typeof Chip>, 'pressed' | 'children'> & {
  label: string;
  value?: string;
  pressed?: boolean;
}) {
  return (
    <Chip pressed={pressed} {...props}>
      {value === undefined ? label : `${label}: ${value}`}
    </Chip>
  );
}

export { FilterChip };
