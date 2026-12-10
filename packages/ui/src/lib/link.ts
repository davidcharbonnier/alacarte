import type * as React from 'react';

/** Anchor-like component an app passes in (its router link); components default to `'a'`. */
export type LinkComponent = React.ElementType<React.ComponentProps<'a'>>;
