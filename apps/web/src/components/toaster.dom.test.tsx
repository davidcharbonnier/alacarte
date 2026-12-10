// @vitest-environment jsdom
import '../test/dom';
import { Toaster } from '@alacarte/ui/components/sonner';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { notify } from '../lib/toast';

// The real Toaster and `notify` together: the semantic fill per kind (FEED-01..03, DSN-01) and the Dismiss action.
const toastOf = async (text: string) => {
  const el = (await screen.findByText(text)).closest<HTMLElement>('[data-sonner-toast]');
  if (!el) throw new Error(`no toast for ${text}`);
  return el;
};

describe('Toaster with notify', () => {
  // Sonner reads the OS theme with `matchMedia` (`theme="system"`), which jsdom lacks.
  beforeAll(() => {
    window.matchMedia ??= (query: string) =>
      ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as never;
  });

  it('fills success green, error crimson, warning amber, loading blue', async () => {
    render(<Toaster />);
    act(() => {
      notify.success('ok');
      notify.error('bad');
      notify.warning('careful');
      notify.loading('wait');
    });
    expect((await toastOf('ok')).className).toContain('--normal-bg:var(--success)');
    expect((await toastOf('bad')).className).toContain('--normal-bg:var(--destructive)');
    expect((await toastOf('careful')).className).toContain('--normal-bg:var(--warning)');
    expect((await toastOf('wait')).className).toContain('--normal-bg:var(--info)');
  });

  it('shows Dismiss on an error toast and closes it on click', async () => {
    render(<Toaster />);
    act(() => void notify.error('failed'));
    const dismiss = within(await toastOf('failed')).getByRole('button', { name: 'Dismiss' });
    act(() => dismiss.click());
    await waitFor(() => expect(screen.queryByText('failed')).not.toBeInTheDocument());
  });

  it('has no action on a success toast', async () => {
    render(<Toaster />);
    act(() => void notify.success('fine'));
    expect(within(await toastOf('fine')).queryByRole('button')).toBeNull();
  });
});
