import type * as React from 'react';
import { Toaster as Sonner } from 'sonner';

// Surface colors come from the CSS tokens. `theme` only picks sonner's own light/dark rules (descriptions, buttons): `system` matches apps/web, pass `theme` when `.dark` is toggled by hand.
function Toaster(props: React.ComponentProps<typeof Sonner>) {
  return (
    <Sonner
      theme="system"
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export { toast } from 'sonner';
export { Toaster };
