import { type NavigateOptions, useRouter } from '@tanstack/react-router';

/** NAV-06: pop while the in-app history allows it, otherwise replace with the fixed parent. */
export function useBack(parent: NavigateOptions) {
  const router = useRouter();
  return () =>
    router.history.canGoBack()
      ? router.history.back()
      : router.navigate({ ...parent, replace: true });
}
