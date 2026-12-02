import type * as React from 'react';
import { Toaster as Sonner } from 'sonner';

// Surface colors come from the CSS tokens. `theme` only picks sonner's own light/dark rules (descriptions, buttons): `system` follows the OS, so it differs from a theme forced with `.dark` by hand (apps/web Settings, admin): pass `theme` before toasts use descriptions or buttons.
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
