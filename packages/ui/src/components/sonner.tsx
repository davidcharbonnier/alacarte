import type * as React from 'react';
import { Toaster as Sonner } from 'sonner';

// FEED-01..03: solid semantic fills (success green, error crimson, warning amber, loading and info blue); sonner reads its colors from `--normal-*` per toast, so the classes set those. The action button inverts them.
// Neutral toasts keep the popover surface. The spinner bars paint with sonner's unlayered `var(--gray11)`, which a layered utility cannot override, so the loading tone redefines `--gray11` as the text color.
const tones = {
  success:
    '[--normal-bg:var(--success)] [--normal-text:var(--success-foreground)] [--normal-border:var(--success)]',
  error:
    '[--normal-bg:var(--destructive)] [--normal-text:var(--destructive-foreground)] [--normal-border:var(--destructive)]',
  warning:
    '[--normal-bg:var(--warning)] [--normal-text:var(--warning-foreground)] [--normal-border:var(--warning)]',
  info: '[--normal-bg:var(--info)] [--normal-text:var(--info-foreground)] [--normal-border:var(--info)]',
  loading:
    '[--normal-bg:var(--info)] [--normal-text:var(--info-foreground)] [--normal-border:var(--info)] [--gray11:var(--info-foreground)]',
};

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
      toastOptions={{ classNames: tones }}
      {...props}
    />
  );
}

export { toast } from 'sonner';
export { Toaster };
