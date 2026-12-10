import type { NavigateOptions } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Screen } from './screen';

/** Placeholder for a route whose screen ships in a later slice: it fixes the path and back parent. */
export function Stub({ titleKey, back }: { titleKey: string; back?: NavigateOptions }) {
  const { t } = useTranslation();
  return <Screen title={t(titleKey)} back={back} />;
}
