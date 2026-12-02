import type { NavigateOptions } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Screen } from './screen';

/** Placeholder for a route whose screen ships in a later slice: it fixes the path, back parent and avatar rule. */
export function Stub({
  titleKey,
  back,
  avatar,
}: {
  titleKey: string;
  back?: NavigateOptions;
  avatar?: boolean;
}) {
  const { t } = useTranslation();
  return <Screen title={t(titleKey)} back={back} avatar={avatar} />;
}
